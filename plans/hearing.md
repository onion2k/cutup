# Captions from speech with no script

State: landed on main at 5298762, 2026-12-31.

Agreed 2026-12-31. Facts hold on `7722637`. What is said in the clips is written down as captions, on the device, where nobody wrote a script.

- [x] **1. What hears words.** whisper.cpp 1.9.6 as WebAssembly in one thread, with OpenAI's Whisper base.en. _Check: words and times of real speech, and nothing out of noise._
- [x] **2. Words made captions,** in `core/fromspeech.ts`, and a button in the captions' panel with how far it is and a way to stop. _Check: times worked out by hand, the fuzzer, and a real clip by the real button._
- [x] **3. The full check, and main.**

## Why this one

Measured on one thread of a machine with four, on 1,888 words read aloud, 1,681 by harder voices, and 1,471 out of real meetings.

| | tiny.en | base.en |
| --- | --- | --- |
| to download | 32 MB | 60 MB |
| seconds for a minute of speech | 10 | 21 |
| words wrong: read aloud, harder voices, meetings | 7.4%, 13.1%, 25.2% | 5.1%, 8.9%, 24.1% |

- Words begin within 0.04 s of where they do in half of all cases, and within 0.17 s in 95 of 100. Whisper's own times were off by over a second, so they come from what it attends to, and are put to where the sound is by `words.ts`.
- The model is not kept with the code, as what goes into the history of a repository never comes out of it. The first build, or the first use in `npm run dev`, fetches it once and holds it to its checksum. The page still opens no connection: it comes as scripts.
- TinyASR knows 75 languages in 35 MB, and is under the GPL, which is not to be taken in.

## Not in it

Other languages; who speaks; the time of each word kept for words that light up; using what is heard to time captions begun from a script.
