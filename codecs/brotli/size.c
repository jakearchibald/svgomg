#include <stdlib.h>
#include <brotli/encode.h>
#include <emscripten.h>

// Returns the brotli-compressed size of input, or 0 on failure.
EMSCRIPTEN_KEEPALIVE
size_t compressed_size(const uint8_t* input, size_t len, int quality) {
  size_t out_len = BrotliEncoderMaxCompressedSize(len);
  uint8_t* out = malloc(out_len);
  if (!out) return 0;
  int ok = BrotliEncoderCompress(quality, BROTLI_DEFAULT_WINDOW, BROTLI_MODE_TEXT, len, input, &out_len, out);
  free(out);
  return ok ? out_len : 0;
}
