/*
 * What is asked of eSpeak NG: how a word is said in Britain, in the letters of the IPA with a `^` between two that are one
 * sound. It makes no sound of its own here. Part of Cutup, under the GNU General Public License, version 3, as eSpeak NG is.
 */
#include <emscripten.h>
#include <espeak-ng/speak_lib.h>

#define IPA 0x02
#define TIED 0x80

EMSCRIPTEN_KEEPALIVE int words_open(void) {
  if (espeak_Initialize(AUDIO_OUTPUT_RETRIEVAL, 0, "/", espeakINITIALIZE_DONT_EXIT) < 0) return 1;
  return espeak_SetVoiceByName("gmw/en") != EE_OK;
}

/* Of a text in UTF-8, as far as its first full stop, and where the rest of it is, or nought where that was all. */
static const void *left;
EMSCRIPTEN_KEEPALIVE const char *words_say(const char *text) {
  left = text;
  return espeak_TextToPhonemes(&left, espeakCHARS_UTF8, IPA | TIED | ('^' << 8));
}
EMSCRIPTEN_KEEPALIVE const void *words_left(void) { return left; }
