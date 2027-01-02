# A recording for each format, and the part to show

State: landed on main at 5038887, 2027-01-02.

Facts hold on `376913f`. What is recorded for a tall video is seldom right in a square one. Chosen on 2 January: a shot can hold a recording for each format, and where there is only one, a box is dragged over the part of it to show.

## Acceptance criteria

1. An image or a video on the timeline can hold up to three other files of its kind. Each format shows the one whose form is nearest to it, or to the part of the frame that the item lies in. Nobody has to say which is for which.
2. Script, voice, captions, timing and sound are those of the first. A cut, a trim, a move and a change of speed hold for all of them, with nothing done to the others.
3. Another that was begun sooner or later is put in step by one number. One that ends before its shot holds its last frame, and that is said before the video is saved.
4. Zooms and marks belong to the recording that they are drawn on, as the same button is elsewhere in another.
5. In any one format a box can be dragged over the part of the clip to show. It has the form of the frame, so what is in it is what is seen, and no other format changes.
6. Each is one step back, is done by mouse, finger and keyboard, and can be asked for by an assistant. What was saved before reads as it did.

## How

- `recordings` of an item, each `{ media, by?, zooms?, marks? }`. `by` is how much further into its file it is than the first is into its own, so no edit has to know of it. `seenIn` in `core/recordings.ts` has an item as it is in a format, with the file, zooms and marks it has there, and whatever shows or changes those asks it.
- All pieces of one clip in one shot hold the same ones.
- `core/cropping.ts` works a box out as a place in one format alone, by the sum that zooms go by. Nothing new is saved for it.

## Parts

- [x] The core: recordings, cropping, reading, rules, the fuzzer, an assistant's edits
- [x] The page: rows in the details, the box, the checks
- [x] The pass

## Out of scope

Recordings with a speed of their own; hearing another than the first; one that is of another kind than the first.
