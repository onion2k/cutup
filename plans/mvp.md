# Cutup: a usable editor

State: building, part 5 of 9.

Agreed 2026-12-30. Facts hold on `0a3366e`. It takes over from `social-videos.md`, whose design, facts and edge cases still hold where this says nothing else. _Where the old parts went_ is at the end.

## What it is for

It is done when a video can be written, filmed or voiced, cut, captioned and saved in every size, in a pack of one's own, without a script or an assistant having to make any part of it. The last part is a real one, posted.

## Acceptance criteria

1. A pack is made from nothing on the page, exported, and opened in a fresh browser with the same cards, colours, fonts, transitions, effects and clips.
2. A pack is made from a description in words by copying a text out and an answer in. An answer that is wrong anywhere is read as anyone's file is: what cannot be read is left out and named.
3. Which pack a project goes by is seen wherever in the editor one is, and in the list of projects.
4. A script is written, kept, undone and exported with its project, and read in large type while filming.
5. Clips dropped on their shots stand in the order of the script, between the title card and the credits, by the pack's usual transition.
6. All the shapes are seen at once. What is moved in one of them alone is as it was in all others.
7. A caption is there from the frame its first word begins to the frame its last one ends, give or take one, after any trim, split, move or change of speed.
8. Speech is made on the device. Nothing is sent anywhere.
9. Everything saved before this reads as it did, and the gates in `AGENTS.md` hold.

## How it is built side by side

- **A branch and a worktree to a part, landed on main by itself** once its checks are green, with a merge commit. There are no pull requests.
- **Main is fetched and merged into the branch before the last run of the checks,** as `AGENTS.md`, `index.html`, `main.ts`, `inspector.ts` and `test/fuzz.test.ts` are touched by every part. Add lines there; do not rearrange them.
- **New logic goes in a file of its own** in `src/core/`, and what shows it in one of its own in `src/page/`, fetched when it is wanted where it can be.
- **A part ticks its own box here,** moves the state line to the first open one, and adds its lines under _As built_.
- **All of `VERSION` 1.** Each new key has a default in `reading.ts`, and is written only where it says something, so that `test/shapes/` and `test/kept/` stay as they are.

## Parts, in order

**Round 1,** all four at once
- [x] **1. Pack and card editor.** _Check: criteria 1 and 2; each action by mouse and by keyboard; the fuzzer changing packs; every card in every shape with the longest words, by `test/lines.test.ts`._
- [x] **2. Script.** _Check: criterion 4; each action by mouse and by keyboard; the fuzzer writing and moving shots._
- [x] **3. Editing tools.** _Check: each by its key and its button, one undo each, the fuzzer doing them, and the sound held to by numbers worked out by hand._
- [x] **4. Finding your way.** _Check: criterion 3; an address opened in a second tab, reloaded, and of a project that is gone._

**Round 2,** each once what it leans on is on main
- [ ] **5. Every size.** Leans on 3. _Check: criterion 6, in the preview and in the files._
- [x] **6. Captions.** Leans on 1 and 2. _Check: criterion 7, and that they are whole and clear of what phones cover in all shapes._
- [ ] **7. Voiceover.** Leans on 2. _Check: criterion 8, by a test that fails on any request; how long a minute takes; and ears, before it lands._
- [ ] **8. Script to timeline.** Leans on 1 and 2. _Check: criterion 5; one clip, none, a shot filmed twice or never; pressed twice; all of it one undo._

**Round 3**
- [ ] **9. The pass, and the stop.** The full check on a machine with a graphics card, the speed with captions on top. Then a real video is made and posted, and what was in the way is put right first.

## Design of round 1

**1. Pack and card editor**
- `CardStart` in `pack.ts` gets `look`, which may not be there: a `Card` as `cards.ts` has it, which is data already. `cardOf` takes the pack too, and gives its `look`, or else the built-in card of that name. A pack can have cards of names of its own, 20 at most. Everything that asks `CARDS` by `style` goes by that one function.
- `reading.ts` reads a `look` as if anyone had written it: boxes inside the frame of their shape, sizes from 12 to 400 with `least` no more than `most`, colours and fonts by the names there are, 12 marks and 12 lines at most. A card that cannot be read is the built-in one, and is named.
- `packing.ts` (new, core): every change to a `Packed`, from one to a new one, as `edits.ts` is of a project. `made` goes up once, as it is kept.
- `packmaker.ts` (new, page, fetched when opened): name, colours, fonts and words; which transitions and effects, in which order, the first being usual, and their settings; clips added, renamed and taken out; and the cards, each seen in all four shapes by `stage.see`. On a card a line, a mark or the picture is chosen, dragged and drawn larger, and its font, colour, size and words are set. It has a way back of its own. Projects change only by Update, as now.
- `brief.ts` (new, core): the text to copy, which says the shape of a pack, the names of the fonts and pictures at hand and what was asked for; and the reading of an answer, which finds the pack in whatever words are round it. No request is made by the page.
- Out of scope: captions' style, which part 6 adds, and how long each card is there.

**2. Script**
- `Project` gets `script`, a list of shots, none by default: `{ id, says, sees }`, 100 shots and 2,000 letters in each at most. `Item` gets `shot`, which may not be there and names one; a shot that is gone leaves the item as it is. Ids come from `made`, as all do.
- `script.ts` (new, core): add, change, move, take out, split one in two and join two; and how long it runs, by 150 words a minute, with a pause for each full stop. It is a guess, and is said to be one.
- `scripting.ts` (new, page): a tab beside Files. Enter in what is said begins the next shot; a shot is dragged, or moved by keys. A script pasted in whole becomes shots at its empty lines.
- Reading while filming: the whole window, large words, light on dark, going by itself at a speed that is set, held by the space bar, and turned about for a mirror.
- A project can be a script and nothing else yet, and is kept, listed and exported so.
- Out of scope: dropping clips on shots, which is part 8.

**3. Editing tools,** each landed as it is done, in this order
- **Speed:** a row in the details over `setSpeed`, which is there already.
- **Duplicate, copy and paste:** `copied` and `pasted` in `edits.ts`, with a paste of the look alone: place, fit, opacity, volume, effects. Not over the browser's own copy in a field of text.
- **Fades of sound:** `fades` on an item, `{ in, out }` in frames, read in `heardIn`. They multiply the volume, and beside a crossfade the longer of the two holds.
- **Sound apart from picture:** a video's sound becomes an item on a sound layer, at the same place in its file, and the video is silent.
- **Punch in:** splits at the line, and what follows is 1.2 times as large about the same middle.
- **Cut the silences:** `silences.ts` (new, core): from how loud a file is at each frame, which `sound.ts` knows already, the stretches under a level for longer than a time, with a little left at each end. They are shown on the clip before they are cut, and all of it is one undo.
- **Music under speech:** `under` on a sound layer: it dips by a set amount wherever anything on another layer is heard over a level, going down and up over a set time, in `mix.ts`.
- **Several at once,** last, as it changes what `Chosen` is for everything on the page: shift and a press, or a box drawn; then move, delete, copy and paste the look.

**4. Finding your way**
- The name of the project and of its pack stand in the bar at the top, with the pack's colours beside it. Pressing the pack opens the list of them.
- The list of projects says the pack of each, and shows a picture of its first frame that is not a card, or of its card, 160 wide, kept with it as a file that is counted like all others.
- `#project=<id>` in the address opens that project, and stands there while it is open. One that is not here says so and shows the list. A copy of the address in a second tab is told that it is open elsewhere, as now.
- It stays small, as part 1 works on packs at the same time.

## Design of round 2, to be gone into before it begins

- **5.** An item may say another `place` and `fit` by shape, and only what differs is written. All shapes are drawn side by side, small, by one stage.
- **6.** See below.
- **7.** See below.
- **8.** `lineUp` as in `social-videos.md`, by the shots.

## Design of 7, voiceover

One shot at a time, or all that are left at once, the words of a shot become a sound on the timeline: read by a voice that runs on the device, or recorded by whoever wrote them. Both end in the same file, a WAV of one channel, so that all after it is one path.

- **What is kept:** `Media` gets `voice`, which may not be there: `{ by, parts }`, where `by` is the id of a voice, or `me`, and each of `parts` is what was said and where in the file it ends, in hundredths of a frame. So it is known when the words of a shot are no longer those that were said, and captions have a time for each sentence. The item has the `shot`.
- `voice.ts` (new, core): `voiced` puts a file on the timeline as the voice of a shot. It goes where the voice it takes the place of was; or else after that of the shots before, and no sooner than what is shown of its own. What comes after makes way only as far as it must, and never overlaps. All voices are on one sound layer, which is an empty one, or a new one. With none to be had it is refused, as music is not to be cut by it. `sentencesOf` cuts words into what is read in one go. `unread` is the shots that are still to be read: never one that somebody recorded.
- `wav.ts` (new, clipkit): writes the file. `recording.ts` (new, page): the microphone, and what is said where there is none or it is not allowed. `voicing.ts` (new, page): the row of a shot, and the buttons.
- `voices.ts` (new, page): the voices there are, each a name and how it is fetched, and all that a voice has to do: samples for a sentence. Another is one more line there and a file beside it. `reading.worker.ts` runs them.
- **The first voice** is Heart v5.9 of mesm-tts, from mesmertech/mesm-tts on Hugging Face at `ddaed5a`, Apache-2.0. It is on no package registry, so its files are copied in as they are, with their licence, notice and checksums, in a commit of their own. It guesses rare words by itself. eSpeak NG, which is GPL-3.0, is not taken in, nor the voices that call on it, which are all the British ones.
- **The page still opens no connection.** `connect-src` stays `none`: the bytes of a voice are fetched as a script, as shaders are. The policy gets `wasm-unsafe-eval`, and `microphone=(self)`.
- A voice is only fetched once it is asked to read. It has a budget of its own, 1 MB gzipped, beside that of the page.
- **Two landings:** recording, which needs no voice, and then reading aloud, once it has been heard.
- Out of scope: recording from the teleprompter; a voice of one's own made from a sample; other languages; how fast it reads, which the speed of an item does already.

_Edge cases:_ a shot with no words, or only marks; a word with no letters in it; the words changed since; recorded again; a shot cut in two, joined, moved or taken out, before and while it is read or recorded; undone; the voice cut up on the timeline; both sound layers taken; no room in five minutes; no microphone, not allowed, unplugged partway, or silent; the panel left meanwhile; the worker failing.

## Design of 6, captions

A caption is what is said, on the picture as it is said. It belongs to the file it is said in and not to the timeline, so whatever is done to an item takes its captions along, and no layer is spent on them.

- **What is kept:** `Media` gets `captions`, none by default: a list in order, none over another, each `{ says, from, to }` in hundredths of a frame of that file. It is `captions` and not `words`, as a caption is timed as a whole: no word in it has a time of its own. 200 letters each, and 1,000 to a file.
- `captions.ts` (new, core): `captionAt` is the one that is seen at a frame. A caption is seen where its item can be heard, so a video whose sound was taken off it has none, and the sound has. A file with no sound in it has them wherever it is seen. Of two at once, that of a sound goes before that of a video, and then what is in front, as anyone would take it to be. `seenAt` puts it over all else, so the preview and the file have it alike. `layersAt` is the same without it.
- **Begun from the script:** what an item says is its `shot`, or the parts of its voice, which have times already. Where a shot has a voiceover, that is captioned and its picture is not. Pieces of one file for one shot are one take. Where nothing has a shot, the whole script is spread over all that is heard, in order. The words are cut into captions of 42 letters at most, at the end of a sentence or at a comma where there is one, and laid over where somebody speaks, by how many letters each has. The end of a sentence is moved to a silence that is near. Where somebody speaks is what `silencesIn` leaves.
- **How they look** is the card `captions`, built in as the three others are: ink on a block of the second colour, as was chosen for Field guide. A pack can have its own. It is not among the cards that are put in by hand.
- `captioning.ts` (new, page): a tab beside Script, fetched when opened. All captions in the order of the video, each typed in as a shot is: Enter cuts it in two, Backspace at its start joins it to the last. Its time takes one to it. _Starts here_ and _Ends here_ go by the line in the timeline. A caption that is right against the next stays so, and one that starts later than it did sends those after it on only as far as it must.
- **Out of scope:** a subtitle file in or out; captions from speech with no script; a word lit up as it is said; captions on or off for each shape.

_Edge cases:_ a shot with no words; a word cut in half; one item with no volume, or some of the time; the same file twice, for two shots, or for one; a file at another speed; all of a take silent, or its sound not to be read; more words than there is time for; a shot that is gone; a file with no sound; a card over the video; in a transition; two people at once; a pack with no such card, or with one that has a ground; letters of a font that is missing; undone as it is typed.

## After it

Captions from speech with no script; movement by points and effects that come and go; more effects and transitions, which are one file each and can be added at any time; a library of clips; one pack, set of cuts and set of transitions put on many videos.

## Not known

- How near captions from a script come to what was said.
- How playing holds up with captions on top. It wants a graphics card.
- How good the packs are that an assistant designs from the text of `brief.ts`. It is tried with three descriptions before part 1 lands.

## Where the old parts went

| In `social-videos.md` | Now |
| --- | --- |
| 5. Only the pack: what was left, `packmaker.ts` | part 1 |
| 6. A video by itself | part 8 |
| 7. The pass, and a pack made together | parts 1 and 9 |
| 8. Scripts | parts 2 and 8 |
| 9. Captions | part 6 |
| 10. Prove speech to words | after it |
| 11. Even sound | part 3 |
| 13. Effects | built, and in packs |
| 14 to 17 | after it |

## As built

**1. Pack and card editor,** 2026-12-30
- A `look` is read by `look.ts`, and by each part of it: a line that is no good is left out and named, and the rest of the card stands. What is only too large, or out of its frame, is brought within it. `cards.ts` has the words a card begins with beside its look, as a pack says those by themselves.
- The editor draws the cards on the page by `createDrawer` in `card.ts`, the same code as the worker's, and not by `stage.see`: four shapes are drawn again with each move of a drag, and a worker with a context of its own for that would have been slower and no truer.
- `packmaker.ts` has the page and `cardmaker.ts` the cards on it, with what they share in `bench.ts`. The rows of a shader's settings came out of `inspector.ts`, into `settings.ts`.
- A file of a pack has an id by how often the pack was kept, `nextId`. By the next free number, one that was taken out and another that came after would have been one and the same to a project with the pack on.
- The text of `brief.ts` was tried with three descriptions, each answered by the assistant that built this, from the text and nothing else: bookish with quotes over the video, a loud launch with chapter cards, and a workshop with a picture. All three were read. One asked for a transition by nearly its name, which is known now. No other assistant has been tried.
- Not in it: a card is not caught by the edges of another as it is dragged, and nothing says that two boxes of words lie on one another.

**2. Script**
- What is pasted, and what is joined, is refused where there is no room for all of it, so that no words are lost.
- A split at the very start of a shot puts an empty one before it, so that the words go on being the shot they were. Joining takes the items of the second along.
- A project with no name goes by how its script begins, before the name of its first file.
- An item's `shot` is read, kept and carried along by every edit, but nothing sets it yet but part 7, for a voice. Part 8 does for clips.
- The teleprompter goes at one speed throughout, by how long the whole script takes. Its speed and size are kept until the page is loaded again.

**4. Finding your way**
- `faceOf` in `src/core/face.ts` picks the moment, passing over what lies under a card with a ground, and `src/page/face.ts` draws it by a stage of its own once nothing has changed for 1.5 s. `Kept` has `picture`, with `of`, which says what it was made from.
- A new picture does not make a project newer in the list. One is not made while a file of it is missing, so the one from before stays.
- A project gets its address once it is first kept, as that of an empty one would lead nowhere. Going back and on in the browser goes between projects.
- What it costs on a graphics card has not been measured.

**3. Editing tools**
- `copied` and `pasted` are in `src/core/blocks.ts`, with `moveAll`, as all of them keep items on several layers in step. Pasted in the middle of an item, it goes before or after that, whichever end is nearer.
- An item that is cut in two inside a fade keeps to it in both halves, by `gone` and `left`, so that a cut is never heard.
- The sound taken off a video has the fades that came of the shots beside it. It goes on a sound layer where it changes nothing that is there, or on a new one.
- Punching out is there as well, by the same key with Shift, as there was no other way back at a later cut.
- How quiet a silence is goes by how loud the item usually gets, and not by a level of its own. Where the sound of a video is on its own layer, its picture is cut with it.
- `under` says how much is left of the layer, a quarter at first. Two layers that both have it take no notice of each other.
- `Chosen` has `also`, the other items, so that whatever is for one item goes by the first of them as it did. "Choose several" is for a finger, which has no Shift.
- Captions, in part 6, are to be cut with their words, as `cutAway` goes by the frames of the item.

**7. Voiceover: recording alone.** Its box is ticked once a shot can be read aloud too.
- Recorded again, a shot has its old file taken out of the project, unless it is on the timeline elsewhere. Undo brings it back.
- A shorter one leaves the shots after it where they are, as pictures may have been laid by them.

**6. Captions**
- Of two that are heard at once and are on one layer, in a transition, it is the one that comes in. It goes by the order they are in and not by when they began, which a cut would change.
- A caption is begun as a guess, and the panel says so. It was held to by numbers alone, on sounds made for it: how near it comes to somebody who really speaks is not known. What counts as a rest is less than what is worth cutting out, a fifth of a second.
- _Begin again_ puts new ones over what the script is said in, and so what was put right by hand there is lost, but for undo. Those elsewhere stay.
- The next captions are drawn up to a second before they are seen, so that none is waited for. What captions cost on a graphics card has not been measured, and is part 9's.
- The left column is wider by 36 dots for a sixth tab, and at 320 wide the tabs are two rows.
