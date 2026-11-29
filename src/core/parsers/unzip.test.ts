import { strToU8, unzipSync, zipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WORKER_UNZIP_THRESHOLD, isZip, unzipBytes } from './unzip';

/** A stored (uncompressed) archive bigger than the worker threshold. */
function bigZip(): Uint8Array {
  const big = new Uint8Array(WORKER_UNZIP_THRESHOLD + 10).fill(65);
  return zipSync({ 'a.txt': strToU8('hello'), 'big.bin': big }, { level: 0 });
}

type Mode = 'answers' | 'throws' | 'fails';

/** A stand-in for the browser's Worker that runs unzip.worker.ts's job inline. */
function fakeWorker(mode: Mode) {
  const created: string[] = [];
  class FakeWorker {
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onerror: (() => void) | null = null;
    terminated = false;
    constructor(url: URL) {
      if (mode === 'throws') throw new Error('blocked');
      created.push(url.pathname);
    }
    postMessage(bytes: Uint8Array) {
      queueMicrotask(() => {
        if (mode === 'fails') this.onerror?.();
        else this.onmessage?.({ data: { files: unzipSync(bytes) } });
      });
    }
    terminate() {
      this.terminated = true;
    }
  }
  vi.stubGlobal('Worker', FakeWorker);
  return created;
}

afterEach(() => vi.unstubAllGlobals());

describe('unzipBytes (0.29: the app’s own worker, allowed by the CSP)', () => {
  it('unzips a small archive at once, without a worker', async () => {
    const created = fakeWorker('answers');
    const files = await unzipBytes(zipSync({ 'a.txt': strToU8('hello') }));
    expect(new TextDecoder().decode(files['a.txt'])).toBe('hello');
    expect(created).toEqual([]);
  });

  it('unzips a big archive in unzip.worker.ts', async () => {
    const created = fakeWorker('answers');
    const files = await unzipBytes(bigZip());
    expect(Object.keys(files).sort()).toEqual(['a.txt', 'big.bin']);
    expect(created).toHaveLength(1);
    expect(created[0]).toMatch(/unzip\.worker\.ts$/);
  });

  it('falls back to the main thread when the worker cannot start', async () => {
    fakeWorker('throws');
    const files = await unzipBytes(bigZip());
    expect(new TextDecoder().decode(files['a.txt'])).toBe('hello');
  });

  it('falls back to the main thread when the worker fails', async () => {
    fakeWorker('fails');
    const files = await unzipBytes(bigZip());
    expect(files['big.bin'].byteLength).toBe(WORKER_UNZIP_THRESHOLD + 10);
  });

  it('works where there are no workers (tests, old engines)', async () => {
    vi.stubGlobal('Worker', undefined);
    const files = await unzipBytes(bigZip());
    expect(Object.keys(files)).toContain('big.bin');
  });

  it('a broken archive still throws', async () => {
    fakeWorker('answers');
    await expect(unzipBytes(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]))).rejects.toThrow();
  });
});

describe('isZip', () => {
  it('knows a zip by its first four bytes', () => {
    expect(isZip(zipSync({ a: strToU8('x') }))).toBe(true);
    expect(isZip(strToU8('<?xml'))).toBe(false);
  });
});
