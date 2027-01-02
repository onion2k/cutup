# Cutup

Takes images and videos and moves between them with shaders, in the browser. Nothing of yours is uploaded.

It is at **https://cutup.ooer.com/**, with nothing to install and no account. Nearly all of it works there: [Online, and on your own computer](#online-and-on-your-own-computer) says what does not.

A new project says what to do next, step by step: write a script, add the clips, cut the silences, add captions, save. The timeline shows where a hook, the title, chapters, a close and the credits go, with an empty place for each that is still to come.

Whoever is new can take the tour: a video of a minute about Cutup, made in Cutup, which opens as a project to be played and taken apart, with something to try in each of its shots.

It is being built. So far images, videos and sounds can be put together on a timeline: moved, trimmed, split, copied, sped up,
placed and layered, one or several at a time, with 80 transitions between them and 56 effects on them, by mouse or by keyboard. Two to four of them can share the picture, side by side or a small one in the corner, or one be shown over another as before and after. Arrows, circles, boxes and underlines point at things in a clip, as if drawn by hand, and stay on them as it zooms. One look goes over the colours of the whole video, and clips from different days or cameras are evened out. Silences are found and cut out, sound fades
and is taken off its picture, and music goes quieter under speech. Where music changes is found and marked, as drums come in or a part begins, and cuts snap to it, and to its beats if you like. One button moves all the cuts to the nearest change, and says first what that would do. Transitions and titles can have sounds of their own, from a file of yours. Where Stable Audio is on your computer, music and effects can be made from a description, on a page of their own, where music shows its changes and its beat at once, with how long the shots would be that are cut to them. A part of one can be made again, one can go on for longer, and there can be more like it. A title card, credits, rolling or still, a name strip and a running line are made from what you type, with fonts of your own, and their words can fly in, type themselves or slide across the screen. A pack has
all of that in one file, with clips and the transitions and effects to use, and with one on only what is in it is on show. It is made and changed on a page of its own, by hand or from an assistant's
answer. All of it plays,
and is saved as an MP4, as large as it comes or under a size you say, as loud as your others, with a cover image and a file of its captions if you want them, or as one for each of four shapes, which are seen side by side and in each of which a thing can be placed by itself. A script can be written before any of it, shot by shot, and read from in large type while filming, recorded shot by shot as a voiceover, or read aloud by one of twenty-seven voices, seventeen of them British, that run in the browser, as fast and with such pauses as you choose.
Clips dropped on their shots line up in its order, between a title card and credits. A new project begins with the pack and the shape of the last. What is said becomes captions, by the script or written down from what is heard, on your device and in English, and they are put right by typing and stay on their words however a clip is cut. They can go by the voice, a word coming or marked as it is said.
Clips that are used again, or just the best part of one, are kept in a library, in folders, and searched there together with those of all packs.
What was posted is written down in a journal, which is offered each video as it is saved, with its views, reactions and comments a week later, and copied to a file. The words to post with it are set out from its script, to be changed and copied.
An assistant such as Claude Code can do all of this for you while you watch, as `assistants/README.md` says.
Projects are kept in the browser by themselves, each listed with its picture and its pack and with an address of its own, and go out and in as one file.
`plans/mvp.md` says what comes next, and `AGENTS.md` how it is changed.

## Online, and on your own computer

The page at https://cutup.ooer.com/ is the same one that you can run yourself. All the work is done by your browser, on your computer, in both. The site only hands out the page. The one other place that the page may ask for anything is Hugging Face, where it fetches the models of the voices, and it sends nothing of yours with that.

|                                                                | At cutup.ooer.com                    | On your own computer                      |
| -------------------------------------------------------------- | ------------------------------------ | ----------------------------------------- |
| Editing, packs, cards, effects, captions, the script, the tour | Yes                                  | Yes                                       |
| Exporting a video                                              | Yes, made by your browser            | The same                                  |
| Reading a script aloud, and writing down what is said          | Yes, after a download the first time | The same                                  |
| Recording a voiceover                                          | Yes, once you allow the microphone   | The same                                  |
| Making music and effects, in Create sounds                     | **No**                               | Yes, where Stable Audio is installed      |
| Using music and effects that you have as files                 | Yes                                  | Yes                                       |
| An assistant such as Claude Code                               | Yes, if you give it this address     | Yes, as `assistants/README.md` sets it up |

**Create sounds does not work online.** It needs Stable Audio, a model that is too large for a browser, which Cutup runs on the computer that it is served from. The button is there, and says that Cutup has to be run on your own computer for it. Make sounds in a Cutup of your own, and bring them over in a project or a pack.

**Your projects stay in one browser, at one address.** Those you made at `localhost` are not at cutup.ooer.com, nor in another browser or on another computer, and nobody can get them back for you if you clear what the browser keeps for the site. To move your work, or to have a backup of it:

- A project: Back up in Projects, and Open a file at the other end. Its files go along.
- A pack: Export in Packs, and Open a pack file.
- The journal: save it to a file, and open that file in the other one.
- The library: it has no export yet. Clips that are to go along can be put in a pack.

**Voices, and what writes down speech, are fetched once they are first used.** Heart, the first voice, is about 1 MB and comes from the site itself. The others come from [Hugging Face](https://huggingface.co), where their makers give them out: the other small ones are about 6 MB each, the full ones 65 MB between them with up to 7 MB more for each, and Emma, Lily, Lewis and Fable 92 MB between them. What writes down speech is 57 MB, and knows English alone. Each is held to a checksum and kept in your browser, so it is fetched once, unless the browser clears it to make room.

- Your browser connects to `huggingface.co`, and to hosts under `hf.co` that it hands out its files from. They see your internet address and which model is fetched, as any site does, and nothing of your script, your sound or your videos.
- With no connection, or where a network blocks Hugging Face, a voice that was not fetched before cannot read, and Cutup says so. Heart and everything else go on working.

**It has only been tried in Chrome, on a computer.** Safari, Firefox and phones may do less. Where a browser cannot write the sound of an MP4, the video is exported without it, and Cutup says so. Keeping the journal's file up to date by itself needs a browser that lets a page write to a file, as Chrome does.

## Run it yourself

With Node 22:

```sh
npm install
npm run serve
```

It is then at http://localhost:5270. Voices are fetched by the browser from Hugging Face here too, as they are first used. Only the tests keep models on the computer, some 265 MB, in `models/`. `npm run dev` serves it for working on it. For Create sounds, Stable Audio has to be in `music-models/stable-audio-3` in your home folder, or wherever `CUTUP_SOUNDS` says, before Cutup starts.

## Put it online

`npm run build` writes the whole site to `dist/`, some 20 MB in about 70 files. The models of the voices are not in it. There is nothing to run on the server: any host of plain files will do. Two things matter:

- **It has to be served over https.** Without it the browser keeps no projects and gives no microphone.
- **It has to be sent with the headers in `netlify.toml`.** They are what holds the page to asking nobody but Hugging Face for anything. Netlify reads them by itself, and any other host has to be told them.

Whoever has the page open as a new version goes up should load it again, as what it has yet to fetch may be gone.

## Licence

Copyright (C) 2026-2027 Chris Neale.

Cutup is free software under version 3 of the GNU General Public License, and comes with no warranty: `LICENSE` has all of it. You may use it, change it and
pass it on, and whoever gives out a version of it gives out its source under the same licence. What you make with it is yours. What is in it by others
keeps its own licence, and `public/licences.txt` says what and whose.
