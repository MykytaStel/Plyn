import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import type { PlynDocument } from '../../core/models/types';
import { countWords } from '../../core/reading/readingStats';
import { textHash } from '../../core/text/textHash';
import { db, findDocumentByText, loadDocument } from './db';

const NAME = 'plyn_library_v2';

function legacyDoc(id: string, text: string, extra: Partial<PlynDocument> = {}): PlynDocument {
  return {
    id,
    schemaVersion: 1,
    title: `Title ${id}`,
    text,
    charOffset: 3,
    currentIndex: 1,
    totalCards: 4,
    bookmarkOffsets: [5],
    bookmarkNotes: { '5': 'note' },
    completedOnce: false,
    createdAt: 1,
    updatedAt: 2,
    ...extra
  };
}

/** Writes rows with an old schema, the way an earlier release left them. */
async function seedOldVersion(version: 1 | 2 | 3 | 4, docs: PlynDocument[]): Promise<void> {
  db.close();
  await Dexie.delete(NAME);
  const old = new Dexie(NAME);
  old.version(1).stores({ documents: 'id, updatedAt, createdAt' });
  if (version >= 2) {
    old.version(2).stores({ documents: 'id, updatedAt, createdAt', stats: 'id' });
  }
  if (version >= 3) {
    old.version(3).stores({
      documents: 'id, updatedAt, createdAt',
      stats: 'id',
      thoughts: 'id, createdAt'
    });
  }
  if (version >= 4) {
    old.version(4).stores({
      documents: 'id, updatedAt, createdAt, textHash',
      stats: 'id',
      thoughts: 'id, createdAt',
      texts: 'id'
    });
  }
  await old.open();
  if (version === 4) {
    for (const { text, ...meta } of docs) {
      await old.table('documents').put({
        ...meta, textHash: textHash(text), textLength: text.length, wordCount: countWords(text)
      });
      await old.table('texts').put({ id: meta.id, text });
    }
  } else {
    await old.table('documents').bulkPut(docs);
  }
  if (version >= 2) await old.table('stats').put({ id: 'main', totalCardsRead: 7 });
  if (version >= 3) {
    await old.table('thoughts').put({ id: 't1', text: 'Подумати', createdAt: 1 });
  }
  old.close();
  await db.open();
}

beforeEach(async () => {
  db.close();
  await Dexie.delete(NAME);
});

// 0.30: every version a release shipped (1: ≤0.8, 2: stats, 3: thoughts).
describe.each([1, 2, 3, 4] as const)('upgrade from version %i to 5 (highlights)', (version) => {
  const book = legacyDoc('a', 'Перший абзац тихої книжки.\nДругий абзац.', {
    author: 'Автор',
    chapters: [
      { title: 'Один', offset: 0, level: 0 },
      { title: 'Два', offset: 27, level: 0 }
    ]
  });
  const note = legacyDoc('b', 'Short note.');

  it('moves every text into the texts table and keeps each document whole', async () => {
    await seedOldVersion(version, [book, note]);

    expect(db.verno).toBe(5);
    expect(await loadDocument('a')).toEqual(book);
    expect(await loadDocument('b')).toEqual(note);
    expect(await db.texts.count()).toBe(2);
  });

  it('leaves light rows in documents, with hash, length and word count', async () => {
    await seedOldVersion(version, [book]);

    const row = await db.documents.get('a');
    expect(row).toBeDefined();
    expect(row).not.toHaveProperty('text');
    expect(row!.textHash).toBe(textHash(book.text));
    expect(row!.textLength).toBe(book.text.length);
    expect(row!.wordCount).toBe(6);
    expect(row!.charOffset).toBe(3);
    expect(row!.bookmarkOffsets).toEqual([5]);
  });

  it('finds a migrated text as a duplicate', async () => {
    await seedOldVersion(version, [book, note]);
    expect((await findDocumentByText(note.text))?.id).toBe('b');
  });
});

it('keeps thoughts and stats through the upgrade from version 3', async () => {
  await seedOldVersion(3, [legacyDoc('a', 'Text.')]);
  expect(await db.thoughts.get('t1')).toMatchObject({ text: 'Подумати' });
  expect(await db.stats.get('main')).toMatchObject({ totalCardsRead: 7 });
});

it('keeps stats through the upgrade from version 2', async () => {
  await seedOldVersion(2, [legacyDoc('a', 'Text.')]);
  expect(await db.stats.get('main')).toMatchObject({ totalCardsRead: 7 });
  expect(await db.thoughts.count()).toBe(0);
});

it.each([1, 2, 3, 4] as const)('upgrades an empty library from version %i', async (version) => {
  await seedOldVersion(version, []);
  expect(db.verno).toBe(5);
  expect(await db.documents.count()).toBe(0);
});

it('keeps version 4 thoughts, stats, and progress without rewriting text', async () => {
  const doc = legacyDoc('a', 'Книга. Тихе читання.');
  await seedOldVersion(4, [doc]);
  expect(await loadDocument('a')).toEqual(doc);
  expect(await db.thoughts.get('t1')).toMatchObject({ text: 'Подумати' });
  expect(await db.stats.get('main')).toMatchObject({ totalCardsRead: 7 });
  expect(await db.texts.get('a')).toEqual({ id: 'a', text: doc.text });
});
