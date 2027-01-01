# Cutup: folders, parts and dragging for the library

State: landed on main at 6332c99, 2027-01-01.

Agreed 2027-01-01. Facts hold on `51feb26`. It takes up what `clip-library.md` left out.

## Acceptance criteria

1. A clip is put in a folder by being dragged onto its name, or by the keyboard under Edit. A folder can be opened, called something else, and removed, which removes no clip.
2. What is put in the library while a folder is open goes in that.
3. Part of a video or a sound is kept as it is played, by pressing where it begins and ends. It is a clip of its own, with a name of its own, and only it is played and put on the timeline.
4. What an item on the timeline shows of its file is kept by one press in its details.
5. However many parts of a file there are, the file is kept once, and for as long as one of them is there.
6. Any clip is dragged by its picture to where it is to be on the timeline, and snaps there as all else does. It is one step back. Escape, or letting go elsewhere, leaves nothing behind.
7. Libraries and projects that were kept before open as they did.

## How

- A folder is only a name that clips have. One with nothing in it is there until the page is loaded again.
- A part is `from` and `to` in its file. More of the file can still be had by trimming, as it is all there.
- A row of the library is known by its clip and no longer by its file, as two parts can have the same.

## Parts

- [x] 1. Folders and parts in `core/library.ts`, and a part put on a layer by `add` (`test/library.test.ts`, `test/edits.test.ts`, the fuzzer)
- [x] 2. Folders on the page (`smoke/library.spec.ts`)
- [x] 3. Parts, from the library and from the timeline (the same)
- [x] 4. Dragging, onto the timeline and onto folders (the same), and landed

## Left out

Folders in folders. Dragging by a finger, as no file can be dragged so. Folders for the files of one video.
