import { unzipSync, type Unzipped } from 'fflate';
import type { UnzipResponse } from './unzip.worker';

/** Small archives unzip at once; a worker only pays off for a real book. */
export const WORKER_UNZIP_THRESHOLD = 256 * 1024;

function unzipInWorker(bytes: Uint8Array): Promise<Unzipped | null> {
  return new Promise((resolve) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('./unzip.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      resolve(null);
      return;
    }
    const done = (result: Unzipped | null) => {
      worker.terminate();
      resolve(result);
    };
    worker.onmessage = (event: MessageEvent<UnzipResponse>) =>
      done('files' in event.data ? event.data.files : null);
    // Blocked or failed to load: the caller unzips on the main thread.
    worker.onerror = () => done(null);
    worker.postMessage(bytes);
  });
}

/**
 * Unzips off the main thread in the app's own worker (`unzip.worker.ts`), so a
 * big book does not freeze the screen. Falls back to the synchronous version
 * for small files, in tests, and if the worker cannot start. A broken archive
 * throws the same error either way (the synchronous retry raises it).
 */
export async function unzipBytes(bytes: Uint8Array): Promise<Unzipped> {
  if (typeof Worker === 'undefined' || bytes.byteLength < WORKER_UNZIP_THRESHOLD) {
    return unzipSync(bytes);
  }
  return (await unzipInWorker(bytes)) ?? unzipSync(bytes);
}

/** A zip archive starts with "PK\x03\x04". */
export function isZip(bytes: Uint8Array): boolean {
  return bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}
