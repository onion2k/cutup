# Cutup: social videos from a pack

State: parked, as the parts of it that were left are in mvp.md now.

Agreed 2026-12-30. Facts hold on `ce88869`, which is part 9 of `first-version.md` and is not on GitHub yet. This plan takes the place of that one's parts 8 and 10 to 13. _Where the old parts went_ says where each is now.

## What it is for

Making videos for social media, mostly LinkedIn, should be trivially easy, and they should all look like one person's: the same title card, credits, styling and direction. Later on there is to be a library of clips, and the same cuts and transitions put on whole collections of videos. A video begins as a script, written before anything is filmed.

A project should also be able to load a pack of effects, clips and transitions, so that the editor shows those and is not cluttered with the rest.

The two are one idea. **A pack is everything that makes your videos look like yours, in one file.** A project loads one, and the editor then offers what is in it and nothing else.

## What you get

**Stage A: a finished video from a pack**
- **A pack** holds your colours, fonts and logo, your title card, credits and name strip, the few transitions you use, and clips such as a sting, a background or music. It is made once, in the editor, and goes out and in as one file.
- **Load it and make a video:** drop your clips, type the title, save. The title card, credits and transitions are there already, and everything can still be changed on the timeline.
- **Only the pack is on show.** The panels list its transitions, cards and clips. With no pack loaded everything built in is there, as now.
- **The right shape:** 4:5 joins wide, tall and square, a clip can fill the frame and not only sit inside it, and one video can be saved in several shapes at once.
- _You make a real LinkedIn video with it and post it._

**Stage B: from a script to captions**
- **Write the script first.** It is a list of shots, each with what you say and what is seen. It says about how long the video will be, and shows in large type to read from as you film. A pack can hold an outline to begin from, such as an opening line, three points and what to do next.
- **Then film, and drop the clips on their shots.** They line up in the script's order, and the title card is filled in from it.
- **Captions** in the pack's style. They begin as the words of the script, or come from a subtitle file, or from the speech itself without anything being uploaded, and are put right by typing. They stay on their words when a clip is cut.
- **Even sound:** speech at one level from clip to clip, and music that dips under it.

**Stage C: direction**
- **Effects,** which packs then hold as well: Blur, Colour, Duotone, Grain, Glitch and Bend.
- **Movement:** a slow push in on a still or a clip, and strength that comes and goes.
- **Speed,** and more transitions, picked for your packs and not as a list of twenty.

**Stage D: many videos.** A clip library you can search across packs, and collections: one pack, set of cuts and set of transitions put on every video in it, and all of them saved in one go.

Scripts and captions come before effects because they do more for a LinkedIn video. That is my judgement and not a measurement. The two stages do not lean on each other, so they can be swapped.

## Decisions built in

- **One pack to a project at a time.** Loading another is one step, and one undo.
- **A pack never changes a video behind your back.** A project carries its own copy of what the pack says. When the pack has changed since, the project says so and offers Update, which is one undo.
- **What a project already uses stays,** though the pack lacks it. It is drawn, and is listed as used here, so loading a pack can break nothing.
- **A clip in a pack is not copied into each project.** `store.ts` already lets one kept file belong to many projects. A project's own `.cutup` file has what the video uses, with the fonts and the logo, and not the rest of the pack's clips.
- **A pack names built-in shaders and their settings. It never carries shader code,** as the first plan decided for projects. Packs get passed around, and a stranger's shader can hang a graphics card.
- **A card is a picture made from words.** It is an item like any other, so it can be trimmed, moved, undone and joined by any transition.
- **What never changes is typed once.** Your name, role and link live in the pack, so a new video asks for its title alone.
- **Fonts come from the pack.** The system's fonts differ from one computer to the next, so a card made with them would too. You bring the font file. None is shipped, and the licence question about Schibsted Grotesk stays closed.
- **Nothing is uploaded, still.** Posting straight to LinkedIn is not in this plan. It would need a server, or a sign-in, and an end to that promise.
- **Still five minutes at most.**

## Facts looked up, 2026-12-30

| What | Found | From |
| --- | --- | --- |
| LinkedIn's posting API | MP4, 3 seconds to 30 minutes, one caption file, in English, with SRT in its example | [Microsoft Learn](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/videos-api) |
| In LinkedIn's own feed | sources differ on the longest: 10 or 15 minutes. Both are over Cutup's five | [Sprout Social](https://sproutsocial.com/insights/social-media-video-specs-guide/?amp), [Kapwing](https://www.kapwing.com/resources/social-media-video-aspect-ratios-and-sizes-the-2025-guide/) |
| The shape for LinkedIn | 4:5 (1080 × 1350) or square for phone and desk together; 9:16 for phones | [Brandwatch](https://www.brandwatch.com/blog/linkedin-video-specs/) |
| Reels, TikTok, Shorts | 1080 × 1920. Shorts are up to 3 minutes | Sprout Social |
| What a phone app covers of a tall video | keep words out of the top 14%, the bottom 35% and 6% at each side. This is Meta's advice for ads, and the only one found with numbers | Sprout Social |
| Speech to words, in the browser | Whisper base with a time for each word is some 77 MB at its smallest useful size. `@huggingface/transformers` 4.4.0 is Apache-2.0 | its files on Hugging Face, and npm |
| Chrome's own speech recognition | no times for words yet: a prototype was announced in July 2026 | [blink-dev](https://groups.google.com/a/chromium.org/g/blink-dev/c/r78IyGSnclg) |

LinkedIn's own help pages do not let themselves be read by a tool, so they were not checked.

**Tried here:** a font given to a worker as bytes is used for its text, under a policy as strict as the app's (Chromium 159, headless). It has to be loaded before any text is measured in it: Chromium went on using the stand-in where it had been asked for the font once before.

## Acceptance criteria

1. With a pack loaded and an empty project, a finished video takes three actions: drop the clips, type the title, press Save. A test does just those.
2. The cards of two videos from one pack are the same to the pixel but for their words.
3. With a pack loaded, no panel offers a transition, card, effect or clip that is neither in it nor used in the project.
4. The words of a card and of captions are whole, inside the frame and clear of what a phone covers, in all four shapes, at the longest text that is allowed. Where they would have to be smaller than the pack's least size, the card says so.
5. A pack exported and opened in a fresh browser gives the same cards, fonts and all.
6. Changing a pack changes no project until Update is pressed. Loading, changing and updating are each one undo.
7. Every project saved before this reads as it did, to the byte of `test/shapes/` and `test/kept/`.
8. A pack that is damaged, newer, or short of a file is named, and what can be read of it opens.
9. A caption is there from the frame its first word begins to the frame its last one ends, give or take one frame, after any trim, split, move or change of speed.
10. The gates in `AGENTS.md` hold, and criteria 1 to 12 of `first-version.md` go on holding for what is new. The first download stays within 70 KB: it is 65 now, so making a pack is in a file of its own that is fetched when it is opened.

## Design

Two names are close: `Look` in `project.ts` is already a shader with its settings, and `style` is already a title's. The new thing is a `Pack` everywhere.

**`src/core/`**
- `project.ts`:
  - `FRAMES` gets `portrait`, 1080 × 1350.
  - `Item` gets `fit`, `whole` or `fill`, and is `whole` where nothing is said.
  - The `title` kind that version 1 has already becomes the card. `style` names which card, `text` is its headline, and `words` is new: its other lines by name, none by default. No second kind is made, as each kind has to work in every path.
  - `Media` gets the kind `font`, which has no length and can be put on no layer.
  - `Project` gets `pack`, which may not be there: its copy of the pack.
  - All of these have defaults, so `VERSION` stays 1. An older Cutup would leave out a portrait frame or a font and say so.
- `pack.ts` (new): the shape of a pack, its limits, and `readPack`, which reads it as if anyone had written it. It has:
  - `id`, `name`, and `made`, which goes up with each change and is what Update goes by
  - `colours`: `paper`, `ink`, `accent`
  - `fonts`: `heading` and `body`, and `logo`, each by the id of a file
  - `always`: words by name that every card can use, such as `name`, `role` and `link`
  - `cards`: each an id, a name, its lines, its ground, and where each line and the logo go in each shape
  - `transitions` and `effects`: each a `Look`, with a length for a transition. The first transition is the usual one
  - `clips`: files, each with a name and what it is for
  - `order`: which card opens, which closes, how long each is there, how long a still is, whether clips fill the frame, and which music goes under it
- `dress.ts` (new): `wear(project, pack)` loads or updates a pack. `lineUp(project, media, title)` makes the video: the opening card, the clips in order with the usual transition between them, the closing card, and the music. Both are made of the edits in `edits.ts` and end with `put`, so that no rule is written twice.
- `lines.ts` (new): how words break into lines and how large they can be. It is handed what measures text, so it is tested without a page.
- `clear.ts` (new): what is covered in each shape, as parts of the frame. The cards, the captions and the guide over the picture all read it.

**`src/draw/`**
- `card.ts` (new): draws a card once to a texture with a 2D canvas in the worker, and again only when its words, its pack or its shape change. `sourceOf` in `passes.ts` gives a card a source of its own. Fonts are loaded first, for the reason above.
- `passes.ts`: `placed` scales by the larger of the two for `fill`.

**`src/page/`**
- `store.ts`: a second store, `packs`, with the database at version 2. **The first tab to open lets go of every file that no project names, so packs have to be counted there too, and in `remove`, or a pack's fonts and clips would be deleted.** This is the first test written.
- `packs.ts` (new): the list of packs: load, copy, export, delete. `packmaker.ts` (new): makes and changes one, with each card seen as it is changed.
- `bundle.ts`: the same ZIP for `.cutuppack`. What it reads from `project.json` is parted from the ZIP, and is not written twice.
- `picker.ts`, `bin.ts`, `inspector.ts`: what they list comes from one function, `offered(project)` in `pack.ts`. None of them looks at a pack by itself.
- `saver.ts`: a choice of shapes. Each is the project through `setFrame` and `saveVideo`, one after another.

**For later stages, settled now so that nothing is built twice**
- **A script belongs to its project:** `script`, a list of shots, each with an id, what is said and what is seen, and none by default. An item may name the shot it is of. A project can be a script and nothing else yet.
- **Words belong to the file and not to the timeline.** `Media` gets `words`, each with its beginning and end in hundredths of a frame of that file. `seenAt` works out the caption for a frame from the item, its `from` and its `speed`. So a cut takes its captions with it, and no layer is spent on them.
- **Many videos at once** need a sound worker of their own for each. `saveVideo` takes any project, but files go by ids that two projects share, which is why opening another one loads the page again.

## Edge cases

- **Cards:** no words; the longest; one word wider than the frame; emoji; right to left; several lines; a line the pack no longer has; a card in a transition with itself.
- **Fonts:** one that is damaged; one with none of the letters; missing from the pack; two with one name.
- **Packs:** none; empty; without a closing card; with a transition not known here; two with one id; newer; deleted while a project wears it; changed in another tab; updated in the middle of a drag; loaded over a project full to 300 items.
- **Making the video:** one clip; a clip shorter than its transitions; only stills; only music; over five minutes with the cards; more clips dropped after; pressed twice; the title typed first, and last.
- **Shapes:** a wide clip in a tall frame and the other way about; filled and turned; saved in four shapes with one cancelled.
- **Scripts:** empty; one shot; a shot filmed twice, or never; shots put in another order once filmed; a clip that belongs to none; over five minutes when read.
- **Captions:** words that were said otherwise than written; no speech; a word cut in half; two clips from one file; one in a transition; a subtitle file with times out of order, or longer than the video.

## Parts, in order

**Before building**
- [x] **1. Show the look.** You have no logo, colours or fonts yet, so three whole styles are proposed, each with a title card, credits, a name strip and captions at 4:5 and 16:9, and mocks of the pack panel and of making a pack at 1280 and 375. _Check: you choose._

**Stage A**
- [x] **2. Shapes.** `portrait`, `fit`, `clear.ts`, the guide over the picture, and saving in several shapes. _Check: criterion 7, and each shape by clips whose frames say their number._
- [x] **3. Cards.** `words`, `lines.ts`, `card.ts`, fonts as files, and their rows in the details. _Check: criteria 2 and 4, preview against file, and the fuzzer adding and changing cards._
- [x] **4. Packs.** `pack.ts`, `wear`, the store and `.cutuppack`. _Check: criteria 5 to 8, and a pack of version 1 kept in `test/packs/`._
- [-] **5. Only the pack.** `offered`, the panels, `packs.ts` and `packmaker.ts`. _Check: criterion 3, and each action by mouse and by keyboard._
- [-] **6. A video by itself.** `lineUp`, and what an empty project shows once a pack is loaded. _Check: criterion 1, and the fuzzer lining up at random._
- [-] **7. The pass, and your own pack made with you.** **Stop: you make a LinkedIn video with it and post it.**

**Stage B**
- [-] **8. Scripts.** Writing one, how long it will take, reading from it, an outline in the pack, and clips dropped on their shots. How long goes by 150 words a minute, which is a guess, until your own pace is known from a filmed one. _Check: each action by mouse and by keyboard, a script kept and exported with its project, and the fuzzer writing and moving shots._
- [-] **9. Captions.** `words` on a file, taken from the script or from a subtitle file, and a subtitle file out. Their style is in the pack. A script has no times in it, so its words are first spread over where a clip is heard, and moved by hand. _Check: criteria 4 and 9, and how far off the first times are on your own clips._
- [-] **10. Prove speech to words.** A throwaway page with Whisper on your own clips: how right it is, how long a minute takes, and what it adds to the download. Where there is a script it need only find the times. It asks for a dependency, for 77 MB served by the app itself, and for two loosenings of the page's security policy: reading from its own site and running WebAssembly. _Check: the figures are put to you, and it is built only on your yes._
- [-] **11. Even sound.** A level for speech, and music that dips under it, in `mix.ts`. _Check: by numbers, and by your ears, as nobody has listened to the mix._
- [-] **12. The pass.** **Stop: you write, film and post one.**

**Stage C**
- [-] **13. Effects.** The six are built and drawn, from part 8 of `first-version.md`. What is left is having them in packs. _Check: each drawn at 0, 0.5 and 1 and looked at, with 0 the shot untouched._
- [-] **14. Movement.** Points over time, with a push in as one press, and as something a pack can put on every still. _Check: criterion 11 of `first-version.md`._
- [-] **15. Speed, and more transitions.** Twenty more are built already, from part 8 of `first-version.md`; which of them stay is still to be picked for the packs. _Check: criteria 1 and 5 of `first-version.md` at 0.25×, 1.5× and 4×._
- [-] **16. The pass.** **Stop: you try it.**

**Stage D,** planned in a file of its own when it is reached, as by then you will have made videos with this
- [-] **17. Plan the clip library and collections.**

## Where the old parts went

| In `first-version.md` | Now |
| --- | --- |
| 8. Effects and some twenty more transitions | built, and joined in on 2026-12-30: parts 13 and 15 have what is left |
| 9. Projects | built |
| 10. Points over time | part 14 |
| 11. Titles | part 3, as cards, and first |
| 12. Speed | part 15 |
| 13. The pass | parts 7, 12 and 16 |

Those boxes are marked dropped in `first-version.md`.

## Who builds it

Parts 1, 3, 5, 8, 10 and 13 are worth Opus. Parts 2, 4, 6, 9, 11, 14 and 15 are specified well enough for Sonnet. All of it is built on top of part 9, so that has to reach GitHub first.

**Your yes, given 2026-12-30, covers** part 1 alone. The stages after it are gone on with once you have chosen the look.

## Not known

- How playing holds up with cards and captions on top of four layers. The speed tests need your Mac when it is quiet.
- What LinkedIn does to a file after it is posted. Nobody has posted one from Cutup.
- What LinkedIn's own app covers of a tall video. No figures were found.

## As built

- **Part 1, chosen 2026-12-30:** none of the first three styles. The first pack is Field guide, after The AI field guide, the site at `onion2k/aiooer`, with its puffin.
  - **Colours,** from `src/tokens.mjs` there: ink `#0A0A0A` on `#F3F3F2`, blue `#002FA7` for the link, yellow `#FFE500` behind captions, and a pastel for each subject.
  - **Letters:** Archivo 900 for titles, Atkinson Hyperlegible Next for text, and its Mono in capitals for labels. Corners are square.
  - **Pictures:** another puffin on each title card, and the one in the paper boat on the credits. So a card has a picture that can be changed, which part 3 has to allow. The puffins there are 250 to 360 pixels wide, which is too small for a video.
- **Part 2, built 2026-12-30** beside part 1, as nothing in it goes by the look. Seven bugs were planted, and each fails a test.
  - **`fit` is only written where it is `fill`,** so that what was saved before it reads and writes as it did.
  - **Fill the frame is said of an item and not worked out as a size,** so it goes on filling in every other shape.
  - **The guide is for tall alone.** Nobody was found to give numbers for the others.
  - **Several shapes are saved one after another,** from the project as it was when asked. Calling it off keeps those that are made.
  - **Not run:** the speed, which wants a graphics card. In the cloud, with no AAC encoder, the test of the sound in a saved file cannot pass, and does not with the commit before either.
- **Part 3, built 2026-12-30.** Fifteen bugs were planted. One that a test did not see led to another that was real, a picture not waited for where two changes came at once, which is put right and has a test. Two change nothing that can be seen: an empty guard on fonts, and waiting for a font, which Chromium has at once.
  - **`pack` is in a project already,** with its colours, fonts and `always`, as cards want them. Part 4 adds its name, its cards and the rest. It has `label` as a third font, and `second` and `subject` as colours, as Field guide has them. Colours are not on the page yet.
  - **The three cards are built in,** in `cards.ts`, as data that a pack can hold later.
  - **A title goes before all there is, credits after it, and a name strip where the line is,** on a layer in front, made if there is none.
  - **`style` that is not known is the title card,** `plain` of version 1 among them.
  - **Words that must be small are still whole.** The details say so, for a card that is or was in sight.
  - **No font is shipped,** so until one is added the cards are in the device's own.
  - **Not run:** the speed. A card took 11 to 16 ms to draw in the cloud, without a graphics card, and is drawn two seconds before it is seen.
- **Part 4, built 2026-12-30, with what part 5 shows of it.** Twenty-three bugs were planted. Two were seen by no test, and each has one now.
  - **Packs have a database of their own,** and not a second store in that of the projects as designed, so that how projects are kept is nearly untouched.
  - **A card in a pack is what it begins with:** its words and its picture. Where things stand on it is still in `cards.ts`, so that can go on changing without a pack having to.
  - **A pack's fonts and the pictures of its cards come into a project at once,** its other clips as each is used.
  - **`offered` is in `pack.ts`,** and the transitions, cards and clips on show go by it. What a project uses already stays on show.
  - **Not built of part 5:** `packmaker.ts`. On the page a pack can be opened, put on, taken off, exported, deleted, and given the words, colours and fonts of a project. The first one, Field guide, was made by a script. `order` and the lengths wait for part 6.
  - **It was joined to the effects and the other twenty transitions before it went to main.** A pack says which effects are on offer as it does of transitions. The download is some 88 KB of the 500 there may be since.
  - **Not run:** the speed, and the sound of a saved file, for the reasons above.
