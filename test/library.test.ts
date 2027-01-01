/** The library: what a clip is read as, how those of the packs are gathered with one's own, and what a search finds. */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { addMedia, addMediaAs } from '../src/core/edits';
import {
  calledOf,
  clipOf,
  folderLike,
  foldersIn,
  gather,
  lyingAs,
  partOf,
  partShown,
  readClip,
  sameAs,
  seek,
  shapeOf,
  tidied,
  type Clip,
  type Found,
} from '../src/core/library';
import { USUAL_PACK, type Packed } from '../src/core/pack';
import { MOST_MEDIA, newProject, type Item, type Media } from '../src/core/project';
import { keptFile, keysOf } from '../src/page/kept';
import { between, oneOf, randomFrom } from './random';

const file = (name: string, more: Partial<Media> = {}): Omit<Media, 'id'> => ({ kind: 'video', name, lasts: 9000, width: 1920, height: 1080, heard: true, ...more }); // prettier-ignore
const lies = (key: string, size = key.length * 1000 + key.charCodeAt(0)) => ({ key, size });
const mine = (id: string, added: number, media: Omit<Media, 'id'>, more: Partial<Clip> = {}) => ({ ...clipOf(id, added, media), ...more }); // prettier-ignore
const pack = (id: string, name: string, ...media: Media[]): Packed => ({ ...USUAL_PACK, from: { id, name, made: 1, files: {} }, media }); // prettier-ignore

const WALK = file('IMG_1.mov', { width: 1080, height: 1920 });
const STING = file('sting.mp4', { lasts: 3000 });
const LOGO = file('Logo.png', { kind: 'image', lasts: 0, width: 500, height: 500, heard: false });
const SONG = file('song.mp3', { kind: 'sound', width: 0, height: 0 });
const FONT = file('a.ttf', { kind: 'font', lasts: 0, width: 0, height: 0, heard: false });

const all = gather(
  [
    { clip: mine('a', 1, WALK, { name: 'Café walk', words: 'office b-roll' }), file: lies('walk') },
    { clip: mine('b', 2, SONG), file: lies('song') },
  ],
  [
    { pack: pack('p', 'Field guide', { id: 'n1', ...FONT }, { id: 'n2', ...STING }, { id: 'n3', ...LOGO }), files: { n1: lies('font'), n2: lies('sting'), n3: lies('logo') } }, // prettier-ignore
    // The first came in again and lies elsewhere, the second is the very one of the library, and the third is not here.
    { pack: pack('q', 'Launch', { id: 'n1', ...STING }, { id: 'n2', ...WALK }, { id: 'n3', ...LOGO }), files: { n1: { ...lies('sting'), key: 'other' }, n2: lies('walk') } }, // prettier-ignore
  ],
);
const names = (found: readonly Found[]) => found.map(({ name }) => name);

describe('what there is', () => {
  it('is one’s own, the newest first, and then what only packs have, each once', () => {
    expect(names(all)).toEqual(['song.mp3', 'Café walk', 'sting.mp4', 'Logo.png']);
    expect(all.map(({ clip }) => clip)).toEqual(['b', 'a', undefined, undefined]);
    expect(all.map(({ packs }) => packs)).toEqual([
      [],
      [{ id: 'q', name: 'Launch', media: 'n2' }],
      [{ id: 'p', name: 'Field guide', media: 'n2' }, { id: 'q', name: 'Launch', media: 'n1' }],
      [{ id: 'p', name: 'Field guide', media: 'n3' }],
    ]); // prettier-ignore
  });
  it('takes two for one only where all of them is the same', () => {
    expect(sameAs(all, STING, { key: 'new', size: lies('sting').size })?.name).toBe('sting.mp4');
    expect(sameAs(all, STING, { key: 'new', size: 1 })).toBeUndefined();
    expect(sameAs(all, { ...STING, name: 'x' }, { key: 'new', size: lies('sting').size })).toBeUndefined();
    // Whatever it was called since.
    expect(sameAs(all, { ...WALK, name: 'x' }, lies('walk'))?.name).toBe('Café walk');
    expect(sameAs(all, WALK, { key: 'new', size: lies('walk').size })?.name).toBe('Café walk');
  });
  it('is nothing where there is nothing, and a pack can have one twice', () => {
    expect(gather([], [])).toEqual([]);
    const twice = pack('p', '', { id: 'n1', ...LOGO }, { id: 'n2', ...LOGO });
    const [one, ...more] = gather([], [{ pack: twice, files: { n1: lies('a'), n2: lies('a') } }]);
    expect([one!.packs, more]).toEqual([[{ id: 'p', name: 'A pack', media: 'n1' }], []]);
  });
});

describe('a search', () => {
  it.each([
    ['', ['song.mp3', 'Café walk', 'sting.mp4', 'Logo.png']],
    ['  CAFE ', ['Café walk']],
    ['roll walk', ['Café walk']],
    ['img_1', ['Café walk']],
    ['walk song', []],
    ['guide', ['sting.mp4', 'Logo.png']],
    ['launch', ['Café walk', 'sting.mp4']],
    ['tall', ['Café walk']],
    ['wide video', ['sting.mp4']],
    ['square', ['Logo.png']],
    ['picture', ['Logo.png']],
    ['audio', ['song.mp3']],
    ['.*', []],
  ])('for %j finds %j', (words, found) => expect(names(seek(all, words))).toEqual(found));
  it('can be of one kind alone', () => {
    expect(names(seek(all, '', 'video'))).toEqual(['Café walk', 'sting.mp4']);
    expect(names(seek(all, 'guide', 'image'))).toEqual(['Logo.png']);
    expect(seek(all, 'guide', 'sound')).toEqual([]);
  });
  it('says the shape as one looks for it', () => {
    const shape = (width: number, height: number) => shapeOf({ ...LOGO, width, height });
    expect([shape(1920, 1080), shape(1080, 1350), shape(1080, 1080), shape(1000, 1010), shape(0, 0)]).toEqual(['wide', 'tall', 'square', 'square', '']); // prettier-ignore
  });
  // It is worked out by what is typed being taken away, and not by what is there being gone through.
  it('finds what has each of the words, at random', () => {
    let found = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const random = randomFrom(seed);
      const parts = ['ab', 'ba', 'É', 'e', 'tall', ' ', 'c-d'];
      const text = (most: number) => Array.from({ length: between(random, 0, most) }, () => oneOf(random, parts)).join(''); // prettier-ignore
      const clips = Array.from({ length: 12 }, (_, i) => ({ clip: mine(`c${i}`, i, { ...LOGO, name: text(4) }, { words: text(4) }), file: lies(`k${i}`, i) })); // prettier-ignore
      const words = text(3);
      const got = new Set(seek(gather(clips, []), words).map(({ clip }) => clip));
      for (const { clip } of clips) {
        const its = `${clip.media.name}|${clip.words}|picture image|square`.replace(/É/g, 'e');
        const missing = words.replace(/É/g, 'e').split(' ').filter((one) => one && its.split(one).length < 2); // prettier-ignore
        expect(got.has(clip.id), `seed ${seed}, ${words} in ${its}`).toBe(!missing.length);
        found += Number(!missing.length && words.trim() !== '');
      }
    }
    expect(found).toBeGreaterThan(200);
  });
});

describe('part of a clip', () => {
  const WHOLE = { clip: mine('a', 1, WALK, { folder: 'Town' }), file: lies('walk') };
  const PART = { clip: clipOf('b', 2, WALK, { from: 1000, to: 2500 }), file: lies('walk') };
  const both = gather([WHOLE, PART], []);
  it('goes by where in its file it is, until it is called something', () => {
    expect(names(both)).toEqual(['IMG_1.mov, 0:00.3 to 0:00.8', 'IMG_1.mov']);
    const late = { from: 180_000, to: 370_500 };
    expect(calledOf(clipOf('c', 1, { ...WALK, lasts: 400_000 }, late))).toBe('IMG_1.mov, 1:00.0 to 2:03.5');
    expect(calledOf({ ...PART.clip, name: 'Wave' })).toBe('Wave');
  });
  it('is another clip than its file, and than another part, but lies where that does', () => {
    const same = (part?: { from: number; to: number }) => sameAs(both, WALK, lies('walk'), part)?.clip;
    expect([same(), same({ from: 1000, to: 2500 }), same({ from: 1000, to: 2600 }), same({ from: 900, to: 2500 })]).toEqual(['a', 'b', undefined, undefined]); // prettier-ignore
    expect(lyingAs(both.slice(0, 1), WALK, { key: '', size: lies('walk').size })).toEqual(lies('walk'));
    expect(lyingAs(both, STING, { key: '', size: 1 })).toBeUndefined();
    // A pack has all of a file, so that is no account of a part of it.
    const packs = [{ pack: pack('p', 'P', { id: 'n1', ...WALK }), files: { n1: lies('walk') } }];
    expect(gather([PART], packs).map(({ clip, packs }) => [clip, packs.length])).toEqual([['b', 0], [undefined, 1]]); // prettier-ignore
  });
  it('is of a film or a sound, in it, a frame at least, and not all of it', () => {
    const at = (from: unknown, to: unknown, media = WALK) => partOf(media, from, to);
    expect(at(0, 8900)).toEqual({ from: 0, to: 8900 });
    expect(at(100, 200, SONG)).toEqual({ from: 100, to: 200 });
    for (const [from, to] of [
      [0, 9000],
      [99, 8901],
      [-1, 500],
      [0, 9001],
      [500, 599],
      [500, 400],
      [0.5, 700],
      ['0', 700],
      [0, undefined],
    ])
      // prettier-ignore
      expect(at(from, to), `${from} ${to}`).toBeUndefined();
    expect(at(0, 100, { ...LOGO, lasts: 9000 })).toBeUndefined();
  });
  it('is what an item shows of its file, at any speed', () => {
    const item = (lasts: number, what: object) => ({ lasts, what: { kind: 'video', media: 'n1', ...what } }) as unknown as Item; // prettier-ignore
    expect(partShown(item(30, { from: 1000, speed: 100 }), WALK)).toEqual({ from: 1000, to: 4000 });
    expect(partShown(item(30, { from: 1000, speed: 200 }), WALK)).toEqual({ from: 1000, to: 7000 });
    expect(partShown(item(90, { from: 0, speed: 100 }), WALK)).toBeUndefined();
    // At half its speed it holds its last frame a little longer than there is file.
    expect(partShown(item(161, { from: 1000, speed: 50 }), WALK)).toEqual({ from: 1000, to: 9000 });
    expect(partShown({ lasts: 30, what: { kind: 'image', media: 'n1' } } as unknown as Item, LOGO)).toBeUndefined();
  });
  it('is no sound that comes with transitions, though its file is', () => {
    const cue = { of: 'whoosh', hit: 1, gain: 50 } as const;
    expect(clipOf('a', 1, { ...SONG, cue }).media.cue).toEqual(cue);
    expect(clipOf('a', 1, { ...SONG, cue }, { from: 0, to: 500 }).media).toEqual(SONG);
  });
});

describe('folders', () => {
  const at = (id: string, folder?: string) => ({ clip: mine(id, 1, LOGO, folder ? { folder } : {}), file: lies(id) });
  const some = gather([at('aa', 'Town 10'), at('bbb', 'Town 9'), at('cccc', 'Town 9'), at('ddddd')], []);
  it('are those that clips are in, by their names', () => {
    expect(foldersIn(some)).toEqual([{ name: 'Town 9', many: 2 }, { name: 'Town 10', many: 1 }]); // prettier-ignore
    expect(foldersIn([])).toEqual([]);
  });
  it('are searched by name as well', () => expect(seek(some, 'town')).toHaveLength(3));
  it('are one, however somebody types it', () => {
    expect(folderLike(['Café', 'Town'], '  cafe ')).toBe('Café');
    expect(folderLike(['Café'], 'Cafés')).toBe('Cafés');
    expect(folderLike(['Café'], '  ')).toBe('');
    expect(folderLike([], 'x'.repeat(70))).toBe('x'.repeat(60));
  });
});

describe('a clip as it is kept', () => {
  it('is what a file is, with its captions and not its shot', () => {
    const captions = [{ says: 'Hello', from: 0, to: 100 }];
    const voice = { by: 'me', parts: [{ says: 'x', ends: 9000 }] };
    const clip = clipOf('a', 5, { ...SONG, captions, voice });
    expect(clip).toEqual({ version: 1, id: 'a', added: 5, name: '', words: '', media: { ...SONG, captions } });
    expect(readClip(JSON.parse(JSON.stringify(clip)))).toEqual(clip);
  });
  it('is read as if anyone had written it', () => {
    const whole = mine('a', 5, WALK);
    const read = (more: object) => readClip({ ...whole, ...more });
    for (const wrong of [null, 7, 'a', [], {}, JSON.parse('{"__proto__":{"id":"a"}}')])
      expect(readClip(wrong)).toBeUndefined();
    for (const wrong of [
      { version: 2 },
      { version: '1' },
      { id: '' },
      { id: 'a b' },
      { id: 7 },
      { media: 0 },
      { media: FONT },
      { media: { ...WALK, lasts: -1 } },
    ])
      // prettier-ignore
      expect(read(wrong), JSON.stringify(wrong)).toBeUndefined();
    expect(read({ added: 'x', name: 7, words: null, odd: 1 })).toEqual({ ...whole, added: 0 });
    expect(read({ name: ' a\n b ', words: `${'x'.repeat(199)}\u{1F600}` })).toEqual({ ...whole, name: 'a b', words: 'x'.repeat(199) }); // prettier-ignore
  });
  it('keeps its folder and its part, and leaves out what is no such thing', () => {
    const whole = mine('a', 5, WALK);
    const read = (more: object) => readClip({ ...whole, ...more });
    const good = { folder: 'Town', part: { from: 100, to: 500 } };
    expect(read(good)).toEqual({ ...whole, ...good });
    for (const wrong of [
      { folder: 7 },
      { folder: '  ' },
      { part: 7 },
      { part: { from: 0 } },
      { part: { from: 0, to: 9001 } },
      { part: { from: 0, to: 9000 } },
    ])
      // prettier-ignore
      expect(read(wrong), JSON.stringify(wrong)).toEqual(whole);
    expect(read({ folder: ` ${'x'.repeat(59)} y` })!.folder).toBe('x'.repeat(59));
  });
  it('has words of one line, with no half of a letter', () => {
    expect(tidied(' two \n days ')).toBe('two days');
    expect(tidied('\u{1F600}'.repeat(300))).toBe('\u{1F600}'.repeat(100));
    expect(tidied(`${'x'.repeat(199)} y`)).toBe('x'.repeat(199));
  });
  it('is read as it was by each version there was', () => {
    const all = readdirSync('test/clips');
    expect(all).toEqual(['1.json', '2.json', '3.json']);
    const kept = JSON.parse(readFileSync('test/clips/1.json', 'utf8')) as { clip: unknown; files: { file: unknown } };
    expect(readClip(kept.clip)).toEqual({
      ...{ version: 1, id: '5f0c', added: 1798662000000, name: 'Office walk', words: 'b-roll desk' },
      media: { ...WALK, captions: [{ says: 'Good morning', from: 0, to: 4500 }] },
    });
    const third = JSON.parse(readFileSync('test/clips/3.json', 'utf8')) as { clip: unknown };
    expect(readClip(third.clip)).toMatchObject({
      id: 'b7',
      name: '',
      folder: 'Office',
      part: { from: 3000, to: 6000 },
    });
    expect(keptFile(kept.files.file)).toEqual({ key: 'c0ffee', type: 'video/quicktime', size: 123456 });
    expect(keysOf(kept)).toEqual(['c0ffee']);
    // One that says what it is for, as a sound that comes with a transition.
    const sound = JSON.parse(readFileSync('test/clips/2.json', 'utf8')) as { clip: unknown };
    const its = { kind: 'sound', name: 'Whoosh 1.mp3', lasts: 5806, width: 0, height: 0, heard: true } as const;
    expect(readClip(sound.clip)).toEqual({ version: 1, id: 'a1', added: 5, name: 'Whoosh 1', words: 'effect', media: { ...its, cue: { of: 'whoosh', hit: 885, gain: 69 } } }); // prettier-ignore
  });
});

describe('a file with an id that was given out before', () => {
  it('has that id, and none is given twice after it', () => {
    const from = addMedia(newProject(), LOGO);
    const next = addMediaAs(from, STING, 'n9');
    expect(next.media.map(({ id }) => id)).toEqual(['n3', 'n9']);
    expect(next.made).toBe(9);
    // One that was given out sooner, and comes later.
    const both = addMediaAs(next, WALK, 'n7');
    expect([both.media.map(({ id }) => id), both.made]).toEqual([['n3', 'n9', 'n7'], 9]);
    expect(addMediaAs(both, WALK, 'n7')).toBe(both);
  });
  it('is refused where there is no room', () => {
    let full = newProject();
    for (let i = 0; i < MOST_MEDIA; i++) full = addMedia(full, LOGO);
    expect(addMediaAs(full, LOGO, 'n999')).toBe(full);
  });
});
