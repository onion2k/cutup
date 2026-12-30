# Cutup: a library of clips

State: landed on main at 1badbfe, 2026-12-30.

Agreed 2026-12-30. Facts hold on `d3a8f92`. It is the first half of part 17 of `social-videos.md`. The other half, one pack put on a whole set of videos, gets a plan of its own.

## What it is for

A clip, picture or sound that is used in more than one video is kept once, found by a word or two, and put in any project. It is searched together with the clips of all the packs there are, whichever of them is on.

## Acceptance criteria

1. A file of a project is kept in the library by one press. Another project finds it there, in the same browser, also once the first project is deleted.
2. Files are added to the library without being in any project.
3. One box searches names, words of one's own, the names of packs, the kind and the shape. Every word typed has to be found, in any order, whatever its case or accents.
4. The clips of every pack that is kept are found beside one's own, on or not. The same file in several of them is listed once, with all of their names.
5. What is found is played there, and put at the end of the timeline by one press, which is one step back. The same one twice is one file of the project.
6. With a pack on, the files, clips, transitions and effects on show are as before. Only the library has more.
7. A file is let go of only when no project, no pack and no clip of the library names it.
8. All that was kept before opens as it did.

## Design

- **What is kept:** `Clip`, `{ version, id, added, name, words, media }`, one by one in a database of its own, `cutup clips`, so that nothing of how projects and packs are kept had to change. Its file lies among theirs, and is not copied where a project or a pack has it already. Captions of a file go along with it. The words of a shot do not, as those are of a script.
- `library.ts` (new, core): `readClip`, as if anyone had written it. `gather`, one list of the clips and of those of the packs. `seek`, what of it the words find.
- `addMediaAs` in `edits.ts`: a file with an id that was given out before, as `open` in `main.ts` did by itself.
- `library.ts` (new, page, fetched when wanted): a view of the Files panel beside that of the video, so that the picture and the timeline stay in sight. A pack that is on brings its own clips by its own way, so that they stay known as its clips.
- 2,000 clips at most, and 60 of them listed at a time. Their pictures are made as they come in sight.

**Out of scope:** folders; part of a clip; dragging from the library on to the timeline; a file of the whole library, to take it to another browser; the files of all projects by themselves, as most of those are takes nobody wants again.

_Edge cases:_ an empty library; nothing found; a browser that keeps nothing; no room; a file that is gone; one that is there already, by another name; one that is still being copied; the same in two packs; a pack taken away, or put on, while the library is on show; a font; pressed twice; the project full, or its layer; undone, and added again; two tabs; one from a newer version, which is left alone.

## Parts, in order

- [x] **1. The list and the search.** _Check: `test/library.test.ts`, with anything at all in any place, and the search against one written another way._
- [x] **2. Keeping it.** _Check: criteria 1, 7 and 8, in `smoke/library.spec.ts`, and one of version 1 in `test/clips/`._
- [x] **3. The page.** _Check: criteria 2 to 6, each action by mouse and by keyboard, and at 1280, 375 and 320 wide._
- [x] **4. The pass.** _Check: the full check, but for the speed, which wants a graphics card._

## As built

- `packstore.ts` keeps both packs and clips, as the two differ in nothing but what they are called.
- An older version of this, opened in the same browser at the same address, knows nothing of the library, and lets go of files that only the library names.
- Two files are taken for one where they lie in one place, or where name, length, size and bytes are all the same. What is in them is not compared.
- Deleting a pack did not say so to the rest of the page, which the list needs. It does now.
- Twenty-one bugs were planted. Two changed nothing, as each made good for the other, so one of the two lines is gone.
- **Not run:** the speed, which wants a graphics card. Nor has it been tried with hundreds of large videos.
