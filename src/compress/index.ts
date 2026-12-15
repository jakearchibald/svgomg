import CallableWorker from '../utils/CallableWorker';
import workerURL from './brotli.worker?worker&url';

export type Compression = 'none' | 'gzip' | 'brotli';

const brotliWorker = new CallableWorker(workerURL, {
  type: 'module',
  name: 'brotli',
});

async function streamSize(
  text: string,
  format: CompressionFormat,
  signal?: AbortSignal,
): Promise<number> {
  const stream = new Blob([text])
    .stream()
    .pipeThrough(new CompressionStream(format));

  let size = 0;
  for await (const chunk of stream) {
    signal?.throwIfAborted();
    size += chunk.byteLength;
  }
  return size;
}

let nativeBrotli: boolean | undefined;

/**
 * Whether CompressionStream supports brotli. Chrome doesn't, as of December
 * 2026; Firefox 147+ and Safari 18.4+ do.
 */
export function hasNativeBrotli(): boolean {
  if (nativeBrotli === undefined) {
    try {
      new CompressionStream('brotli' as CompressionFormat);
      nativeBrotli = true;
    } catch {
      nativeBrotli = false;
    }
  }
  return nativeBrotli;
}

/**
 * Size in bytes of `text` with the given compression.
 *
 * Measured in December 2026 (see plan.md):
 * - Chrome's gzip CompressionStream matches zlib level 6 exactly. Firefox's
 *   is within 2% of it.
 * - Firefox's brotli CompressionStream matches quality 11 exactly, which is
 *   also what the wasm fallback uses. Safari's hasn't been measured.
 */
export function compressedSize(
  text: string,
  compression: Compression,
  { signal }: { signal?: AbortSignal } = {},
): Promise<number> {
  if (compression === 'none') {
    return Promise.resolve(new TextEncoder().encode(text).byteLength);
  }
  if (compression === 'gzip') return streamSize(text, 'gzip', signal);
  if (hasNativeBrotli()) {
    return streamSize(text, 'brotli' as CompressionFormat, signal);
  }
  // The worker (and its 600kB of wasm) is only loaded on first use.
  return brotliWorker.call<number>('brotliSize', text, { signal });
}
