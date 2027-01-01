#!/bin/sh
# Builds espeak.mjs and espeak.wasm again, from the versions named here and shim.c. It wants git, cmake, a C compiler, and python
# for emscripten.
#   sh src/voices/espeak/build.sh [a folder to work in, some 2 GB, which is kept so that a second time is quick]
set -eu
ESPEAK=1.52.0 ESPEAK_AT=4870adfa25b1a32b4361592f1be8a40337c58d6c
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
get espeak-ng $ESPEAK https://github.com/espeak-ng/espeak-ng $ESPEAK_AT
get emsdk $EMSDK https://github.com/emscripten-core/emsdk $EMSDK_AT
[ -x emsdk/upstream/emscripten/emcc ] || { emsdk/emsdk install $EMSDK && emsdk/emsdk activate $EMSDK; }

# What it knows of English is made by itself, as it runs here.
without="-DUSE_MBROLA=OFF -DUSE_LIBSONIC=OFF -DUSE_LIBPCAUDIO=OFF -DUSE_ASYNC=OFF -DUSE_KLATT=OFF -DUSE_SPEECHPLAYER=OFF"
cmake -S espeak-ng -B native $without -DBUILD_SHARED_LIBS=OFF > native.log
cmake --build native -j 4 --target espeak-ng-bin >> native.log
cmake --build native -j 4 --target data >> native.log 2>&1

PATH=$work/emsdk/upstream/emscripten:$PATH EM_CONFIG=$work/emsdk/.emscripten
export PATH EM_CONFIG
rm -rf made && mkdir -p made/data/lang/gmw
for file in en_dict phontab phonindex intonations lang/gmw/en; do
  cp native/espeak-ng-data/$file made/data/$file
done
# Of the half a megabyte by which it makes sound, only the head is looked at. The rest is nought, which squeezes to nothing.
python3 - native/espeak-ng-data/phondata made/data/phondata << 'END'
import sys
whole = open(sys.argv[1], 'rb').read()
open(sys.argv[2], 'wb').write(whole[:8] + bytes(len(whole) - 8))
END
lib=espeak-ng/src/libespeak-ng ucd=espeak-ng/src/ucd-tools/src
files=
for one in common mnemonics error ieee80 dictionary encoding intonation langopts numbers phoneme phonemelist readclause \
  setlengths soundicon spect ssml synthdata synthesize tr_languages translate translateword voices wavegen speech espeak_api; do
  files="$files $lib/$one.c"
done
for one in case categories ctype proplist scripts tostring; do files="$files $ucd/$one.c"; done
emcc -Oz -flto -w -fwrapv -DLIBESPEAK_NG_EXPORT=1 -DPATH_ESPEAK_DATA='"/espeak-ng-data"' -Inative/src/libespeak-ng/include \
  -Iespeak-ng/src/include -I$ucd/include $files "$here/shim.c" \
  -o made/espeak.mjs --no-entry --embed-file made/data@/espeak-ng-data \
  -sEXPORTED_FUNCTIONS=_words_open,_words_say,_words_left,_malloc,_free -sEXPORTED_RUNTIME_METHODS=HEAPU8 \
  -sMODULARIZE -sEXPORT_ES6 -sENVIRONMENT=worker -sINCOMING_MODULE_JS_API=wasmBinary -sALLOW_MEMORY_GROWTH
# The bytes are always handed over, and Vite would otherwise put a second copy of the file in the page.
sed 's|new URL("espeak.wasm",import.meta.url).href|""|' made/espeak.mjs > "$here/espeak.mjs"
if grep -q 'new URL("espeak' "$here/espeak.mjs"; then echo "espeak.mjs still asks for its file" >&2 && exit 1; fi
cp made/espeak.wasm "$here/" && chmod 644 "$here/espeak.wasm"
cp espeak-ng/COPYING "$here/LICENSE"
cd "$here"
sha256sum LICENSE build.sh espeak.mjs espeak.wasm shim.c > SHA256SUMS
