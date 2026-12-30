# Cutup: working on it

Takes images and videos and moves between them with shaders, in the browser. The README says what it is, `plans/` says what is
built and what is not, and this file says how it is changed. So far files go in, are lined up with a
transition between each, and play. There is no editor yet, and nothing is saved.

Read guardrails/GUARDRAILS.md before changing anything: @guardrails/GUARDRAILS.md

## Commands

    npm run check:quick    formatting, types, lint, unit tests and 150 seeds of the fuzzer (the pre-commit hook; ~6 s)
    npm run dev            the page, served by Vite
    npm run smoke          a build, and the browser tests against it, WebGL done in software (~25 s)
    npm run speed          a build, and how fast it plays on the real graphics card (~20 s; `ffmpeg` makes its clips the first time)
    npm run check          the quick check, the smoke tests, 8,000 seeds of the fuzzer, and the speed (~75 s)
    npm run fuzz           those seeds alone; `npm run fuzz -- 1-50000` for more
    npm run format         the formatter, writing: by hand, never by the hook
    mutate                 no mutation tool: bugs are planted by hand
    audit                  `npm audit --audit-level=high`, not yet a script
    updates                by hand, monthly, a commit each, the audit first
    sh guardrails/next     where every plan in plans/ stands, and what comes next

On npm 10.9 adding a package can fail with `reading 'edgesOut'`, which is npm's own fault: use `npx npm@11 install`. Playwright is
pinned to a version whose browser is on this machine. `clipkit` is taken in from `../clipkit`, which has to be there.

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
- `src/draw/` makes a frame, in a worker, on one WebGL2 context. Lint keeps the page out of it.
  - `transitions/`: one file each, by the contract of gl-transitions and nearly as its author wrote it. `shader.ts` reads its name, its
    settings and their limits out of its comments. `transitions.ts` is all there are, and has a fade for one that is not known.
  - `passes.ts`: what `seenAt` says, as a plain list of what to draw. `compositor.ts` draws that list. All colours in it are multiplied by
    how solid they are, but inside a transition that says `Alpha: straight`. Sizes are in pixels of the whole frame, however small it is drawn.
  - `reels.ts`: the frames of videos, each exactly the one for its moment, by `clipkit`'s decoder. One reel for each item in sight and
    each that will be within two seconds, which stands ready at its first frame.
  - `draw.worker.ts` and `messages.ts`: the worker's end, one message after another. No more than one frame is on its way on the graphics card.
- `src/page/` is the page.
  - `playing.ts`: the one clock. The sound leads it, and the picture eases to that. `stage.ts`: has the worker show a moment, held or as it
    plays, and draws smaller where it cannot keep up. It is drawn once for each frame of the project, not of the screen.
  - `players.ts`: a `<video>` for each item whose file `clipkit` cannot read, such as a WebM. It goes by itself and is steered, so it can be
    a frame or two out as it plays. Held still, it is exact.
  - `sound.ts`, `sound.worker.ts`: what can be heard in a file, and the mix. `spans.ts`: which parts of which files that needs decoded.
  - `files.ts`: what a file is. `api.ts`: the test API. `main.ts` and `style.css`: only what part 5 needed to be tried by.

## Model features

- **An edit:** `setLength` in `edits.ts`: find, clamp to what can be had, and end with `put`, which sees to transitions and refuses what
  breaks a rule. Then an action in `edit()` in `test/fuzz.test.ts`, with what ought to be true of it alone, and its name in the list there.
- **Something more to say of an item:** `opacity`: `Item`, `itemOf` in `reading.ts` with its default, `varied` in `edits.ts` if it
  varies, and `shown` in `at.ts`. A file written before it goes on being read: `test/shapes/`.
- **A transition:** `InkBleed.glsl` in `src/draw/transitions/`. `// Name:`, `// Author:`, `// Alpha: straight` if it works on colours not
  multiplied, and `// @range(least, most) Words` or `@switch`, `@direction`, `@spot`, `@color` over each `uniform type name; // = usual`.
  Every test takes it up by itself. Its author goes in `public/licences.txt`, by name alone. An id given out is kept.
- **A new version of the shape,** only where a default will not do: `VERSION`, and a step in `reading.ts` from the one before.

## Test API

`window.cutup` (`src/page/api.ts`): `open(files)`, `project()`, `load(project)`, `go(frame)`, `pixels()`, which says the frame it is of, `playing`,
with the clock and the mix, and `stage`, whose `see` draws anything at all, `lose` takes the graphics card away, and `state` says how long
frames took. `smoke/app.ts` has the rest: the clips in `smoke/clips/` say their number in eight bars, light or dark, and `numbers` reads it.

The core is called directly. `test/scene.ts` sets up layers from spans and writes them down in a line. `test/rules.ts` is what
must be true of every project, and works out what is on show the long way round: it shares nothing with the code but the shape. A failing
seed says its number and its last edits, and `npm run fuzz -- 14-14` does it again. `test/shapes/1.json` is a project as version 1
wrote it, and is never written again.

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
- **Playing:** through a cut and a transition; at another speed; changed, or gone about in, meanwhile; to its end, and again; a file only a
  player can read; one that ends early; the graphics card lost, held or playing; the page resized; something else using the card.
- **Pictures:** another of a different size under the same item; one on its side; pixels that are not square; an SVG with no size.
- **Titles:** no letters; 500 of them, ending in half an emoji.

## Gates

| Figure                        | Budget      | Baseline kept in | Tolerance | Held by                |
| ----------------------------- | ----------- | ---------------- | --------- | ---------------------- |
| what version 1 is read as     | none: exact | `test/shapes/`   | none      | `test/reading.test.ts` |
| rules broken by random edits  | 0           | none             | none      | `test/fuzz.test.ts`    |
| frames shown, of 30 a second  | 29          | none             | none      | `speed/play.spec.ts`   |
| a frame's work, at its 95th   | 16 ms       | none             | none      | `speed/play.spec.ts`   |
| the longest stall as it plays | 50 ms       | none             | none      | `speed/play.spec.ts`   |
| scripts and styles, gzipped   | 60 KB       | none             | none      | `smoke/page.spec.ts`   |

The speed is of four layers from six videos at 45 to 60 Mbit/s, one of them 4K, with two heavy transitions at once. It has three tries, as
anything else that uses the graphics card slows it. Work is the worker's own time and its wait for the frame before, not the card's own.
Saving time has a gate from part 7 on.

- **Audit threshold:** high and critical fail; moderate is reported; an exception is written with why, and looked at again within
  90 days.
- **Allowed licences:** MIT, BSD-2-Clause, BSD-3-Clause, ISC, Apache-2.0, 0BSD, Unlicense; anything else asked about by name.
- **Surviving mutants:** no mutation tool yet.
- **Accepted findings:** none yet.

## Done, here

A unit test whose expected frames were worked out by hand, the fuzzer doing the new thing too, a step in `smoke/` by the real control, bugs
planted and seen to fail, `npm run check` green, and the page looked at headless at 1280, 375 and 320.

## What is not held

- That the frame drawn is the one saved is for part 7. Titles and effects are in a project and not drawn yet: parts 11 and 8.
- Nobody has listened to the mix. It is held to by numbers alone, and so is how near the picture is to it: headphones are not tried.
- Chromium alone, on one machine. No Safari, Firefox or phone, whose decoders may give fewer frames at once.
- A frame that is new as the project is changed while it plays may be one behind, which nothing can see.
- The first files to come stall the page for a tenth of a second, as Chrome gets ready to play sound.
- How long an edit takes with 300 items on a layer has no gate.
- There is no CI, mutation tool or licence script.

## How a change lands

The rules are guardrails/GUARDRAILS.md's _Landing a change_. This project's answers:

- **Merge style:** a merge commit
- **What an agent may do without asking:** nothing
- **Stale after:** 30 days

There is no remote yet, and no release.

## Who uses it

Nothing. It takes in `clipkit` (`~/projects/clipkit`) from its folder until that has a remote and a tag, so it cannot be built elsewhere yet.
