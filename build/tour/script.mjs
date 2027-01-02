/**
 * What is said in the tour, and, in the place where a script says what is seen, what there is to try with each shot. Whoever
 * opens the tour reads those as they go through the script, so what they name has to be called as it is on the page.
 */
export const NAME = 'A tour of Cutup';
export const TITLE = 'Cutup in a minute';
export const SERIES = 'The tour';
export const END = 'Now make your own';
export const LOOK = 'Keynote';
export const VOICE = 'emma';

/** `film` is the picture of it, by the name it has in `films.mjs`, or in `LONGER` of `tea.mjs`. */
export const SHOTS = [
  {
    part: 'hook',
    film: 'The tour itself',
    says: 'This video was made in Cutup. And the whole project is open in front of you.',
    sees: 'You are in the script of the tour. Each shot has a note like this one, with something to try. Undo takes back whatever you do, and the tour can be opened again under Projects. This clip begins close in and moves out: press it in the timeline, and find Movement in its details.',
  },
  {
    chapter: 'The words',
    film: 'Writing',
    says: 'Every video starts with the words. Type what you want to say, one shot at a time.',
    sees: 'Try it: change the words above, and press Enter at the end to begin another shot. The clip goes in to the script for a while. Press it in the timeline, and that is under Show what matters.',
  },
  {
    film: 'Reading',
    says: 'A voice can read it for you, like this one. Or you can record your own.',
    sees: 'Try it: Record, just below, puts your own voice in the place of this one. Generate has the script read again. The first time it fetches the voice, which is large. Other voices are under Settings, Voice.',
  },
  {
    chapter: 'The pictures',
    film: 'Adding clips',
    says: 'Add your clips all at once. Each one goes on the shot it belongs to.',
    sees: 'Try it: Add clip, just below, puts a clip of yours on this shot in place of this one. Clips called 1, 2 and 3 go on shots in that order.',
  },
  {
    film: 'The timeline',
    says: 'Everything is on the timeline. Pull the edge of a clip to make it shorter, and drag the next one up to meet it.',
    sees: 'Try it: press this clip in the timeline, and drag its right edge. Arrange from script, at the end of the script, puts everything back in step with the words.',
  },
  {
    chapter: 'The look',
    film: 'Playground',
    says: 'Choose a look, and the titles, the colours and the captions all change together.',
    sees: 'Try it: press Keynote at the top, and put another look on this video. The two pictures here share the frame by a layout, Before and after, which is in the details of a clip.',
  },
  {
    film: 'Kettle',
    says: 'Shots can turn into each other in dozens of ways.',
    sees: 'Try it: press the round button between two clips in the timeline, then Pick another. Each one is shown on the two shots it is for.',
  },
  {
    film: 'Teapot',
    says: 'And every clip can have effects.',
    sees: 'Try it: press this clip in the timeline, and under Effects change how strong the one it has is, or choose Add an effect.',
  },
  {
    chapter: 'The finish',
    film: 'The steps',
    says: 'Too small to read? Go in closer, and draw round it. These steps always know what comes next.',
    sees: 'Try it: press this picture in the timeline, then Zoom in on a part, and draw a box on it. Circle is just under that. The steps are in the details whenever nothing is chosen.',
  },
  {
    film: 'Exporting',
    says: 'When it is ready, export it for YouTube, for a feed and for phones, all in one go. Nothing is uploaded.',
    sees: 'Try it: press All formats, under the picture, and then Export video. What is worth a look is listed there first, and the video is a file on your own device.',
  },
  {
    part: 'close',
    film: 'Taking it apart',
    says: 'Now take this one apart. Open the script, pick any shot, and see what there is to try.',
    sees: 'When you have had enough, press Projects and then New project. The steps at the right lead on from there.',
  },
];

/** How long each part of it is, in whole seconds, so that the row of the plan in the timeline is that of this very video. */
export const PLAN = [
  { kind: 'hook', seconds: 5 },
  { kind: 'title', seconds: 2 },
  { kind: 'chapter', name: 'The words', seconds: 11 },
  { kind: 'chapter', name: 'The pictures', seconds: 12 },
  { kind: 'chapter', name: 'The look', seconds: 13 },
  { kind: 'chapter', name: 'The finish', seconds: 14 },
  { kind: 'close', seconds: 6 },
  { kind: 'credits', seconds: 4 },
];
