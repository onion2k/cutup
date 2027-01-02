/** What is left out of a file: one layer's picture or sound, and nothing else of the video. */
import { expect, it } from 'vitest';
import { heardIn, layersAt, seenAt } from '../src/core/at';
import { backdropsIn } from '../src/core/backdrop';
import { setCues } from '../src/core/cues';
import { add, addLayer } from '../src/core/edits';
import { lengthOf, type Project } from '../src/core/project';
import { addSound } from '../src/core/tools';
import { ALL_IN, hasCues, isLeft, partsOf, tracksIn } from '../src/core/tracks';
import { files, PICTURES, SOUNDS } from './scene';

const loud = (project: Project) => heardIn(project).filter(({ volume }) => volume !== 0).map(({ media }) => media).sort(); // prettier-ignore
/** A video that is heard, an image over it, and music. */
function made() {
  const all = files();
  const under = add(all.project, PICTURES, { media: all.long });
  const more = addLayer(under, 'picture');
  const over = more.layers.find(({ id, kind }) => kind === 'picture' && id !== PICTURES)!.id;
  return { ...all, over, project: addSound(add(more, over, { media: all.image }), all.song) };
}
const layers = (project: Project) => layersAt(project, 3).map(({ layer }) => layer);

it('is the very same project where nothing is left out, or what is left out is not there', () => {
  const { project } = made();
  for (const left of [ALL_IN, { unseen: ['gone', SOUNDS], unheard: ['gone'] }]) {
    const { seen, heard } = partsOf(project, left);
    expect(seen).toBe(project);
    expect(heard).toBe(project);
  }
  expect(isLeft(partsOf(project, ALL_IN))).toEqual({ picture: true, sound: true });
});

it('leaves out a picture and keeps its sound', () => {
  const { project, long, song, over } = made();
  const { seen, heard } = partsOf(project, { unseen: [PICTURES], unheard: [] });
  expect(layers(project)).toEqual([PICTURES, over]);
  expect(layers(seen)).toEqual([over]);
  expect(loud(heard)).toEqual([long, song].sort());
  expect([lengthOf(seen), lengthOf(heard)]).toEqual([lengthOf(project), lengthOf(project)]);
});

it('leaves out a sound and keeps its picture', () => {
  const { project, long, song } = made();
  const { seen, heard } = partsOf(project, { unseen: [], unheard: [PICTURES] });
  expect(seen).toBe(project);
  expect(loud(heard)).toEqual([song]);
  expect(loud(partsOf(project, { unseen: [], unheard: [SOUNDS] }).heard)).toEqual([long]);
});

it('says when nothing is left to see, or to hear', () => {
  const { project, over } = made();
  const parts = partsOf(project, { unseen: [PICTURES, over], unheard: [PICTURES, SOUNDS] });
  expect(isLeft(parts)).toEqual({ picture: false, sound: false });
  // It is black for as long as it was.
  expect(seenAt(parts.seen, 3)).toEqual([]);
  expect(lengthOf(parts.seen)).toBe(lengthOf(project));
});

it('keeps the background behind a voice that is muted', () => {
  const all = files();
  const media = all.project.media.map((one) => (one.id === all.song ? { ...one, voice: { says: 'Hello', shot: 'n90' } } : one)); // prettier-ignore
  const laid = add({ ...all.project, media } as Project, SOUNDS, { media: all.song });
  const project = { ...laid, layers: laid.layers.map((one) => ({ ...one, items: one.items.map((item) => ({ ...item, shot: 'n90' })) })) }; // prettier-ignore
  expect(backdropsIn(project)).toHaveLength(1);
  const { seen, heard } = partsOf(project, { unseen: [], unheard: [SOUNDS] });
  expect(loud(heard)).toEqual([]);
  expect(seenAt(seen, 3).map(({ layer }) => layer)).toEqual(['backdrop']);
});

it('leaves out the sounds of transitions by themselves, and with the picture they come with', () => {
  const { project: plain, song, over } = made();
  const cue = { of: 'whoosh', hit: 0, gain: 1 };
  const media = plain.media.map((one) => (one.id === song ? { ...one, id: 'n98', cue } : one));
  const layers = plain.layers.map((layer) => layer.id === over ? { ...layer, items: layer.items.map((one) => ({ ...one, cue: 'whoosh' })) } : layer); // prettier-ignore
  const project = setCues({ ...plain, layers, media: [...plain.media, ...media.filter(({ id }) => id === 'n98')] }, 1); // prettier-ignore
  expect(hasCues(project)).toBe(true);
  expect(loud(project)).toContain('n98');
  expect(loud(partsOf(project, { ...ALL_IN, uncued: true }).heard)).not.toContain('n98');
  expect(loud(partsOf(project, { unseen: [over], unheard: [] }).heard)).not.toContain('n98');
  expect(loud(partsOf(project, { unseen: [PICTURES], unheard: [] }).heard)).toContain('n98');
});

it('has the layers there is anything on, from the front', () => {
  const { project, over } = made();
  const more = addLayer(project, 'sound');
  const all = [
    { id: PICTURES, seen: true, heard: true },
    { id: over, seen: true, heard: false },
    { id: SOUNDS, seen: false, heard: true },
  ];
  const order = project.layers.map(({ id }) => id).reverse();
  expect(tracksIn(more)).toEqual(all.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)));
});
