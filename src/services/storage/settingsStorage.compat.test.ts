import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, loadUserSettings, parseSettings } from './settingsStorage';

/**
 * L5 compatibility (0.30, invariant 4): every shape of `plyn_settings_v1`
 * any Plyn version ever wrote loads in this one, keeping the reader's choices
 * and filling new fields with defaults. The shapes come from git history
 * (spec/settings/). A new field means a new fixture, never an edited one.
 */

interface Fixture {
  stored: Record<string, unknown>;
}

const fixtures = import.meta.glob<Fixture>('../../../spec/settings/*.json', {
  eager: true,
  import: 'default'
});
const entries = Object.entries(fixtures)
  .map(([path, data]) => [path.split('/').pop()!, data] as const)
  .sort(([a], [b]) => a.localeCompare(b));

let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k)
    }
  };
});
afterEach(() => {
  delete (globalThis as unknown as { window?: unknown }).window;
});

describe('plyn_settings_v1 from every past version (spec/settings)', () => {
  it.each(entries)('%s loads with the reader’s choices and today’s defaults', (_name, { stored }) => {
    store.set('plyn_settings_v1', JSON.stringify(stored));
    const loaded = loadUserSettings();

    expect(loaded).toEqual({ ...DEFAULT_SETTINGS, ...stored });
    // Every value is still one today's rules accept (a backup of it restores as is).
    expect(parseSettings(loaded)).toEqual(loaded);
  });

  it('the newest fixture has every field of today’s settings', () => {
    // Fails when a field is added without a fixture for the new shape.
    const [, newest] = entries.at(-1)!;
    expect(Object.keys(newest.stored).sort()).toEqual(Object.keys(DEFAULT_SETTINGS).sort());
  });

  it('fixtures only ever add fields', () => {
    for (let i = 1; i < entries.length; i += 1) {
      const before = Object.keys(entries[i - 1][1].stored);
      const after = new Set(Object.keys(entries[i][1].stored));
      for (const key of before) expect(after.has(key), `${entries[i][0]} keeps ${key}`).toBe(true);
    }
  });
});
