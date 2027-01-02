# Cutup: working on it

Takes images and videos and moves between them with shaders, in the browser. The README says what it is, `plans/` says what is
built and what is not, and this file says how it is changed. So far files go in, are put
together on a timeline with transitions, effects and cards of words, play, and are saved as an MP4. Projects are kept in the browser, and go out and in as one file.

Read guardrails/GUARDRAILS.md before changing anything: @guardrails/GUARDRAILS.md

## Commands

    npm run check:quick    formatting, types, lint, unit tests and 250 seeds of the fuzzer (the pre-commit hook; ~6 s)
    npm run dev            the page, served by Vite
    npm run test:browser   what `src/clipkit/` has the browser's own decoders do, in Chromium with no window (~4 s)
    npm run test:slow      all that is heard in sound, and all that is not, on the processor (~5 min)
    npm run smoke          a build, and the browser tests against it, WebGL done in software, those of playing by themselves at the end (~1 min)
    npm run speed          a build, and how fast it plays, is edited and is saved on the real graphics card (~45 s; `ffmpeg` makes its clips the first time)
    npm run check          the quick check, the slow tests, both kinds of browser tests, 8,000 seeds of the fuzzer, and the speed (~4 min)
    npm run fuzz           those seeds alone; `npm run fuzz -- 1-50000` for more
    npm run format         the formatter, writing: by hand, never by the hook
    npm run serve          the built page at the one address where an assistant looks for it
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
    default here. `look.ts` reads what a card looks like, and `loose.ts` has what both go by.
  - `edits.ts`: every change, from one project to a new one. What cannot be done gives back the very same project.
    A new video fills the frame, by `fitFor`, unless all others of its project go in it whole.
  - `blocks.ts`: several items moved, copied or pasted, on any layers, and as they are to each other after it. It puts them in by `among` in `edits.ts`.
  - `tools.ts`: fades, the sound taken off its picture, punching in, a layer that goes quieter under speech, and music, which ends with the picture and goes on doing so
    by `withMusic`, which the editor runs after every edit. A sound that was just made goes in by `scoreWith`, in the place of the music there is, or by `addEffect`, where the line is. `silences.ts`: finds what is quiet in an item
    and cuts it out, or out of all that is spoken by `cutAll`, which takes along what lies over it. `fades.ts`: how loud a fade is. An item that was cut inside one says how much of it is over, or still to come.
  - `shapes.ts`: where an item is in each shape, and by `liesIn` how: a video that is to `fill` covers a shape near its own, and is whole in any other with its edges going on round it, which `draw/compositor.ts` draws. One that is to `cover` always does. `shapes` of an item has those in which it lies by itself, with all of its place there. **Where an item is
    is asked of `placeIn` alone,** and changed by `placed`, which knows of the shape on show.
  - `history.ts`: undo and redo, 200 steps, with a drag as one.
  - `varying.ts`: a number, or points between which it goes. Points are by the frames of their item, and may lie outside it after a trim.
    What goes all through an item, whatever that comes to last, says so by `ends` at its last point, and `lasting` in `edits.ts` stretches it.
  - `motion.ts`: how an item moves and its effects change: what is ready-made, points of one's own, and `placedAt` and `effectAt`, by which the page sets
    all of it for the moment the line is at. **All that varies in a track, its place with how solid it is or one effect, has its points at the same moments.**
  - `moments.ts`: what an item has for a while, `{ id, at, lasts }` by the frames of the item, as points are. `varied` in `edits.ts` has them go along with every edit, by `carried`, so **no edit has to know of them.** One may lie outside its item after a trim.
  - `spots.ts`: a spot of a clip, a place in its own picture from 0 to 1, and where that is in the frame, by `laidIn`. **The preview, the passes, zooms and what is pressed all go by this one sum.** It can lay a clip in a part of the frame, by a `Pane`, as if that were all of it.
  - `zoom.ts`: a clip that goes in to a part of itself for a while, `zooms` of an item, each a moment with a box in spots. Where that puts the picture is worked out for each frame by `zoomedAt`, over where it is anyway, and `shown` in `at.ts` alone asks it. How many times larger it is then is `larger` of what is shown.
  - `recordings.ts`: other recordings of what an item shows, `recordings` of it, for the shapes each suits better. Which one a shape has goes by their forms alone, and nobody chooses it. Sound, captions and times are those of the first, and `by` says how much further into its file another is, so **no edit has to know of them.**
    **What is seen of an item, and what is gone in to or drawn on it, is asked of `seenIn`,** which has it as it is in the shape on show, and zooms and marks are put in by `withOwn`. All pieces of one clip in one shot hold the same ones. Which files an item needs is asked of `filesOf` in `project.ts`.
  - `cropping.ts`: the part of a clip that one shape shows, by a box on it that has the form of the frame. It is kept as where the clip is in that shape and as nothing of its own.
  - `marks.ts`: arrows, circles, boxes and underlines on a clip, `marks` of an item, each a moment that goes from one spot to another. `marksOn` has what there is to draw at a frame, as shapes, after the zoom has been worked out. Their lines are made uneven by rough.js, **from the id alone and at the size the clip has with no zoom**, or they would be others at each frame, and are as
    wide as they are in the frame and not in the clip. Here `marks` are these: those of movement are points, and a `Mark` in `cards.ts` is the sign of a pack.
  - `panes.ts`: several clips in one picture. `panes` of an item has the part of the frame it lies in, in each shape, and all else about it goes by that part as if it were all of the frame. **Which layout it is in is kept nowhere:** `layoutOf` tells it from where the parts are, and `membersOf`
    which items are in it together, one of each layer. `layOut` has an item in another, with an empty place for each clip there is none for, and `whyNot` says why it cannot be. A side that two parts share is one for `setSide`, and moves for both, in the shape on show alone.
    In `reveal` there are no parts: the one in front has the effect `Reveal`, whose edge goes over it.
  - `grading.ts`: the colours of a whole video: one look over all of it, which a pack can say, and clips evened out. No item says any of it: `gradingOf` works it out, after the item's own
    effects, as settings of the one shader `Grade`. Cards have none of it, nor has an item that is `ungraded`. A look is kept as its settings and not by a name, so those that are ready-made can be changed.
    `toneOf` measures how light a clip is and which way its colours lean, by the same sums as the shader, and that is kept as `tone` of the file. `baked` puts all of it on the items, for the picture of a project.
  - `at.ts`: `seenAt` and `heardIn`: what there is to see at a frame, and to hear in all of it. The preview, the file and the tests go
    by these alone. `layersAt` is what is seen without the caption.
  - `cues.ts`: what is heard by itself as one shot becomes another and as a title comes, by `cuesHeard`, which `heardIn` has after what the layers have. It is on no layer, and goes along with every edit.
    Which kind goes with which transition is in `BY` there, by the ids of the shaders; soft ones have none. `cues` of a project turns all of it on, `cue` of an item has another kind, or `none`, and `cue` of a file says which
    kind it is, what in it falls on the cut, and how loud it is played. No sounds of that sort come with Cutup. It is mixed after music has made way, or it would count as speech.
  - `takes.ts`: music and effects that a model makes from words: what can be asked for, by which the page and the server both go, what there is to begin from, what can be done with one that is there, by `base` of a wish, and, by `hitOf`, what in an effect falls on the cut and how loud it is played.
  - `backdrop.ts`: the background there is wherever a voice is heard with nothing to see, by `backdropsIn`: the title card of the pack with only its bars and its series, which `cardOf` makes. It is
    nowhere in the project and cannot be chosen: `seenAt` alone adds it, and it goes as soon as there is a clip. Behind parts of the frame it is `BEHIND`, which has no lines but those of a pack.
  - `script.ts`: what is said and seen, shot by shot, and about how long it takes to say. An item's `shot` can be of one that is gone.
    Its `part` is what it is for, the hook or the close, and in the chapters it has none. **The hook is always first and the close last,** which `placedIn` and `lifted` see to for whatever puts
    a shot in or takes it out. One with `chapter` begins one, by that name, or by its number where that is empty.
  - `outline.ts`: what the videos of a series are made of, `plan` of a pack, or `STANDARD`: its parts, what goes in each and how long it is. **Nothing done to a video changes it.** It is set in Settings and put in the pack by `keepPlan` in `packs.ts`.
  - `plan.ts`: how a video stands to that, by `planOf`: for each part where it is to be, by `due`, what there is of it, and after its chapters those the video has more, with no `due`. `without` of a project has the parts it is to do without.
  - `fitting.ts`: which shots of a script that says nothing of it could be which part of the plan, by `fitOf`: by where they are and how long they take to say, and never by what they say. It is offered by `isOffered` and done by
    `fitted`, which moves no shot. `fitter.ts` in `src/page/` has it in the script.
  - `hooks.ts`: ready-made ways to begin, each with blanks, which `planning.ts` in `src/page/` offers where a hook is missing. Only the words that come of one are kept.
  - `aloud.ts`: by which voice, how fast and with what pauses the script is read, for all of a project, and which shots were read otherwise. A voice says how it was read.
  - `voice.ts`: what the shots say, as sounds: where each goes, what makes way for it, and which are still to be read. A file that is one has `voice`, with
    the words that were said and where in it each part of them ends.
  - `rereading.ts`: a shot that another voice reads, or the same one at another speed, in a video that is laid out. All that is on the timeline goes along with the words, and the captions with it,
    but not where the words are others or somebody recorded one of the two. A clip shows more of its file, and goes slower only where there is no more.
  - `captions.ts`: what is said, as words on the picture. A caption belongs to the file it is said in, by its place there, so that an item takes its captions along
    whatever is done to it. `fromscript.ts`: captions begun as the words of the script, by a guess at when each is said.
    `fromspeech.ts`: captions written down from what is heard: which parts of which files are listened to, 27 s at most at once and cut where it is quietest, and words with times
    made captions by the rules of `fromscript.ts`. What a voice of ours read is known, and is not listened to. The times of single words are kept as `words` of the file.
  - `again.ts`: a video begun as another was, by `again`: an item of the kind `empty` where each clip was, as long and as laid as it, and the words of each shot as `like`, which go as something is said there. **An empty place is never seen**: `layersAt`
    leaves it out, and behind it is the background, by `placesIn` of `backdrop.ts`. What has one is asked of that alone. A file goes in one by `fill` in `shots.ts`, which `film` does for its shot, and the title waits for the first words by `titledAfter` in `plan.ts`.
  - `mounts.ts`: a frame round a clip, as `mount` of an item: a browser window, a phone, or round corners alone. `mountOn` says where it is in the part of the frame that the item has, and what of that is left for the clip, **which is the `pane` of what `shown` in `at.ts` gives**, so that
    zooms, places and effects go on inside it and know nothing of it. Its colours are there, in `NEUTRAL`, and are no pack's. What is drawn of it is `shapesOfMount`, by `draw/card.ts`, once for all clips that have the same. `mounting.ts`: puts one on and takes it off. One that is in no layout has a part of the frame that
    goes by the form of its file, by `inFrame` in `panes.ts`, until somebody changes that, which `isOwn` tells by where it is alone.
  - `following.ts`: captions that go by the words as they are said: the ways there are, and which word of one is said at a frame. `words` of a file has when each word in it is said, for a voice that
    reads and any speech that was listened to, by `putWords`. A caption's words are matched to those, and what is not known is shared out by its letters. `follows` of a project goes before that of its pack, and `none` is one.
  - `weaving.ts`: the script and the captions as one thing, by `woven`: under each sentence of a shot the captions that say it, by their words, and those of no shot by their time. Beside them is what comes on the screen meanwhile, as `sights`: each item, and the background of a shot that has only a voice. Nothing of it is saved.
  - `sitting.ts`: where captions are: how their lines lie, and how far down they are. One goes by its own `sits`, then by that of the project, then by its pack, whose `across` is how lines
    lie and whose card is how far down. `sat` moves that card. With nothing said they are centred, near the bottom.
    `heights` of a project puts all of them at any height, by itself in each shape, until a place is chosen by name. **The first line of every caption is at the same height,** however many there are.
  - `shots.ts`: from the script to the timeline. **The `shot` of an item is the one link between them,** on any layer. `film` puts a file on for a shot and `lineUp`
    all of them in order, by one sum, `arranged`, so that lining up twice is as once. Voices, and what lies over a picture, go along.
    A shot that is heard is cut to and from other shots, and is brief to and from a card. `voicedInLine` keeps a video that is lined up so as a voice comes.
    The first clip or voice brings the title and the credits, by `opened` for a voice, and `withTitles` puts in those that are missing. A script that is only read aloud is lined up too, as long as those cards are all there is to see.
    `stretches` says where each shot is on the timeline, and `stops` where one is gone to from shot to shot.
  - `outcome.ts`: what something done to all of a video comes to, in a few words, from the two projects alone: said before the video is lined up, and after.
  - `steps.ts`: the steps from nothing to a saved video, how each stands, and which is next, all worked out from the project alone. `checks.ts`: what is said
    before one is saved: black, silence, a shot that is not in it, words over a picture, nothing round one. What only a drawing tells is worked out there too,
    of moments that `checking.ts` in `src/page/` draws small, once on black and once on white.
    Each has a kind: an error is missing from what is saved, a warning may be wrong with it, and **a suggestion is advice, by which nobody is to think their video broken**. `fineOf` says what is as it should be.
    `letting.ts`: what of them somebody has let be, as `letBe` of the project, by the id of the check and how much there was of it, so that more of it is said again. `worth.ts` in `src/page/` lists them, in the details and on Save.
    How it begins, what stands still and that it has no captions are said too, and each leads to where it is put right. `stills.ts`: every stretch in which nothing that is seen moves.
  - `mix.ts`: the sound as one piece, a second at a time. Where a layer goes `under` the rest, that is mixed first, and `under.ts` says from it how far down to be.
  - `turns.ts`: where music changes, as a part begins or ends, drums come in or leave off, or a cymbal is struck, from the sound alone, each with how much it stands out. What goes round and round is no change. `onturn.ts`: those of a project, as `turns` of the file,
    of which the `marked` that stand out most are marked. **What is marked is asked of `turnsOn` alone.**
  - `onmusic.ts`: all cuts moved to those at once, by `fitToMusic`: as many as can be, by as little as can be. The one before ends and the one after begins sooner or later, so nothing else moves, a cut beside one may make way for it, and a clip that has no more to show goes slower, but never one that is heard. It says what it did, and what stays and why. A cut is the middle of its transition, by `cutAt`. Arranging from the script puts pictures back by what is said, so this comes after it.
  - `beats.ts`: where the beats of a sound are and which begins a bar, from the sound alone, or nothing where none are clear. `onbeat.ts`: those of a project, kept as `beats` of the file by their places in it, so that music takes them along;
    an empty list means that it was listened to and has none. Which frames of the video they are at is asked of `beatsOn` alone.
  - `pace.ts`: how fast a video would go that is cut to music, at its changes or every so many beats, before there is any video.
  - `loudness.ts`: how loud a mix is, by the standard the sites go by, and `evening`, which makes a video that is saved as loud as every other, with its peaks alone held down. The preview is not turned.
  - `saving.ts`: what can be chosen of the files: how many bits and how large a picture fit in how many megabytes, the captions as SubRip, and what the cover is of. What was chosen belongs to the browser, by `wishes` in `saver.ts`, and not to the project.
  - `tracks.ts`: what is left out of one file: the picture of a layer, its sound, or what comes with transitions, by `partsOf`, which gives the project **as it is seen and as it is heard**, as a voice that is muted keeps its captions and the background behind it.
    Both are as long as it was. Nothing of it is in the project or remembered past a reload. `tracking.ts` in `src/page/` has its rows in the window of Export.
  - `cards.ts`: the cards there are, a title, credits, a name strip, credits that roll by, a line that runs along, and that of captions, which is not put in by hand, and where each thing on them goes in each shape. A `title` item is a card.
    `pack.ts`: the colours, fonts and words that all the cards of a project share, what a pack is, and `offered`, by which alone the panels leave out
    what the pack that is on does not have. `dress.ts`: puts a pack on, takes it off, and brings a file of it. `alike.ts`: that, and its transitions and `joins`, how long they take, on a video that is there already, for many at once. A pack can have a look of its own for any card, and cards of its own,
    so **what a card looks like is asked of `cardOf` alone.** `packing.ts`: every change to a pack, as `edits.ts` is of a project. `brief.ts`: the text that asks an assistant for a pack, and what is read of its answer. A project has a copy of its pack. `lines.ts`: words in a box, whole and as large as goes.
  - `figures.ts`: cards that are drawn from what is typed on them: charts, a big number, lists, steps, a poll, a quiz, a table, a calendar, a countdown, a conversation, code. Each is worked out there as plain shapes, by `shapesOn`, for the page to
    send along and `draw/card.ts` to draw, so that nothing of it is known in two places. `MORE` is all there are. No pack has them, and each is in the colours and fonts of whichever is on, but one that a pack has under the same id goes before.
    They come by `build`, which no other card can have, and by nothing else: they have no words that come or leave by themselves, which `isDrawn` in `edits.ts` is asked.
  - `figuring.ts`: what those are put together from. `mapped.ts`: the map, which goes in from the world to the places that are typed. `atlas.ts`: where places are, read out of `atlas.data.ts`, which
    `build/atlas.mjs` writes and nobody else. An outline of thousands of points is one `path`, the same for each frame, and only where it lies differs. `labelled.ts`: a picture with names that point at its parts. Where each points is in the text
    of the card, as `30, 20: The handle`, and `labelling.ts` in `src/page/` has the dots that are moved there. What either lacks, a place that is not known or the picture, is said by `checks.ts`.
  - `appearing.ts`: how the words of a card, or of all captions, come on: the ways there are, how far on each letter or word is at a frame, and how it lies then.
    `appears` of a title is its own, and that of a project is for its captions. It begins once the card has wholly come. `seenAt` says `arriving` meanwhile, and nothing after.
    `leaves` is how they go, by the same ways turned about, in `pieceAt`, and a way with `keeps` goes round and round, piece by piece. A pack can have both for a card, in its start.
  - `going.ts`: the ways of a card to move for as long as it is there, by how much of it is over: across, up as credits do, along in one line, a part at a time.
    A card that is cut has how long it was, in `whole`, and goes on in both. It also says how long one has to be to be read. `listing.ts`: who did what, a line each, as credits.
  - `library.ts`: a clip that is kept for any video, the one list of those and of the clips of all packs, and what a search finds in it. `part` of one is what of its file it is, and `folder` is a name alone: there is a folder for as long as a clip says so. A clip is persisted
    as a project is.
  - `journal.ts`: what was posted, where and when, and its numbers on each day they were read. Persisted as a project is. It lies in the browser and in a file, so **what
    is kept is always joined, by `join`, and never written over**: of each thing the later one is taken, and what is deleted leaves its id for good.
  - `post.ts`: the words that go with a video where it is posted, set out from its script by `postOf`, with the times of its chapters for YouTube, or why there are none. **It writes no word of its own.** `post` of a project has what somebody
    changed, by place, and until then there is none. What was posted is `says` of a post in the journal.
  - `face.ts`: the one moment that a project is known by in the list, its first with more than a card, as a project of only that.
  - `doing.ts`: the edits an assistant can ask for, by name, in seconds and with ids, all of a list or none of it. **What cannot be done says why,** and what is so
    already says that. `asking.ts`: what each takes, and what is refused of what was given. `telling.ts`: a project in plain words for one, and what is different between two.
  - `clear.ts`: what the apps of phones lay over a video of each shape. `guide.ts` in `src/page/` shows it on the picture.
- `src/draw/` makes a frame, in a worker, on one WebGL2 context. Lint keeps the page out of it.
  - `transitions/`: one file each, by the contract of gl-transitions and nearly as its author wrote it. `shader.ts` reads its name, its
    settings and their limits out of its comments. `transitions.ts` is all there are, and has a fade for one that is not known.
  - `effects/`: one file each: `vec4 effect(vec2 uv)`, with `getColor`, `getFirst` (before the first of its passes), `getSoft(uv, across)` (the average
    over so many dots, for one that says `Levels: on`), `strength`, `seconds` into the video, `ratio`, `dots` and `pass`. `effects.ts` is all there
    are, and one that is not known does nothing. They work on the item's own picture before it is laid, so one that is turned has its effect turned too.
    One at no strength is not run at all. What needs chance makes it from `seconds` and the place, so that a frame is always the same.
    `Grade.glsl` is the one that grades. Its curve is worked out again in `curve.ts`, to be drawn on the page, and a test holds the two to each other.
  - The page hands the shaders over, in `ready`, and the workers have none of their own, or each would be downloaded twice. The build writes them
    as short as they can be, by `build/squeeze.ts`, which keeps what `shader.ts` reads of them and the names that are not their own.
  - `passes.ts`: what `seenAt` says, as a plain list of what to draw. `compositor.ts` draws that list. One that lies in a part of the frame is cut off there by the dots of the picture, with nothing soft, or what is behind would be seen along where two meet. What goes on round a clip is drawn small first and then laid, or a tall video would take six times as long to save. All colours in it are multiplied by
    how solid they are, but inside a transition that says `Alpha: straight`. Sizes are in pixels of the whole frame, however small it is drawn.
  - `card.ts`: draws a card to a picture as large as the frame, and again only when what it says or how it looks has changed. The page hands over
    its fonts and pictures by `handOver` in `stage.ts`, before the first frame that is to have them.
    A card whose words are coming is laid once, and only they are drawn anew for each frame.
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
  - `sound.ts`: part of a file's sound decoded, and a mix encoded. `stereo.ts`: left and right at 48,000 moments to a second. `speaker.ts`: plays a mix. `wav.ts`: writes sound of one channel.
- `src/looks/` has the looks that come with Cutup, for whoever has no pack: `looks.ts` is all there are, each a pack, with one file each but for the first three. `kit.ts` has what they are put
  together from, and how their words move, by `moving`, and `files.ts` their files: the fonts in `fonts/`, which come as those of voices do, and the pictures in `art/`, which are our own. One is kept among the packs as it is first put on, and is as any other from then on. Only `packs.ts` and `looks.ts` in `src/page/` know of them, so they
  can be taken out again. What was typed on one goes along to the next pack, by `isReady` in `pack.ts`, as none of them says words of its own.
- `src/voices/` has the voices that read a script. Only the worker asks for `openers.ts`, or the build would have them twice. `english.ts` is what they share: how words are said, and when each word was.
  `british.ts`: how Britons say words, over the American list. The small British voices were taught with American letters beside British sound, so they have the accent by themselves and **are only
  ever asked for those letters**: `ɒ` or `ɜː` of a British dictionary is noise to them. `british/words.txt` has each word there is, and how it is asked for where a Briton says another thing, such as `bˈɑɹθ`. It is
  written by `british/build.mjs`, never by hand, and what is put right by hand is in `OURS` there. `guess.ts`: a word of no list, by eSpeak NG, which is fetched only for one. `espeak/` is that, made by its `build.sh` and held to its checksums.
  `heart.ts` is the first, from the files in `mesm/`,
  which are as they came and are held to their checksums. They come as scripts, by `?bytes` in `vite.config.ts`. `tidy.ts`: how loud, and how long a pause.
  `phonon.ts`: nine others, on an engine of their own. Their models, 6 MB each, are not kept here. **Every model but Heart's is fetched by the browser from Hugging Face** as it is first wanted, by `fetched.ts`, which holds it to its checksum and keeps it in the browser's Cache Storage: the only connection that the page opens,
  which `netlify.toml` allows. `models.ts` is all there are. The tests have them from `models/`, by `build/models.ts`, which fetches each there once: in node by `test/models.ts`, and in the page by `smoke/app.ts`.
  `engine.ts`: runs the model in place of its makers' own code, to the same sound bit for bit, and reads out of its memory how long it gave each sound, which nothing else tells. It is checked against a second list there, and
  where the two differ, as they might in another version of the model, no times are given. `lettered.ts`: names that are said by their letters, as AI is, by a list of those there are.
  `full.ts`: the full voices, which are Phonon itself, the model that taught those nine, run by the package `phonon-tts` of its makers. One model of 65 MB says them all,
  each voice being a quarter of a megabyte more. It reads words as they are written, without `english.ts`, says nothing of when each is said, and has one speed. `stretch.ts` makes what it said faster or slower.
  `align.ts`: when each word was, by a small voice that says the same and does tell: the two are laid beside each other by how they sound. What hears words was tried for it, and had one in thirty wrong by up to 0.6 s.
  `kokoro.ts`: Emma, Lily, Lewis and Fable, which are Kokoro itself, run by ONNX Runtime, by the package `onnxruntime-web`. Its model, 92 MB, says how long each sound lasts, so its
  words need no other voice. It can speak faster by itself, but swallowed the first word at 140%, so that is done to its sound as well. It knows the sounds of British dictionaries and wants them as they are, with `ɒ` and `ɜː`: `received.ts` has those, by `british/received.txt`, which `british/build.mjs` writes as well.
- `src/ears/` hears the words in sound, in the worker alone, or the build would have it twice. `whisper/` is whisper.cpp made by its `build.sh`, from versions
  that are named there, and is held to its checksums. Its model, 57 MB, is fetched as those of voices are. `words.ts`: which of what it gives was said, as words, and where in the sound each is. `ears.ts`: `open`, and `hear` for up to 30 s.
- `build/maker.ts` has the servers of Vite, `dev` and `preview`, make sounds at `/maker`, where Stable Audio is on the same computer: in `music-models/stable-audio-3` in the home folder, or where `CUTUP_SOUNDS` says, which
  can also be a script that stands in for it, or `none`. It is asked a take at a time and runs `maker.py` by the Python that is there, which goes again after five minutes. A take that is gone on from is sent along after the wish, and `maker.py` puts the sound that was there back outside what was made again, as the model hands back only its own idea of it. That needs a part of the model that hears, and `hears` says whether it is here. **It answers the page it gave out and nobody else,** by `isOurs`. Only such a server has the page open a connection,
  and only to itself, beside Hugging Face: what `netlify.toml` says for a page on the web stays as it is. A new server has to be started for a change to any of it.
- `src/tour/tour.cutup` is the tour: a project that shows how Cutup is used, which anyone can open from the start or from Projects, by `tour` in `projects.ts`. It is a file as any project is that was backed up, and comes as a script, by `?bytes`.
  It is made by `build/tour/make.mjs`, **and never by hand**: that has Cutup make a small video about tea, films it at it, and puts the films together by the assistant's tools. `script.mjs` there is what it says, and in `sees` of each shot what there is to try, which names
  buttons as they are on the page, so **whoever renames one looks there too**, and `smoke/tour.spec.ts` fails until then. `films.mjs` is what is done in each film, `put.mjs` how they go together. `isTour` in `starting.ts` keeps a video of somebody's own from beginning in its look.
- `assistants/` has the guide by which an assistant makes a video, and how it is set up. A tool that is renamed is renamed there too.
- `src/page/` is the page.
  - `drawing.ts`: a box or a line drawn on the picture, by the mouse, a finger or the keyboard, fetched as it is wanted. It knows nothing of what it is for.
    `onclip.ts`: the one thing that is being drawn on a clip, or changed there, and when that is put away, and `plain`, by which the preview has the clip without its zooms meanwhile. Nothing of that is in the project.
    `zooming.ts` and `marking.ts`: what zooms and marks each ask of it, and their rows in the details. Their bars in the timeline are in `timeline.ts`, by `hold`, which captions are dragged by too.
    `formats.ts`: the rows for what a clip shows in each format: that box, by `form` of `drawing.ts` and with all of the clip there meanwhile, by `bare` of `onclip.ts`, and its other recordings.
    `layouts.ts`: the small pictures of the layouts in the details of a clip, with what is silent in one. `handles.ts` has the sides of a part on the picture, and goes by `inside` of `layouts.ts`, which is nothing of the project, for whether the clip is moved in its part or the part itself.
  - `playing.ts`: the one clock. The sound leads it, and the picture eases to that. `stage.ts`: has the worker show a moment, held or as it
    plays, and draws smaller where it cannot keep up. It is drawn once for each frame of the project, not of the screen.
  - `players.ts`: a `<video>` for each item whose file `clipkit` cannot read, such as a WebM. Chrome says that one has come to a place up to a frame before its picture is there, so `hold` waits for the picture. It can also say that a file has loaded before there is any picture to give, and asking for one then throws, so a player is `ready` once it has told of its first. It goes by itself and is steered, so it can be
    a frame or two out as it plays. Held still, it is exact.
  - `sound.ts`, `sound.worker.ts`: what can be heard in a file, and the mix. `spans.ts`: which parts of which files that needs decoded.
  - `files.ts`: what a file is. `api.ts`: the test API. `main.ts`: brings all of it together; `show` there shows whatever changed. **What is done to more than one thing at once is said by its `done`,** which has Undo beside the words until something else is done.
  - `editor.ts`: the project as it is worked on, what is chosen in it, and the way back. **Every change goes through its `edit` or `drag`.**
    `doing` makes many changes one step back, up to `settle`. Files that come in together are one by `OPEN`, which no other `settle` ends. An id that was undone is never given to another.
  - `choosing.ts`: what can be chosen (items, a join, a layer: with several, `also` has all but the first), what it is called, and what is beside it. A join goes by the item it leads to.
  - `timeline.ts`: the rows, the dragging and the keys, with its sums in `scale.ts`. Every other shot lies on another ground, by `--bands`, and each item says the number of its shot. `fronts.ts`: what stands before a row, with the button that folds it, which a phone has no room for.
    A layer is called after what is on it, by `layerName` in `choosing.ts`, or by its own `name`. `times.ts`: whether times are in tenths or in frames, and **every time that is read is written by its `timeOf`**. `strip.ts` draws on an item, for the part in sight alone,
    from `thumbs.ts`, small pictures made one at a time and not as it plays. How loud a file is comes from `sound.worker.ts`.
    The points of what is chosen are marks on it, by `allMarks`, which a press goes to and the mouse drags.
  - `pointing.ts`: the rows for how something moves, and for how an effect comes and goes, with the way from point to point.
  - `planrow.ts`: the plan in the timeline, by its own times and not by what lies under it: its row of names, the line down all layers where each part begins, and the empty places past the end of the video.
    `outlining.ts`: its rows in Settings. `scripting.ts` has the parts with no shot among the shots, so **a shot's row is found by `.shot`** and not by its place in the list. `planning.ts`: what the details have for a part of it.
  - `colouring.ts`: the rows for the colours of the whole video, on the page of settings. `wheels.ts`: a wheel of colours and a curve, as rows. `tones.ts`: has clips measured from the pictures of `thumbs.ts`
    once they are to be evened out. That goes in by `amend` of the editor, which is no step back, or undoing would only have it measured again.
  - `beating.ts`: has what is on a sound layer listened to for where it changes and for its beats, by `sound.worker.ts`, and the rows that say what came of it. It goes in by `amend`, as tones do. Changes are always marked. Beats are only for whoever turns them on, which the browser remembers,
    and only as many as leave room between them, by `beatsShown` in `scale.ts`. **Nothing is caught by what is not marked**. An edge is caught before a change is, and that before a beat, by `caughtOn`.
  - `tomusic.ts`: what is asked before the cuts go to where the music changes, with what that would do.
  - `muting.ts`: the layers that are not heard while one edits, which the browser remembers of one project. **Nothing of it is in the project,** and only `playing.ts` goes by it, by `withoutSound` in `tools.ts`, so a file that is exported has all of its sound, as Export says, which offers to mute it there too.
  - `clipboard.ts`: copy, paste and duplicate. `tools.ts`: the keys of the tools in the timeline. `hushing.ts`: the silences, shown on the item before they are cut.
  - `shaping.ts`: whether what is moved goes for the shape on show alone. `sizes.ts`: the row of all shapes, fetched as it is opened, drawn by a `stage.ts` of its own
    while nothing plays.
  - `choosers.ts`: has the transitions or the effects in the place of the details, opened from what is said of an item or a join, for as long as the same one is chosen.
  - `picker.ts`: the transitions, each drawn between the two shots it is for. `dresser.ts`: the effects, each on the item it would be put on. Both are a
    grid from `previews.ts`, in groups, by `GROUPS` in `shader.ts`, with a box that finds one by its name or its group's. Each is drawn once it is in sight, by `draw/picks.ts`, a second worker from the same file as the first, so that it is not downloaded twice.
  - `guiding.ts`: what leads whoever is new: the start in place of the picture, which offers the earlier videos once there are any, the steps in the details while nothing is chosen, each of which leads to where it is done whether it is yet or not, and on a phone the next of them
    along the bottom. `folds.ts`: what is folded away, remembered by the browser. The tests in `smoke/` have all of it unfolded, but for one.
  - `settingspage.ts`: the page of settings, in the place of the timeline and the panels, with the picture beside it: what is said once for a whole video, what is seldom set of the thing that is chosen, and the keys.
    Its sections are listed at its top by themselves. **The editor has only what is used often,** and a button with `data-settings` that leads to the rest. Whatever has rows there puts them in the section that is its own, in `index.html`.
  - `inspector.ts`: the details of what is chosen, with what is used most, from the rows in `rows.ts`. What belongs together it puts in one group by `together`, and what is for the picture comes first. The rest it puts on the page of settings by `away`, and leads there by `further`. It is made again only when something else is chosen, or whoever types
    in it would lose their place. `handles.ts`: the box on the picture. `bin.ts`: the files, one kind at a time, and what is said for shots is a kind of its own. `tabs.ts`: one panel at a time. `divider.ts`: how wide each side of the picture is, by the window until somebody drags its edge, and whether it is there. Whoever is led to something in a side that is hidden has it shown, by `go` in `tabs.ts`.
  - `carding.ts`: the buttons that put a card in, and the rows that say what is on it. `settings.ts`: the rows of what a shader can have set.
    The cards of `MORE` are shown there as they will look, by `createCardPictures` of `looks.ts`, once they are unfolded.
    `coming.ts`: the rows that say how words come on, for a card and for captions. `watch` in `main.ts` plays that and stops.
  - `packmaker.ts`: the page a pack is made on, fetched as it is wanted, with an undo of its own. `cardmaker.ts`: the cards on it, drawn on the page by `createDrawer`
    of `draw/card.ts`. `bench.ts`: what the two share. Nothing there is kept before Keep is pressed.
  - `scripting.ts`: the script and the captions in one panel, fetched once it is opened: three straight lines, of what is on the screen, what is said, and its captions at the right, with all times in one column before the first. Script or captions can be seen alone, by `see` and the switch at the top, which
    the browser remembers. What is said in a shot is in as many boxes as captions part it into, and `said` is all of them as one. A shot is not cut into others while it is typed in. What is said now is marked by `at`, and kept in sight as it plays unless that is off. The row that has the keyboard, or is dragged, is never moved in the page: the others go
    round it. All there is to do with a shot is on show for the one that is worked on, the row that is `on`. `prompter.ts`: the script in large type, going by itself, to be read from while filming.
    `voicing.ts`: what is heard for a shot, under its words. `recording.ts`: the microphone. `voices.ts`: the voices there are. One that is `past` is offered no more, and goes on reading where it was chosen. `aloud.ts`: the rows that choose one, how fast it reads and where it stops, and the button to hear it, all on the page of settings. `reading.ts` and
    `reading.worker.ts`: have one read, a sentence at a time.
    `timing.ts`: a voice that was read before the times of its words were kept is read again for them, as it says the same each time.
    `hearing.ts` and `hearing.worker.ts`: have the words of sound heard, a stretch at a time. All of the page asks `theHearing`, as one takes half a gigabyte.
    `lining.ts`: what is asked before the video is lined up, wherever that is pressed.
    `filming.ts`: what was filmed for a shot, files dropped on it, and the button that lines the video up.
  - `captioning.ts`: the row of each caption, which `scripting.ts` puts where it belongs, by `rows`, and what is done with all of them, under the list. It also has what is said written down, by `hearing.ts`, on the project as it is once that is done. They are timed by the line in the timeline, or dragged on their own row there, which is no layer. How all of them look is on the page of settings.
  - `store.ts`: where projects are kept: each in IndexedDB, with a copy of its files in the browser's own file system. A tab holds a lock on the
    project it has open. Files that no project names are let go of as the first tab opens, and not before, as undoing may want one.
    Another version kept them for a day with their files in the database, beside the project. `settle` moves those as one is opened or copied, and `test/beside/` has one of each.
  - `keeping.ts`: keeps the open project within 0.4 s of a change, and says what could not be. `kept.ts`: the shape of what is kept, which is
    persisted as `project.ts` is, and read as if anyone had written it.
  - `face.ts`: draws that picture by a `stage.ts` of its own, 160 wide, 1.5 s after the last change, and only where `lookOf` says it would be another. It is a
    file like all others, and that of a project that names another is let go of as the first tab opens. `wearing.ts`: how a pack is said, at the top and in the list.
  - `starting.ts`: the shape and the pack that a new project begins with, those of the last. One is blank, by `isBlank`, and is not kept, until something is put in it.
  - `anew.ts`: what is asked before a video is started from another, out of the list, and what is then kept beside that one, which is never opened or written. `waiting.ts`: what is said over the picture where a place is empty. It is in the page
    and in no frame. A file that is chosen for one goes by `wanted` in `main.ts`, one that is dropped by where it lands, and all others to the first there is.
  - `saved.ts`: the sign at the top that says whether the project is kept, by `state` of `keeping.ts`, and the window it opens, where a backup is made. **A video is exported, and a project is saved or backed up,** in all that the page says.
  - `address.ts`: `#project=<id>`. It stands there once a project is kept, and `projects.ts` goes to what is typed there or gone back to.
  - `across.ts`: one pack on many videos, fetched as it is opened. What it says beforehand is `alike` itself, and those that are not open are written where they are kept. `before` of what is
    kept is how a video was before, up to the first change to the project. Its files count as named.
  - `looks.ts`: the looks that come with Cutup, each drawn as its title card, in the window of packs.
  - `packs.ts`: the list of packs and the clips of the one that is on, fetched once one is wanted. `packstore.ts`: where they are kept, in a database of
    their own, as the clips of the library are in another, with their files among those of the projects. **Whatever lets go of files has to count those of packs and
    of the library too.**
  - `library.ts`: the library, as a view of the panel of files, fetched once it is opened or something is kept. **A row is known by its clip, by `keyOf`, and not by its file,** as two parts can be of one. One that is dragged has its file fetched once it is over the timeline. A clip that a project has already is known by where its
    file lies, and one of the pack that is on comes by `take` in `packs.ts`. Music out of it goes under the picture, by `addSound`.
    A file of clips, `.cutupclips`, goes in by `unpack`, which turns the sounds of transitions on where there are any in it.
  - `cueing.ts`: the sounds of transitions and titles on the page of settings, and what fetches those that a video needs out of the library. They go in by `amend`, which is no step back. The list of files leaves them out.
  - `sounding.ts`: the page that sounds are made on, over the rest, fetched once it is opened by anything with `data-sounds`. What is good goes in by `put` of the library or of the packs. `use` in `main.ts` puts it straight in the video. All else on it is gone with a reload. Where the page is not from this computer, by `isLocal` in `main.ts`, the window `no-sounds` is opened in its place, which says to run Cutup at home.
    `pacing.ts`: a take of music drawn as it would be cut, the shot that would be on show lit as it plays. It is listened to as `beating.ts` has it, so its marks are those it has on the timeline once it is kept. `redoing.ts`: what is asked beneath a take, to redo a part of it, make it longer or make more like it.
  - `journal.ts`: the journal, as a view of the window of projects, fetched once it is opened. What is typed is kept as its box is left, or the window closed. `journalstore.ts`: where it
    is kept, in a database of its own, which names no files. Each change is held in `localStorage` first, at once, until the database has it, as the page may be gone before that. `journalcopy.ts`: the file it is copied to after every change, which is read and joined first, and left alone where it cannot be.
    `saver.ts` offers to put a video in it once that is saved. `project` of an entry says what it was saved from, so that one is not put there twice.
  - `posting.ts`: the window of the post, fetched once it is opened, from the line that says a video is exported and from the project's row in the list. What is shaded is about what is seen on a phone before "see more", drawn behind the words in a box that is as large as they are.
  - `bundle.ts`: a project as one file, `.cutup`, a plain ZIP, a pack as another, `.cutuppack`, and clips of the library as `.cutupclips`, which the page only reads. `projects.ts`: the list. **To open another project the page is loaded again,** as
    everything on it knows files by ids that two projects share.
  - `save.ts`: saves a project by a `stage.ts` of its own, with a worker of its own, so that a frame of the file comes about just as one of the preview does.
    It goes by the project as it was, and stops by ending that worker. The sound is mixed again by `track` in `sound.worker.ts`. `saver.ts`: the
    button, what it asks first, and the line that says how far it is. Several shapes are saved one after another, from the project as it was, and those made are kept if one fails.
    A file that is to stay under a size and does not is made again, up to three times, with fewer bits and a smaller picture, as an encoder takes what it is given for a wish.
  - `assistant.ts`: the tools an assistant works the page by, fetched as `window.cutup.assistant()` is first called. One call is done after another, and one that takes long goes on by itself.
    **What it changes goes through `own`,** which waits for a drag and knows it for its own, so that its undo never takes back what somebody else did. `assisting.ts`: what whoever sits there
    sees of it. `sheet.ts`: several moments in one picture, by a `stage.ts` of its own. `speaking.ts` and `writing.ts` have the reading aloud and the listening, for it and for the panels.
  - `lively.ts`: what the page does so that it can be followed: `light` marks what the line is over as `now`, in the timeline as in the script, `levelAt` is how loud it is, on the button that plays it, and `gently` says whether what is scrolled to glides. All that moves is at the end of `style.css`, in one place, and **only for whoever has not asked for less motion**, which `test/style.test.ts` holds.
    What an edit moved glides to its place, by `glides` on the rows, for a quarter of a second. What is dragged, or only seen from nearer, never does, or it would not be where the pointer is. The browser tests ask for less motion, so that an item is where it goes at once, and `smoke/alive.spec.ts` and the speed do not.
  - `style.css`: the look, named Quiet: nothing has a colour but the pictures and the one button that exports. A button is its words with a hairline round it, by `--line`, which a place of many sets to nothing;
    what is chosen has a tint, and so has what is to be pressed next, by `strong`: nothing is filled with the ink. The one colour is that of the button that exports, by `main`. **Whatever is a thing of its own, as a panel, a tab, a shot or a caption is, has a line round it or lies on something else**: room alone was tried, and nobody could tell one from the next. Every colour is a token, for light and for dark. Under 900px it is one column, with 44px controls.

## Model features

- **An edit:** `setLength` in `edits.ts`: find, clamp to what can be had, and end with `put`, which sees to transitions and refuses what
  breaks a rule. Then an action in `edit()` in `test/fuzz.test.ts`, with what ought to be true of it alone, and its name in the list there.
- **Something more to say of an item:** `opacity`: `Item`, `itemOf` in `reading.ts` with its default, `varied` in `edits.ts` if it
  varies, and `shown` in `at.ts`. A file written before it goes on being read: `test/shapes/`.
- **A transition:** `InkBleed.glsl` in `src/draw/transitions/`. `// Name:`, `// Author:`, `// Group:`, which is one of `GROUPS` in `shader.ts`, `// Alpha: straight` if it works on colours not
  multiplied, and `// @range(least, most) Words` or `@switch`, `@direction`, `@spot`, `@color` over each `uniform type name; // = usual`.
  Every test takes it up by itself, as do the picker and the details, which say its settings by their names, or by `WORDS` in `settings.ts`. Its author goes in `public/licences.txt`, by name alone, but for our own, by `Cutup`. An id given out is kept.
- **A card:** `credits` in `cards.ts`, with a place for each thing in each shape. `test/lines.test.ts` and `smoke/card.spec.ts` take it up by themselves. Its id is
  kept once given out, as is the name of each line.
- **A card that is drawn from its text:** `bars` in `MORE` in `figures.ts`, and in `FigureId`, with what it says at first, how its text is written, and what draws it in `shapesOn`, which has to stay in its room whatever is typed. `test/figures.test.ts`, `smoke/figures.spec.ts`, the panel and the assistant take it up by themselves. Its id is kept once given out.
- **A way for words to come:** `rise` in `WAYS` in `appearing.ts`: from nought to 1, where it is at rest, in heights of a line. The tests and the rows take it up by
  themselves. Its id is kept once given out. One that says what it `goes` by is one to leave by too. One that goes on for as long as the card is there says `throughout`, and where it is then is in `wentTo` in `going.ts`.
- **A way for captions to follow the voice:** `box` in `FOLLOWS` in `following.ts`, and how it is drawn in `spoken` in `draw/card.ts`. The rows, the packs and the tests take it up by themselves. Its id is kept once given out.
- **A change to a pack:** `setFont` in `packing.ts`, giving back the very same pack where it cannot be, with its name in the list in `test/packfuzz.test.ts`. One of a card goes
  through `setCard`, which refuses what could not be read again.
- **A look that comes with Cutup:** `gallery` in `looks/gallery.ts`, and in `LOOKS` in `looks.ts`, with each of its fonts in `fonts/`, in `files.ts` and in `public/licences.txt`, its picture in `art/`, and its name in `smoke/looks.spec.ts`. One that has been given out is not changed, as whoever has put it on keeps it as it was. `test/looks.test.ts` and `test/lines.test.ts` take it up by themselves. Its id is kept once given out.
- **A kind of sound that comes with a transition:** `pop` in `CUES` in `cues.ts`, and in `BY` for those it goes with. The rows, the assistant and the tests take it up by themselves. Its id is kept once given out.
- **An effect:** `Bend.glsl` in `src/draw/effects/`, with its settings said as a transition's are, and `// Passes: 2` or `// Levels: on` where it needs them. Its
  usual settings are to be worth seeing at full strength, and it comes on evenly from 0. How far it reaches is a part of the height and not a count of
  dots, or the file would not look as the preview does. The tests, the grid and the details take it up by themselves; one that moves, or that cuts some of the picture away, is named in `smoke/draw.spec.ts`.
- **A look for a whole video:** `faded` in `GRADES` in `grading.ts`. The rows, the packs, the assistant and the tests take it up by themselves.
- **A voice:** `miles` in `voices.ts`, in `openers.ts`, with how loud it is to be, and in `SMALL` in `models.ts`. `test/voices.slow.test.ts` takes it up by itself. Its licence and whoever made it go in `public/licences.txt`, and its checksum beside it. A full one is as `hadley-full`, in `MORE` instead, says in `voices.ts` how much is fetched, by `full`, and has a small one in `openers.ts` to time its words by. One of Kokoro is as `emma`, in `MORE` too. `test/large.ts` has what they are held to.
- **A kind of mark:** `underline` in `MARKS` in `marks.ts`, in `drawnOn` there, and in `isLine` if it goes from one end to the other, and what it is called in `CALLED` in `marking.ts`. The fuzzer and the assistant take it up by themselves. Its id is kept once given out.
- **Something else to set of an item:** `opacity` in `showItem` in `inspector.ts`: a row, with how it changes and what it shows. It goes in an `away` unless nearly every video needs it.
- **An edit an assistant can ask for:** `opacity` in `DOINGS` in `doing.ts`, saying what it did or refusing with why, with a test in `test/doing.test.ts`. The fuzzer asks for it by itself.
- **A tool:** `punch` in `core/tools.ts`, its key and what it says in `page/tools.ts`, a button in `showItem`, a case in `test/tools.ts`, by which the fuzzer uses it, and a step
  in `smoke/tools.spec.ts`.
- **A key in the timeline:** `s` in the `keydown` of `timeline.ts`, and in `KEYS` in `settingspage.ts`, which tells people of it. One letter alone only
  works while the keyboard is in the timeline.
- **A new version of the shape,** only where a default will not do: `VERSION`, and a step in `reading.ts` from the one before.

## Test API

`window.cutup` (`src/page/api.ts`): `open(files)`, `project()`, `load(project)`, `go(frame)`, `pixels()`, which says the frame it is of, `playing`,
with the clock and the mix, `editor`, `assistant()`, by which all that an assistant can do is done, `keeping`, whose `flush` waits until all is kept, `shaping`, whose `stage` draws the row of all shapes, `saver`, whose `stage` is what the last video was drawn on, and `stage`, whose `see` draws anything at all, `lose` takes the graphics card away, and `state` says how long
frames took. `smoke/app.ts` has the rest: the clips in `smoke/clips/` say their number in eight bars, light or dark, and `numbers` reads it. `further` does something on the page of settings and comes back from it.
`smoke/fonts/blocks.ttf` is a font of our own, a block for each letter, made by the script beside it.

`test/clipkit/` has tests in node, and in the browser as `*.browser.test.ts`, where `open()` in `clip.ts` counts the frames nobody has closed.
Its `same.json` holds what imgsvg2 made of the clips beside it, at its commit 82a09bf. It is never written from this code, and a change meant to
move it says why in its commit.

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
- **Zooms:** a box at an edge, past it, of no size, or larger than what is seen, which in a part of a layout stays covered; a clip that is turned, small, whole, covering, or whose edges go on round it; in a transition; on a still, which then moves; over a slow zoom; cut in the glide; one right after another, or over it, which is refused; so fast that it is a frame long; a file of another form in its place; its box open as it is undone, trimmed away, played, or as something else is chosen.
- **Other recordings:** one of the same form, which takes the place of the one before; one that no shape would show, which is refused; as many as there can be; the same one twice; begun sooner, or over before its clip is; the first or another one taken out of the files; cut, trimmed, sped up, copied and pasted; a transition, a look evened out and a check of what stands still, each by what is on show; in a part of a layout, whose form it then goes by, and in a frame round it, whose form goes by it; its sound taken off, which leaves it a sound with none; undone as its file opens.
- **The part that is shown:** at an edge; drawn past it, or backwards; a clip that is turned, small, whole, or in a layout; zooms, which go on inside it; the format changed as its box is open; opened with the line elsewhere; a clip that was never by itself there, of which the middle is shown at first; points, which that format then has none of.
- **Marks:** of no length; off the picture, or begun off it; one that is pressed, where it bows; on a clip that is turned, faded out, or goes on into the next; in a zoom that has it out of sight, and after it; several at once, and twelve; cut while it draws itself on; so short that it has no time to; a file of another form in its place; no pack; the colour of the clip, or `paper`, whose edge is then ink; under a caption or a card, which stay in front.
- **Layouts:** one that is in a layout already; fewer places than clips, which is refused; all four picture layers in use; a clip with a transition, when the others are there from half way through it; a place filled by something shorter, or trimmed at either end; a part with nothing in it, behind which is the background; a side dragged past the one across from it, or to the edge of the frame; two that meet, moved in one format alone; zoomed, moved, turned or whole in its part; the small one in the corner over the other, pressed on the picture; undone as it is dragged; before and after of two that are in a shape unlike the frame.
- **Reading:** a newer version; anything at all in any place; an id twice; `__proto__`; three at once.
- **Music:** longer than the picture, or shorter; with nothing to see yet; beside voices; a second one; no sound layer; in one lot with the clips.
- **Sound:** a jump in volume; a file that ends partway; faster, where what is too high is left out; louder than can be held.
- **Transitions:** its first and last frame; every setting at its limits, past them, and no number; one unknown; clear edges, half-clear PNGs;
  one of the two not at hand; one with both from the same file.
- **Green screen:** shaded; a grey chosen for it, which takes nothing away; green light on what stays.
- **Effects:** strength of 0 and nearly 0; every setting at its limits and past them; clear edges, which must not darken; one item turned, small, or half out of
  the frame; the same at any size it is drawn; several, in either order; in a transition; eight, the most there can be; one unknown; as the graphics card is lost.
- **The colours of a whole video:** a card, which keeps its own; an item with effects of its own, or that keeps its colours; no strength; a look that is not known here; `none` over a pack that has one; a pack taken off, or changed; the project's picture.
- **Evening out:** one clip alone; two kinds of picture; one of a screen among filmed ones, which is left alone; black all through; no grey in it; bars at its sides; one that comes later, or is taken away, also the one the others go by; measured in the middle of a drag; undone, and done again; a file only a player can read.
- **Sounds that come with transitions and titles:** none in the library; a kind it has none of, or whose file is gone; at the start of the video, where the beginning is left out, and at its end; a title cut in two; one chosen for a cut; undone as they are fetched, or in the middle of a drag; another of its kind, where the first is on a layer as well; music beside them, which does not make way; the same file of clips twice, cut short, or with no room for all of it; a new project, which begins as the last.
- **Sounds that are made:** nothing that makes them; a server that is older than the page, or gone; stopped in the middle; the model failing, or stopping by itself; one that is silent; asked by another site, or by another computer; a page from the web, which only says what it takes; words that begin as a setting does; own words, then ready-made ones, and back; music in which no change or no beat is heard; deleted before it was listened to; kept twice; no pack on, or one that is not kept here; called as one that is there already.
- **Going on from a take:** nothing that hears; a part of less than a second, at its very start or end, or drawn from right to left; a take that has come to its end, and one of 180 s already; an effect, which goes on being for its transition; the take deleted or called something else meanwhile; stopped; other words, or none; a sound with no wish, or too large.
- **Playing:** through a cut and a transition; at another speed; changed, or gone about in, meanwhile; to its end, and again; a file only a
  player can read; one that ends early; the graphics card lost, held or playing; the page resized; something else using the card.
- **Pictures:** another of a different size under the same item; one on its side; pixels that are not square; an SVG with no size.
- **What moves:** less motion asked for, also as the page is open; an item that goes to another layer, which has come already; an edit in the middle of a glide, or as it plays; a drag begun before one is over; the timeline turned on near the end of the video, or gone about in by hand as it plays; the mouse on the ruler past the end, or at the right edge; a video whose pictures are still being made, gone over by the mouse.
- **The timeline:** a chosen item between two transitions, whose ends are taken hold of above them; an item a pixel wide; a drag past the edge of what is in
  sight; let go of over another; a finger, which chooses first and drags second; a key pressed again before the frame is drawn.
- **Several items:** on more than one layer; with another between them; one that has no room, which sends all of them farther; to another layer; copied, and their
  file or picture taken away; pasted at the line in the middle of an item, or at the end; one of them gone by undoing.
- **Fades:** longer than the item; cut in two inside one; beside a crossfade that is longer, or shorter; on an item that is trimmed or changed in speed.
- **Leading on:** nothing at all; a script with no clip, or clips with no script; a shot that is still empty; more clips than shots; a take 10 beside a take 2; the clip of a shot taken out; a pack with no title.
- **The plan of a pack:** none said; nothing in it; twelve chapters; no hook; a chapter more in the script than in it, or one written out of turn; changed, and not kept in the pack; made with no pack on, and then one put on with a plan or without; a pack that is not kept here; an older copy of one on.
- **The plan:** nothing at all; clips and no script; a hook that is two shots, or all of the script; the first shot of a chapter taken out, moved or joined; a shot moved to before the hook, or after the close; one part in two stretches of the
  video; a card in the middle of a chapter; a close, with credits there already; laid out otherwise than its script, which is not moved about; one it is to do without, and then has; nothing filmed, and all of it read aloud; a hook whose words the title says; a box drawn from an empty place; a phone, where all of the video stays in sight.
- **Shots offered as parts of the plan:** fewer than three, or under 15 s; the last one still empty; more chapters in the plan than shots for them, or no chapters; a hook or a close there already, or that the video does without; a chapter begun by hand; the script changed since it was adjusted; typed just then, when nothing may move; pasted in whole.
- **Checks that were let be:** more of the same since; less, and then as much again; undone; all said again; a check that is not known here; a file that is missing, which cannot be; put right in Save, which stays open.
- **A ready-made hook:** a blank left empty, or that ends in `?` or in dots, or has a `$` in it; one's own words typed first, which come back; the words changed by hand after, when the blanks go.
- **The page of settings:** nothing chosen; what is chosen gone by undoing while it is open; opened from what is not there any more as it closes; Escape in a dialog over it; typed in and closed at once; a phone, where the way back has to be in sight; the graphics card drawing at another size.
- **Where the shots are:** no script; a shot in two places, or in pieces; one with a voice alone, or whose voice goes on after its picture; one over the next; nothing on the timeline.
- **What can be undone beside the words that say it was done:** undone by the key instead; something else done since; something measured since, which nobody did; other words said meanwhile.
- **Rows:** two layers of one name; a name of spaces, or too long; a layer moved behind the main one; folded, with what is on it chosen or drawn round; folded, and the window then made a phone's.
- **Where music changes:** nowhere, as chords only go round; no beat in it; a break; a cymbal alone; near the start or the end, where it only fades; no marks left, or no more to mark; only a part of it on the timeline that has none; listened to before there were changes, whose beats stay; speech that was recorded elsewhere, whose pauses are marked.
- **Beats:** no music; none that are clear; speech; a file that cannot be read, or is not here; two pieces at once; trimmed into, moved, faster, or cut in two; found in the middle of a drag; undone, and done again; twice as many, until they are too near; too close together to be marked; right beside an edge, which goes before them; a muted or folded layer, which still has them.
- **Cuts moved to the music:** no marks, or no cuts; one that is there already; two that want the same change; a shot that would be too short; a whole clip, with no more at either end; one that is heard, or whose sound was taken off; a gap; pieces of one clip; a card that is still to be read; what lies over a shot; points; a pressed Undo.
- **Muted layers:** one that is moved, emptied or deleted, and brought back; the speech muted, when music no longer makes way; as it plays; another project; what is remembered damaged; a phone, which has no button.
- **Silences:** at the start or the end; all of it; at another speed; in a transition, which is left alone; still being listened to; more pieces than a layer can have.
- **Placing:** out of the frame; under another layer; turned past half way round; in a transition, where either of the two can be chosen.
- **Saving:** changed, played or cancelled meanwhile; the graphics card lost; a file only a player can read; no H.264, or no AAC, encoder; one frame;
  the longest, 456 MB, which takes some 2 GB of memory; tall, whose level of H.264 is the same; pressed twice; several shapes, with one called off.
- **Files that are chosen:** a size it cannot go under, before and after a longer edit; one that comes out too large; grain all over it; a cover with no title, called off as it is drawn, or without its captions; captions that go on through a cut, are said twice, are empty, or are gone since; what is remembered damaged; no sound, a moment of it, or silence, which stays silent.
- **Tracks left out of a file:** all of them, or all that is heard; a voice with nothing filmed, whose background stays; the picture that sounds of transitions come with; a clip that is evened out by one that is hidden; the title, when the cover is of the first shot; one that is muted while one edits; a layer that is gone since; an id that an assistant made up.
- **Checks before saving:** a hook that is not wanted, or written and not filmed; under 15 s, which needs none; a card over a clip that goes on, or that hides it; a picture that stops moving partway; music over a shot whose words are over; a caption still on its way; a picture faded by half; more than 40 items; Save closed, or something changed, before they are drawn; no graphics card.
- **The files by kind:** none; one kind alone, beside which there is only sound, which has its place before there is any; the last of a kind taken away, and undone; several kinds in one lot; a voice that comes as one reads, which changes nothing on show; a font of the pack.
- **The sides made wider:** hidden by a drag, a button or a key, and back as wide as it was; both hidden; something in one that is hidden led to; past what the picture needs; in a window that is then made narrower, and wider again; under 900px, where there is none; what is remembered damaged; by the keyboard; back to how it was.
- **Shapes:** a wide clip in a tall frame, whole or filling it, which it goes on doing in every other shape; filling it and turned; what is covered, which is
  known of tall alone.
- **A video in a shape unlike its own:** tall in wide, and the other way; a tenth cut off, or a little more; made smaller, until it lies over others; moved or turned; in a transition; with effects; half clear; clear edges; told to cover the frame all the same; an image, which covers it.
- **By itself in one shape:** moved in all while it is by itself in one; back to where the others are, which leaves it by itself; whole in one and filling the
  others; with points, then cut, trimmed or sped up; its look pasted on a card; a sound, which is in no place; the row closed as it draws, or the graphics card lost.
- **Models that are fetched:** no connection, or one that goes partway; cut short, longer, or another one; damaged where it is kept; a browser that keeps nothing, or has no room; one that no voice asks for any more; called off; two voices that share one.
- **Reading a file:** cut short anywhere; damaged; in fragments; begun partway by its own account; uneven frame lengths; HEVC; an index of
  over 256 MB. Frames asked for before the first, after the last, far back, or closed while one is waited for. One, two or six channels, at other rates.
- **Keeping:** no room, for a file or for the project; a browser that keeps nothing; two tabs on one project; the page gone in the middle of a drag;
  a file taken away and undone; one from a newer version, which is never written over; a copy whose first is deleted.
- **A project as a file:** cut short; damaged in one of its files; packed again by something else; two names for one part; over 4 GB; a name no
  system takes.
- **The files of a pack in a project:** a new project that begins with the last pack, loaded again; one kept with none of them, which has them back out of the pack by `found` in `packs.ts`; its pack gone as well.
- **Packs:** none; with a transition or a card not known here; newer; short of a file; older than the one that is kept; deleted while a project has it on;
  its clips picked twice; another put on over it; a card asked for before it has opened, which is then the usual one.
- **Folders of the library:** none; one with nothing in it, which a reload forgets; its last clip taken out while it is open; its name in another case, or that of another folder; a clip of a pack, which is kept as it is put in one.
- **Part of a clip:** all of it, which is none; the same part twice; two of one file, one of them taken out; its end before its start; of a sound that comes with transitions; what an item shows at another speed.
- **Dragging out of the library:** let go of, or called off, before its file is there; over a layer that is not for it; where there is no room; onto a folder; its file in the video already, or in the pack that is on; its file gone.
- **The library:** none; nothing found; one twice, by where it lies or by all that is known of it; called something else since; in several packs; a pack brought or deleted while it is
  on show; a font; its file gone; no room in the project, or on its layer; out of the library while a video has it; from a newer version; over 60, which are listed a part at a time.
- **The journal:** nothing in it; offered a video that is there already, or was deleted there, or as another is half written; loaded again right after something was typed; no room; no number known, or one of three; `1.2K`; a link that says a time that cannot be; a post still to come; the clock set back, or ahead in the file; changed in two tabs, or
  here and in the file; its file gone, damaged, newer, or read in part; no leave to write it; a name that a spreadsheet would run as a sum.
- **The post:** no script; a hook alone; no title; a voiced video with no chapters; chapters under 10 s, or nothing on the timeline; over 3,000 letters, or 5,000, which leaves the times in; from right to left; half an emoji at the limit; a copy that the browser refuses; the script or the times changed after it was; emptied; typed just as the script has it; one that begins with `=` in the table; in the journal already, with other words or none.
- **Cards:** no words; 500 letters, ending in half an emoji, or all one word, or 250 lines; from right to left; becoming itself; a line or a card not known
  here; a strip that says nothing, which is not there; a picture that takes long to be read; the graphics card lost.
- **Cards that are drawn from their text:** nothing typed, one line, 250 of them, one word of 500 letters; no numbers, some below nought, all the same, `$1,200`, `3.5M`, `3 of 4`, more than all; a colon in the words; from right to left; cut in two as it builds up; its text changed since; a pack with a card of the same id; a table with cells missing; a quiz with no right answer, or two; a month that cannot be told, and days it does not have; a countdown from 900, or from nothing.
- **The map:** no places; one that is not known, or a town of two countries; a country of two parts, one far away, or too small to be seen; over the date line; all round the world; by a pole; typed as 91, 0; the same place twice; as many as there is room for.
- **A labelled picture:** none yet, or taken away since; very wide, or high; a dot at its very edge, or dragged past it; a name with no place; an empty line between two; undone as one is dragged.
- **Words that come on:** a card cut in the middle of it, or shorter than it; after a transition; a caption that is there for a moment; one word; 500 letters; an emoji; Arabic;
  a line read both ways; a way not known here; a card pressed as its words come, which is shown whole;
  coming and leaving at once; leaving, cut in the middle of it or before a transition; numbers with commas, points or 16 digits; the picture of a project.
- **Captions that follow the voice:** no times at all, or for some of the words; a word typed in, put right or taken out since; one said twice; begun in the middle of a word; at another speed; before the first
  word; two lines; Arabic; no letters, or no spaces; a way not known here; `none` over a pack that has one; undone as a voice is read again; an older voice whose words have changed since;
  where they lie at a side or in the middle, which no word may move for as it comes; what is made ready for the frames after it, which goes by the same name; a last word that goes on past the last whole frame of its item.
- **Where captions are:** one by itself, then all of them moved; cut in two, joined, or written down again, which forgets it; a pack whose card has them at the top; beside a running line; only one of the two said; at a height in one shape and not in another, or as low as they go; one that is elsewhere, brought back; a tall video, whose bottom is above what apps lay over it.
- **Cards that move throughout:** cut, once or twice, and made longer since; too brief to be read; no part at all, or one; no room to be longer; over a video, where what is behind the
  words goes along; credits before or after a clip that is put in later; a time or a link with a colon in it; 250 lines; a pack from before there were such cards.
- **One pack on many videos:** none; none that would change; one that is open here, or in another tab; newer, or read in part; no room part of the way; a file of the pack gone; as long as can be;
  a gap, or two pieces of one clip, or words, at a cut; put back after a reload, or changed since; written and read again, which has its keys in another order.
- **Looks that come with it:** put on before there is anything; over another, with words typed; changed, then deleted, which has it as it came; no room for its files; a picture on its card, which may be swapped for a photo; a project with one on in a browser that never had it.
- **Making a pack:** nothing in it at all; a file taken out and another added; a drag let go of by Escape; twenty cards; a mark two pixels high; closed with changes; an answer cut short,
  wrong anywhere, or with nothing in it; a wearer that was not updated.
- **The tour:** taken from the start, from a project with something in it, or twice, which makes two; changed, and then taken again; a new project after it, which begins as the last one of somebody's own did; a browser that keeps nothing; no room; a phone.
- **How a new project begins:** the last pack deleted, or taken off; what is remembered damaged; something dropped on the page before it has begun.
- **Started from another:** no script; nothing but cards; open in another tab, or newer; a file missing; no room; itself started from another and half empty; all four kept, which is a copy without its voices; pieces of one clip, which are one place; a shot that was only heard; while a video is being saved.
- **Empty places:** filled, undone, and filled by another; by a clip that is shorter than it, or than the transitions beside it; by an image where a clip was; cut, pasted or trimmed; gone in to or made faster, which they cannot be; beside a clip, which is then there whole and cut to; under something on another layer; the file chosen as the place goes by undoing.
- **Frames round clips:** a wide recording in a phone, which covers its screen; a clip with an effect; gone in to, as far as its edge; half gone, or on its way to something else, when all of it is put together first; clear in places; in a part of the frame that is small, where the frame gets thinner and then goes, or that goes up to the edge, where it stands back from that; in a layout, and taken out of one; its part changed by hand in one shape; a file of no form, or a very long one; an address of 80 letters, or none; before and after, which it cannot be with.
- **The address:** of a project that is gone, newer, or open in another tab; no address at all; one with nothing done in it yet; back, and on again before the
  page is ready; a browser that keeps nothing.
- **The picture of a project:** no shot, or nothing to see; a file of it that is not here, when the one before is kept; a copy of its project, which has the
  same one; the first shot only a player can read; it plays, or is being saved, meanwhile.
- **Movement:** an item of one frame; by itself in one shape; trimmed at either end, or cut in two, also right at a point; its look pasted on one of another length; a still held for a
  voice; points left outside; the last one taken out; one moved on to another; a hundred; strength of 0; ready-made over points, and back.
- **Scripts:** none; one shot; a shot that says nothing; 100 of them; pasted in whole, or with no room for all of it, which is refused; cut in the middle of an
  emoji; two too long to be one; undone as it is typed; a script with no files yet, which is kept, named and exported.
- **Voices:** a shot whose clip is heard, or was, or whose sound was taken off; one with nothing filmed, at the end or between two; a shot that is cut, joined, moved or taken out, also as it is recorded; other words since; again over one that was cut up on the timeline; both sound
  layers taken; no room in five minutes; no microphone, one not allowed, or one that hears nothing. Read aloud: no
  letters in it, another language, a sentence longer than the model has room for, called off, also as it is fetched, words it does not know. Read otherwise: a voice
  not known here; its settings changed as it reads, or as it is heard; one sentence, which no pause changes; what was recorded, which is left alone.
- **A voice with nothing filmed:** first, last, or between two clips, with the quiet round it; filmed since, and undone; no volume; music alone, which stays black; a clip that is over long before its
  voice, or a moment before; a name strip over it; no pack, or one whose title card has a look of its own; a font still on its way.
- **Read again in a video that is laid out:** slower, faster, and back; a clip with no more to show, or cut in two; a voice that is cut, moved, louder or faster; two over each other; a card over a word; music to the end;
  no word times; a caption put right by hand; past five minutes, which is refused; a voice at so much another length that a clip cannot go slowly enough, which leaves a gap.
- **Captions:** none; a shot with no words, or that is gone; a word cut in half; an item with no volume, or some of the time; one file twice, for two shots or for one;
  at another speed; a take that is silent, or whose loudness is not known; more words than time; no sound in the file; two people at once; begun twice; undone as one is typed.
- **Writing down what is said:** no words; music or a hum alone; captions there already, typed or begun; a clip cut, moved or taken out meanwhile; stopped as it is fetched, or as it listens; a sentence
  over a place that was cut; one file twice; a voice of ours beside a clip; longer than can be heard at once; more captions than a file can have; the model not to be had.
- **The script and captions woven together:** no captions; a shot of one sentence; one caption over two sentences, or two in one; words that were put right by hand; a caption in no shot; no script at all; typed in, cut or joined where captions part it; a shot dragged as it is open; recorded as another is worked on; something over the middle of a shot, or in none; only a voice, or two with one background behind them; led to what is not on show; what is remembered damaged.
- **Clips by the script:** none; a shot filmed twice, never, or gone since; pieces of one clip; a clip of no shot, before the first or after another; a voice longer than its
  picture, or with none; music on the layer of the voices; past five minutes; a card taken out; a hook before the title; pressed twice; a shot that goes as its file opens.
- **An assistant:** a drag or typing as it asks; something changed between two of its calls, or in the middle of one; a call before the last is over; a refusal half way through a list; an id that is gone;
  a new project over one with something in it; the page loaded again; no graphics card as it looks; a file that cannot be opened, or a project as one.
- **Fonts:** damaged; taken away while a card uses it; two of one name; none of the letters, which the device's own has instead.

## Gates

| Figure                        | Budget      | Baseline kept in | Tolerance | Held by                 |
| ----------------------------- | ----------- | ---------------- | --------- | ----------------------- |
| what version 1 is read as     | none: exact | `test/shapes/`   | none      | `test/reading.test.ts`  |
| what was kept, and exported   | none: exact | `test/kept/`     | none      | `test/kept.test.ts`     |
| what a pack was written as    | none: exact | `test/packs/`    | none      | `test/packfile.test.ts` |
| what a clip was kept as       | none: exact | `test/clips/`    | none      | `test/library.test.ts`  |
| what the journal was kept as  | none: exact | `test/journals/` | none      | `test/journal.test.ts`  |
| what is read of, and written  | none: exact | `same.json`      | none      | `test/clipkit/`         |
| rules broken by random edits  | 0           | none             | none      | `test/*fuzz.test.ts`    |
| frames shown, of 30 a second  | 29          | none             | none      | `speed/play.spec.ts`    |
| a frame's work, at its 95th   | 16 ms       | none             | none      | `speed/play.spec.ts`    |
| the longest stall as it plays | 50 ms       | none             | none      | `speed/play.spec.ts`    |
| the longest stall in editing  | 50 ms       | none             | none      | `speed/edit.spec.ts`    |
| a minute saved, of two layers | 20 s        | none             | none      | `speed/save.spec.ts`    |
| Cancel, until it has stopped  | 100 ms      | none             | none      | `speed/save.spec.ts`    |
| a saved frame off the preview | 1.5 of 255  | none             | none      | `smoke/save.spec.ts`    |
| contrast of text, and edges   | 7:1, 3:1    | none             | none      | `test/style.test.ts`    |
| scripts and styles, gzipped   | 1,000 KB    | none             | none      | `smoke/page.spec.ts`    |
| Heart, gzipped, to read       | 1 MB        | none             | none      | `smoke/page.spec.ts`    |
| the tour, gzipped, to take    | 5 MB        | none             | none      | `smoke/page.spec.ts`    |
| what a voice says             | none: exact | `heart.test.ts`  | none      | `test/heart.test.ts`    |

The speed is of four layers from six videos at 45 to 60 Mbit/s, one of them 4K, with an effect on each and two heavy transitions at once. It has three tries, as
anything else that uses the graphics card slows it. Work is the worker's own time and its wait for the frame before, not the card's own.

- **Audit threshold:** high and critical fail; moderate is reported; an exception is written with why, and looked at again within
  90 days.
- **Allowed licences:** MIT, BSD-2-Clause, BSD-3-Clause, ISC, Apache-2.0, 0BSD, Unlicense, and Unicode-3.0 and Zlib, which parts of `phonon-tts` are under; anything else asked about by name. MPL-2.0 was, and is allowed for Eigen alone, which is in ONNX Runtime: its source has a link in `public/licences.txt`.
  As Cutup itself is under the GPL 3.0, GPL-3.0-only and GPL-3.0-or-later may be taken in too. GPL-2.0-only may not, as the two cannot be given out together.
  Whatever of the GPL is given out with the page has a link to the source of that very version in `public/licences.txt`.
- **Surviving mutants:** no mutation tool yet.
- **Accepted findings:** none yet.

## Tests that fail by chance

A test that fails once is run again with more workers than there are processors, `npx playwright test --workers=10`, which brings most of it out. It has been one of these each time:
pressing or typing before what is fetched or drawn is there; a picture of a project, or what is kept after 0.4 s, which come in their own time and change what is kept; a finger or a mouse near the
edge of the timeline, which goes along for as long as it is held there; something that plays by itself and has not stopped. A test waits for the thing itself, and never for a time. A limit of time is only for what is stuck, and is generous.
What is drawn again on another page is compared by `apart` and not by a sum of it: on a Mac a dot or two of a letter can be off by 1 of 255.

## Done, here

A unit test whose expected frames were worked out by hand, the fuzzer doing the new thing too, a step in `smoke/` by the real control, bugs
planted and seen to fail, `npm run check` green, and the page looked at headless at 1280, 375 and 320.

## What is not held

- What LinkedIn's app lays over a tall video. The guide goes by what Meta says of Reels.
- The colours of cards are changed in their pack alone.
- How far a ready-made movement goes at first is a guess. One of a thing that is ten times as large as the frame cannot get larger, and is points from then on. Something turned past half way round between two points turns back the
  other way. Points of volume have no control, and marks on the timeline are not dragged by a finger.
- That a zoom glides for 0.7 s, goes in no more than six times, goes straight to one that is less than a second away and is 3 s long at first are guesses, as is that a file looks soft at over twice its own dots. Nobody has judged one by eye in a real screen recording. Its bar in the timeline is dragged by a mouse alone; a finger has the rows.
- Other recordings have been tried with made clips alone. When each begins is put in step by hand, by a number, and nothing finds it. Captions over the words of a card are not said by any check, only those over a clip.
- That a mark is drawn in half a second, fades in a fifth of one and is there for 3 s at first are guesses, and so are the three widths. Nobody has pointed at anything in a real screen recording with one. All of them are drawn again for each frame of a zoom, which has been measured on one Mac with two of them, and not with twelve. One stays at its place in the clip, and follows nothing that moves in it. Its bar in the timeline is dragged by a mouse alone.
- How the layouts are divided, where the small one in the corner is and its thin white edge, and which two lie beside or over each other in another format are judgements, and nobody has judged them in a real video. Clips of a layout go along as one of them is dragged or moved by the keys, by `withTheirs`, and are trimmed with it where they began or ended together, by `trimTogether`. Typing when it begins or how long it is, and an assistant, change that one alone. What four clips at once cost on a graphics card has not been measured.
- The green screen has been tried on made pictures alone, and on nothing filmed. Pixelate hides nothing for sure at less than full strength, and blocks of 1% may be read.
- The ready-made looks and the evening out have been tried on made clips and still photos alone, and on nothing filmed. How far a clip is put right, and at what distance it is another kind of picture (3 stops), are guesses. Evening goes by the middle of
  each clip, as one number for all of it: one whose light changes partway is not followed. What a look costs on a graphics card has not been measured, with one more pass for each item in sight, or two with evening.
- How the 96 looks by `Cutup` do on a graphics card has not been measured, nor on anything filmed. The heaviest are Oil paint, Shatter, Blocks in 3D, Relief, Neon edges, Smoke, Point cloud, Stained glass, Northern lights, Pencil sketch, Crystal, Paper cut, Ridge lines, Gemstone and Flyover. Mosaic is run ten times over. What finds its
  strokes or lines in the picture may flicker over grain.
- How good a pack is that an assistant makes from the text of `brief.ts`: three were tried, by one assistant. Words that lie on other words on a card are not named. A pack that was changed in
  another tab is not known of in this one until it is loaded again.
- How fast is too fast to read, of credits that roll and a line that runs along, is a guess. A card has room for 500 letters, which is some 20 lines of credits.
- The fonts of the looks have the letters of western Europe alone. Others, such as those of Polish, are in the device's own beside them. Playbill, Blueprint and Margin have no room for a picture on their cards. A picture on a card is
  always whole and never fills its place, so a wide photo is small on a tall card.
- The charts have been looked at by whoever built them alone. A number is read as English writes it, so `1.200` is a little over one. The font of code is the device's own, and how wide words are in a conversation is a guess, so a bubble may be wider than its words. Of too many lines all are drawn, too small to be read, which the details say.
- The borders of the map are as Natural Earth has them for the German government: Ukraine whole, Kosovo and Western Sahara by themselves, and Abkhazia and South Ossetia as part of Georgia. Others see some of them otherwise. It knows 813 towns, in English alone, and no states or counties.
- A calendar begins its weeks on a Monday, in English alone. A countdown takes a second for each number only for as long as it is as long as it was put in.
- A pack cannot leave out the cards of `figures.ts`, nor the rolling credits or the running line, as packs from before them say nothing of either.
- A card with no font of its own is in the device's, and differs from one device to the next. Nothing says so but the details.
- That the words of a card are small is known only of one that is in sight, or was. How cards do as they play has not been measured on a graphics card.
- A saved file is played back in Chromium and read by `ffmpeg`. No other player, phone or social site has been tried. The software encoder says that its
  colours are of the full range, and the graphics card's that they are not. `ffmpeg` has both right.
- Nobody has listened to a fade, to music that goes under speech, or to speech with its silences cut: how fast, how far and how quiet are guesses. What counts as
  speech is anything as loud as 0.02 of 1, so a noisy recording holds the music down all through.
- Cutting the silences of one item moves what follows on the layers it cuts, and nothing on the others, such as a name strip. Cutting those of all at once takes the others along.
- The sounds of transitions and titles have been measured and not listened to in a video made here. Which goes with which transition, and how loud they are beside a voice, are guesses. A file of clips cannot be written by the page.
- The model that makes sounds is not in any test: a script stands in for it, and it is tried by hand on a Mac. It is only known to run there, on Apple's own chips. Nothing checks that what is made is what was asked for, or that a piece of music ends well.
- Nobody has listened to a part that was made again, or to where it meets the rest. How much of the end is made again as a take goes on (8 s), and how far off the three ways of being like one are, are guesses. Each time a take is gone on from it is made an MP3 again, and may be a little quieter as a whole. One that goes on may stop at its new end with no ending.
- Beats were held against a model made for finding them, in 16 pieces that were all made by one other model, and in made drums: it found the same speed in 13 of the 14 that have a beat, and half of it in the other, and its beats were 0.011 s off at the middle at most. No music played by people was tried. One whose speed
  goes more than some 3% up and down has none found. Of what goes much faster than 140 a minute half as many may be found. Bars are taken to have four beats, and where they begin was found in 10 of 11 pieces in which that model was sure of it. Nobody has judged a cut on a beat by eye and ear.
- Where music changes was held against what whoever built it saw in pictures of the same 16 pieces, before any of it was found: 43 of 50 were. Of what was marked besides, most are cymbals that had not been noted. In the 10 pieces whose bars are known for sure all but one begin with a bar, not counting the last few seconds. Nobody has judged them by ear. One that comes on slowly, as a
  swell does, is at no moment and has no mark. The instruments are not told from each other.
- How far a cut may go to the music (2 s), how slow a clip may get for it (75%) and how short a shot (1 s) are guesses. Nobody has judged by eye and ear what it makes. A clip that only has noise of its own is taken for one that is heard, and stays until somebody says otherwise.
- The middle of a transition is not caught by a change or a beat, only the ends of what it joins. Captions, points of movement and the plan are not either. An assistant is told when music changes and when bars begin, and not each beat.
- Nobody has listened to the mix. It is held to by numbers alone, and so is how near the picture is to it: headphones are not tried.
- When a word is said is known to about 0.03 s, against another model's hearing of 108 words. Nobody has judged by eye and ear whether captions that follow a voice are in step. Those of a clip that was not listened to go by a guess.
- A caption by itself is put elsewhere one at a time, and by no more than nine places. A height is for all of them, and a pack has one only by where its card of captions lies. Captions cannot be dragged on the picture. One that is too long for two lines is in smaller letters, so its first line is a little higher. A pack whose captions have a box that is not in the middle has them lie in that box.
- How words come on has been looked at by whoever built it alone. How those of captions leave cannot be set. The pack editor draws its cards still, so how words come is only seen in a video.
- Chromium alone, on one machine. No Safari, Firefox or phone, whose decoders may give fewer frames at once.
- A frame that is new as the project is changed while it plays may be one behind, which nothing can see.
- The first files to come stall the page for a tenth of a second, as Chrome gets ready to play sound.
- How fast things glide, and what is marked as the line is over it, has been judged by whoever built it alone. The line on the play button goes by the loudest moment of each frame, and not by how loud an ear has it. A video is looked through in the files by its small pictures, a second or so apart, and not in the library.
- What the row of all shapes costs on a graphics card, as one drags, has not been measured. It is still while the video plays.
- How long an edit takes with 300 items on a layer has no gate.
- No screen reader has been tried, only that everything has a name of its own. Fingers are only a browser's idea of them.
- A project over some megabytes has not been exported or opened in a test, nor has one near 4 GB. Safari and Firefox may keep less, or ask first.
- How long a script takes to say is a guess, by words a minute and a pause for each full stop. A language written with no spaces counts as next to nothing.
- The teleprompter has not been filmed from, nor tried on a phone, which is only asked not to go dark. Its speed and size are forgotten on a reload.
- Music goes on ending with the picture only as long as it did so before an edit. It is not known from a voiceover that was made elsewhere.
- Which layers are folded is forgotten on a reload, but for the captions and the plan. On a phone no row is folded. What `layerName` takes for narration is whatever is of a shot or was read or recorded, so a voiceover that was made elsewhere is called Music.
- The films of the tour show the page as it was when they were made, and nothing says when it has come to look otherwise: only the names in its notes are held to. Nobody has listened to it, or been taught by it, and it has no music. It is in English and in wide alone.
- Nobody but whoever built it has been led by the steps. A caption on the timeline is dragged by a mouse alone.
- Nobody has listened to a video that was made as loud as others, only a meter, `ffmpeg`'s, which had three of them at 14 LUFS as this has. LinkedIn does not say how loud it plays, so 14 LUFS is what other sites do. How good Smaller looks, and a file under a small size, is a guess, and what the graphics card's encoder does with a limit has not been tried: the software one takes twice what it is given for grain.
- Which shots could be which part of the plan is a guess by time alone, tried on two scripts. What only a drawing tells is said in the details once somebody asks for it there or has opened Save, and after the next change it is to be asked for again.
- A part of the plan that is a few seconds long has its name on its side on the timeline, and none on a phone, where it is pressed in the script. The pack editor has no plan, and an assistant cannot change one.
- How long a hook, a chapter and a close are best is a judgement, and nothing that was measured, and so is which ready-made hooks there are. What the row of the plan costs as one drags has not been measured on a graphics card. A hook with nothing filmed for it is not in the video, and its place says its words.
- Whoever begins to speak in the first 0.4 s of a clip beside a card is faded there. Files put in with no script still fade into each other over a second.
- What goes on round a video in a shape unlike its own is as good as its edges are plain: of anything filmed it is a glow. That a tenth of one can be cut off is by the usual margin for words, and a guess. A clip made for tall is small in wide, where only one made for that is large. What it costs on a graphics card has not been measured.
- The background of a shot with nothing filmed stands still and is cut to and from. It is the same for all of them, and is changed in the title card of the pack alone.
- Where a clip is shorter than the voice of its shot the background is seen for the rest, or black for less than half a second.
- A clip is dragged out of the library by a mouse alone. Where a part begins and ends is pressed as it plays, and cannot be typed.
- The library is in one browser alone, and no file of it can be taken to another. How it does with hundreds of large videos has not been tried. Two tabs know of each other's
  changes to it only as it is opened again.
- Undo does not go back past a reload.
- Nobody but whoever built it has started a video from another. A place beside a clip is a cut, and the transition comes back once both are there. A file that is longer than its place shows its beginning, and is moved about in it by hand. Nothing says that the music is the same as last time.
- Nobody has judged the frames round clips on a real recording of a screen: how wide the edge of a phone and how high the bar of a window are, by how much one stands back from the edge in a layout (4% of the shorter side), and how dark its shadow is are guesses. What lies at the top of a phone's screen is under the black there, as on a phone. One is chosen by a press on its clip, and not on the bar or the edge round that; once chosen all of it is dragged. Pasting a look does not take the frame along.
- One pack on many videos: the picture in the list of one that is not open is as it was until that is opened. Nobody has judged the cuts it makes by ear, nor tried it with hundreds of videos.
- A transition put on a cut by hand takes a second, whatever the pack says of it.
- The journal's file has been written in tests through a file of the browser's own, and never through the window in which one is chosen, nor in a folder that is kept in step by a cloud. Its
  links have been read from made ones alone. Each browser has a journal of its own, and one file brings two together only as it is opened in each.
- A page from before a post in the journal had its words leaves them out of the file where it writes the same one. They come back from the browser that has them, unless the post itself was changed there.
- What LinkedIn shows before "see more", 140 letters, is what others measured, and goes by lines too, which is not counted. The chapter times have not been tried on YouTube, whose rules they go by. YouTube may count letters of other languages as more than one.
- Recording has been tried with the browser's own beeps alone, and with no real microphone.
- How long a voice of Kokoro takes over a script on a Mac or a phone is not known: on the machine it was built on it took 1.4 times as long as it is said.
- The models are fetched from Hugging Face in no test, only by hand: a small, a full and a Kokoro voice were, in Chromium under the headers of `netlify.toml`, on 2027-01-02. Were it to hand its files out from hosts under another name than `hf.co`, the page would be refused them. In other parts of the world it may use hosts that were not seen.
- How a voice says names and rare words, which it guesses. Nobody but the owner has listened to them, to a few lines of each British one, or to one slowed down or sped up: what hears words has understood all of them from 70% to 140%, with a word or two of 33 wrong at 140%. One in capitals that is not in the list of `lettered.ts` may be said as a word, and can be typed as `A.B.C.` Only the small British voices are asked for words as Britons say them: the full ones read for themselves, and say tomato, schedule and privacy as Americans do. What eSpeak NG makes of a word that is in no list was as the dictionary has it for 48% of 1,341 words it was tried on, and for 44% by the American guess, and is often near where it is not.
- Nobody has listened to a full voice slowed down or sped up, only what hears words, which understood five from 70% to 140%. How long one takes over a script on a Mac or a phone is not known: on the machine it was built on it read 1.5 times as fast
  as it is said. When its words are said was off by 0.04 s at the middle, 0.08 s for one in ten and 0.17 s at most, going by small voices timed by each other, at 189 words. It says A.I. wrong, and AI right.
- How near captions begun from a script come to somebody who really speaks: only made sounds were tried. Nor what drawing them costs as it plays.
- What drawing the picture of a project costs on a graphics card, as one edits, has not been measured. It waits while anything plays or is saved.
- What hears words knows English alone. It makes other words of names, of two who speak at once and of who is far from the microphone, leaves out many an "um", and
  can take laughter or a bark for a word. How long it takes has no gate: 21 s for a minute of sound on the machine it was built on, in 700 MB of memory. No phone was tried.
- Claude Code has made one video on a Mac, of made clips. How long one call may take is not known. How long a pause in a spoken shot is too long, and how much of a picture a caption can cover, are guesses.
- How long a card, 5 s or as long as it takes to read twice, and a picture, 8 s, can stand still before that is said are guesses too. Anything with an effect on it is taken to move, and a clip in which nothing moves is not known. That there are no captions is said only of a video whose words are known.
- There is no CI, mutation tool or licence script.

## How a change lands

The rules are guardrails/GUARDRAILS.md's _Landing a change_. This project's answers:

- **Merge style:** a merge commit
- **What an agent may do without asking:** nothing
- **Stale after:** 30 days

It is at https://github.com/onion2k/cutup, which is public, under the GPL 3.0 alone: `LICENSE`. There is no release. Its address online is https://cutup.ooer.com/, and the README says what works there and what does not: **whatever needs more than the page, as `build/maker.ts` does, is put in its table.**

## Who uses it

Nothing. `src/clipkit/` came out of imgsvg2, which has its own copies: a fault found in either is looked for in the other.
Code that anyone but the owner wrote here is under the GPL, and does not go into a project that is not.
