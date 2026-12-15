# Builds an encoder-only brotli wasm that reports compressed sizes, for
# browsers whose CompressionStream doesn't support 'brotli' (Chrome, as of
# December 2026).
#
# It's Google's C encoder, without the decoder, compiled with -Oz. No
# Emscripten JS glue is generated: src/compress/brotliWasm.ts instantiates it
# directly. The output is committed, so `pnpm build` doesn't need emcc.
#
#   make         fetch and build
#   make clean   remove the fetched source

BROTLI_VERSION = v1.2.1
BROTLI_URL = https://github.com/google/brotli/archive/refs/tags/$(BROTLI_VERSION).tar.gz

SRC_DIR := src/brotli
STAMP := src/.fetched-$(BROTLI_VERSION)
OUT := ../../src/compress/brotli-size.wasm

all: $(OUT)

$(STAMP):
	rm -rf src
	mkdir -p $(SRC_DIR)
	curl -sfL $(BROTLI_URL) | tar xz --strip-components=1 -C $(SRC_DIR)
	touch $@

$(OUT): $(STAMP) size.c Makefile
	emcc -Oz -flto -I$(SRC_DIR)/c/include size.c \
		$(SRC_DIR)/c/common/*.c $(SRC_DIR)/c/enc/*.c \
		-o $@ --no-entry -sSTANDALONE_WASM \
		-sEXPORTED_FUNCTIONS=_compressed_size,_malloc,_free \
		-sALLOW_MEMORY_GROWTH -sINITIAL_MEMORY=16MB \
		-sFILESYSTEM=0 -sASSERTIONS=0

clean:
	rm -rf src

.PHONY: all clean
