# Cutup: sounds with transitions and titles

State: landed on main at b28582d, 2027-01-01.

Asked for 2027-01-01. Facts hold on `48d8b3d`. The owner listened to sounds made three ways, chose those of Stable Audio 3, and agreed that they stay out of this repository, which is public. Which sound goes with which transition was chosen by whoever built it, and is for the owner to judge.

## What it is for

A video sounds finished with nothing to lay out by hand: a transition is heard, and so is a title. The owner's own music and effects are at hand in every video.

## Acceptance criteria

1. With one switch, each transition and title has a sound, with its loudest moment on the cut, in the preview and in the saved file.
2. It goes along with every edit, and takes up none of the two sound layers.
3. Another sound can be chosen for all of a kind, or for one item, or none.
4. Music does not go down for it.
5. One file brings all of the owner's sounds into the library, and no sound comes with Cutup.
6. The next video begins as the last. One that was kept before opens as it did.
7. An assistant can do it.

## Design

- **`Project.cues`, `Item.cue` and `Media.cue`** are persisted, each with nothing as its default.
- **`cues.ts` (new, core)** works out what is heard, by `cuesHeard`, which `heardIn` asks.
- **`cueing.ts` (new, page):** the rows on the page of settings, and the fetching from the library.
- **`.cutupclips`:** clips of a library as one file, by `bundle.ts`.

**Out of scope:** writing such a file from the page, sounds for effects and for how words come on, and marks on the timeline.

_Edge cases:_ under _Sounds that come with transitions and titles_ in `AGENTS.md`.

## Parts, in order

- [x] **1. What is heard, and when.** _Check: `test/cues.test.ts`, both fuzzers._
- [x] **2. A file of clips.** _Check: `test/cues.test.ts`, `smoke/cues.spec.ts`._
- [x] **3. The page, looked at.** _Check: `smoke/cues.spec.ts`, and the owner's 46 sounds opened in the built page._
- [x] **4. All of it on main.** _Check: the full check, but for the speed, which needs the owner's Mac._
