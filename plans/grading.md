# Cutup: the colours of a whole video

State: landed on main at 84c2c02, 2027-01-01.

Asked for 2026-12-31. Facts hold on `ea67b34`. The owner agreed to evening out clips and to one look for a video, and asked for colour grading as a shader. Which looks there are, and how the controls look, were chosen by whoever built it, and are for the owner to judge.

## What it is for

Clips from different days and cameras look like one video, and all videos of a series look alike, with nothing to know about grading. Whoever does know has the wheels and a curve.

## Acceptance criteria

1. An effect grades one clip: lighter or darker, warmth, tint, contrast, saturation, a wheel each for the shadows, midtones and highlights, and a curve. With nothing set it changes nothing.
2. One look goes over all pictures and clips, chosen by name, with one control for how strong it is. A clip added later has it too. Cards keep their colours.
3. A pack can have a look, and a video can have another, or none.
4. Clips are evened out by one button, with each other or to look like one of them. One of a screen among filmed ones is left alone, and that is said.
5. One clip can keep its own colours.
6. The preview, the file and the pictures in the list are the same. All of it can be undone, and an assistant can do it.
7. What was kept before opens as it did.

## Design

- **`Project.grade`, `Project.evened`, `Pack.grade`, `Item.ungraded`** and **`Media.tone`** are persisted, each with nothing as its default.
- **`grading.ts` (new, core)** works out what is done to each item, by `gradingOf`, which `at.ts` asks. Nothing of it is put on an item.
- **`Grade.glsl` (new, draw)** does all of it, by its settings.
- **`colouring.ts`, `wheels.ts`, `tones.ts` (new, page):** the rows on the page of settings, the wheel and the curve, and the measuring.

**Out of scope:** looks from a file (LUTs), scopes, a clip whose light changes partway.

_Edge cases:_ under _The colours of a whole video_ and _Evening out_ in `AGENTS.md`.

## Parts, in order

- [x] **1. The shader.** _Check: `smoke/grading.spec.ts`, by sums done apart from it._
- [x] **2. The look, in a project and a pack.** _Check: `test/grading.test.ts`, both fuzzers._
- [x] **3. Evening out.** _Check: `test/grading.test.ts`, and two made clips in `smoke/grading.spec.ts`._
- [x] **4. The page, looked at, and all of it on main.** _Check: the full check, but for the speed, which needs the owner's Mac._
