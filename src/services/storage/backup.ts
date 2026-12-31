import { sanitizePublishedAt } from '../../core/models/articleMetadata';
import { PlynError } from '../../core/errors';
import { sanitizeHighlights } from '../../core/reading/highlights';
import type {
  PlynBackupPayload,
  PlynDocument,
  ReadingPace,
  ThoughtNote,
  UserSettings
} from '../../core/models/types';
import {
  db,
  getProgressStats,
  loadAllDocuments,
  putDocument,
  sanitizeChapters
} from './db';
import {
  hasStoredSettings,
  loadUserSettings,
  parseSettings,
  saveUserSettings
} from './settingsStorage';

export const BACKUP_SCHEMA_VERSION = 3;

/**
 * Експортує всю бібліотеку, закладки, прогрес, нотатки й налаштування в JSON
 * для перенесення між пристроями (schemaVersion 3).
 */
export async function exportLibraryBackup(): Promise<PlynBackupPayload> {
  const [documents, stats, thoughts] = await Promise.all([
    // Backups keep the text inline, as before 0.25 (invariant 5).
    loadAllDocuments(),
    getProgressStats(),
    db.thoughts.toArray()
  ]);

  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: Date.now(),
    documents,
    stats,
    thoughts,
    settings: loadUserSettings()
  };
}

/**
 * Checks a parsed backup file and brings it to the current shape.
 * v1 files (up to 0.20) get no thoughts and no settings.
 */
export function validateBackupPayload(raw: unknown): PlynBackupPayload {
  if (!raw || typeof raw !== 'object') {
    throw new PlynError('backup_invalid');
  }
  const obj = raw as Record<string, unknown>;
  const version = obj.schemaVersion;
  if ((version !== 1 && version !== 2 && version !== BACKUP_SCHEMA_VERSION) || !Array.isArray(obj.documents)) {
    throw new PlynError('backup_unsupported');
  }

  const validDocs: PlynDocument[] = (obj.documents as unknown[])
    .filter((d): d is PlynDocument => {
      const doc = d as Partial<PlynDocument> | null;
      return Boolean(doc && typeof doc.id === 'string' && typeof doc.text === 'string');
    })
    .map(({publishedAt,...doc})=>{
      const date=sanitizePublishedAt(publishedAt);
      return date?{...doc,publishedAt:date}:doc;
    })
    .map((doc) => {
      // When it was last read (0.35.1) is kept only as a real time.
      if (!('lastReadAt' in doc) || Number.isFinite(doc.lastReadAt)) return doc;
      const rest = { ...doc };
      delete rest.lastReadAt;
      return rest;
    })
    .map((doc) => {
      // A table of contents (0.23) is kept only if it still fits the text.
      if (doc.chapters === undefined) return doc;
      const { chapters, ...rest } = doc;
      const clean = sanitizeChapters(chapters, doc.text.length);
      return clean ? { ...rest, chapters: clean } : rest;
    })
    .map(({ highlights, ...doc }) => {
      // Only v3 defines highlights. Malformed or out-of-text selections are
      // never persisted or interpreted as another passage.
      const clean = version === BACKUP_SCHEMA_VERSION
        ? sanitizeHighlights(doc.text, highlights)
        : undefined;
      return clean ? { ...doc, highlights: clean } : doc;
    });

  const thoughts: ThoughtNote[] =
    version !== 1 && Array.isArray(obj.thoughts)
      ? (obj.thoughts as unknown[]).filter((n): n is ThoughtNote => {
          const note = n as Partial<ThoughtNote> | null;
          return Boolean(
            note &&
              typeof note.id === 'string' &&
              typeof note.text === 'string' &&
              note.text.trim() &&
              typeof note.createdAt === 'number'
          );
        })
      : [];

  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: typeof obj.exportedAt === 'number' ? obj.exportedAt : Date.now(),
    documents: validDocs,
    stats: (obj.stats as PlynBackupPayload['stats']) ?? null,
    thoughts,
    settings: version !== 1 ? parseSettings(obj.settings) : null
  };
}

export interface BackupImportResult {
  importedDocs: number;
  importedThoughts: number;
  /** Settings written to this device, or null if it kept its own. */
  appliedSettings: UserSettings | null;
}

function validPace(p: ReadingPace | undefined): ReadingPace | undefined {
  return p &&
    Number.isFinite(p.wordsPerMinute) &&
    p.wordsPerMinute > 0 &&
    Number.isFinite(p.samples) &&
    p.samples > 0
    ? p
    : undefined;
}

/** The pace backed by more samples wins; ties keep the local one. */
function morePracticedPace(
  local: ReadingPace | undefined,
  incoming: ReadingPace | undefined
): ReadingPace | undefined {
  const a = validPace(local);
  const b = validPace(incoming);
  if (!a) return b;
  if (!b) return a;
  return b.samples > a.samples ? b : a;
}

/**
 * Імпортує документи з JSON-бекапу (оновлює, якщо в бекапі новіша версія, не видаляє існуючі).
 */
export async function importLibraryBackup(raw: unknown): Promise<BackupImportResult> {
  const payload = validateBackupPayload(raw);
  // Validation establishes that raw is an object with a supported schema.
  const legacy = (raw as { schemaVersion: number }).schemaVersion !== BACKUP_SCHEMA_VERSION;

  let importedDocs = 0;
  for (const doc of payload.documents) {
    const imported = await db.transaction('rw', db.documents, db.texts, async () => {
      const existing = await db.documents.get(doc.id);
      if (existing && !((doc.updatedAt ?? 0) >= (existing.updatedAt ?? 0))) return false;
      if (legacy && existing?.highlights?.length) {
        const stored = await db.texts.get(doc.id);
        // Old backups cannot express deletion. Keep local marks only on exact
        // matching text; a conflicting text must not relocate or erase them.
        if (stored?.text !== doc.text) return false;
        await putDocument({ ...doc, highlights: existing.highlights });
      } else {
        await putDocument(doc);
      }
      return true;
    });
    if (imported) importedDocs += 1;
  }

  // Thoughts: add the ones this device doesn't have; never overwrite or delete.
  let importedThoughts = 0;
  for (const note of payload.thoughts) {
    if (!(await db.thoughts.get(note.id))) {
      await db.thoughts.put(note);
      importedThoughts += 1;
    }
  }

  // Settings only on a device without its own (restore after a wipe).
  let appliedSettings: UserSettings | null = null;
  if (payload.settings && !hasStoredSettings()) {
    saveUserSettings(payload.settings);
    appliedSettings = payload.settings;
  }

  if (payload.stats) {
    const current = await getProgressStats();
    const mergedUnlocked = Array.from(
      new Set([...current.unlockedIds, ...(payload.stats.unlockedIds || [])])
    );
    const readingPace = morePracticedPace(current.readingPace, payload.stats.readingPace);
    await db.stats.put({
      ...current,
      ...(readingPace ? { readingPace } : {}),
      totalCardsRead: Math.max(
        current.totalCardsRead,
        payload.stats.totalCardsRead || 0
      ),
      totalDocsCompleted: Math.max(
        current.totalDocsCompleted,
        payload.stats.totalDocsCompleted || 0
      ),
      anchorCardsRead: Math.max(
        current.anchorCardsRead,
        payload.stats.anchorCardsRead || 0
      ),
      totalBookmarksCreated: Math.max(
        current.totalBookmarksCreated,
        payload.stats.totalBookmarksCreated || 0
      ),
      timerSessionsCompleted: Math.max(
        current.timerSessionsCompleted,
        payload.stats.timerSessionsCompleted || 0
      ),
      ttsCardsListened: Math.max(
        current.ttsCardsListened ?? 0,
        payload.stats.ttsCardsListened ?? 0
      ),
      zenModeUsed: Math.max(
        current.zenModeUsed ?? 0,
        payload.stats.zenModeUsed ?? 0
      ),
      unlockedIds: mergedUnlocked,
      unlockedAt: {
        ...payload.stats.unlockedAt,
        ...current.unlockedAt
      },
      updatedAt: Date.now()
    });
  }

  return { importedDocs, importedThoughts, appliedSettings };
}
