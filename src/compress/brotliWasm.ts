import wasmURL from './brotli-size.wasm?url';

/** Brotli quality used for sizes. 11 is what static precompression uses. */
export const BROTLI_QUALITY = 11;

interface Exports {
  memory: WebAssembly.Memory;
  _initialize(): void;
  malloc(size: number): number;
  free(ptr: number): void;
  compressed_size(ptr: number, len: number, quality: number): number;
}

let exportsPromise: Promise<Exports> | undefined;

function getExports(): Promise<Exports> {
  exportsPromise ??= WebAssembly.instantiateStreaming(fetch(wasmURL), {
    // The only imports a standalone Emscripten build needs.
    env: { emscripten_notify_memory_growth() {} },
    wasi_snapshot_preview1: {
      proc_exit(code: number) {
        throw Error(`brotli wasm exited with ${code}`);
      },
    },
  }).then(({ instance }) => {
    const exports = instance.exports as unknown as Exports;
    exports._initialize();
    return exports;
  });
  return exportsPromise;
}

/** Brotli-compressed size of `bytes`, using Google's encoder (see codecs/brotli). */
export async function brotliSize(bytes: Uint8Array): Promise<number> {
  const wasm = await getExports();
  const ptr = wasm.malloc(bytes.length);
  if (!ptr) throw Error('Out of memory');

  try {
    new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
    const size = wasm.compressed_size(ptr, bytes.length, BROTLI_QUALITY);
    if (size === 0) throw Error('Brotli compression failed');
    return size;
  } finally {
    wasm.free(ptr);
  }
}
