# Cutup: working on it

Takes images and videos and moves between them with shaders, in the browser. The README says what it is, `plans/` says what is
built and what is not, and this file says how it is changed. So far files go in, are put
together on a timeline with transitions, effects and cards of words, play, and are saved as an MP4. Projects keep themselves in the browser, and go out and in as one file.

Read guardrails/GUARDRAILS.md before changing anything: @guardrails/GUARDRAILS.md

## Commands

    npm run check:quick    formatting, types, lint, unit tests and 150 seeds of the fuzzer (the pre-commit hook; ~6 s)
    npm run dev            the page, served by Vite
    npm run test:browser   what `src/clipkit/` has the browser's own decoders do, in Chromium with no window (~4 s)
    npm run smoke          a build, and the browser tests against it, WebGL done in software (~45 s)
    npm run speed          a build, and how fast it plays, is edited and is saved on the real graphics card (~45 s; `ffmpeg` makes its clips the first time)
    npm run check          the quick check, both kinds of browser tests, 8,000 seeds of the fuzzer, and the speed (~2 min)
    npm run fuzz           those seeds alone; `npm run fuzz -- 1-50000` for more
    npm run format         the formatter, writing: by hand, never by the hook
    mutate                 no mutation tool: bugs are planted by hand
    audit                  `npm audit --audit-level=high`, not yet a script
    updates                by hand, monthly, a commit each, the audit first
    sh guardrails/next     where every plan in plans/ stands, and what comes next

On npm 10.9 adding a package can fail with `reading 'edgesOut'`, which is npm's own fault: use `npx npm@11 install`. Playwright is
pinned to a version whose browser is on this machine.

## Layout

- `src/core/` is a project and all that can be done to it. It runs headless, and lint keeps the page, the drawing, the clock and
  `Math.random` out of it.
  - `project.ts`: the saved shape, its limits, and `fits`, the one rule of a layer. This is persisted: a key, a kind or an id given
    out is kept. Time is in whole frames at 30 a second, a place in a file in hundredths of a frame, and a speed in hundredths, so that
    a cut is exact however often it is made.
  - `reading.ts`: a project from text that anyone could have written. What it cannot read it leaves out and names. A new key has its
    default here.
  - `edits.ts`: every change, from one project to a new one. What cannot be done gives back the very same project.
  - `history.ts`: undo and redo, 200 steps, with a drag as one.
  - `varying.ts`: a number, or points between which it goes. Points are by the frames of their item, and may lie outside it after a trim.
  - `at.ts`: `seenAt` and `heardIn`: what there is to see at a frame, and to hear in all of it. The preview, the file and the tests go
    by these alone.
  - `mix.ts`: the sound as one piece, a second at a time.
  - `cards.ts`: the cards there are, a title, credits and a name strip, and where each thing on them goes in each shape. A `title` item is a card.
    `pack.ts`: the colours, fonts and words that all the cards of a project share. `lines.ts`: words in a box, whole and as large as goes.
  - `clear.ts`: what the apps of phones lay over a video of each shape. `guide.ts` in `src/page/` shows it on the picture.
- `src/draw/` makes a frame, in a worker, on one WebGL2 context. Lint keeps the page out of it.
  - `transitions/`: one file each, by the contract of gl-transitions and nearly as its author wrote it. `shader.ts` reads its name, its
    settings and their limits out of its comments. `transitions.ts` is all there are, and has a fade for one that is not known.
  - `effects/`: one file each: `vec4 effect(vec2 uv)`, with `getColor`, `getFirst` (before the first of its passes), `getSoft(uv, across)` (the average
    over so many dots, for one that says `Levels: on`), `strength`, `seconds` into the video, `ratio`, `dots` and `pass`. `effects.ts` is all there
    are, and one that is not known does nothing. They work on the item's own picture before it is laid, so one that is turned has its effect turned too.
    One at no strength is not run at all. What needs chance makes it from `seconds` and the place, so that a frame is always the same.
  - The page hands the shaders over, in `ready`, and the workers have none of their own, or each would be downloaded twice. The build takes the
    comments out of them, in `vite.config.ts`, but for those that `shader.ts` reads.
  - `passes.ts`: what `seenAt` says, as a plain list of what to draw. `compositor.ts` draws that list. All colours in it are multiplied by
    how solid they are, but inside a transition that says `Alpha: straight`. Sizes are in pixels of the whole frame, however small it is drawn.
  - `card.ts`: draws a card to a picture as large as the frame, and again only when what it says or how it looks has changed. The page hands over
    its fonts and pictures by `handOver` in `stage.ts`, before the first frame that is to have them.
  - `reels.ts`: the frames of videos, each exactly the one for its moment, by `clipkit`'s decoder. One reel for each item in sight and
    each that will be within two seconds, which stands ready at its first frame.
  - `film.ts`: the browser's encoder, and the file by `clipkit`. A frame is taken from the canvas in the same turn as it is drawn.
  - `draw.worker.ts` and `messages.ts`: the worker's end, one message after another. No more than one frame is on its way on the graphics card,
    but in saving, where the encoder's queue is what holds it back.
- `src/clipkit/` reads and writes files of video and sound. Lint keeps the rest of the app out of it, and the page out of all but `speaker.ts`.
  - `mp4read.ts`: where the frames and the sound of an MP4 or a MOV are. It says nothing of a file it is not sure of. `mp4.ts`: writes one.
    The sound encoder's delay goes in an edit list, or all sound would come late.
  - `decode.ts`: the frames by `VideoDecoder`. It owns every frame: one is lent until the next is asked for. It begins again from the last
    frame that stands alone for a time that is behind, or far on. `pixels.ts`: a frame made small, upright and read back; only its tests use it now.
  - `sound.ts`: part of a file's sound decoded, and a mix encoded. `stereo.ts`: left and right at 48,000 moments to a second. `speaker.ts`: plays a mix.
- `src/page/` is the page.
  - `playing.ts`: the one clock. The sound leads it, and the picture eases to that. `stage.ts`: has the worker show a moment, held or as it
    plays, and draws smaller where it cannot keep up. It is drawn once for each frame of the project, not of the screen.
  - `players.ts`: a `<video>` for each item whose file `clipkit` cannot read, such as a WebM. It goes by itself and is steered, so it can be
    a frame or two out as it plays. Held still, it is exact.
  - `sound.ts`, `sound.worker.ts`: what can be heard in a file, and the mix. `spans.ts`: which parts of which files that needs decoded.
  - `files.ts`: what a file is. `api.ts`: the test API. `main.ts`: brings all of it together; `show` there shows whatever changed.
  - `editor.ts`: the project as it is worked on, what is chosen in it, and the way back. **Every change goes through its `edit` or `drag`.**
    `doing` makes many changes one step back, up to `settle`. An id that was undone is never given to another.
  - `choosing.ts`: what can be chosen (an item, a join, a layer), what it is called, and what is beside it. A join goes by the item it leads to.
  - `timeline.ts`: the rows, the dragging and the keys, with its sums in `scale.ts`. `strip.ts` draws on an item, for the part in sight alone,
    from `thumbs.ts`, small pictures made one at a time and not as it plays. How loud a file is comes from `sound.worker.ts`.
  - `picker.ts`: the transitions, each drawn between the two shots it is for. `dresser.ts`: the effects, each on the item it would be put on. Both are a
    grid from `previews.ts`, drawn by `draw/picks.ts`, a second worker from the same file as the first, so that it is not downloaded twice.
  - `inspector.ts`: the details of what is chosen, from the rows in `rows.ts`. It is made again only when something else is chosen, or whoever types
    in it would lose their place. `handles.ts`: the box on the picture. `bin.ts`: the files. `tabs.ts`: one panel at a time.
  - `carding.ts`: the buttons that put a card in, and the rows that say what is on it.
  - `save.ts`: saves a project by a `stage.ts` of its own, with a worker of its own, so that a frame of the file comes about just as one of the preview does.
    It goes by the project as it was, and stops by ending that worker. The sound is mixed again by `track` in `sound.worker.ts`. `saver.ts`: the
    buttons, and the line that says how far it is. Several shapes are saved one after another, from the project as it was, and those made are kept if one fails.
  - `store.ts`: what the browser keeps, in IndexedDB: projects as they were written, and their files. `Kept` is a persisted shape too. `keeper.ts`: keeps
    the open one within a second of a change, and its files beside that, as those can take long. **No file is let go of while its project is open,** as undoing
    could bring it back; that is done as it is next opened. A project is open in one tab alone, by a lock.
  - `bundle.ts`: a project as one file, a ZIP that is not squeezed: `project.json`, with the project and a list of its files, and `media/`. Each part is held
    to its sum as it is read, and one that is wrong is left out. It is the shape that is sent, so what is given out goes on being read.
  - `before.ts`: another version kept projects for a day with their files in the browser's own file system, and exported them with the name beside the
    project. `settle` in `store.ts` makes one of those as all others are, once it is open here, and `readBundle` reads both.
  - `projects.ts`: the list. Another project is another address (`?project=`, `?new`) and the page loaded again, so nothing of one is left in the next.
  - `style.css`: the look, named Quiet: nothing has a colour but the pictures, and what is chosen is filled with the ink or ringed by it. Every colour is a
    token, for light and for dark. Under 900px it is one column, with 44px controls.

## Model features

- **An edit:** `setLength` in `edits.ts`: find, clamp to what can be had, and end with `put`, which sees to transitions and refuses what
  breaks a rule. Then an action in `edit()` in `test/fuzz.test.ts`, with what ought to be true of it alone, and its name in the list there.
- **Something more to say of an item:** `opacity`: `Item`, `itemOf` in `reading.ts` with its default, `varied` in `edits.ts` if it
  varies, and `shown` in `at.ts`. A file written before it goes on being read: `test/shapes/`.
- **A transition:** `InkBleed.glsl` in `src/draw/transitions/`. `// Name:`, `// Author:`, `// Alpha: straight` if it works on colours not
  multiplied, and `// @range(least, most) Words` or `@switch`, `@direction`, `@spot`, `@color` over each `uniform type name; // = usual`.
  Every test takes it up by itself, as do the picker and the details, which say its settings by their names, or by `WORDS` in `inspector.ts`. Its author goes in `public/licences.txt`, by name alone. An id given out is kept.
- **An effect:** `Bend.glsl` in `src/draw/effects/`, with its settings said as a transition's are, and `// Passes: 2` or `// Levels: on` where it needs them. Its
  usual settings are to be worth seeing at full strength, and it comes on evenly from 0. How far it reaches is a part of the height and not a count of
  dots, or the file would not look as the preview does. The tests, the grid and the details take it up by themselves; one that moves is named in `smoke/draw.spec.ts`.
- **A card:** `credits` in `cards.ts`, with a place for each thing in each shape. `test/lines.test.ts` and `smoke/card.spec.ts` take it up by themselves. Its id is
  kept once given out, as is the name of each line.
- **Something else to set of an item:** `opacity` in `showItem` in `inspector.ts`: a row, with how it changes and what it shows.
- **A key in the timeline:** `s` in the `keydown` of `timeline.ts`, and in `KEYS` in `inspector.ts`, which tells people of it. One letter alone only
  works while the keyboard is in the timeline.
- **Something more to say of a project:** `name`: `Project` and `newProject`, `readProject` with its default, an edit, and its action in the fuzzer.
- **A new version of the shape,** only where a default will not do: `VERSION`, and a step in `reading.ts` from the one before.

## Test API

`window.cutup` (`src/page/api.ts`): `open(files)`, `project()`, `load(project)`, `go(frame)`, `pixels()`, which says the frame it is of, `playing`,
with the clock and the mix, `keeper`, which says how much is kept, `editor`, `saver`, whose `stage` is what the last video was drawn on, and `stage`, whose `see` draws anything at all, `lose` takes the graphics card away, and `state` says how long
frames took. `smoke/app.ts` has the rest: the clips in `smoke/clips/` say their number in eight bars, light or dark, and `numbers` reads it.
`smoke/fonts/blocks.ttf` is a font of our own, a block for each letter, made by the script beside it.

`test/clipkit/` has tests in node, and in the browser as `*.browser.test.ts`, where `open()` in `clip.ts` counts the frames nobody has closed.
Its `same.json` holds what imgsvg2 made of the clips beside it, at its commit 82a09bf. It is never written from this code, and a change meant to
move it says why in its commit.

The core is called directly. `test/scene.ts` sets up layers from spans and writes them down in a line. `test/rules.ts` is what
must be true of every project, and works out what is on show the long way round: it shares nothing with the code but the shape. A failing
seed says its number and its last edits, and `npm run fuzz -- 14-14` does it again. `test/shapes/1.json` is a project as version 1
wrote it, `test/shapes/kept/1.json` as the browser kept it, and `test/bundles/1.cutup` as it was exported. `test/kept/` has both as the version before had them. None is ever written again.

## Edge cases

- **Layers:** empty; a gap; two that overlap wholly; one before the other by nothing; three that would meet; the last frame there can be.
- **Drags:** over two others; to before the start; back to where it began; undone in the middle; a drop of one right on another.
- **Cuts:** in a transition, which cannot be; at an end; at a speed at which a frame of the video is part of one in the file; between two
  points; one that is heard, which must not be.
- **Files:** one that turns out shorter than it was, whose last frame is held; taken away while it is shown; the same twice; no sound.
- **Speed:** a very short item, which could go past the end of its file; one all spent in transitions; two points that come to one frame.
- **Points:** outside the item; minus nought, which is saved as nought.
- **Reading:** a newer version; anything at all in any place; an id twice; `__proto__`; three at once.
- **Sound:** a jump in volume; a file that ends partway; faster, where what is too high is left out; louder than can be held.
- **Transitions:** its first and last frame; every setting at its limits, past them, and no number; one unknown; clear edges, half-clear PNGs;
  one of the two not at hand; one with both from the same file.
- **Effects:** strength of 0 and nearly 0; every setting at its limits and past them; clear edges, which must not darken; one item turned, small, or half out of
  the frame; the same at any size it is drawn; several, in either order; in a transition; eight, the most there can be; one unknown; as the graphics card is lost.
- **Playing:** through a cut and a transition; at another speed; changed, or gone about in, meanwhile; to its end, and again; a file only a
  player can read; one that ends early; the graphics card lost, held or playing; the page resized; something else using the card.
- **Pictures:** another of a different size under the same item; one on its side; pixels that are not square; an SVG with no size.
- **The timeline:** a chosen item between two transitions, whose ends are taken hold of above them; an item a pixel wide; a drag past the edge of what is in
  sight; let go of over another; a finger, which chooses first and drags second; a key pressed again before the frame is drawn.
- **Placing:** out of the frame; under another layer; turned past half way round; in a transition, where either of the two can be chosen.
- **Saving:** changed, played or cancelled meanwhile; the graphics card lost; a file only a player can read; no H.264, or no AAC, encoder; one frame;
  the longest, 456 MB, which takes some 2 GB of memory; tall, whose level of H.264 is the same; pressed twice; several shapes, with one called off.
- **Keeping:** no room, for a file or for the project; a browser that keeps nothing, or clears it; two tabs; closed at once after a change; a file still on its way;
  undone after it was kept; damaged, bare or from a newer version, which is never written over; kept by the version before,
  or copied from one that was; thrown away while it is open here, or elsewhere.
- **A project file:** cut anywhere; damaged; its paths, which are never places; a file missing, or two of one name; over 4 GB; opened while a video is saved.
- **A file that is missing:** added again by its name, it goes back to its place; another by that name does not.
- **Shapes:** a wide clip in a tall frame, whole or filling it, which it goes on doing in every other shape; filling it and turned; what is covered, which is
  known of tall alone.
- **Reading a file:** cut short anywhere; damaged; in fragments; begun partway by its own account; uneven frame lengths; HEVC; an index of
  over 256 MB. Frames asked for before the first, after the last, far back, or closed while one is waited for. One, two or six channels, at other rates.
- **Cards:** no words; 500 letters, ending in half an emoji, or all one word, or 250 lines; from right to left; becoming itself; a line or a card not known
  here; a strip that says nothing, which is not there; a picture that takes long to be read; the graphics card lost.
- **Fonts:** damaged; taken away while a card uses it; two of one name; none of the letters, which the device's own has instead.

## Gates

| Figure                        | Budget      | Baseline kept in | Tolerance | Held by                |
| ----------------------------- | ----------- | ---------------- | --------- | ---------------------- |
| what version 1 is read as     | none: exact | `test/shapes/`   | none      | `test/reading.test.ts` |
| what was kept, and exported   | none: exact | `test/kept/`     | none      | `test/kept.test.ts`    |
| what is read of, and written  | none: exact | `same.json`      | none      | `test/clipkit/`        |
| rules broken by random edits  | 0           | none             | none      | `test/fuzz.test.ts`    |
| frames shown, of 30 a second  | 29          | none             | none      | `speed/play.spec.ts`   |
| a frame's work, at its 95th   | 16 ms       | none             | none      | `speed/play.spec.ts`   |
| the longest stall as it plays | 50 ms       | none             | none      | `speed/play.spec.ts`   |
| the longest stall in editing  | 50 ms       | none             | none      | `speed/edit.spec.ts`   |
| a minute saved, of two layers | 20 s        | none             | none      | `speed/save.spec.ts`   |
| Cancel, until it has stopped  | 100 ms      | none             | none      | `speed/save.spec.ts`   |
| a saved frame off the preview | 1.5 of 255  | none             | none      | `smoke/save.spec.ts`   |
| the longest stall in export   | 50 ms       | none             | none      | `speed/keep.spec.ts`   |
| 370 MB exported, and opened   | 10 s, 3 s   | none             | none      | `speed/keep.spec.ts`   |
| contrast of text, and edges   | 7:1, 3:1    | none             | none      | `test/style.test.ts`   |
| scripts and styles, gzipped   | 80 KB       | none             | none      | `smoke/page.spec.ts`   |

The speed is of four layers from six videos at 45 to 60 Mbit/s, one of them 4K, with an effect on each and two heavy transitions at once. It has three tries, as
anything else that uses the graphics card slows it. Work is the worker's own time and its wait for the frame before, not the card's own.

- **Audit threshold:** high and critical fail; moderate is reported; an exception is written with why, and looked at again within
  90 days.
- **Allowed licences:** MIT, BSD-2-Clause, BSD-3-Clause, ISC, Apache-2.0, 0BSD, Unlicense; anything else asked about by name.
- **Surviving mutants:** no mutation tool yet.
- **Accepted findings:** none yet.

## Done, here

A unit test whose expected frames were worked out by hand, the fuzzer doing the new thing too, a step in `smoke/` by the real control, bugs
planted and seen to fail, `npm run check` green, and the page looked at headless at 1280, 375 and 320.

## What is not held

- What LinkedIn's app lays over a tall video. The guide goes by what Meta says of Reels.
- The strength of an effect can go up and down in a project, but not by any control. The colours of cards can be changed by the core alone, and not on the page yet.
- A card with no font of its own is in the device's, and differs from one device to the next. Nothing says so but the details.
- That the words of a card are small is known only of one that is in sight, or was. How cards do as they play has not been measured on a graphics card.
- A saved file is played back in Chromium and read by `ffmpeg`. No other player, phone or social site has been tried. The software encoder says that its
  colours are of the full range, and the graphics card's that they are not. `ffmpeg` has both right.
- Nobody has listened to the mix. It is held to by numbers alone, and so is how near the picture is to it: headphones are not tried.
- Chromium alone, on one machine. No Safari, Firefox or phone, whose decoders may give fewer frames at once.
- A frame that is new as the project is changed while it plays may be one behind, which nothing can see.
- The first files to come stall the page for a tenth of a second, as Chrome gets ready to play sound.
- How long an edit takes with 300 items on a layer has no gate.
- No screen reader has been tried, only that everything has a name of its own. Fingers are only a browser's idea of them.
- Safari clears what a site keeps after seven days without a visit, and Firefox may ask whether it can be kept. Neither has been seen.
- What is kept is safe from a closed tab. From a computer that loses its power just then, it may not be.
- There is no CI, mutation tool or licence script.

## How a change lands

The rules are guardrails/GUARDRAILS.md's _Landing a change_. This project's answers:

- **Merge style:** a merge commit
- **What an agent may do without asking:** nothing
- **Stale after:** 30 days

It is at https://github.com/onion2k/cutup, which is public. There is no release, and it is not live anywhere.

## Who uses it

Nothing. `src/clipkit/` came out of imgsvg2, which has its own copies: a fault found in either is looked for in the other.
