# Captions that follow the voice

State: landed on main at 44ec1f5, 2026-12-31.

Agreed 2026-12-31, in all four ways. Facts hold on `2c54599`. A caption can go by the words as they are said: they arrive one by one, or the one that is said is in another colour, or in a box, or is all there is to see. None of it is there until it is chosen, in a project or in its pack.

## What it stands on

- The voice that reads aloud decides how long each sound is before it makes any. Its library does not say, but the list is in the model's memory once it has run: one count of 25 ms steps for each sound. In 18 of 18 sentences it agreed with a second list there, of which sound each step belongs to.
- Against another model that listened to 108 of its words, the times were 30 ms off in the middle of them, and 11 ms once what both were late by was taken out. Sharing the time out by letters was 92 ms off, and 325 ms at the 90th percentile.
- The voice says the same each time, so one that was read before any of this can have its times made afterwards.

## Design

- `words` of a file: what is said and from where to where, in hundredths of a frame, as captions are. `follows` of a project, or of its pack. Both are left out where nothing is said, so what was saved before reads as it did.
- `core/following.ts` matches the words of a caption to those that were heard. One that was typed since shares the time that is left with those beside it, by letters. So every caption can follow, one with no times by a guess.
- It takes the place of the text animation of captions. The two ways in which words come use the way that is chosen there, or else rise and pop.
- Captions begun from a script begin just as their first word does, where that is known.
- Captions written down from speech keep when each word was said, so they follow in the same way.

## Out of scope

Words of a card. Colours for it of its own, which are the pack's. How long a word takes to come.

## Parts

- [x] 1. The times, out of the voice and kept. Check: `test/heart.test.ts`, whose sound is as it was bit for bit.
- [x] 2. Which word is said, reading, the fuzzer. Check: `test/following.test.ts`.
- [x] 3. Drawing, the panel, and packs. Check: `smoke/following.spec.ts`.
- [x] 4. The pass, and landing.

## As measured

On the graphics card of the Mac it is meant for, over a 1080p video, with a new word five times a second: 30 frames a second and no stall in the three ways that were measured. Work at the 95th percentile, of 16 ms: 1.4 ms as words arrive, 1.7 ms with a box, 2.4 ms one word at a time. The word in colour was not measured, and is drawn just as the box is but for the box.

## Where captions are, added later

Captions are centred, near the bottom, unless it is said otherwise: for all of a project, for one by itself, and by a pack for how
their lines lie. `src/core/sitting.ts` has it, `test/sitting.test.ts` and `smoke/sitting.spec.ts` hold it, and the fuzzer does it by `sit`.

All of them can also be at any height, by a slider beside the picture, for each shape by itself. The first line is at the same height in
every caption, whether it has one line or two, as whoever reads looks for it there.
