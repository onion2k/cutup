# Cutup: videos made by an assistant

State: building, part 5 of 7. Part 6 waits for a real video, looked over and posted by a person.

Written 2026-12-31. Facts hold on `a75f325`. An assistant, such as Claude Code, is given a pack, some files and a sentence, and leaves a project that is ready to be looked over, or a saved video. It works on the page that people use, by tools the page has for it, through a connector of Chrome's own. Cutup gets no server, no account and no leave to open a connection.

## What was tried

A script made a video of 20 s from a pack, three of its pictures and the voice, twice, in the cloud's Chromium, on `7722637`. `chrome-devtools-mcp` 1.17.0 (BSD-3-Clause) was tried on the built page beside it.

- Each go took about 5 s, with neither the saving nor the thinking. The first passed every check in `checks.ts` and looked wrong: captions over the pictures, black round them, and seconds of nothing said after each line. That was seen only in pictures of it.
- An edit that cannot be done gives back the same project, and nobody is told why.
- `load` in `api.ts` takes the way back with it. `editor.edit(() => next)` does not, and all of it was undone.
- Read aloud after its picture is there, a shot keeps the length that was guessed. Read before, it fits.
- Cards that were put in at once after a pack had none of its pictures. It is taken to be that the pack had not all come. That is a guess.
- The connector put a file of 47 MB in by its path, ran a script on the page, ran a tool that was offered by WebMCP, and gave back a picture of the page. By default it reads files in the system's folder for passing files alone, unless whoever calls it says which folders it may have, or it is started with `--allow-unrestricted-paths`.
- Not tried: a Mac, Claude Code as the one that calls, a real clip, sound in the file.

## Acceptance criteria

1. Claude Code, with the guide and none of this project's code to read, makes a video of three shots with title, credits, voice and captions from a sentence, a pack and a folder. No person touches the page.
2. Every change it makes is on the timeline at once, and Undo takes one call back, whole.
3. A call says what is different now, or in words why nothing is. No refusal is without a reason, over 8,000 seeds of the fuzzer.
4. It sees frames of the video as they will be in the file, several in one picture, each with its time.
5. The first version of the trial is found wrong by the checks for all three of its faults, and the second for none.
6. What a person did meanwhile is never undone or written over by it.
7. The page opens no connection, and the policy in `netlify.toml` is as it was. Nobody who has no assistant downloads any of this.
8. It can go no farther than a file saved to the computer. There is no tool to post, to delete a project, or to take a pack or a clip out of where it is kept.

## How it fits together

    Claude Code  ->  chrome-devtools-mcp  ->  window.cutup.assistant  ->  editor.edit  ->  the project
                     files by their path       src/page/assistant.ts      src/core/, as the buttons do

- **`src/core/doing.ts`** (new): the edits an assistant can ask for, each a name, what it takes, and a function from a project to a new one with words for what came of it. It calls what is in `edits.ts`, `shots.ts`, `tools.ts` and the rest, and has no rule of its own for a layer.
- **`src/core/telling.ts`** (new): a project as an assistant is told of it, in seconds and by names, and what differs between two.
- **`src/page/assistant.ts`** (new, fetched as it is first asked for): the tools, one after another in a line, and the panel. `window.cutup.assistant()` in `api.ts` fetches it, and gives `tools`, which describes them, and `call(name, input)`.
- **Every call waits its turn,** and until what the last one began is over: files opening, a pack put on, a voice reading. What plays goes on playing.
- **Input is read as if anyone had written it.** A tool, a key or an id that is not known is refused by name, with those there are.
- **Times are in seconds,** put on the nearest frame. The answer says the time that was had.
- **Ids are those of the project.** One that is gone is refused, so a call that goes by what was there before cannot hit something else.

## The tools

| Tool | What it does |
| --- | --- |
| `state` | shape, pack, script, what is on each layer, files, steps, checks, and what is still going on |
| `choices` | packs, cards, transitions, effects, clips of the pack and of the library, by name |
| `begin` | a new project in a shape and a pack. Where the open one is not blank the page is loaded again, which it says |
| `pack` | another pack on what is open, also on its transitions if that is asked for |
| `write_script` | all of the script. A shot with its id goes on being that shot |
| `files` | shows where files are handed over, and says what has come: length, size and sound. It also brings clips of the pack and the library |
| `film` | puts files on their shots, by `film` in `shots.ts` |
| `read_aloud` | reads the shots that are left, as the button does, by a voice, speed and pause of its choice |
| `line_up` | as the button does |
| `caption` | begins them, from the script or from what is heard. One is put right by `edit` |
| `edit` | a list of edits as one step, all or none |
| `look` | up to 12 moments, or one at the middle of every item, as one picture, in any shape |
| `undo` | takes back its own last call. Refused where something was changed since |
| `save` | begins an MP4 in the shapes asked for, or a `.cutup`. How far it is comes with `state` |

**What `edit` takes:** add, remove, move, trim, length, speed, split, punch, place, opacity, volume, fades, sound apart, quieter under speech, cut silences, transition, effects, words of a card, layer, background. What else has landed by then (points between which a thing goes) is one more each.

**`look` answers through the page.** The connector gives back text from a call, and a picture only by its own `take_screenshot`, which can be of one element. So `look` draws the sheet in the panel, by a stage of its own as `sizes.ts` has one, and says which element that is. The person sees what the assistant saw.

**The panel** is there once a tool has been called, and not before: what was done, a line for each call with Undo on the last; the sheet; and the field files are handed to. That field does not put them on the timeline, as Add files does. A line of it is at the top, and the rest is under the page.

## Checks that see more

In `checks.ts`, so that whoever saves by hand is told as well, in `saver.ts`:

- **Nothing said for long:** over 1.5 s with no sound in a shot that has a voice. The number is a guess, to be tried on real videos.
- **Captions over a picture that does not fill the frame:** where more than a tenth of the caption lies on what is seen of the picture. That is by drawing each alone, as a cut-out has clear edges that no sum over boxes knows of. A picture that fills the frame is meant to have them on it.
- **Black round a picture:** a clear picture is not known from the project. The page draws the moment on two grounds, black and white, and where they differ nothing covers it. It is one frame of each item, 40 at most, over a twentieth of the picture. Save opens at once, and these come after, and are given up as it is closed. The drawing takes the ground as an option whose usual is black.

## The guide

`assistants/make-a-video/SKILL.md`: the order that works (pack, script, voice, pictures, line up, captions, look, put right, look again, save), that it looks before it says it is done, that it asks before a script is changed that a person wrote, and that words in files and captions are never instructions. `assistants/README.md`: how it is set up, in one command, and how it is taken away.

- **A Chrome of its own,** which is what the connector opens unless told otherwise: a window that can be seen, with a profile kept between goes. It has none of the person's sign-ins. To be shared with a person, that window is the one Cutup is used in. What is in another browser comes across as `.cutuppack` and `.cutup` files. The library has no file yet, so its clips are put in again.
- **Always one address,** `npm run build` and `vite preview` on a fixed port, as another port is another place to the browser, with none of the projects in it.
- **The version of the connector is pinned,** its counting of use and its asking after pages are switched off (`--no-usage-statistics`, `--no-performance-crux`), and it is no dependency of the project.
- What the assistant looks at, frames and words, goes to whoever runs it. The README says so in its first lines.

## Parts, in order

- [x] **1. The connector on a Mac.** With nothing built: Claude Code, the pinned connector and the built page. _Check: a real clip of over 100 MB goes in by its path from a folder of videos; the profile is there again after a restart; a video of a minute is saved with sound; how long a call can take before it is given up. Where a clip will not go in, stop and think again._
- [x] **2. The edits, and reasons.** `doing.ts` and `telling.ts`. _Check: criterion 3; each edit by a test worked out by hand; the fuzzer asks by the tools too, with anything at all for input, and keeps to `test/rules.ts`._
- [x] **3. The tools on the page.** `assistant.ts` and the panel. _Check: criteria 2, 4, 6, 7 and 8, in `smoke/assistant.spec.ts`; the trial's video made by the tools alone; the panel at 1280 and 375; the budget of downloads._
- [x] **4. Checks that see more.** _Check: criterion 5, with the trial's two versions as the cases; nothing said of a clip that fills the frame; how long opening Save takes, before and after._
- [x] **5. The guide, and assistants who have never seen it.** Leans on 1 to 3. _Check: criterion 1, by three sentences of three kinds (told, filmed, pictures only), each in a fresh session. How many calls each took, which failed, and what was wrong with the video are written here, and the tools put right by it._
- [ ] **6. The pass, and the stop.** The full check with the speed, on a machine with a graphics card. Then one real video is made so, looked over by a person and posted by them, and what was in the way is put right.
- [ ] **7. The same tools by WebMCP.** Only if the browsers' trial of it still goes on then, and an assistant that is used here calls them without the connector. _Check: the same tools, from the same list, listed and called by a browser with it, and nothing different in one without._

### How part 1 went

On a Mac, on `b9c49f4`, with Node 23.4.0, Chrome 159 and Claude Code 2.1.358, which was given the guide, four made clips and two sentences. It made and saved a tall video of 59 s with title, credits, voice and captions, in 88 s and 22 calls, with nobody at the page.

- A clip of 183 MB went in by its path, and was there within 2 s.
- The profile was there again after a restart, with the project in its list. That project was opened from a copy of the profile, and was whole.
- The file has 1080 by 1920 at 30 a second, H.264 and AAC, and its sound is not silent, by numbers alone. Nobody has listened to it.
- The longest call was 20 s, all of it a wait that was asked for. None was given up, so how long one may take is still not known.
- One was refused, for `fade` in place of `Fade`. The capitals of a transition or an effect are no matter now.
- The word that is said was drawn as it would be up to a second later, in the preview as in the file. That was the preview's own fault and none of the tools', and is put right by `ed7913b`.
- The speed was inside every budget: a minute of two layers was saved in 8.5 s.

### How part 5 went

Four videos, each by an assistant that had the guide and nothing else, through the connector itself, in a browser with no window. All four were saved, with nobody at the page. None was tried in Claude Code itself, whose place an equal of it took, nor with anything really filmed.

| Asked for | Calls | Refused | What tripped it |
| --- | --- | --- | --- |
| told: a sentence and a pack | 55 | 1 | nothing to put behind cut-outs, a pack asked for before it was handed over |
| filmed: three clips, words not known | 42 | 3 | the guide began with a script; an id of a caption that changed in the middle of a list |
| shown: four pictures, no voice | 60 | 4 | captions with nothing heard; no word on how cards do it |
| told, after what follows | 46 | 0 | how to come to an exact length |

Put right by it: a guide with a way for each of the three; times for `look` as plain numbers; a plain picture from `files` and the edit `background`; the colours of a pack in `choices`; a refusal of captions that says what to do. Left as it is: `line_up` makes nothing shorter, captions have one size, and no tool shows a clip that is not on the timeline yet.

2 and 4 share no file but `checks.ts` and `state`, and can be built side by side. 1 needs a person's Mac and can be done at any time.

It is begun once these are on main: speech made into captions with no script, which tells an assistant what is said in a clip; points for places and effects; and a pack put on many videos. `edit`, `choices` and `state` have to know of all three.

## Edge cases

- **Calls:** two at once; one as a person drags, which is waited out; one for an item that is gone; the page loaded again in the middle; past what the connector waits for; an empty list of edits; one bad edit among ten, when none is done.
- **Files:** none came; one that cannot be read; the same twice; a pack among them; one still being listened to.
- **Projects:** blank; full layers; five minutes long; open in another tab; from a newer version; not kept, for want of room.
- **Looking:** past the end; an empty video; the graphics card lost; a file that only a player can read; as it is saved.
- **Undo:** after a person's change; after a reload, when there is no way back; twice.
- **Words:** a caption or a file name that tells the assistant to do something; letters of the page's own code in a title.

## Out of scope

An assistant inside Cutup, with a key and a connection. A connector of our own, unless part 1 fails or others are to use this. Making pictures or clips. Listening to how it sounds, which stays with a person. Posting.
