#!/bin/sh
# Builds whisper.mjs and whisper.wasm again, from the versions named here and shim.cpp. It wants git, and python for emscripten.
#   sh src/ears/whisper/build.sh [a folder to work in, some 2 GB, which is kept so that a second time is quick]
set -eu
WHISPER=v1.9.6 WHISPER_AT=96ec4d9823e9d0211944172da35f9f29134af990
EMSDK=7.0.5 EMSDK_AT=5ae2b4675db7bf3f066f9b2c74f6e45837e2c0dd

here=$(cd "$(dirname "$0")" && pwd)
work=${1:-$(mktemp -d)}
mkdir -p "$work"
cd "$work"
# A tag can be moved, and what it was then cannot.
get() {
  [ -d "$1" ] || git clone -q --depth 1 -c advice.detachedHead=false -b "$2" "$3" "$1"
  [ "$(git -C "$1" rev-parse HEAD)" = "$4" ] || { echo "$1 is not at $4" >&2; exit 1; }
}
get whisper.cpp $WHISPER https://github.com/ggml-org/whisper.cpp $WHISPER_AT
get emsdk $EMSDK https://github.com/emscripten-core/emsdk $EMSDK_AT
[ -x emsdk/upstream/emscripten/emcc ] || { emsdk/emsdk install $EMSDK && emsdk/emsdk activate $EMSDK; }
PATH=$work/emsdk/upstream/emscripten:$PATH EM_CONFIG=$work/emsdk/.emscripten
export PATH EM_CONFIG

# Three changes of ours, by which it takes half as long and two thirds of the memory. Each says what it is.
git -C whisper.cpp checkout -q . && git -C whisper.cpp apply "$here/quicker.patch"

# Not by its own CMake files, which ask for threads, and those for a page that is cut off from all others.
ggml=whisper.cpp/ggml/src cpu=whisper.cpp/ggml/src/ggml-cpu
flags="-O3 -msimd128 -flto -w -DNDEBUG -DGGML_USE_CPU -Iwhisper.cpp/include -Iwhisper.cpp/src -Iwhisper.cpp/ggml/include -I$ggml -I$cpu"
flags="$flags -Imade -DWHISPER_VERSION=\"$WHISPER\""
rm -rf made && mkdir made
cp "$here/shim.cpp" made/
sed "s/@[A-Z_]*@/$WHISPER/" $ggml/ggml-version.h.in > made/ggml-version.h
compile() { emcc $flags "$1" -c "$2" -o "made/$(echo "$2" | tr / _).o" || touch made/failed; }
for file in $ggml/ggml.c $ggml/ggml-alloc.c $ggml/ggml-quants.c $cpu/ggml-cpu.c $cpu/quants.c $cpu/arch/wasm/quants.c; do
  compile -std=gnu11 "$file" &
done
wait
for file in $ggml/ggml.cpp $ggml/ggml-backend.cpp $ggml/ggml-backend-meta.cpp $ggml/ggml-backend-reg.cpp \
  $ggml/ggml-backend-dl.cpp $ggml/ggml-threading.cpp $ggml/gguf.cpp $cpu/ggml-cpu.cpp $cpu/repack.cpp $cpu/hbm.cpp \
  $cpu/traits.cpp $cpu/binary-ops.cpp $cpu/unary-ops.cpp $cpu/vec.cpp $cpu/ops.cpp $cpu/amx/amx.cpp $cpu/amx/mmq.cpp \
  $cpu/tiled/tiled.cpp $cpu/tiled/tiled-kernel.cpp \
  whisper.cpp/src/whisper.cpp whisper.cpp/src/aneforge/whisper-aneforge.cpp made/shim.cpp; do
  compile -std=gnu++17 "$file" &
done
wait
[ ! -e made/failed ]
em++ -O3 -msimd128 -flto made/*.o -o made/whisper.mjs --no-entry \
  -sEXPORTED_FUNCTIONS=_ears_open,_ears_hear,_ears_tokens,_malloc,_free -sEXPORTED_RUNTIME_METHODS=HEAPU8 \
  -sMODULARIZE -sEXPORT_ES6 -sENVIRONMENT=worker -sFILESYSTEM=0 -sINCOMING_MODULE_JS_API=wasmBinary \
  -sALLOW_MEMORY_GROWTH -sINITIAL_MEMORY=64MB -sSTACK_SIZE=5MB -sMEMORY_GROWTH_GEOMETRIC_STEP=0
# The bytes are always handed over, and Vite would otherwise put a second copy of the file in the page.
sed 's|new URL("whisper.wasm",import.meta.url).href|""|' made/whisper.mjs > "$here/whisper.mjs"
if grep -q 'new URL("whisper' "$here/whisper.mjs"; then echo "whisper.mjs still asks for its file" >&2 && exit 1; fi
cp made/whisper.wasm "$here/" && chmod 644 "$here/whisper.wasm"
cp whisper.cpp/LICENSE "$here/LICENSE"
cd "$here"
sha256sum LICENSE build.sh quicker.patch shim.cpp whisper.mjs whisper.wasm > SHA256SUMS
