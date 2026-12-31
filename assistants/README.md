# Have an assistant make a video

An assistant such as Claude Code can work Cutup for you: from a sentence, a pack and a folder of clips to a saved video. It works the same page as you do, in a window that you can see, and whatever it does can be undone there.

**What it looks at goes to whoever runs the assistant.** That is the script, the names of files, and pictures of moments of your video. The files themselves stay on your computer, and Cutup still sends nothing anywhere.

## Set it up, once

You need Node 22, Chrome and Claude Code. In the folder of Cutup:

```sh
npm install
mkdir -p ~/.claude/skills && cp -R assistants/make-a-video ~/.claude/skills/
claude mcp add --scope user cutup -- npx -y chrome-devtools-mcp@1.17.0 --no-usage-statistics --no-performance-crux
```

The last line gives Claude Code a Chrome to work. That is a program by the people of Chrome, under a BSD license, whose version is named so that it changes only when you say so. The two words at its end switch off its counting of use and its asking after pages.

## Make a video

1. In the folder of Cutup, `npm run serve`, and leave it running. It has Cutup at http://localhost:5270, and always there, as another address would have none of your projects.
2. In the folder with your clips, `claude`. It can only hand over files that are in the folder it was started in, so start it where they are.
3. Say what you want: “Make a 30 second video for LinkedIn of these clips, with my pack.”

It opens a Chrome of its own, which has none of your sign-ins, and which keeps its projects from one time to the next. Work on them there as well: what is in another browser is not in that one. A pack comes across as a file, by Export in Packs, and so does a project, by Export in Projects.

It never posts anything. Watch the video and listen to it before you do.

## Take it away

```sh
claude mcp remove --scope user cutup
rm -r ~/.claude/skills/make-a-video
```

Its Chrome keeps what it had in `~/.cache/chrome-devtools-mcp`. Your projects of that Chrome are in there, so export what you want to keep before you delete it.
