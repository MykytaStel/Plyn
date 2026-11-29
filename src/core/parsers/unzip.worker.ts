/// <reference lib="webworker" />
import { unzipSync, type Unzipped } from 'fflate';

export type UnzipResponse = { files: Unzipped } | { error: true };

// Unzips a book off the main thread (0.29). fflate's own async unzip starts its
// workers from blob: URLs, which the CSP (worker-src 'self') blocks; this
// worker is a file of the app, so it is allowed.
self.onmessage = (event: MessageEvent<Uint8Array>) => {
  let response: UnzipResponse;
  try {
    response = { files: unzipSync(event.data) };
  } catch {
    response = { error: true };
  }
  const transfer = 'files' in response ? Object.values(response.files).map((f) => f.buffer) : [];
  self.postMessage(response, transfer);
};
