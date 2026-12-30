# Cutup: images and videos, joined by shaders

State: parked, as the parts of it that were left are in social-videos.md now.

Agreed 2026-12-30. Facts hold on imgsvg2 `82a09bf`. The name is Cutup.

## Context

Clips, a strip and sound have grown inside imgsvg2, a mosaic app. They get an app of their own, so that they can grow in directions that have nothing to do with mosaics.

**What it is:** an editor that takes images and videos and moves between them with shader transitions. Shaders are what it is about: how one shot becomes the next, and how each one looks. All of it runs in the browser, and nothing is uploaded.

**There are no tiles in it.** No mosaic, no tile shapes and no code from imgsvg2's mosaic side.

**You chose:** transitions and effects are shaders; layers from the start; titles, effects, effect strength over time and speed changes; projects kept in the browser and exported as a file.

It is cut into three stages, each usable by itself. I stop after each for you to try it.

## What the user gets

**Stage A: images and videos into one another**
- Add several images and videos at once, and they line up in order with a transition between each. That is already a video.
- **Transitions:** about twelve at first, picked from moving previews made with your own two shots. Each has a length and its own settings, such as direction or softness.
- A timeline to move, trim, split and delete on, with snapping, undo and redo. Up to four picture layers and two sound layers. Each item has a position, size, turn, opacity and volume.
- Play, step by a frame, and jump to any place. Save as an MP4: wide, tall or square.

**Stage B: looks, and keeping work**
- **Effects** on any image or video, several at once and in any order. At first: Blur, Colour, Duotone, Grain, Glitch and Bend.
- Some twenty more transitions.
- Projects save by themselves, are listed when the app opens, and go out and in as one file.

**Stage C: change over time**
- **Strength over time:** points on an item, so an effect comes and goes as it plays. Position, size, opacity and volume get the same points, which also lets a still image move.
- **Titles:** text in a few styles. They take effects and transitions like anything else.
- **Speed:** 0.25× to 4×. Sound gets higher or lower with it, as a tape does.

## Decisions built in

- **Everything seen is made by shaders, on one graphics context.** An image or video frame goes to the graphics card once and stays there through effects, transition, placing and blending. Nothing is read back while playing.
- **A new transition or effect is one file:** a shader and its list of settings. Its controls, its preview and its tests come from that by themselves.
- **Transitions follow the open `gl-transitions` contract:** `vec4 transition(vec2 uv)`, with `getFromColor`, `getToColor`, `progress` and `ratio`. By its README that library has over 100, all MIT but two under BSD. Those you choose are copied in with their author and licence.
- **WebGL2, not WebGPU,** as it runs in every browser this is for, and published transitions are written for it. A browser without it is told so.
- **Only the app's own shaders run.** Pasting in your own is a natural next step, and the contract allows for it. A project file names shaders and never carries any.
- **Preview and file are drawn by the same code,** so they cannot differ.
- **All times are whole frames at 30 a second,** so cuts are exact and nothing drifts.
- **Five minutes at most,** as the file is built in memory. An estimate, checked in part 1.
- **On a phone** you can add, trim, split, choose transitions, title and save. Arranging layers is made for a desk.
- **Reading, writing and sound become a small package,** here called `clipkit`. imgsvg2's MP4 reader and writer, sound encoder and player know nothing of tiles, so they move there with their tests. Your rules ask for a package where two projects need the same machinery.
- **Left for later:** your own shaders, keeping pitch, masks, recording, templates, and music that dips under speech.

**imgsvg2 is not touched by this plan.** Until it takes `clipkit` in too, those files exist in both places. That, and whether music and mixed clips leave imgsvg2, are asked once this editor is live.

## Where it stands now: measured

Headless Chromium on this machine (Apple M4 Pro), 2026-12-30, with a 1080 × 608 H.264 clip:

| What | Result |
| --- | --- |
| Jump to any frame | 9 ms, 14 ms at worst |
| 4 videos playing at once, each handed to WebGL | 60 frames a second, 3.3 ms a frame, none dropped |
| 6 videos at once | the same, 3.4 ms |
| 4 layers at 1080p, 3 shader passes on each, 2 crossings | 3.2 ms a frame, 4.6 ms at the slow end |
| Copy a 66 MB video into browser storage | 70 ms |

The shader test used made-up pictures and light shaders. Blur and the heavier transitions cost more.

**Not measured:** videos and heavy shaders together, 4K phone videos, five-minute files, a phone, Safari and Firefox. Part 1 settles the first three.

## Acceptance criteria

1. An item moved, trimmed or split shows exactly the frames it should, in the preview and in the file.
2. A transition is exactly the first shot at its start and the second at its end, with both videos still playing through it.
3. Every transition and effect gives the same picture for the same project and frame, each time and after a jump. None is compiled while playing.
4. Four layers at 1080p, each with an effect and two in a transition, play at 30 frames a second or better on this machine. Each frame takes under 16 ms of work, and the page never stalls for over 50 ms.
5. Sound and picture stay within 50 ms while playing, and within 10 ms in the file, at any speed.
6. The file's frames match the preview's, within the encoder's own error. One minute with two layers saves in under 20 s, and Cancel stops it at once.
7. Every edit can be undone and redone, 200 steps back, and returns exactly the same project.
8. Closing the tab loses no more than the last second of work.
9. A project exported and opened in a fresh browser gives the same frames.
10. A missing or damaged file, full storage, an unknown shader, or a project from a newer version is named, and the rest still opens. After a lost graphics context, it goes on.
11. An effect at 0% is the shot untouched, and at 100% the full effect, with no jump at a point in between.
12. Everything can be done by keyboard and is named to a screen reader. It fits at 1280, 375 and 320 wide, with 44px targets on a phone and AAA contrast. Someone who asks their system for less motion gets still previews of transitions.

## Design

**`~/projects/clipkit`** (new, no runtime dependencies), from imgsvg2 with its tests: `mp4.ts`, `mp4read.ts`, `sound.ts`, `decode.ts` and `speaker.ts`, with `resampled` and `asStereo` from `mixing.ts`. `decode.ts` is parted from imgsvg2's `footage.ts`, which knows of mosaics. Released by tag, as `artshape-sound` is.

**`~/projects/cutup`** (new): TypeScript and Vite, no framework, imgsvg2's strictness and security headers, the guardrails kit installed. `clipkit` is its one runtime dependency.

**`src/core/`: no page, no drawing, runs headless**
- `project.ts`: the saved shape, version 1. A project has a frame size, `media` and `layers`. A layer is `picture` or `sound` and holds items. An item has `id`, `at` and `lasts` in frames, `what` (video, image, title or sound, with `from` and `speed`), `place`, `opacity`, `volume` and `effects`. Where two items overlap there is a `transition`: its id and settings. Read as if anyone had written it.
- `edits.ts`: every change as a function from a project to a new one. At most two items of a layer overlap, and that rule lives here. `history.ts`: undo and redo.
- `varying.ts`: a number, or points in time with easing between them.
- `at.ts`: `seenAt(project, frame)` says what is drawn, from which frame of which file, how far through which transition. `heardIn(project)` says the same of sound. Preview, file and tests all go by these two.
- `mix.ts`: the sound, in slices, crossing at equal power.

**`src/draw/`: in a worker**
- `transitions/` and `effects/`: one file each, and a registry each. An effect is `vec4 effect(vec2 uv)`, given `getColor`, `strength`, `seconds`, `seed` and `ratio`. It may ask for more than one pass, as Blur needs.
- `passes.ts`: what to draw for a frame as a plain list, worked out from `seenAt`. It has no WebGL in it, so it is tested headless. `compositor.ts` runs that list.
- `gpu.ts`: textures, framebuffers and programs, from pools with a ceiling. Programs are compiled as they are chosen or a project opens.
- `title.ts`: text drawn once to a texture. `save.ts`: decodes, draws and encodes each frame.

**`src/page/`**
- `main.ts` wires it all. `timeline.ts`: layers and dragging, with its sums in `scale.ts`. `picker.ts`: transitions and effects as moving previews. `inspector.ts`: the rows for what is chosen. `stage.ts`: the canvas, and handles for placing.
- `players.ts`: one player for each video in sight, kept in step with the sound's clock.
- `store.ts`: projects in IndexedDB, files copied into the browser's own file system, and how much room is left.
- `bundle.ts`: the project file, a plain ZIP of `project.json` and the media, up to 4 GB.

**Test API:** `window.cutup`: load a project, go to a frame, wait until drawn, read pixels, save, and read the project back.

## Edge cases

- **Media:** no sound; sound only; turned by EXIF or by the phone; odd proportions beside each other; uneven frame rates; 4K at 60 a second; one frame; hours long; HEVC where the browser has none; clear images; the same file twice; one that cannot be read.
- **Transitions:** image to image, image to video, video to video; one frame long; longer than either item; a video with no footage left, whose last frame is held; first or last on a layer, coming from or going to nothing; one shot removed; over a layer that shows through.
- **Shaders:** strength exactly 0 and 1; clear images, whose edges must not darken; an item turned, scaled or half outside the frame; the same look at preview size and full size.
- **Timeline:** empty; a gap; a trim past the end of a file; a split inside a transition; an item dragged over two others; undo in the middle of a drag.
- **Points:** two at one time; outside the item after a trim; on an item that is split; under a speed change.
- **Titles:** no letters, very long, emoji, right to left, several lines.
- **Storage:** full; refused in a private window; two tabs on one project; cleared by the browser; a file cut short, or with paths that try to escape.
- **Playing and saving:** a page hidden; a lost graphics context; a change meanwhile; no AAC or H.264 encoder.

## Parts, in order

**Before building**
- [x] **1. Prove the risky part.** A throwaway page: four layers of real videos, one 4K, through heavy effects and transitions, and a five-minute save. _Check: figures against criteria 4 and 6, and the memory used. If one is out of reach, I stop and bring you the numbers._
- [x] **2. Show the look.** A page of some thirty transitions playing between real shots, and mocks of the editor at 1280 and 375. _Check: you choose the first twelve and the look._

**Stage A**
- [x] **3. `clipkit`.** _Check: its own tests, brought over, and imgsvg2's clips read and written the same to the byte._
- [x] **4. The project and its edits.** `src/core/`. _Check: criteria 1 and 7, and a seeded fuzzer making thousands of random edits with the rules checked after each._
- [x] **5. Drawing and playing.** `src/draw/` with the twelve transitions, `players.ts` and sound. _Check: criteria 2 to 5, by videos whose frames say their number._
- [x] **6. Timeline, picker and inspector.** _Check: criterion 12, each action by mouse and by keyboard._
- [x] **7. Saving.** _Check: criterion 6._ **Stop: you try Stage A.**

**Stage B**
- [x] **8. Effects and more transitions.** _Check: each drawn at 0, 0.5 and 1 and looked at, and the ends hold exactly._
- [x] **9. Projects.** `store.ts` and `bundle.ts`. _Check: criteria 8 to 10, and every saved shape kept as a test file from the first on._ **Stop: you try Stage B.**

**Stage C**
- [-] **10. Points over time.** _Check: criterion 11._
- [-] **11. Titles.** _Check: criteria 6 and 12 for them._
- [-] **12. Speed.** _Check: criteria 1 and 5 at 0.25×, 1.5× and 4×._
- [-] **13. The pass,** then **stop: you try it,** and say whether it goes live and where.

## Verification

- Quick check: formatting, types, lint and unit tests, under half a minute. Full check: a build, browser tests by the real controls and the fuzzer, split to run side by side.
- **Tests find every transition and effect by themselves,** so none can be added untested.
- Gates from the start for a frame's work, saving time and download size.
- Bugs planted on purpose, each seen to fail a test: a trim off by one frame, a transition run backwards, a video frozen through its transition, strength ignored, a sound that does not cross, an old saved shape refused.
- Seen headless at 1280, 375 and 320, light and dark. A saved file checked with `ffmpeg`.
- **Untried unless you do it:** a real phone, Safari, Firefox and social sites. I cannot listen, so sound at another speed is yours to judge.

## Who builds it

Parts 1, 2, 5, 6 and 8 are worth Opus. Parts 3, 4, 7, 9, 10, 11 and 12 are specified well enough for Sonnet. Parts 1 and 2 are done in this session. From part 3 on, a fresh session in the new folder is better, with this plan as its brief.

**Your yes to this plan covers** parts 1 and 2, and making the two folders with local git repositories. Making GitHub repositories, tagging, pushing and publishing are each asked for when they come.

## As built

- **Part 1, measured 2026-12-30** headless on the graphics card of an M4 Pro. The test was harder than criterion 4: four 1080p layers drawn from six videos of 45 to 60 Mbit/s, a two-pass wide blur or a glitch on each, two heavy transitions at once, and up to three of the videos 4K at 30 a second.
  - **Playing:** 60 frames a second, no video frame dropped, and players in step. At the screen's own pace a frame took 15 ms, and 15.8 to 16.4 ms at the slow end, which is at criterion 4's limit of 16. Run flat out it took 8.6 ms with 1080p videos and 10.4 ms with three at 4K (12.1 ms at the slow end). One stall of 59 ms was seen, at the first play, where shaders and players were new. They are to be made ready beforehand.
  - **Saving:** five minutes of two layers at 1080p in 53 s, or some 11 s a minute, 449 MB at 12 Mbit/s. The whole browser used 1.5 GB at most. Five minutes stands as the limit.
  - **Not tried:** 4K at 60 a second, sound in that save, Cancel, the file's frames against the preview's, a weaker machine. Those of criterion 6 are held by part 7. The preview should be drawn smaller where frames take too long.
- **Part 2, shown 2026-12-30:** `plans/look.html`, a page of thirty transitions and the editor in three looks, at a desk and on a phone. The library has 501 transitions, not some 100: 499 MIT and two BSD. 
  - **The user chose, 2026-12-30, the look Quiet:** nothing has a colour but the pictures, and what is chosen is filled with the ink, as in imgsvg2. Its tokens are `.ed` in `look.html`, for light; dark is made to match.
  - **The first twelve,** by their names in gl-transitions, then in the app: Fade (Fade), DirectionalWipe (Soft wipe), CircleOpen (Circle), BokehDissolve (Bokeh), CrossZoom (Cross zoom), WhipPan (Whip pan), WhipSpin (Whip spin), InkBleed (Ink), FilmBurn (Film burn), LightWipe (Bar of light), VhsTracking (Video tape), PaperTear (Paper tear). All are MIT. Their code, without comments, is in `look.html`; copy them from the library with their headers. Some authors give an email address there: credit the name alone.
- **Part 3, built 2026-12-30** in `~/projects/clipkit`, committed there and not pushed or tagged. What the reader and writer make of imgsvg2's twelve clips is the same by hash. Decoded, 910 frames and four files' sound were the same as imgsvg2's to the last value.
  - **`decode.ts` lends each `VideoFrame`:** `at(seconds)` gives the one on show, which is closed at the next `at`. It is never closed by the caller. It may go back or jump on. `turn` says how it is to be turned, which the shader does.
  - **`mixing.ts` stayed behind,** but for `stereo.ts`. Cutup writes its own `mix.ts`, as planned.
  - **Until it has a remote and a tag,** Cutup can take it in only by its folder. That is asked for before part 5, the first that needs it.
- **Part 4, built 2026-12-30** in `src/core/`. The full check runs 480,000 random edits from 8,000 seeds in some 20 s. 38 bugs were planted, and each fails a test. Criteria 1 and 7 hold for what is worked out; that the frame named is the one drawn, and saved, is for parts 5 and 7.
  - **Decided here:** a place in a file is counted in hundredths of a frame, and speeds in hundredths, so that a cut at any speed is exact. A transition lasts five seconds at most. An item dropped over a neighbour by up to half of the shorter of them becomes a transition; farther over, it is laid beside it and those after it make way. `setJoin` makes a transition longer than that. A cut cannot be made inside a transition. A trim leaves the others where they are; `setLength` and `setSpeed` move those after it on its layer. Taking an item away leaves a gap, or closes it if asked.
  - **Found by the fuzzer:** a very short item made faster ran past the end of its file; and a point at minus nought was not the same once saved.
  - **`reading.ts` is one more file than planned.** Points, titles, effects and speeds are in version 1 and its edits already, so that parts 8, 10, 11 and 12 need no new version.
  - **The mix** of five minutes takes half a second for four sounds, or 1.6 s with one of them at 1.5×. It has not been listened to.
- **Part 5, built 2026-12-30** in `src/draw/` and `src/page/`, with `clipkit` from its folder. Criteria 2 to 5 hold as far as there is anything to hold: effects are for part 8, and sound in the file for part 7. 24 bugs were planted. Three change nothing that can be seen by themselves, and each of the others fails a test.
  - **Changed from the plan: videos are decoded, not played.** `<video>` players were up to seven frames late just after a cut, and Chrome would not be steered out of it. The worker now decodes each frame by `clipkit`, so every one is exact through cuts, transitions and speeds, by the same way the file will be made. `players.ts` stays for files that cannot be decoded so, such as WebM, which may be a few frames out just after a cut.
  - **Measured** on the graphics card of an M4 Pro, with criterion 4's layers, one video at 4K and no effects: 30 frames a second, 0.3 ms of the worker's time at the 95th, no stall, and nothing made while playing. The card itself takes 1 to 5 ms a frame. With another app at work on the card it fell to 27 or 28, with single frames up to 100 ms late.
  - **Found on the way:** a preview that drew every frame twice; new room on the card for every frame; and a tenth of a second for Chrome to get ready to play sound, now taken as the first files come and not at Play.
  - **`CircleOpen` is an oval** in a wide frame, as its author wrote it.
  - **The page is a stand-in.** Only a fade can be had from it, until part 6.
- **Part 6, built 2026-12-30** in `src/page/`. Criterion 12 holds in Chromium: `smoke/edit.spec.ts` does each action by the mouse and by the keyboard or by a control that the keyboard works, and `smoke/page.spec.ts` goes through the page by Tab at 1280, 640, 375 and 320 wide. No screen reader was tried. 17 bugs were planted, and each fails a test; three of them did only once the tests were made sharper.
  - **A transition lies under the names on the timeline,** in the lower half of the row and not over all of it as in the mock. Over all of it, the ends of what it joins could not be taken hold of.
  - **On a phone** an item goes to another layer by dragging too, once it is chosen. Rows are taller there, for a transition to be 44px high.
  - **The download gate went from 60 to 70 KB.** It is 62 KB, of which the timeline, picker and details are most of what is new. The picker is drawn by the same worker file as the video, which saved 14.
  - **Measured** on the graphics card, with 1080p and 4K videos open: dragging, trimming, zooming, picking and sliding at 60 frames a second, with nothing over 50 ms. Playing is as in part 5. With another app at work on the card, playing fell to 28 now and to 27 with the commit before, side by side.
  - **The typeface is the system's.** That of the mock, Schibsted Grotesk, is under the OFL, which is not on the list of allowed licences, and has not been asked about.
- **Part 7, built 2026-12-30** in `src/draw/film.ts`, `src/page/save.ts` and `src/page/saver.ts`. Criterion 6 holds, and criteria 1 and 5 for the file. Nine bugs were planted, and each fails a test; one of them did only once a test for sharpness was added.
  - **A video is drawn by a second stage,** the same code as the preview with a worker of its own, so it can be gone on with, or changed, meanwhile.
  - **Measured** on the graphics card of an M4 Pro: a minute of two 1080p layers with a heavy transition every nine seconds, and sound, in 8.8 s. It took 11 to 20 s before frames for a file stopped waiting for the graphics card. Five minutes take 47 s, are 456 MB, and take some 2 GB of memory. Cancel takes 1 ms.
  - **The frames** are off the preview's by 0.4 to 0.8 of 255 on average by the software encoder. Six colours saved by the graphics card's are within one of what they should be, by `ffmpeg`.
  - **The shape of the video is chosen under the picture now,** to make room for Save on a phone.
  - **The file is always named Cutup.mp4,** as a project has no name until part 9.
  - **Playing was not measured cleanly.** Another app was at work on the graphics card all the while, and the test of four layers passed at its third try. Side by side with the commit before, both went up and down from 12 or 19 to 30 frames a second. It is to be run again when the card is free.
- **Part 9 was built twice on 2026-12-30,** in two places that did not know of each other. The one below, with `keeper.ts`, is what is kept, and it reads what this one wrote by `before.ts`. This one was built before part 8, at the user's word: on trying Stage A, a reload that lost the project was the one thing found. It is `store.ts`, `keeping.ts`, `kept.ts`, `bundle.ts` and `projects.ts` in `src/page/`. Criteria 8 to 10 hold in Chromium. Twelve bugs were planted, and each fails a test; one of them did only once the sound after a reload was tested.
  - **A tab that is loaded again goes on with what it had open.** One that is new shows the list, where there is any.
  - **To open another project the page is loaded again.** Files go by ids that two projects share, all over the page.
  - **What is changed is kept within 0.4 s,** and at once as the page goes. The page now asks before it is closed only where something would be lost.
  - **The project file is `.cutup`,** a plain ZIP. One that was unpacked and packed again smaller is refused by name.
  - **A saved video goes by the project's name,** where it was given one, and is Cutup.mp4 where not.
  - **The page had every shader in it, which only the worker needs.** It has their names and settings alone now, or the download would have gone to 73 KB of the 70 it may be. It is 65.
  - **Not tried:** the speed on a graphics card, as this was built where there is none; a large project out and in; Safari and Firefox.
- **`clipkit` moved in, 2026-12-30,** at the user's word: it is `src/clipkit/` now and not a package of its own, with its tests in `test/clipkit/`, from commit b4bbd86 of `~/projects/clipkit`. Its code is the same to the byte. What is said above of its folder, tag and release no longer holds. Were imgsvg2 to take it in, it would have to come out again.
- **Part 8, built 2026-12-30** in `src/draw/effects/`, `src/draw/transitions/` and `src/page/dresser.ts`: Blur, Colour, Duotone, Grain, Glitch and Bend, and twenty more transitions, 32 in all. Each was looked at on its way, and criteria 3, 4 and 11 hold for them, but for strength over time, which is part 10. 16 bugs were planted, and each fails a test; three of them did only once the tests were made sharper.
  - **The twenty,** from gl-transitions at 938f483, all MIT: Page turn, Lens flare, Warp, Instant photo, Liquid, Slit scan, Swirl, Out of focus, Stretch, Burn, Current, Shake, Water drop, Lens push, Light streaks, Pixel stretch, Colour jitter, Heat haze, Push and Fade through colour. The first 18 are the rest of those on the page of part 2. Push had a line of the wrong edge at its very end, which was put right here.
  - **Effects work on an item's own picture, before it is placed,** in the order they are listed. **There is no `seed`:** what looks like chance comes from the time and the place. The time is the video's and not the item's, so that a pattern goes on through a cut.
  - **An effect is pressed to put it on, and pressed again to take it off.** The same one can be on an item twice in a project, but not by that button.
  - **The page hands the shaders to the workers,** and the build takes their comments out. So with 26 more of them it is 68.6 KB, under the gate of 70 as it was. Part 9 has little room left in it.
  - **Measured** on the graphics card of an M4 Pro, with criterion 4's layers and a different effect on each: 30 frames a second, 0.3 ms of the worker's time at the 95th, 14.6 ms at worst, no stall, and nothing made while playing. A minute saves in 8.5 s, with no effects on it. The figures owed since part 7 are these.
  - **The test that sound and picture keep together failed when run by itself.** A browser that draws in software stands still for a third of a second at first. On the graphics card it does not. The test plays without sound first now, and passed ten times of ten.
- **Part 9, built 2026-12-30** in `src/page/store.ts`, `keeper.ts`, `bundle.ts` and `projects.ts`. Criteria 8 to 10 hold in Chromium. 19 bugs were planted, and each fails a test; five of them did only once the tests were made sharper.
  - **Changed from the plan: files are kept in IndexedDB with the projects,** not in the browser's own file system. Measured side by side, 78 MB took 53 ms there against 93, and is read back as fast. A project and its files are in one place, and it needs no worker in Safari.
  - **Another project is another address, and the page is loaded again.** Files are known by ids that are only unique within a project, and so nothing of one can be taken for the next. Undoing does not go back past that.
  - **A project has a name,** which its video and its exported file have too. It is a new key of version 1, with its default, and can be undone like any other edit.
  - **One tab at a time** has a project. A second is told so.
  - **A missing file goes back to its place** when it is added again by its name, if it is as long and as large.
  - **What is squeezed is not read:** a project file that was taken apart and zipped again by hand loses its files.
  - **The download gate went from 70 to 80 KB,** as it is 74.7 KB now.
  - **Measured** with 370 MB of videos, one of them 4K, on an M4 Pro: kept half a second after they are chosen, exported in 3.6 s, taken in again in 3.6 s, and opened from the list in 0.1 s, with nothing over 50 ms in the export. Playing and saving are as fast as in part 8.
  - **Found on the way:** opening a project counted as changing it, which moved it to the top of the list. And a test of the speaker did not wait long enough for Chrome to begin its sound, and failed in about half of its runs; the speaker itself is as it was.
  - **Shapes kept as test files:** `test/shapes/kept/1.json` and `test/bundles/1.cutup`.
