# Cutup: start from a video, zoom, layouts, frames, marks and the post

State: building, part 2 of 8.

Facts hold on `639fb7d`. Figures that were not measured are called guesses. Six features, in the order they were agreed in. The first and the last stand by themselves. The four between them all say where a clip is seen and what is drawn on it, and share what is under _What is shared_.

## What it is for

It is done when somebody can take the last video as the start of the next, show a screen recording so that what matters is large, framed and pointed at, put two things beside each other, and leave with the words of the post.

## Acceptance criteria

1. **Start from a video.** One press in the list of projects opens a new one with the same shape, pack, script outline, layouts, cards, timing and music. Each clip is an empty place as long as it was. A file that is put in goes to the first empty place, or to the one it is dropped on. The project it came from is the same to the last byte.
2. No empty place is ever seen in an exported video as anything but the background of the pack, and the checks say how many are left.
3. **Zoom.** A box drawn on the picture is what is seen, whole and as large as goes, in every shape. The picture glides there, stays and glides back. Two boxes near each other in time go from the one to the other without going back between.
4. A zoom stays on the same moment of its clip after a cut, a trim, a move, or a change of speed.
5. **Layouts.** From one clip, two presses and a file give two clips side by side, and the same for one over the other, a small one in a corner, three, four, and before and after. Every shape has panes that suit it.
6. Zoom, movement and placing work inside a pane, and nothing of a clip is seen outside it.
7. **Frames.** One press puts a clip in a browser window, a phone or a plain rounded frame, with a shadow, on the background of the pack. A zoom goes on inside the frame, which stays where it is.
8. **Marks.** An arrow, a circle, a box or an underline is drawn with one drag on the picture. It draws itself on in the colour of the pack, and points at the same thing of the clip through zoom, movement and every shape.
9. **The post.** After an export the script is there as a post for LinkedIn or YouTube, to change and to copy. Nothing in it was not in the script or the plan. What was posted is kept in the journal.
10. Each of these is one step back, is done by mouse, finger and keyboard, and can be asked for by an assistant.
11. A frame of the file is as the preview was, within the gate there is. All that was saved before reads as it did, and every gate in `AGENTS.md` holds.

## What is shared

- **A moment** (`core/moments.ts`, new, with part 2). Something an item has for a while: `{ id, at, lasts }` in frames of its item, as points are. Zooms and marks both are. It may lie outside the item after a trim, so that trimming back brings it back. `begunLater`, `paced` and `refit` in `edits.ts` go through `varied`, and that is where moments are moved and stretched too, **so that no edit has to know of them.**
- **A spot of a clip** is a place in its own picture, from 0 to 1 across and down, and never in the frame. That is why a zoom and a mark are right in every shape. `core/spots.ts` (new, with part 2) turns a spot into a place in the frame and back, from the place, turn and pane of the item and the size of its file. `placed` in `draw/passes.ts` asks it for its sum, so there is one.
- **A pane** (`core/panes.ts`, new, with part 4) is a box in the frame, `{ x, y, wide, high }` in parts of it. An item that has one is laid as if that box were the frame, and is cut off at its edges. `spots.ts` takes the pane from the start, and until part 4 that is the whole frame.
- **Drawing a box on the picture** (`page/drawing.ts`, new, with part 2). A press, a drag and a box, by mouse or finger, and by the keyboard a box in the middle that arrows move and plus and minus change. Escape puts it away. While it is on, the clip is shown without its zooms. Zooms and marks both use it.
- **Order of drawing:** what is behind, the frame, the clip with its effects and the look of the video, its marks, and then the next layer. Captions are over everything.

## The download

**The limit has been 1,000 KB since 1 January 2027,** on the owner's word, so there is room for all six and the sums below, made for 750, hold nothing back any more. What each part may weigh stays as something to aim at.

It stands at 717.7 KB of 750, measured at b4b3d5c. The gate counts everything, so fetching the looks only when they are wanted would make the page open sooner and not make any room.

Zoom and the post came out larger than was guessed, at up to 7 KB and 4.2 KB. With those, and 4 KB for starting from a video, 17.1 KB are left for the other three. They are guessed at 12 KB and have 14 KB at most, which leaves some 3 KB over. So all six fit, as long as nothing else of any size goes to main meanwhile. It is measured again before each part is begun.

If they do not fit, the first place to look is the fonts of the looks, which are 274 KB of it. Made anew without their hints, and with the letters of western Europe alone, they came to 21 KB less. That was only weighed: nobody has looked at what it does to the letters, and a look that has been given out is not to change.

Each part has a most, below. **One that goes over it stops and says so,** before anything is taken out or the limit is asked about.

| Part | 1 | 2 | 4 | 5 | 6 | 7 |
| --- | --- | --- | --- | --- | --- | --- |
| Most, in KB gzipped | 4 | 7 | 6 | 3 | 5 | 4.2 |

## How it is built

- **A branch and a worktree to a part, landed on main by itself** once its checks are green, with a merge commit. There are no pull requests. Main is merged in before the last run of the checks.
- **New logic goes in a file of its own** in `src/core/`, and what shows it in one of its own in `src/page/`, fetched as it is wanted.
- **All of `VERSION` 1.** Each new key has a default in `reading.ts` and is written only where it says something, so `test/shapes/` and `test/kept/` stay as they are. Each part adds a project that has its keys to what is kept in `test/kept/`.
- **Each part** gives the fuzzer what a user can do, adds what must always hold to `test/rules.ts`, adds its edits to `doing.ts`, is told of in `telling.ts` and in `assistants/`, and adds its lines to `AGENTS.md`, _What is not held_ among them.
- **New controls:** what is used often is in the details, folded where it is long, and the rest is on the page of settings. Quiet, but each thing with an edge of its own.

Parts 1, 2, 3 and 7 share no file but the lists, and are built at once. Parts 4 and 6 are built side by side, and begin before 1 and 2 have landed with what needs neither: in 4 `LAYOUTS`, the box a clip is cut by and `Reveal.glsl`, and in 6 rough.js and the lines made by it. What they share with zoom, which is `moments.ts`, `spots.ts` and `drawing.ts`, comes from its branch, by a merge, and is not written again. Part 5 comes after 4, as a frame lies in a pane. Part 8 comes last.

## Parts, in order

- [x] **1. Start from a video.** _Check: criteria 1 and 2, by `test/again.test.ts`, the fuzzer, and `smoke/again.spec.ts` by the real buttons._
- [x] **2. Zoom.** _Check: criteria 3 and 4, with places worked out by hand in `test/zoom.test.ts`, and `smoke/zoom.spec.ts` in all four shapes._
- [x] **3. A sheet of pictures** of the layouts, the frames and the marks, each in wide and in tall with two packs, drawn by a page that is thrown away. What is liked is written here before 4, 5 and 6 are built. _Check: it is looked at and answered._
- [ ] **4. Layouts.** _Check: criteria 5 and 6, by `test/panes.test.ts` and `smoke/layouts.spec.ts`, which reads dots on both sides of each edge._
- [ ] **5. Frames for recordings.** _Check: criterion 7, by `test/mounts.test.ts` and `smoke/mounts.spec.ts`, with one zoomed and one half faded._
- [ ] **6. Arrows, circles, boxes and underlines.** _Check: criterion 8, by `test/marks.test.ts` and `smoke/marks.spec.ts`, which finds the tip over the same bar of a clip before, in and after a zoom._
- [x] **7. The post.** _Check: criterion 9, by `test/post.test.ts`, `test/journal.test.ts` and `smoke/post.spec.ts`._
- [ ] **8. The pass.** The full check on a machine with a graphics card, with a scene in `speed/` of two panes, a frame, a zoom under way and two marks. A short video about a screen recording is made with all six, by the page alone, and what was in the way is put right.

## Design

### 1. Start from a video

- **An empty place** is a new kind of `What`: `{ kind: 'empty', of: 'video' | 'image' }`, on picture layers alone. It has no file, no end of footage, and no sound. The types find most of what has to know of it: more than fifty files ask for the kind. `seenAt` leaves it out, `emptyIn` in `backdrop.ts` takes it for nothing, and it has the background of the pack whether or not a voice is heard.
- **`again(project, keeps)`** in `core/again.ts` (new) gives the new project. It keeps the shape, the pack with its files, the layers, how long each thing is, transitions, effects, looks, places, the sounds of transitions, how the script is read, and how captions look. Pieces of one clip for one shot, as are left when silences are cut, become one place.
- **What goes:** voices, recordings, captions and words heard, as they belong to other words. So do what was let be, zooms, marks and measured tones.
- **Four switches** in the window that asks: Music (on), Clips (off), Pictures (off), Words (off). On means that it is kept. Music keeps its marks. A picture that came with the pack always stays.
- **The script** keeps its shots, parts, chapters and what is to be seen. Words that go are kept beside each shot as `like`, 2,000 letters at most, shown grey in the empty box with how long they took. It goes when something is typed there. It is in no video, post or count of time.
- **Cards** keep their look and moves. The title is emptied, and takes its words from the script once there are some, by `titledAfter`, which has to learn that an empty title of an empty script is waiting. Credits and name strips keep what they say, as it is likely the same people.
- **Filling:** `film` in `shots.ts` puts a file in the empty place of its shot before it adds one. `fill(project, id, media)` in `again.ts` does it for a place with no shot. The file takes the place's layout, effects, transitions and length. A shorter file makes the place shorter, and what follows comes sooner. Files with no shot go to empty places in order. `nextToFilm`, the steps and the plan take an empty place for nothing filmed.
- **On the page:** `Start from this` in each row of `projects.ts`, beside Copy. The new one has a new id and no name. `store.copy` has the way; only files that the new project names are in it. An empty place on the timeline is an outline with the words of its shot, and on the picture there are words over the canvas, **which are in the page and never in a frame.**
- **The check** `empty-place` is an error and leads to the first.
- **Edge cases:** a project with no script; nothing but cards; one that is open in another tab, or newer; a file missing from it; no room; a place filled, undone, and filled by another; a clip shorter than the transitions beside it; an image in the place of a clip; a place that is cut, pasted or sped up; started from one that was itself started and is half empty; all four switches on, which is a copy without its voices.
- **Out of scope:** a list of templates of its own, sharing one, and filling several videos at once.

### 2. Zoom

- `Item` gets `zooms`, 20 at most: a moment with `box: [x, y, wide, high]`, in spots. Videos and images can have them, and cards cannot.
- **Why not points of movement:** they are places in the frame, so a zoom made in wide would be wrong in tall, and the box could not be changed afterwards. A zoom is worked out on top of whatever movement there is.
- **`zoomedAt(item, file, pane, into)`** in `core/zoom.ts` (new) is asked by `shown` in `at.ts`, and gives the place. At rest it is the place itself, the same number. In a zoom the box is whole in the pane, as large as goes, and no more than 6 times its size at rest. It is moved by as little as keeps the pane covered where it was covered at rest.
- **The glide** takes 0.7 s each way, or a third of the zoom if that is shorter, gently at both ends, and is part of the zoom's own length. With `k` as how large it is, `k = k0^(1-e) * k1^e`, and the middle goes by `(1/k - 1/k0) / (1/k1 - 1/k0)`, or by `e` where the two are as large, so that it goes in a straight line to the eye. Two zooms with less than 1 s between them glide from the one to the other, and the first is held until then.
- **On the page:** `Zoom` in the details and the key `z`, after which a box is drawn. It begins where the line is and lasts 3 s, or up to the end or the next one. A row for each has when, how long, and take out. Pressing it goes there and has its box on the picture to be changed. It is a mark on the item in the timeline, moved and made longer by its ends.
- Where a file is shown at more than twice its own dots the details say that it will look soft.
- `stills.ts` takes a zoom for something that moves. Ready-made movement and punch in go on as they are.
- **Edge cases:** a box at an edge, or larger than what is seen; a box of no size, which is no zoom; a clip that is turned, small, whole, covering, or with its edges going round; in a transition; on a still; slow zoom beneath it; cut in the glide; one right after another; over another, which is refused; faster, so that the glide is a frame; a file replaced by one of another form.
- **Out of scope:** following the mouse by itself, which a file of a recording does not tell, and finding what matters.

### 4. Layouts

- `Item` gets `panes`, one for each of the four shapes, or none. It is a key of its own and not in `shapes`, or every item in a layout would be placed by itself in every shape from then on. Panes are plain numbers, at least a twentieth of the frame each way, inside it.
- **Drawing:** a `place` pass gets `inside`, a box in pixels and how round its corners are. The compositor cuts by distance to that box, with the soft edge that there is now. What goes on round a clip goes as far as the pane. In a transition it is cut before the two are joined, and the transition goes over the whole frame.
- **`LAYOUTS`** in `core/panes.ts`, as data with a box for each place in each shape: `beside`, `over`, `corner`, `three`, `four`. Ids are kept once given out. What is chosen is as its name says in the shape on show. In another shape where `beside` or `over` would give panes more than 2.2 times as long as they are wide, it is the other of the two. **Panes meet with nothing between them and fill the frame,** with square corners, as was chosen from the pictures. Two that meet share the very same number, so that no line of what is behind shows at any size. The small one in the corner has a thin white edge, and no shadow. The corner is clear of captions and of what `clear.ts` says apps lay over. Which layout is on is worked out from the panes and is not saved.
- **`layOut(project, id, layout)`** puts the chosen clip in the first place, and empty places (part 1) on layers in front for the rest, for as long as the clip lasts and with its shot. Filling one is part 1's. Another layout moves what is there, and one with fewer places is refused where it would throw a file away, which is said.
- **Sound:** the first is heard, and the others come silent, which the details say with one press to change it.
- There are four picture layers, and each place takes one. Where a layer is not free for all of the clip, `layOut` takes another or adds one, and past four it is refused with the reason. A name strip and four places do not go together. The limit stays, as the speed is measured with four.
- **Before and after** is an effect, `Reveal.glsl`: the picture up to an edge, with a line there. Its settings are the edge, the direction, and the line's width and colour. `reveal` puts the second file over the first, whole, with the edge going across all through by points that are there already. So it can be steered by points, and is in the grid of effects too.
- **On the page:** `Layout` in the details of a clip, as small drawn pictures. On the picture the box is that of the pane, whose sides are dragged in the shape on show alone, and a button has the clip inside it moved instead. An edge that two panes share is moved for both.
- **Backgrounds:** `emptyIn` counts items with panes together. Those of a layout leave nothing bare, so it is seen where a pane was made smaller by hand, its clip is over, or it has a frame in it.
- **Edge cases:** no layer free; a clip longer or shorter than the other; one of them cut, moved, or taken out; a pane over another; effects, a look and a transition in a pane; a card in one; rounded corners by effect; a turned clip; a phone's width; a pane of a few dots in a small preview; undone in a drag.
- **Out of scope:** panes that move or grow as it plays, a layout of one's own kept by name, and layouts in a pack, and gaps and round corners between panes.

### 5. Frames for recordings

- `Item` gets `mount`: `{ kind: 'plain' | 'browser' | 'phone', says? }`. `says` is what stands in the address of a browser, 80 letters at most. **It looks the same with every pack,** as was chosen from the pictures: a light grey window with three grey dots and a white address, a near black phone, and a plain one that is the clip with round corners and a shadow. Those colours are said once, in `mounts.ts`. No window or phone is that of any company.
- `core/mounts.ts` (new): `mountOn(item, pane)` gives what is drawn as the plain shapes of `figuring.ts`, and the box the clip is laid in, with how round it is. The pane is the outside. With no pane yet `setMount` gives it one: as large as goes in 84% of the frame in each shape, in the form of the file, and for a phone in the form of a phone. Taken off, it takes that pane along unless somebody has changed it.
- A `Shape` gets `shade`, a soft shadow under a box, which `draw/card.ts` draws by the canvas. **There is no new shader.** The frame is a picture from there, made once and not for each frame, and laid beneath the clip with the same `place` pass.
- An item that is faded or in a transition is put together aside and laid as one, or its frame would be seen through it. The two rooms aside that transitions use are there for it.
- **The background** is that of the pack, as with layouts, and an image or a clip on a layer beneath goes before it.
- **On the page:** `Frame` in the details: None, Plain, Browser, Phone. The address is shown only for a browser.
- **Edge cases:** a wide recording in a phone, which covers its screen; a clip with an effect, which stays inside; zoomed until its edge comes in; half clear pictures; a frame in a small pane, where it gets thinner and then goes; no pack; a pack whose background is as dark as the frame; the graphics card lost; an address from right to left; two with frames in one layout.
- **Out of scope:** frames in the colours of the pack, frames turned in space, laptops, a frame of one's own, and frames in a pack.

### 6. Arrows, circles, boxes and underlines

- `Item` gets `marks`, 12 at most: a moment with `kind: 'arrow' | 'circle' | 'box' | 'underline'`, `from` and `to` in spots, a colour of the pack, `accent` by itself, and `wide`, as one of three.
- `core/marks.ts` (new): `marksOn(item, file, pane, into)` gives lines of the frame, by `figuring.ts`, each up to as far as it has been drawn. It draws itself on in 0.5 s and fades in 0.2 s. **All of them are as if drawn by hand,** as was chosen from the pictures: an arrow is bent, a circle goes a little past where it began, a box has corners that do not quite meet, and an underline is two lines over each other. How uneven each is comes from its id, so it is the same in every frame.
- **The uneven lines are made by [rough.js](https://github.com/rough-stuff/rough)** (4.6.6, MIT, last released in November 2023), tried here on pictures. Only `line`, `ellipse`, `rectangle` and `curve` of `roughjs/bin/renderer.js` are taken in, which is 1.7 KB gzipped by itself, where all of it is 9.2 KB. They need no page and give plain points, and with a `seed` above nought, made from the id, they never ask `Math.random`. **Every line is drawn twice, as it does by itself,** which was chosen from pictures over one stroke: a roughness of 3 and a bowing of 2, for lines 10 wide in a frame 1080 high. An arrow is a curve and two lines for its head, which are less rough, at 1.8, or its tip is lost. One stroke draws itself on after the other. Its curves are made into points, so that they can be drawn up to a part. Node cannot load that file by itself, as its imports have no endings, so vitest has to take it in by `server.deps.inline`. It is worked out in the picture of the clip and then placed, or its unevenness would swim in a zoom. It goes in by a commit of its own, with its name in `public/licences.txt`. Each has an edge of `paper` beneath it, so it can be seen on anything, as the lines of `labelled.ts` have. **How thick a line is goes by the frame and not by the zoom,** so it stays sharp.
- They are drawn by `draw/card.ts` to a picture as large as the frame, cut off at the pane, and only again when something in it has changed. In a zoom that is every frame, which is measured in part 8 as words that come on were not.
- **On the page:** `Point at something` in the details, then which, then a drag on the picture by `drawing.ts`. An arrow points at where the drag ends. One is chosen by a press, and its ends are dragged, as `labelling.ts` has its dots. It begins where the line is, for 3 s. Rows as those of zooms.
- **Edge cases:** a drag of no length; off the picture; on a turned clip; in a zoom that has it out of sight; two at once; in a transition; cut while it draws itself on; on a clip that is faded out; a file replaced; no pack; a colour like that of the clip; over a caption, which stays in front.
- **Out of scope:** words on a mark, for which there are name strips and labelled pictures; exact shapes; drawing by free hand; and following something that moves in the clip.

### 7. The post

- `core/post.ts` (new): `postOf(project, place)` sets out the script. For LinkedIn: the hook, an empty line, each chapter as a paragraph, and the close. For YouTube: a title, those words, and the chapters with their times. **It writes nothing of its own,** and adds no tags.
- Chapter times are listed by YouTube's [rules](https://support.google.com/youtube/answer/9884579): the first at 00:00, three or more, and each 10 s or longer. Where they do not hold there are none, and it says why. What comes before the first chapter is called by the title.
- A post on LinkedIn has 3,000 letters, and about the first 140 are seen on a phone before "see more", by [what others measured](https://authoredup.com/blog/linkedin-character-limit). The box says how many there are and marks where that is, as about.
- `Project` gets `post`, by place, once one was changed by hand, 5,000 letters each. Until then it goes by the script. `Begin again from the script` brings that back.
- `page/posting.ts` (new, fetched as it is opened): `Write the post` beside `Add it to the journal` once a video is exported, and in the window of projects for the one that is open. Places, a box, Copy, and `Add it to the journal`.
- A `Post` of the journal gets `says`, 5,000 letters, read with nothing as its default, joined as the rest of it is, and a column in the table that is exported. A page from before this that writes the same file leaves it out, which goes in _What is not held_.
- **Edge cases:** no script; a hook alone; a voiced video with no chapters; chapters under 10 s; over 3,000 letters; words from right to left; half an emoji at the limit; a copy that the browser refuses, when the words are chosen instead; the script changed after the post was; words that begin with `=` in the table.
- **Out of scope:** posting it, writing it by a model, and links or tags. An assistant that works the page can write a better one into the same box.
