/** What is kept of a project, and the file it goes out as, read as if anyone had made them. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { add, change, idOf, removeMedia } from '../src/core/edits';
import { USUAL_PACK } from '../src/core/pack';
import { addShot, removeShot } from '../src/core/script';
import { newProject, type Item, type Layer, type Project } from '../src/core/project';
import { addressed } from '../src/page/address';
import { NotABundle, readBundle, sumOf, writeBundle } from '../src/page/bundle';
import { createKeeping } from '../src/page/keeping';
import {
  fileNameOf,
  isBeside,
  isBlank,
  type Kept,
  keysOf,
  listedOf,
  nameOf,
  readKept,
  titleOf,
  wornBy,
} from '../src/page/kept';
import type { Store } from '../src/page/store';
import { between, randomFrom } from './random';
import { broken } from './rules';
import { files, PICTURES } from './scene';

function scene() {
  const { project, long, image, song } = files();
  // As it was kept before a video filled the frame by itself.
  const film = add(project, PICTURES, { media: long });
  const all = add(change(film, idOf(film), { fit: 'whole' }), PICTURES, { media: image });
  const its = new Map([
    [long, new File(['a video, or so it says'], 'video', { type: 'video/mp4' })],
    [image, new File([], 'image', { type: 'image/svg+xml' })],
    [song, new File([new Uint8Array(3000).map((_, i) => i * 7)], 'sound', { type: 'audio/mpeg' })],
  ]);
  return { project: all, its, long, image, song };
}
const bundle = async () => {
  const { project, its } = scene();
  return new Uint8Array(await (await writeBundle('A walk', project, (id) => its.get(id))).arrayBuffer());
};
const read = async (bytes: Uint8Array) => readBundle(new Blob([new Uint8Array(bytes)]));

it('a project is blank until something is put in it, whatever pack and shape it begins with', () => {
  const { project, long, image } = files();
  expect(isBlank(newProject('tall'))).toBe(true);
  expect(isBlank(project)).toBe(false);
  expect(isBlank(addShot(newProject(), { says: '' }))).toBe(false);
  expect(isBlank({ ...newProject(), post: { linkedin: 'Mine.' } })).toBe(false);
  const from = { id: 'x', name: 'x', made: 1 };
  const of = (...ids: string[]) => ({ ...project, pack: { ...USUAL_PACK, from: { ...from, files: Object.fromEntries(ids.map((id) => [id, id])) } } }); // prettier-ignore
  expect(isBlank(of(...project.media.map(({ id }) => id)))).toBe(true);
  expect(isBlank(of(image))).toBe(false);
  expect(isBlank(add(of(...project.media.map(({ id }) => id)), PICTURES, { media: long }))).toBe(false);
});

describe('a project as one file', () => {
  it('sums as every ZIP does', async () => {
    expect(await sumOf(new Blob(['123456789']))).toBe(0xcbf43926);
    // Over more than one piece.
    const long = new Uint8Array(2_500_000).fill(97);
    expect(await sumOf(new Blob([long]))).toBe(0xe1b937d9);
  });
  it('is the same once it is written and read, and lacks only what was not there', async () => {
    const { project, its, long, image, song } = scene();
    const got = await read(await bundle());
    expect({ ...got, files: [...got.files.keys()] }).toEqual({ name: 'A walk', project, files: [long, image, song], problems: [] }); // prettier-ignore
    for (const [id, file] of got.files) {
      expect(file.type).toBe(its.get(id)!.type);
      expect(await file.text()).toBe(await its.get(id)!.text());
    }
  });
  it('is a ZIP to others too', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'cutup-'));
    try {
      writeFileSync(join(folder, 'a.zip'), await bundle());
      // It fails where any sum is wrong.
      execFileSync('unzip', ['-tq', join(folder, 'a.zip')]);
      const names = execFileSync('unzip', ['-Z1', join(folder, 'a.zip')], { encoding: 'utf8' })
        .trim()
        .split('\n');
      expect(names).toEqual(['project.json', 'media/n3-video', 'media/n5-image', 'media/n6-sound']);
    } finally {
      rmSync(folder, { recursive: true });
    }
  });
  it.each([
    ['not at all', new Uint8Array(0), 'part of it is missing'],
    ['something else', new Uint8Array(5000).fill(80), 'part of it is missing'],
  ])('is refused by name: %s', async (_, bytes, words) => {
    await expect(read(bytes)).rejects.toThrow(words);
  });
  it('is refused where it is newer, by its own account or by that of the project in it', async () => {
    const swap = async (from: string, to: string) => {
      const { project, its } = scene();
      const text = JSON.stringify(project);
      const parsed = JSON.parse(text.replace(from, to)) as Project;
      return new Uint8Array(await (await writeBundle('', parsed, (id) => its.get(id))).arrayBuffer());
    };
    await expect(read(await swap('"version":1', '"version":2'))).rejects.toThrow('newer version');
    await expect(read(await swap('"version":1', '"version":0'))).rejects.toThrow('not a Cutup project');
  });
  it('is refused by name where something else packed it again', async () => {
    const bytes = Buffer.from(await bundle());
    // How the first of its list is packed.
    bytes[bytes.indexOf(Buffer.from([0x50, 0x4b, 1, 2])) + 10] = 8;
    await expect(read(bytes)).rejects.toThrow('packed again by something else');
  });
  it('opens without a part that is damaged', async () => {
    const bytes = await bundle();
    const at = Buffer.from(bytes).indexOf('a video, or');
    bytes[at]! ^= 1;
    const { image, song } = scene();
    const got = await read(bytes);
    expect([...got.files.keys()]).toEqual([image, song]);
    expect(got.project.media.map(({ id }) => id)).toEqual(['n3', 'n4', 'n5', 'n6']);
  });
  it('is not kept busy by many names for one part of it', async () => {
    const bytes = Buffer.from(await bundle());
    // The video is said to be the sound as well, and the sum put right.
    const [from, to] = [bytes.indexOf('{"format"'), bytes.indexOf('media/n3-video', bytes.indexOf('PK', 4))];
    const text = bytes.subarray(from, to - 30);
    const was = await sumOf(new Blob([new Uint8Array(text)]));
    bytes.write('media/n6-sound', bytes.indexOf('media/n3-video'));
    const sums = Buffer.alloc(8);
    sums.writeUInt32LE(was, 0);
    sums.writeUInt32LE(await sumOf(new Blob([new Uint8Array(text)])), 4);
    for (let at = 0; (at = bytes.indexOf(sums.subarray(0, 4), at)) >= 0;) sums.copy(bytes, at, 4);
    expect([...(await read(bytes)).files.keys()]).toEqual(['n3', 'n5']);
  });
  it('gives a project that keeps every rule, or is refused in words, whatever is done to it', async () => {
    const good = await bundle();
    let [opened, refused] = [0, 0];
    for (let seed = 1; seed <= 1500; seed++) {
      const random = randomFrom(seed);
      const bytes = good.slice(0, random() < 0.2 ? between(random, 0, good.length) : good.length);
      // Mostly where its lists are, as nearly all of the rest is content.
      const from = random() < 0.6 ? Math.max(0, bytes.length - 420) : 0;
      for (let i = between(random, 1, 4); i && bytes.length; i--) bytes[between(random, from, bytes.length - 1)] = between(random, 0, 255); // prettier-ignore
      try {
        const { project } = await read(bytes);
        expect(
          broken(project).filter((one) => !one.endsWith('past its file')),
          `seed ${seed}`,
        ).toEqual([]);
        opened++;
      } catch (error) {
        expect(error, `seed ${seed}: ${String(error)}`).toBeInstanceOf(NotABundle);
        refused++;
      }
    }
    expect(opened).toBeGreaterThan(200);
    expect(refused).toBeGreaterThan(200);
  });
  it('is still read from every one that was ever written', async () => {
    const all = readdirSync('test/kept').filter((name) => name.endsWith('.cutup'));
    expect(all).toContain('1.cutup');
    for (const name of all) {
      const got = await read(readFileSync(`test/kept/${name}`));
      expect([got.name, got.problems, got.files.size, got.project.layers[1]!.items.length]).toEqual(['A walk', [], 3, 2]); // prettier-ignore
    }
  });
});

describe('what is kept', () => {
  const kept = (): Kept => {
    const { project, long } = scene();
    return {
      id: 'a',
      name: 'A walk',
      changed: 5,
      project,
      files: { [long]: { key: 'k', type: 'video/mp4', size: 22 } },
    };
  };
  it('is the same once it is read, from every one that was ever kept', () => {
    expect(readKept(kept())).toEqual({ kept: kept(), problems: [] });
    const all = readdirSync('test/kept').filter((name) => name.endsWith('.json'));
    expect(all).toContain('1.json');
    // The second was the first to have a picture.
    const with2 = { ...kept(), picture: { key: 'p', type: 'image/jpeg', size: 900, of: '1-0a' } };
    // The first to have empty places, and what was said in the video before. All of it is read, as it was written.
    const begun = JSON.parse(readFileSync('test/kept/again.json', 'utf8')) as Kept;
    expect([begun.project.layers[1]!.items.map(({ what }) => what.kind), begun.project.script![0]!.like]).toEqual([['empty', 'image', 'empty'], 'We began at the gate.']); // prettier-ignore
    // The first to have a zoom.
    const [sounds, pictures] = with2.project.layers as [Layer, Layer];
    const [film, ...rest] = pictures.items;
    const zooms = [{ id: 'n9', at: 30, lasts: 90, box: [0.5, 0.25, 0.25, 0.5] }] as const;
    const zoomed = { ...with2, project: { ...with2.project, made: 9, layers: [sounds, { ...pictures, items: [{ ...film!, zooms }, ...rest] }] } }; // prettier-ignore
    // And what is drawn on a clip.
    const marks = [{ id: 'n9', at: 30, lasts: 90, kind: 'arrow', from: [0.25, 0.75], to: [0.5, 0.5] }, { id: 'n10', at: 60, lasts: 45, kind: 'box', from: [0.1, 0.2], to: [0.3, 0.4], colour: 'second', wide: 'thick' }] as const; // prettier-ignore
    const drawn = { ...with2, project: { ...with2.project, made: 10, layers: [sounds, { ...pictures, items: [{ ...film!, marks }, ...rest] }] } }; // prettier-ignore
    // The first to have several in one picture: a wide one and, of the same file, a small one over it, in all four formats.
    const pane = (x: number, y: number, wide: number, high: number) => ({ x, y, wide, high });
    const [large, small] = [pane(0, 0, 1, 1), pane(0.72, 0.055, 0.25, 0.25)];
    const inAll = (one: typeof large) => ({ wide: one, tall: one, square: one, portrait: one });
    const over = { ...film!, id: 'n10', panes: inAll(small), fit: 'cover' as const, volume: 0 };
    const laidOut = { ...with2, project: { ...with2.project, made: 11, layers: [sounds, { ...pictures, items: [{ ...film!, panes: inAll(large), fit: 'cover' as const }, ...rest] }, { id: 'n11', kind: 'picture' as const, items: [over] }] } }; // prettier-ignore
    // The first to have a frame round a clip. Where that is was worked out apart from this, by 84 parts of 100 of each shape.
    const round = JSON.parse(readFileSync('test/kept/mounts.json', 'utf8')) as Kept;
    const [{ panes, mount }] = round.project.layers[1]!.items as [Item];
    expect([mount, panes!.wide.high, panes!.tall.wide]).toEqual([{ kind: 'browser', says: 'example.com/orders' }, expect.closeTo(0.84, 9), expect.closeTo(0.84, 9)]); // prettier-ignore
    const mounted = { ...with2, project: { ...with2.project, layers: [sounds, { ...pictures, items: [{ ...film!, fit: 'cover', panes, mount }, ...rest] }] } } as Kept; // prettier-ignore
    const ever: Readonly<Record<string, Kept>> = {
      '1.json': kept(),
      '2.json': with2,
      'marks.json': drawn,
      'again.json': begun,
      // The first to have words for its post.
      'post.json': { ...kept(), project: { ...kept().project, post: { linkedin: 'Mine.\n\nAnd more. 😀', youtube: '' } } }, // prettier-ignore
      'zoom.json': zoomed,
      'layouts.json': laidOut,
      'mounts.json': mounted,
    };
    expect(all.sort()).toEqual(Object.keys(ever).sort());
    for (const name of all) expect(readKept(JSON.parse(readFileSync(`test/kept/${name}`, 'utf8')))).toEqual({ kept: ever[name], problems: [] }); // prettier-ignore
  });
  it('is listed even where it cannot be read, and its files can be let go of', () => {
    const newer = { ...kept(), project: { version: 2 } };
    expect(listedOf(newer)).toEqual({ id: 'a', title: 'A walk', changed: 5, lasts: 0, refused: 'newer' });
    expect(keysOf(newer)).toEqual(['k']);
    expect([keysOf(null), keysOf({ files: [1, null, { key: 4 }] })]).toEqual([[], []]);
    expect(readKept(undefined)).toEqual({ refused: 'not a project' });
  });
  it('is listed with its picture and its pack, and lets go of the picture too', () => {
    const picture = { key: 'p', type: 'image/jpeg', size: 9, of: '1-0a' };
    const pack = { ...USUAL_PACK, from: { id: 'x', name: 'Field guide', made: 1, files: {} } };
    const one = { ...kept(), picture, project: { ...kept().project, pack } };
    const colours = ['#f3f3f2', '#0a0a0a', '#002fa7', '#ffe500', '#ffb0a3'];
    expect(listedOf(one)).toEqual({ id: 'a', title: 'A walk', changed: 5, lasts: 390, picture, pack: { name: 'Field guide', colours } }); // prettier-ignore
    expect(keysOf(one)).toEqual(['k', 'p']);
    // One with no name is worn all the same, and one that says nothing of where it is from is no pack.
    expect([wornBy({ ...pack, from: { ...pack.from, name: '' } })?.name, wornBy(USUAL_PACK), wornBy(undefined)]).toEqual(['A pack', undefined, undefined]); // prettier-ignore
    // Another version kept the picture itself there.
    for (const odd of [new Blob(['a']), 7, null, { key: 'p', size: 9 }, { ...picture, size: '9' }])
      expect(listedOf({ ...one, picture: odd }).picture).toBeUndefined();
  });
  it('has how it was before a pack was put on it, with the files of that, or nothing where that cannot be read', () => {
    const { long, image } = scene();
    const was = { project: { ...kept().project, frame: 'tall' as const }, files: { [image]: { key: 'b', type: 'image/png', size: 3 } }, changed: 2 }; // prettier-ignore
    const one: Kept = { ...kept(), before: was };
    expect(readKept(one)).toEqual({ kept: one, problems: [] });
    expect([listedOf(one).back, 'back' in listedOf(kept())]).toEqual([true, false]);
    // What is let go of is what neither of them names, whatever else of it cannot be read.
    expect(keysOf(one)).toEqual(['k', 'b']);
    expect(keysOf({ ...one, before: { ...was, project: 7 } })).toEqual(['k', 'b']);
    for (const odd of [7, null, 'a', [], {}, { ...was, project: { version: 2 } }, { files: was.files }]) {
      expect(readKept({ ...one, before: odd })).toEqual({ kept: kept(), problems: [] });
      expect(listedOf({ ...one, before: odd }).back).toBeUndefined();
      expect(keysOf({ ...one, before: odd })).toContain('k');
    }
    const loosely = { ...was, changed: 'x', files: { [long]: { key: 'k', type: 'text/html', size: 2 }, n99: { key: 'z', size: 1 }, [image]: 4 } }; // prettier-ignore
    const got = readKept({ ...one, before: loosely });
    expect('kept' in got && got.kept.before).toEqual({ ...was, changed: 0, files: { [long]: { key: 'k', type: '', size: 2 } } }); // prettier-ignore
  });
  it('takes no kind of file for a page, and none by a name that everything has', () => {
    const { long } = scene();
    const odd = { ...kept(), files: { [long]: { key: 'k', type: 'text/html', size: 2 }, n99: { key: 'z', size: 1 } } };
    const got = readKept(odd);
    expect('kept' in got && got.kept.files).toEqual({ [long]: { key: 'k', type: '', size: 2 } });
  });
  it('is called by its name, or by its first file', () => {
    const { project } = scene();
    const [first, ...rest] = project.media;
    const walk = { ...project, media: [{ ...first!, name: 'The walk.v2.mp4' }, ...rest] };
    expect([titleOf('Mine', walk), titleOf('', walk), titleOf('', newProject())]).toEqual(['Mine', 'The walk.v2', 'Untitled']); // prettier-ignore
    expect([nameOf('  My \n film '), nameOf(4), nameOf(`${'a'.repeat(79)}🌞`)]).toEqual([
      'My film',
      '',
      'a'.repeat(79),
    ]);
  });
  it('is written by a name that every system takes', () => {
    expect(fileNameOf('a/b\\c:d*?"<>|\n', 'mp4')).toBe('a-b-c-d-------.mp4');
    expect(fileNameOf('../..', 'cutup')).toBe('-.cutup');
    expect(fileNameOf('...', 'cutup')).toBe('Cutup.cutup');
    expect(fileNameOf('Été 🌞', 'mp4')).toBe('Été 🌞.mp4');
  });
});

describe('keeping it as it is worked on', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  function setUp(more: Partial<Store> = {}, from: Kept | { id: string } = { id: 'a' }) {
    let project = 'project' in from ? from.project : scene().project;
    const written: Kept[] = [];
    const said: string[] = [];
    let keys = 0;
    const store = {
      write: (kept: Kept) => Promise.resolve(void written.push(kept)),
      keep: (file: Blob) => Promise.resolve({ key: `k${++keys}`, type: file.type, size: file.size }),
      ...more,
    } as Store;
    const keeping = createKeeping({ store, from, project: () => project, trouble: (words) => said.push(words) }); // prettier-ignore
    const set = (next: Project) => {
      project = next;
      keeping.changed();
    };
    return { keeping, written, said, set, now: () => project };
  }
  it('is kept while it goes on being changed, not after', async () => {
    const { written, set, now } = setUp();
    for (let i = 0; i < 100; i++) {
      set({ ...now(), made: 100 + i });
      await vi.advanceTimersByTimeAsync(20);
    }
    expect(written.length).toBeGreaterThanOrEqual(4);
    expect(written.length).toBeLessThan(7);
    await vi.advanceTimersByTimeAsync(1000);
    expect(written.at(-1)!.project).toBe(now());
    const { length } = written;
    await vi.advanceTimersByTimeAsync(5000);
    expect(written.length).toBe(length);
  });
  it('is kept where it is a script and nothing else, and goes on being once that is taken out', async () => {
    const { keeping, written, set, now } = setUp();
    set(newProject());
    await vi.advanceTimersByTimeAsync(1000);
    expect(written).toEqual([]);
    set(addShot(now(), { says: 'Three things I learned. The first' }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(written.at(-1)!.project).toBe(now());
    expect(keeping.title).toBe('Three things I learned');
    set(removeShot(now(), 'n3'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(written.at(-1)!.project).toBe(now());
  });
  it('is risky as a script alone, where nothing is kept', () => {
    const said: string[] = [];
    const project = addShot(newProject(), { says: 'a' });
    const keeping = createKeeping({ store: undefined, from: { id: 'a' }, project: () => project, trouble: (words) => said.push(words) }); // prettier-ignore
    keeping.changed();
    expect([keeping.risky, said.at(-1)]).toEqual([true, expect.stringContaining('keeps nothing')]);
  });
  it('names a file once it is copied, and is risky until then', async () => {
    let done = () => {};
    const { long } = scene();
    const { keeping, written } = setUp({
      keep: () => new Promise((resolve) => (done = () => resolve({ key: 'k', type: '', size: 1 }))),
    });
    keeping.add(long, new File(['a'], 'a'));
    keeping.changed();
    await vi.advanceTimersByTimeAsync(1000);
    expect([keeping.risky, written.at(-1)!.files]).toEqual([true, {}]);
    done();
    await vi.advanceTimersByTimeAsync(1000);
    expect([keeping.risky, Object.keys(written.at(-1)!.files)]).toEqual([false, [long]]);
  });
  it('says what there was no room for, until that is taken away', async () => {
    const { long } = scene();
    const { keeping, said, set, now } = setUp({ keep: () => Promise.reject(new Error('full')) });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    keeping.add(long, new File(['a'], 'walk.mp4'));
    await vi.advanceTimersByTimeAsync(1000);
    expect([keeping.risky, said.at(-1)]).toEqual([true, expect.stringMatching(/^video could not be kept/)]);
    set(removeMedia(now(), long));
    expect([keeping.risky, said.at(-1)]).toEqual([false, '']);
  });
  it('tries again with the next change where it could not be written', async () => {
    let full = true;
    const { keeping, said, set, now } = setUp({ write: () => (full ? Promise.reject(new Error('full')) : Promise.resolve()) }); // prettier-ignore
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    keeping.changed();
    expect(await keeping.flush()).toBe(false);
    expect(said.at(-1)).toMatch(/^The project could not be kept/);
    full = false;
    set({ ...now(), made: 500 });
    expect(await keeping.flush()).toBe(true);
    expect(said.at(-1)).toBe('');
  });
  it('keeps a picture with it, by which it is no newer, and names no other file', async () => {
    const { keeping, written, set, now } = setUp();
    keeping.changed();
    await keeping.flush();
    const { changed } = written[0]!;
    await vi.advanceTimersByTimeAsync(5000);
    await keeping.picture({ file: new Blob(['a']), of: '1-a' });
    await keeping.flush();
    expect(written.at(-1)).toMatchObject({ changed, picture: { key: 'k1', size: 1, of: '1-a' }, files: {} });
    expect(keeping.pictured).toBe('1-a');
    set({ ...now(), made: 600 });
    await keeping.flush();
    expect(written.at(-1)!.changed).toBeGreaterThan(changed);
    expect(written.at(-1)!.picture?.of).toBe('1-a');
    await keeping.picture();
    await keeping.flush();
    expect(written.at(-1)).not.toHaveProperty('picture');
  });
  const had = (): Kept => {
    const { project, long } = scene();
    const files = { [long]: { key: 'k', type: 'video/mp4', size: 22 } };
    const before = { project: { ...project, frame: 'tall' as const }, files, changed: 2 };
    return { id: 'a', name: 'A walk', changed: 5, project, files, before };
  };
  it('goes on keeping how it was before the pack through another picture and another name, up to the first change', async () => {
    const from = had();
    const { keeping, written, set, now } = setUp({}, from);
    expect(keeping.before).toBe(from.before);
    await keeping.picture({ file: new Blob(['a']), of: '1-a' });
    keeping.name = 'A run';
    await keeping.flush();
    expect(written.at(-1)).toMatchObject({ name: 'A run', before: from.before, picture: { of: '1-a' } });
    const packed = now();
    // A drag that is called off was no change.
    set({ ...packed, made: 700 });
    expect(keeping.before).toBeUndefined();
    set(packed);
    await keeping.flush();
    expect(keeping.before).toBe(from.before);
    set({ ...packed, made: 701 });
    await keeping.flush();
    expect(written.at(-1)).not.toHaveProperty('before');
    // One that is kept has no way back any more, and says so also where the change is undone.
    set(packed);
    await keeping.flush();
    expect([keeping.before, 'before' in written.at(-1)!]).toEqual([undefined, false]);
  });
  it('has the one that is open be put on and back, as old as it was then', async () => {
    const from = had();
    const { keeping, written, set, now } = setUp({}, from);
    const [was, packed] = [keeping.asItIs(), { ...now(), made: 800 }];
    expect(was).toEqual({ project: from.project, files: from.files, changed: 5 });
    set(packed);
    keeping.putOn(was);
    await keeping.flush();
    // What was right before this one, and not before the one that it had on already.
    expect(written.at(-1)).toMatchObject({ project: packed, before: was });
    expect(written.at(-1)!.changed).toBeGreaterThan(5);
    set(was.project);
    keeping.putBack(was.changed);
    await keeping.flush();
    expect(written.at(-1)).toEqual({ id: 'a', name: 'A walk', changed: 5, project: from.project, files: from.files });
    keeping.name = 'A run';
    await keeping.flush();
    expect(written.at(-1)!.changed).toBeGreaterThan(5);
  });
  it('has no place in the list for one that nothing was done in, nor keeps one it was told to stop', async () => {
    const { keeping, written, set, now } = setUp();
    const { project } = scene();
    set(newProject());
    await keeping.flush();
    expect(written).toEqual([]);
    set(project);
    await keeping.flush();
    expect(written.length).toBe(1);
    keeping.stop();
    set({ ...now(), made: 700 });
    await keeping.flush();
    expect([written.length, keeping.risky]).toEqual([1, false]);
  });
});

it('one that another version kept, and one it exported, is read with its name', async () => {
  const kept = JSON.parse(readFileSync('test/beside/kept.json', 'utf8')) as { name: string; project: object };
  expect(isBeside(kept)).toBe(true);
  // One of ours is not, nor is what is nothing at all.
  expect([JSON.parse(readFileSync('test/kept/1.json', 'utf8')), undefined, null, 7, {}].map(isBeside)).toEqual([false, false, false, false, false]); // prettier-ignore
  const read = readKept(kept);
  expect(read).toMatchObject({ kept: { id: 'kept0001', name: 'From version 1', files: {} }, problems: [] });
  // All of it, but for the name, which is kept beside it here.
  expect('kept' in read && { ...read.kept.project, name: kept.name }).toEqual(kept.project);

  const bundle = await readBundle(new Blob([readFileSync('test/beside/exported.cutup')]));
  expect(bundle).toMatchObject({ name: 'Leaves and bricks', problems: [] });
  // Every file that is in it, and each whole.
  expect(bundle.files.size).toBeGreaterThan(0);
  expect([...bundle.files.keys()]).toEqual(
    bundle.project.media.map(({ id }) => id).filter((id) => bundle.files.has(id)),
  );
});

it('is asked for by an address that says no more than its id, whatever else one says', () => {
  const all = ['#project=a-1', '#project=a%20b', '#project=', '#project=%', '#other=a', ''];
  expect(all.map(addressed)).toEqual(['a-1', 'a b', undefined, undefined, undefined, undefined]);
});
