# Cutup: going on from a sound that was made

State: landed on main at 9b6658b, 2027-01-01.

Asked for 2027-01-01, as three things to do with a take on the page that sounds are made on: redo a part of it, make it longer, and make more like it. What each asks, and how far it goes at first, was chosen by whoever built it. Facts hold on `639fb7d`.

## Acceptance criteria

1. Of a take of music a stretch is chosen, on the picture of it or by its times, and that alone is made again. All outside it is the sound it was, to the same moments.
2. A take of music goes on from a moment in it up to a new length, of 180 s at most. All before that moment is the sound it was.
3. Of any take there are others that are like it, as near to it or as far from it as was asked, by the same words or others.
4. What comes of each is a take as any other, beside the one it came from, which stays. It says what it came from.
5. Where the part of the model that hears is not on this computer, none of the three is offered, and the page says what is missing.

## Design

- **`takes.ts`:** `base` of a wish, which says what is done with the sound that is sent along, and is read as all of a wish is.
- **`maker.ts`:** takes the sound after the wish, in one body of a kind that no other site can send without asking, and says whether the model can hear.
- **`maker.py`:** has the model go by the sound, and puts what was there before back outside the stretch, as what the model hands back is its own idea of it.
- **`redoing.ts` (new, page):** what is asked beneath a take. `pacing.ts` marks the stretch on its picture.

**Measured with the model,** on one piece of lo-fi of 29 s: what was to stay differs by 0.0007 of a level of 0.18, which is the MP3, and there is no click where it meets the rest. Going on from its very end left 5 s of silence, from 8 s before it none. Another of its kind at 0.4 has its notes and its loudness, at 0.6 much of its harmony, at 0.8 next to nothing. What goes on may stop without an ending.

**Out of scope:** going on from a sound of one's own or out of the library; several stretches at once; words for what is to be left out.

## Parts, in order

- [x] **1. What is asked, and the server.** _Check: `test/takes.test.ts`, `test/maker.test.ts`._
- [x] **2. The page, looked at.** _Check: `smoke/sounding.spec.ts`._
- [x] **3. Tried with the model itself.** _Check: by hand, on the owner's Mac._
- [x] **4. All of it on main.** _Check: the full check, but for the speed, which needs the owner's Mac._
