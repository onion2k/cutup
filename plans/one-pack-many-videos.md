# Cutup: one pack on a whole set of videos

State: landed on main at a28be3b, 2026-12-31.

Asked for 2026-12-31, as the second half of part 17 of `social-videos.md`. Facts hold on `7722637`. The choices in it were made by whoever built it, and are for the owner to judge.

## What it is for

A pack is made, or changed, and all the videos that are to look alike have it on in one go, with how their shots become each other as the pack says it. Each can be put back as it was.

## Acceptance criteria

1. From the list of packs, one is put on any number of the videos in this browser at once, the one that is open among them. Those that go by an older copy of it are chosen beforehand, and no other.
2. Before anything is changed, each video in the list says what would be: that it gets the pack, or what the pack is now, how many of its transitions, how many of its cuts, and how much shorter or longer it gets.
3. Every transition between pictures that the pack does not offer becomes its first. One that it offers stays which it is, set as the pack sets it. This can be left out, and then only the look is changed.
4. A pack can say how long a shot takes to become the next, and how long a card and what is beside it do. 0 is a cut. A video that gets the pack goes by it, and so does whatever is put on a timeline from then on. A pack that says nothing of it changes no lengths, and everything is as it was before there was any of this.
5. No words are lost by it: two shots that are heard are never made to run into each other more than they did, nor a shot that is heard and a card by more than 12 frames. Two pieces of one clip stay a cut. A gap stays a gap.
6. What lies over a picture, a voice, and a sound that was taken off its picture go along with it, and music ends with the picture as before. A video that was lined up by its script is so still.
7. Each can be put back as it was, also after the page was loaded again, up to the next change that is made to it. The one that is open goes back by Undo as well.
8. A video that is open in another tab, is of a newer version, or cannot be read is left alone, and named.
9. All that was kept before opens as it did.

## Design

- **`Pack.joins`:** `{ shots?, cards? }`, in frames, 0 to `LONGEST_TRANSITION`. Persisted, with nothing said as its default. `setJoins` in `packing.ts`, two rows beside the transitions in `packmaker.ts`, and a line in `brief.ts`.
- **`alike.ts` (new, core):** `alike(project, packed, ready, { joins })` is `wear`, and then the transitions and their lengths on the pictures. It says what it changed, so that what is shown beforehand is the very sum that is done.
- **`jointFor` and `roomFor` in `shots.ts`** have how long one may take to become the next, for the lining up and for this alike.
- **`Kept.before`:** the project as it was before a pack was put on it from the list, with where its files are, those that went among them. It goes with the first change that is made to the project itself. `keysOf` counts its files.
- **`across.ts` (new, page, fetched when wanted):** the window. It writes to the store for those that are not open, each held as a tab holds one, and goes through the `edit` of the editor for the one that is.

**Out of scope:** effects, put on or taken off; title cards and credits put in where there are none; what a card already says; the picture in the list of a video that is not open, which is made anew as that is opened; saving many videos at once.

_Edge cases:_ no videos, or only the one that is open; one with nothing in it; one that has the pack as it is; pressed twice; a file of the pack that is not here; no room, half way through; a video at the longest there can be; a shot shorter than the transition; three in a row that all become each other; no script, or one that is not lined up; as it plays, or is being saved; put back, then put on again; the pack deleted meanwhile.

## Parts, in order

- [x] **1. What a pack says of it.** _Check: `test/packing.test.ts`, `test/packfuzz.test.ts`, and a pack of each shape there was in `test/packs/`._
- [x] **2. The sum.** _Check: `test/alike.test.ts`, by frames worked out by hand, and the fuzzer._
- [x] **3. The way back.** _Check: `test/kept.test.ts`, and that no file goes that it names._
- [x] **4. The window.** _Check: `smoke/across.spec.ts`, by mouse and by keyboard, at 1280, 375 and 320 wide._
- [x] **5. The pass.** _Check: the full check, but for the speed, which wants a graphics card._
