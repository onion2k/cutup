/** What is heard by itself as shots and titles come: which sound, when it begins, and how it is mixed. The frames were worked out by hand. */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { heardIn } from '../src/core/at';
import { checksOf } from '../src/core/checks';
import { CUE_IDS, cueBy, cuesHeard, cuesMissing, cuesUsed, NO_CUE, putCue, setCue, setCues } from '../src/core/cues';
import { add, addCard, change, findItem, idOf, removeMedia, setJoin, setTransition, split } from '../src/core/edits';
import { clipOf, readClip } from '../src/core/library';
import { mixing, type Sound } from '../src/core/mix';
import { endOf, lengthOf, type Cue, type Project } from '../src/core/project';
import { readProject, writeProject } from '../src/core/reading';
import { addSound, soundApart } from '../src/core/tools';
import { readClipsFile, writeClipsFile } from '../src/page/bundle';
import { isBlank } from '../src/page/kept';
import { files, laid, PICTURES } from './scene';

const sound = (of: string, hit: number, lasts = 6000, gain = 100) => ({ kind: 'sound', name: of, lasts, width: 0, height: 0, heard: true, cue: { of, hit, gain } as Cue }) as const; // prettier-ignore
/** Three pictures, the second becoming the third over 20 frames, with sounds on. */
function three(transition = 'WhipPan') {
  const { project, ids } = laid([0, 100], [100, 200], [180, 300]);
  return { project: setCues(setTransition(project, ids[2]!, { id: transition, settings: {} }), 1), ids };
}
const put = (project: Project, ...all: Parameters<typeof sound>) => putCue(project, sound(...all), `n${project.made + 1}`); // prettier-ignore
const when = (project: Project) => cuesHeard(project).map(({ item, at, lasts, from }) => [item, at, lasts, Math.round(from * 3000)]); // prettier-ignore

describe('which sound', () => {
  it('is known for every transition there is, and is a whoosh for one that is not here', () => {
    const all = readdirSync('src/draw/transitions').filter((name) => name.endsWith('.glsl')).map((name) => name.slice(0, -5)); // prettier-ignore
    for (const id of all) expect([NO_CUE, ...CUE_IDS]).toContain(cueBy(id));
    // Each that is named goes by a shader that there is.
    const named = [...readFileSync('src/core/cues.ts', 'utf8').matchAll(/([A-Z]\w+): (?:NO_CUE|'\w+')/g)].map(([, id]) => id!).filter((id) => /[a-z]/.test(id)); // prettier-ignore
    expect(named.length).toBeGreaterThan(20);
    for (const id of named) expect(all).toContain(id);
    expect([cueBy('Fade'), cueBy('Shatter'), cueBy('New'), cueBy('constructor')]).toEqual(['none', 'shatter', 'whoosh', 'whoosh']); // prettier-ignore
  });
  it('is none at a cut, that of the transition where there is one, and its own of a title and the credits', () => {
    const { project, ids } = three('Shatter');
    expect(cuesUsed(project)).toEqual(['shatter']);
    expect(cuesUsed(setCues(project, undefined))).toEqual([]);
    const all = addCard(addCard(project, 'title', 0), 'credits', 900);
    expect(cuesUsed(all)).toEqual(['shatter', 'impact', 'chime']);
    expect(cuesMissing(put(all, 'impact', 0))).toEqual(['shatter', 'chime']);
    expect(cuesUsed(setCue(project, ids[1]!, 'pop'))).toEqual(['shatter', 'pop']);
    expect(cuesUsed(setCue(project, ids[2]!, NO_CUE))).toEqual([]);
  });
  it('says nothing of an item that is as usual, and cannot be one that there is not, nor be on a sound', () => {
    const { project, ids } = three();
    const other = setCue(project, ids[2]!, 'glitch');
    expect(findItem(other, ids[2]!)!.item.cue).toBe('glitch');
    expect(setCue(other, ids[2]!, undefined)).toEqual(project);
    expect(setCue(other, ids[2]!, 'whoosh')).toEqual(project);
    for (const [id, of] of [[ids[2]!, 'bang'], ['n999', 'pop'], [ids[2]!, undefined]] as const) expect(setCue(project, id, of)).toBe(project); // prettier-ignore
  });
});

describe('when it is heard', () => {
  it('has its hit half way through the transition', () => {
    const { project, ids } = three();
    // From 180 to 200, so at 190, and the hit is 10.5 frames in: it begins at 179.5, and is heard from half a frame on.
    const next = put(project, 'whoosh', 1050);
    expect(when(next)).toEqual([[`cue ${ids[2]}`, 180, 59, 50]]);
  });
  it('leaves out its beginning at the start of the video, and fades where that ends', () => {
    const { project, ids } = laid([0, 30]);
    const next = put(setCue(setCues(project, 0.5), ids[0]!, 'pop'), 'pop', 600, 9000, 150);
    expect(when(next)).toEqual([[`cue ${ids[0]}`, 0, 30, 600]]);
    expect(cuesHeard(next)[0]).toMatchObject({ goes: 10, comes: 0, volume: 0.75 });
  });
  it('is heard once of a card that is cut in two, and of a clip whose own was chosen', () => {
    const title = put(setCues(addCard(three().project, 'title', 0), 1), 'impact', 0);
    const { id, at } = title.layers.flatMap(({ items }) => items).find(({ what }) => what.kind === 'title')!;
    expect(cuesHeard(split(title, id, at + 20))).toEqual(cuesHeard(title));
    const { project, ids } = three();
    const own = put(setCue(project, ids[0]!, 'pop'), 'pop', 0);
    const cut = split(own, ids[0]!, 50);
    expect(cut).not.toBe(own);
    expect(cuesHeard(cut)).toEqual(cuesHeard(own));
  });
  it('goes along with its cut, and is not there without a file, with no volume, or off', () => {
    const { project, ids } = three();
    const next = put(project, 'whoosh', 0);
    expect(when(setJoin(next, ids[2]!, 10))[0]![1]).toBe(195);
    expect(cuesHeard(project)).toEqual([]);
    expect(cuesHeard(setCues(next, 0))).toEqual([]);
    expect(cuesHeard(setCues(next, undefined))).toEqual([]);
    expect(cuesHeard(setJoin(next, ids[2]!, 0))).toEqual([]);
  });
});

describe('the sound of one kind', () => {
  it('takes the place of the one before, which stays where it is on a layer too', () => {
    const { project } = three();
    const [a, b] = [put(project, 'whoosh', 0), put(put(project, 'whoosh', 0), 'whoosh', 200)];
    expect(b.media.filter(({ cue }) => cue).map(({ cue }) => cue!.hit)).toEqual([200]);
    const laid = add(a, 'n1', { media: idOf(a) });
    const after = put(laid, 'whoosh', 300);
    expect(after.media.filter(({ name }) => name === 'whoosh').map(({ cue }) => cue?.hit)).toEqual([undefined, 300]);
    expect(after.layers).toEqual(laid.layers);
    expect(cuesMissing(removeMedia(b, idOf(b)))).toEqual(['whoosh']);
  });
  it('is not one that is not heard, or is no such sound', () => {
    const { project, song } = files();
    expect(putCue(project, { ...sound('pop', 0), heard: false }, 'n50')).toBe(project);
    expect(
      putCue(
        project,
        project.media.find(({ id }) => id === song)!,
        'n50',
      ),
    ).toBe(project);
  });
  it('does not go along with the sound of a clip that is taken off it', () => {
    const { project, long } = files();
    const one = add(project, PICTURES, { media: long });
    const off = soundApart(setCue(setCues(one, 1), idOf(one), 'pop'), idOf(one));
    expect(
      off.layers
        .flatMap(({ items }) => items)
        .map(({ cue }) => cue)
        .sort(),
    ).toEqual(['pop', undefined]);
  });
});

describe('the mix', () => {
  const flat = (value: number): Sound => { const left = new Float32Array(480_000).fill(value); return { left, right: left, from: 0, ends: 480_000 }; }; // prettier-ignore
  const mixed = (project: Project, sounds: Record<string, Sound>) => {
    const all = mixing(lengthOf(project), heardIn(project), new Map(Object.entries(sounds)));
    for (;;) {
      const { done, value } = all.next();
      if (done) return value.left;
    }
  };
  it('has music go on as it was under one, which is heard whole', () => {
    const { project, song, image } = { ...files(), ...three() };
    const music = put(addSound(project, song), 'whoosh', 0);
    const [id, all] = [idOf(music), mixed(music, { [song]: flat(0.2), [`n${music.made}`]: flat(0.3) })];
    expect(image).toBeTruthy();
    expect(music.layers.some(({ under }) => under !== undefined)).toBe(true);
    // It is from 190 to 250: both at 220, and at 150 the music alone, which no speech has go down.
    expect(all[220 * 1600]).toBeCloseTo(0.5, 5);
    expect(all[150 * 1600]).toBeCloseTo(0.2, 5);
    expect(id).toBe(`n${music.made}`);
  });
  it('counts as sound in a video that has no other, but not as speech in a shot', () => {
    const { project } = three();
    const silent = (one: Project) => checksOf(one).some(({ words }) => words === 'There is no sound in it.');
    expect([silent(project), silent(put(project, 'whoosh', 0))]).toEqual([true, false]);
  });
});

describe('what is kept', () => {
  it('is read as it was written, and what cannot be read is as usual', () => {
    const { project, ids } = three();
    const next = put(setCue(setCues(project, 0.4), ids[2]!, NO_CUE), 'whoosh', 200);
    expect(readProject(JSON.parse(writeProject(next)))).toEqual({ project: next, problems: [] });
    const odd = (change: (one: { cues: unknown; media: { cue?: unknown }[] }) => void) => {
      const given = JSON.parse(writeProject(next)) as Parameters<typeof change>[0];
      change(given);
      return (readProject(given) as { project: Project }).project;
    };
    expect(odd((one) => (one.cues = { volume: 'x' })).cues).toEqual({ volume: 1 });
    expect(odd((one) => (one.cues = { volume: 9 })).cues).toEqual({ volume: 1 });
    expect(odd((one) => (one.cues = 1)).cues).toBeUndefined();
    for (const cue of [1, { of: 'pop', hit: 9999, gain: 100 }, { of: 'pop', hit: 1, gain: 0 }, { of: NO_CUE, hit: 1, gain: 1 }, { of: 'pop', hit: 1.5, gain: 1 }]) expect(odd((one) => (one.media.at(-1)!.cue = cue)).media.at(-1)!.cue).toBeUndefined(); // prettier-ignore
  });
  it('has sounds on in a project with nothing in it, which is still blank', () => {
    expect(isBlank(setCues({ ...files().project, media: [] }, 1))).toBe(true);
  });
  it('holds how loud within what it can be', () => {
    const { project } = files();
    expect([setCues(project, 9).cues, setCues(project, -1).cues]).toEqual([{ volume: 2 }, { volume: 0 }]);
    expect(setCues(project, NaN)).toBe(project);
    const on = setCues(project, 1);
    expect(setCues(on, 1)).toBe(on);
  });
});

describe('a file of clips', () => {
  const clips = [clipOf('a', 5, sound('whoosh', 200)), { ...clipOf('b', 4, { ...sound('x', 0), cue: undefined, name: 'Bright.mp3' }), name: 'Bright', words: 'music' }]; // prettier-ignore
  const written = async () => new Uint8Array(await (await writeClipsFile(clips, (id) => new File([`sound ${id}`], id, { type: 'audio/mpeg' }))).arrayBuffer()); // prettier-ignore
  it('has them as they were, each with its file, and what it is for', async () => {
    const got = await readClipsFile(new Blob([await written()]));
    expect(got.clips.map(({ clip }) => clip)).toEqual(clips.map((one) => readClip(JSON.parse(JSON.stringify(one)))));
    expect(got.clips[0]!.clip.media.cue).toEqual({ of: 'whoosh', hit: 200, gain: 100 });
    expect(await got.clips[1]!.file.text()).toBe('sound b');
    expect([got.all, got.clips[1]!.file.type]).toEqual([2, 'audio/mpeg']);
  });
  it('goes on without one that is damaged, and says how many there were', async () => {
    const bytes = await written();
    bytes[Buffer.from(bytes).indexOf('sound a')]! ^= 1;
    const got = await readClipsFile(new Blob([bytes]));
    expect([got.clips.map(({ clip }) => clip.id), got.all]).toEqual([['b'], 2]);
  });
  it('is not taken for a pack or a project, nor they for it', async () => {
    await expect(readClipsFile(new Blob([readFileSync('test/kept/1.cutup')]))).rejects.toThrow('It is not a file of Cutup clips'); // prettier-ignore
    await expect(readClipsFile(new Blob(['no']))).rejects.toThrow('It is not a file of Cutup clips');
  });
});

it('ends no later than the video for any of them', () => {
  const { project } = three();
  const next = put(project, 'whoosh', 0, 90_000);
  expect(cuesHeard(next)[0]).toMatchObject({ at: 190, lasts: 110 });
  expect(endOf(next.layers[1]!.items.at(-1)!)).toBe(300);
  expect(change(next, 'n0', {})).toBe(next);
});
