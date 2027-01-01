/** A pack as one file, read as if anyone had made it, and every one that was ever written. */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { wear } from '../src/core/dress';
import type { Packed } from '../src/core/pack';
import type { Media } from '../src/core/project';
import { readPackFile, writePackFile } from '../src/page/bundle';
import { NotABundle } from '../src/page/kept';
import { between, randomFrom } from './random';
import { broken } from './rules';
import { files } from './scene';

const media = (id: string, kind: Media['kind'], name: string, lasts = 0): Media => ({ id, kind, name, lasts, width: kind === 'font' ? 0 : 16, height: kind === 'font' ? 0 : 9, heard: false }); // prettier-ignore
const PACK: Packed = {
  from: { id: 'field-guide', name: 'Field guide', made: 3, files: {} },
  colours: { paper: '#f3f3f2', ink: '#0a0a0a', accent: '#002fa7', second: '#ffe500', subject: '#ffb0a3' },
  fonts: { heading: 'n1' },
  always: { series: 'The guide' },
  cards: { title: { text: 'What is it?' }, credits: { text: 'Read it', picture: 'n2' } },
  transitions: [
    { id: 'WhipPan', settings: { blur: 0.2 } },
    { id: 'Fade', settings: {} },
  ],
  media: [media('n1', 'font', 'blocks.ttf'), media('n2', 'image', 'leaf.svg'), media('n3', 'video', 'sting.mp4', 9000)],
};
/** One that says how long shots and cards take as well, which none did before. */
const TIMED: Packed = { ...PACK, joins: { shots: 15, cards: 0 } };
/** One that has a plan, which none did before. */
const PLANNED: Packed = { ...TIMED, plan: [{ kind: 'hook', says: 'A surprise', seconds: 6 }, { kind: 'chapter', name: 'The problem', seconds: 15 }, { kind: 'chapter', seconds: 20 }, { kind: 'close', seconds: 7 }] }; // prettier-ignore
/** What each that was ever written has in it. None of them is written again, and one of a new shape goes beside them. */
const EVER: Readonly<Record<string, Packed>> = { '1.cutuppack': PACK, '2.cutuppack': TIMED, '3.cutuppack': PLANNED };
const LEAF = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="9"><circle cx="8" cy="4" r="4"/></svg>';
const its = new Map([
  ['n1', new File([readFileSync('smoke/fonts/blocks.ttf')], '', { type: 'font/ttf' })],
  ['n2', new File([LEAF], '', { type: 'image/svg+xml' })],
  ['n3', new File(['a video, or so it says'], '', { type: 'video/mp4' })],
]);
const written = async (pack = PACK) =>
  new Uint8Array(await (await writePackFile(pack, (id) => its.get(id))).arrayBuffer());
const read = (bytes: Uint8Array) => readPackFile(new Blob([new Uint8Array(bytes)]));

describe('a pack as one file', () => {
  it('is the same once it is written and read, its files with it', async () => {
    const got = await read(await written());
    expect(got.pack).toEqual(PACK);
    expect((await read(await written(TIMED))).pack).toEqual(TIMED);
    expect(got.problems).toEqual([]);
    for (const [id, file] of its) {
      expect(got.files.get(id)!.type).toBe(file.type);
      expect(await got.files.get(id)!.arrayBuffer()).toEqual(await file.arrayBuffer());
    }
  });
  it('opens without a file that is damaged, which it still names', async () => {
    const bytes = await written();
    const at = Buffer.from(bytes).indexOf('a video, or');
    bytes[at]! ^= 1;
    const got = await read(bytes);
    expect([...got.files.keys()]).toEqual(['n1', 'n2']);
    expect(got.pack.media).toEqual(PACK.media);
  });
  it('is not taken for a project, nor is one from a newer version read', async () => {
    const project = readFileSync('test/kept/1.cutup');
    await expect(read(project)).rejects.toThrow('It is not a Cutup pack');
    const swapped = JSON.parse(JSON.stringify(PACK).replace('"media"', '"version":2,"media"')) as Packed;
    await expect(read(await written(swapped))).rejects.toThrow('newer version');
  });
  it('gives a pack that any project can wear, or is refused in words, whatever is done to it', async () => {
    const good = await written({ ...PACK, media: PACK.media.slice(1), fonts: {} });
    const { project } = files();
    let [opened, refused] = [0, 0];
    for (let seed = 1; seed <= 1000; seed++) {
      const random = randomFrom(seed);
      const bytes = good.slice(0, random() < 0.2 ? between(random, 0, good.length) : good.length);
      const from = random() < 0.6 ? Math.max(0, bytes.length - 300) : 0;
      for (let i = between(random, 1, 4); i && bytes.length; i--) bytes[between(random, from, bytes.length - 1)] = between(random, 0, 255); // prettier-ignore
      try {
        const got = await read(bytes);
        const ready = Object.fromEntries([...got.files.keys()].map((id, i) => [id, `n${100 + i}`]));
        expect(broken(wear(project, got.pack, ready)), `seed ${seed}`).toEqual([]);
        opened++;
      } catch (error) {
        expect(error, `seed ${seed}: ${String(error)}`).toBeInstanceOf(NotABundle);
        refused++;
      }
    }
    expect(opened).toBeGreaterThan(150);
    expect(refused).toBeGreaterThan(150);
  });
  it('is still read from every one that was ever written', async () => {
    expect(readdirSync('test/packs').sort()).toEqual(Object.keys(EVER));
    for (const [name, pack] of Object.entries(EVER)) {
      const got = await read(readFileSync(`test/packs/${name}`));
      expect([got.pack, got.problems, [...got.files.keys()]]).toEqual([pack, [], ['n1', 'n2', 'n3']]);
    }
  });
});
