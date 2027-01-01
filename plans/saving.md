# Cutup: what can be chosen as a video is saved

State: landed on main at c2d6dfc, 2026-12-31.

Asked for 2026-12-31. Facts hold on `ea67b34`. The rest of what was asked for with it, evening out colours and looks for a whole video, is work of its own.

## Acceptance criteria

1. With nothing chosen a video is saved as it was before, but for how loud it is.
2. Its size is Best, Smaller, or under so many megabytes. A file that is to stay under a size does, or says that it would not. One too long for it cannot be begun, and the least it can be is said.
3. Every video is as loud as the others by the meter that sites use, with nothing cut off at its peaks. That can be turned off.
4. A cover is saved beside it, as large as the video: its title card, its first shot, or what is on show.
5. Captions go on the picture, in a file that sites take, or both, each for as long as it is seen.
6. What was chosen is there the next time. An assistant can ask for all but the loudness, and that changes nothing for the person.
7. It is quiet, and Save is in sight on a phone of 375 by 640.

## Parts

- [x] `loudness.ts` and `saving.ts` in `src/core/`, with tests by hand and by the tones of the standards.
- [x] The bits, the size and the loudness handed down to the encoders.
- [x] The rows in the window of Save, the switch on the page of settings, the tool of an assistant.

## Out of scope

Codecs and bit rates by number, 4K, HDR, 60 frames a second, a GIF.
