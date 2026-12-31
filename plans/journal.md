# Cutup: a journal of what was posted

State: parked, parts 1 and 2 done, until there are ten posts to look at.

Parts 1 and 2 were agreed 2026-12-31. Facts hold on `7722637`. Part 3 waits for a word of its own.

## What it is for

A video that was posted is written down with where, when and what it is about, and with what became of it a week later. After some months that says which videos did well. Nothing is fetched from any site: all of it is typed or pasted.

## Acceptance criteria

1. A post is added by a name, a link, a place, a time and a topic. A link of LinkedIn, TikTok or X fills in the place and the time, and one of YouTube or Instagram the place. All of it can be changed.
2. A post that is a week old and has no numbers yet stands at the top, with a box each for views, reactions and comments.
3. Numbers are kept with the day they were read. Those from the fifth day to the tenth are the week's.
4. A video can be posted in several places, each with a time, a link and numbers of its own.
5. The journal is written to a file that its owner chose, after every change, where the browser can. Elsewhere a copy is downloaded, and how old the last one is is said.
6. A file is joined to what is there. Nothing in either is lost, whichever is older, and what was deleted stays so. A journal that is empty never writes over a file that is not.
7. A file that is damaged, or of a newer version, is never written over.
8. All of it goes out as a table for a spreadsheet.

## Design

- **What is kept:** `Entry`, a video, with its `Post`s, each with its `Look`s, the numbers on one day. Each has an id and when it was last changed. One that is deleted leaves its id behind, `gone`, for good.
- `journal.ts` (new, core): reading one as if anyone had written it, every change, `join` of two journals, what is due, what a link says, what a number is. `join` gives the same whatever the order and however often, which is what criterion 6 rests on: of each thing the later one is taken, and gone is gone.
- `journalstore.ts` (new, page): a database of its own, `cutup journal`. All that is written is joined to what lies there, in one go, so that two tabs do not undo each other. No file of a video is named in it, so nothing of how files are let go of changes.
- `journalcopy.ts` (new, page): the file. It is read and joined before it is written.
- `journal.ts` (new, page, fetched when wanted): a view of the window of projects.
- A new file is offered under a name with the day in it, since a browser empties a file that is saved over, before it can be read.

**Out of scope:** numbers fetched from a site; what a saved video could fill in, and being asked once one is saved (part 2); patterns (part 3); search; pictures.

_Edge cases:_ none yet; no numbers known, or only one of the three; a number with a comma, a point, or a K; a link that is no link, is short, or says a time that cannot be; a post that is still to come; one from years ago; read on the fourth day and the eleventh; two readings on one day; the clock set back; the same video changed in two tabs, or in one and in the file; deleted in one and changed in the other; a file that is gone, empty, damaged, newer, or somebody else's; leave to write it refused, or run out; a browser that keeps nothing; a name that a spreadsheet would run as a sum.

## As built

Part 1, 2026-12-31. Whether the file has all there is is known by a mark of everything in it, `markOf`, and not by the time of the last change: with a file from a clock that is ahead, what is changed here would seem to be in it already. Numbers typed for today and not added are added as the page of the video is left. Untried: a real window for choosing a file, a folder in a cloud, real links.

Part 2, 2026-12-31. The line that says a video was saved has a button that opens the form with the name, the time and the place of the last post filled in. It is a button and not a question, so that nothing is in the way of whoever does not want it. A video keeps the id of its project, so that one saved again leads to where it is in the journal. What it is about is not guessed.

## Parts, in order

- [x] **1. The journal and its file.** _Check: `test/journal.test.ts`, with two journals changed at random and joined in any order, one of version 1 in `test/journals/`, and `smoke/journal.spec.ts` by the real controls._
- [x] **2. Filling in from a saved video,** and being asked whether it was posted.
- [ ] **3. Patterns,** once there are ten posts to look at.
