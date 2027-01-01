/** The map of a card: where places are, against what an atlas on paper says, what its text comes to, and where it is looked at from. */
import { describe, expect, it } from 'vitest';
import { atlas, FINE, placeOf } from '../src/core/atlas';
import type { Arriving } from '../src/core/appearing';
import type { Box, Title } from '../src/core/cards';
import { checksOf } from '../src/core/checks';
import { addCard, idOf, setTitle } from '../src/core/edits';
import { MORE, shapesOn, type Shape } from '../src/core/figures';
import { readMap } from '../src/core/mapped';
import { FRAMES, newProject } from '../src/core/project';

const title = (text: string): Title => ({ kind: 'title', style: 'map', text });
const build = (into: number): Arriving => ({ id: 'build', by: 'word', into, lasts: 300 });
const drawn = (text: string, arriving?: Arriving, shape: keyof typeof FRAMES = 'wide') =>
  shapesOn(title(text), MORE.map!, shape, arriving)!;
const outlines = (all: readonly Shape[]) => all.flatMap((one) => ('path' in one ? [one] : []));
const lit = (all: readonly Shape[]) => outlines(all).filter(({ colour }) => colour === 'accent');
const pins = (all: readonly Shape[]) => all.flatMap((one) => ('ring' in one && one.colour === 'accent' ? [one.ring] : [])); // prettier-ignore
const words = (all: readonly Shape[]) => all.flatMap((one) => ('words' in one ? [one] : []));
const ways = (all: readonly Shape[]) => all.flatMap((one) => ('line' in one ? [one.line] : []));

describe('a place', () => {
  it('is where an atlas has it', () => {
    for (const [name, north, east] of [['London', 51.5, -0.13], ['New York', 40.7, -74], ['Tokyo', 35.7, 139.7], ['Sydney', -33.9, 151.2], ['Buenos Aires', -34.6, -58.4], ['Lisbon', 38.7, -9.1], ['Nairobi', -1.3, 36.8]] as const) {
      const [x, y] = placeOf(name)!.at;
      expect(Math.abs(x - east), name).toBeLessThan(0.25);
      expect(Math.abs(y - north), name).toBeLessThan(0.25);
    }
  }); // prettier-ignore
  it('is found however it is typed, and a country before a town', () => {
    const same = (one: string, other: string) => expect(placeOf(one), one).toEqual(placeOf(other));
    for (const [one, other] of [['são paulo', 'Sao Paulo'], ['  LONDON ', 'London'], ['UK', 'United Kingdom'], ['U.S.A.', 'United States'], ['the Netherlands', 'holland'], ['Copenhagen', 'København'], ['St Petersburg', 'Saint Petersburg'], ['Washington, D.C.', 'washington'], ['Łódź', 'lodz'], ['NYC', 'New York'], ['Türkiye', 'Turkey'], ['DR Congo', 'Democratic Republic of the Congo']] as const)
      if (placeOf(other)) same(one, other);
      else expect(other).toBe('lodz');
    expect(placeOf('Singapore')!.land!.name).toBe('Singapore');
    expect(placeOf('constructor')).toBeUndefined();
    expect(placeOf('')).toBeUndefined();
  }); // prettier-ignore
  it('is the largest of its name, or the one in a country, or as far north and east as is typed', () => {
    expect(placeOf('Birmingham')!.at[0]).toBeGreaterThan(-3);
    expect(placeOf('Perth')!.at[0]).toBeGreaterThan(100);
    expect(placeOf('York')!.at[0]).toBeGreaterThan(-2);
    expect(placeOf('Birmingham, US')!.at[0]).toBeLessThan(-80);
    expect(placeOf('Birmingham, France')).toBeUndefined();
    expect(placeOf('51.5, -0.1')).toEqual({ at: [-0.1, 51.5] });
    expect(placeOf('91, 0')).toBeUndefined();
    expect(placeOf('10, 181')).toBeUndefined();
  });
  it('lies on the land of its country', () => {
    /** Whether a place is inside an outline, by how often a line to the east of it crosses that. */
    const inside = (path: string, [x, y]: readonly [number, number]) => {
      let crossed = 0;
      for (const ring of path.split('Z').filter(Boolean)) {
        let at: [number, number] = [0, 0];
        const points = ring.split(/(?=[Ml])/).map((step) => {
          const [a, b] = step.slice(1).split(' ').map(Number) as [number, number];
          at = step[0] === 'M' ? [a, b] : [at[0] + a, at[1] + b];
          return at;
        });
        points.forEach(([ax, ay], i) => {
          const [bx, by] = points[(i + 1) % points.length]!;
          const down = -y * FINE;
          if (ay > down !== by > down && x * FINE < ax + ((down - ay) / (by - ay)) * (bx - ax)) crossed++;
        });
      }
      return crossed % 2 === 1;
    };
    const { towns, lands } = atlas();
    const all = [...towns.values()].flat().filter(({ land }) => land.path);
    expect(all.length).toBeGreaterThan(700);
    // Those on a coast can be in the sea, as the coast is not drawn as finely as it is.
    expect(all.filter(({ at, land }) => inside(land.path, at)).length / all.length).toBeGreaterThan(0.85);
    const named = lands.filter(({ path }) => path);
    expect(named.filter(({ at, path }) => inside(path, at)).length / named.length).toBeGreaterThan(0.9);
  });
});

describe('the text of a map', () => {
  it('has what it is of, its places, the ways between them, and what is not known', () => {
    const { heading, rows, lost } = readMap('Trips\nParis: One\nRome > Oslo -> Nowhere: Two\nAtlantis');
    expect(heading).toBe('Trips');
    expect(rows.map(({ says, stops }) => [says, ...stops.map(({ name }) => name)])).toEqual([['One', 'Paris'], ['Two', 'Rome', 'Oslo']]); // prettier-ignore
    expect(lost).toEqual(['Nowhere', 'Atlantis']);
    // The first line is a place where there is one of that name.
    expect(readMap('Paris\nRome')).toMatchObject({ heading: '', lost: [] });
    expect(readMap('10, 20: Here').rows[0]).toMatchObject({ says: 'Here', stops: [{ name: '', at: [20, 10] }] });
  });
  it('says before a video is saved, and nowhere else, that a place is not known', () => {
    const made = addCard(newProject(), 'map', 0);
    const ids = (text: string) => checksOf(setTitle(made, idOf(made), { text })).filter(({ id }) => id === 'place');
    expect(ids('x\nParis')).toEqual([]);
    expect(ids('x\nParis\nAtlantis')).toMatchObject([{ kind: 'error', much: 1, at: 0, words: 'The map does not know where “Atlantis” is.' }]); // prettier-ignore
  });
});

describe('what is drawn of a map', () => {
  it('colours a country in, and puts a pin for a town', () => {
    const all = drawn('x\nFrance\nRome: Here');
    expect(lit(all).map(({ path }) => path)).toEqual([placeOf('France')!.land!.path]);
    expect(pins(all)).toHaveLength(1);
    expect(words(all).map((one) => one.words)).toEqual(['x', 'France', 'ROME', 'Here']);
    // One that is too small to be seen is a pin.
    expect(pins(drawn('x\nMalta\nFrance\nEgypt'))).toHaveLength(1);
  });
  it('is right in its form: what is as far north as east is as high as wide, where that is', () => {
    const [across, down] = outlines(drawn('x\nOslo\nStockholm'))[0]!.by.slice(2) as [number, number];
    // Both are some 60 degrees north, where one is half as long across.
    expect(across / down).toBeCloseTo(0.5, 1);
  });
  it('goes in to where its places are, never out, and is there before the first of them comes', () => {
    const text = 'x\nLondon\nParis';
    const sizes = [0, 20, 40, 75, 299].map((into) => outlines(drawn(text, build(into)))[0]!.by[3]);
    expect(sizes).toEqual(sizes.toSorted((a, b) => a - b));
    expect(sizes[3]).toBe(sizes[4]);
    expect(sizes[4]!).toBeGreaterThan(4 * sizes[0]!);
    expect(pins(drawn(text, build(50))).every(([, , far]) => far === 0)).toBe(true);
  });
  it('goes over the date line where that is the shorter way', () => {
    const [way] = ways(drawn('x\nTokyo > San Francisco'));
    expect(way![0]![0]).toBeLessThan(way!.at(-1)![0]);
    const [other] = ways(drawn('x\nLondon > New York'));
    expect(other![0]![0]).toBeGreaterThan(other!.at(-1)![0]);
  });
  it('has a way begin and end at its pins, and come from one to the other', () => {
    const text = 'x\nLondon > Rome > Cairo: By train';
    const all = drawn(text);
    const [one, two] = ways(all);
    const at = pins(all).map(([x, y]) => [x, y]);
    expect(at).toHaveLength(3);
    for (const [have, want] of [[one![0], at[0]], [one!.at(-1), at[1]], [two![0], at[1]], [two!.at(-1), at[2]]] as const) for (const k of [0, 1]) expect(have![k]).toBeCloseTo(want![k]!); // prettier-ignore
    expect(ways(drawn(text, build(70)))).toHaveLength(1);
    expect(words(all).map((one) => one.words)).toContain('By train');
  });
  it('has all its pins in sight, and no name over another, for places near and far in every shape', () => {
    const texts = ['x\nLondon\nParis\nBrussels\nAmsterdam', 'x\nSydney\nNew York\nCape Town\nTokyo\nReykjavik', 'x\nLondon', '-80, 100: Cold\nOslo', '85, 0: Top\n-85, 0: End', 'Tokyo > San Francisco > London > Dubai > Tokyo: 40 days']; // prettier-ignore
    for (const shape of Object.keys(FRAMES) as (keyof typeof FRAMES)[])
      for (const text of texts) {
        const all = drawn(text, undefined, shape);
        const [x, y, w, h] = outlines(all)[0]!.inside;
        for (const [px, py] of pins(all)) expect(px > x && px < x + w && py > y && py < y + h, `${shape} ${text}`).toBe(true); // prettier-ignore
        const chips = all.flatMap((one) => ('box' in one && one.colour === 'paper' ? [one.box] : []));
        const lies = ([ax, ay, aw, ah]: Box, [bx, by, bw, bh]: Box) => ax < bx + bw && bx < ax + aw && ay < by + bh && by < ay + ah; // prettier-ignore
        expect(chips.some((one, i) => chips.slice(0, i).some((other) => lies(one, other))), `${shape} ${text}`).toBe(false); // prettier-ignore
      }
  });
  it('is quick enough to be worked out for every frame, with as many places as there can be', () => {
    drawn('x\nRome');
    const text = `x\n${[...atlas().towns.keys()].filter((one) => one.length < 7).slice(0, 80).join('\n')}`.slice(0, 500); // prettier-ignore
    const from = performance.now();
    for (let i = 0; i < 10; i++) drawn(text, build(100 + i));
    // A frame is 33 ms, and this is not the fastest machine.
    expect((performance.now() - from) / 10).toBeLessThan(25);
  });
});
