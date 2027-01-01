/** Projects read as if anyone had written them. */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { add, addLayer, change, setEffects, setSpeed, setTransition } from '../src/core/edits';
import { USUAL_PACK } from '../src/core/pack';
import type { Project } from '../src/core/project';
import { readProject, writeProject } from '../src/core/reading';
import { placed } from '../src/core/shapes';
import { between, oneOf, randomFrom, type Random } from './random';
import { broken } from './rules';
import { files, line, PICTURES, SOUNDS } from './scene';

/** One with something of every kind in it. */
function full(): Project {
  const { project, long, short, image, song } = files();
  let all = [long, short, image].reduce((so, media) => add(so, PICTURES, { media }), project);
  all = add(addLayer(all, 'picture'), `n${all.made + 1}`, { text: 'Two days', style: 'plain' }, 30);
  all = add(all, SOUNDS, { media: song });
  const [first, second] = all.layers.find(({ id }) => id === PICTURES)!.items;
  all = change(all, first!.id, { opacity: [{ at: 0, value: 0, ease: 'soft' }, { at: 15, value: 1, ease: 'hold' }] }); // prettier-ignore
  all = setEffects(all, first!.id, [{ id: 'Blur', settings: { radius: 0.2 }, strength: 0.5 }]);
  all = setTransition(all, second!.id, { id: 'WhipPan', settings: { blur: 0.3 } });
  // As it was written before a video filled the frame by itself.
  for (const { id } of [first!, second!]) all = change(all, id, { fit: 'whole' });
  return setSpeed(all, `n${all.made}`, 150);
}
const read = (value: unknown) => {
  const got = readProject(value);
  if ('refused' in got) throw new Error(got.refused);
  return got;
};
type Open = Record<string, unknown>;
const loose = (project: Project) => JSON.parse(writeProject(project)) as { media: Open[]; layers: { items: Open[] }[] } & Open; // prettier-ignore

it('is the same once it is written and read', () => {
  expect(read(loose(full()))).toEqual({ project: full(), problems: [] });
});

it('says of an item whether it fills the frame, and only where it does', () => {
  const given = loose(full());
  const items = given.layers[1]!.items;
  const fits = ['fill', 'stretch', 'cover'];
  fits.forEach((fit, i) => (items[i]!.fit = fit));
  given.frame = 'portrait';
  const { project, problems } = read(given);
  expect(problems).toEqual([]);
  expect(project.frame).toBe('portrait');
  expect(project.layers[1]!.items.map((one) => one.fit)).toEqual(['fill', undefined, 'cover']);
  expect(writeProject(project).match(/"fit"/g)).toHaveLength(2);
});

it('has the names that layers were given, and none that is no name', () => {
  const given = loose(full());
  const named = (name: unknown) => {
    Object.assign(given.layers[0]!, { name });
    const { project, problems } = read(given);
    expect([problems, broken(project)]).toEqual([[], []]);
    return project.layers[0]!.name;
  };
  expect(['Theme', ' a  b ', 'x'.repeat(99), ' ', 7, undefined].map(named)).toEqual(['Theme', 'a b', 'x'.repeat(30), undefined, undefined, undefined]); // prettier-ignore
});

it('says where an item lies in a shape by itself, for the shapes there are and what can be read of them', () => {
  const given = loose(full());
  const items = given.layers[1]!.items;
  const place = { x: 0.2, y: 0.5, size: 2, turn: 0 };
  items[0]!.shapes = { tall: { place, fit: 'fill', opacity: 0 }, square: { place: { x: 0.2 }, fit: 'whole' }, round: { place }, portrait: { place: { x: 'left' } }, __proto__: { place } }; // prettier-ignore
  items[1]!.shapes = { tall: 1, wide: null };
  items[2]!.shapes = [{ place }];
  given.layers[0]!.items[0]!.shapes = { tall: { place } };
  const { project, problems } = read(given);
  expect(problems).toEqual([]);
  expect(broken(project)).toEqual([]);
  expect(project.layers[1]!.items.map((one) => one.shapes)).toEqual([
    { square: { place: { ...place, size: 1 } }, tall: { place, fit: 'fill' } },
    undefined,
    undefined,
  ]);
  expect(writeProject(project).match(/"shapes"/g)).toHaveLength(1);
  expect(read(loose(project)).project).toEqual(project);
});

it('is still read from every shape it was ever written in', () => {
  const shapes = readdirSync('test/shapes');
  expect(shapes.length).toBeGreaterThan(0);
  for (const name of shapes) {
    const { project, problems } = read(JSON.parse(readFileSync(`test/shapes/${name}`, 'utf8')));
    expect([name, problems, line(project)]).toEqual([name, [], '0-300 270-330 300-420']);
    expect(broken(project)).toEqual([]);
  }
  expect(read(JSON.parse(readFileSync('test/shapes/1.json', 'utf8'))).project).toEqual(full());
  // Since an item can lie by itself in one shape.
  const { project } = read(JSON.parse(readFileSync('test/shapes/1-alone.json', 'utf8')));
  expect(project).toEqual(placed(full(), full().layers[1]!.items[0]!.id, { x: 0.2, size: 2, fit: 'fill' }, true));
});

it.each([
  ['newer', { version: 2, layers: [] }],
  ['not a project', { version: 0 }],
  ['not a project', { version: '1' }],
  ['not a project', []],
  ['not a project', null],
  ['not a project', 'version'],
])('is refused by name: %s', (refused, value) => expect(readProject(value)).toEqual({ refused }));

describe('what cannot be made sense of', () => {
  it('is left out and named, and the rest still opens', () => {
    const given = loose(full());
    given.layers[1]!.items[1]!.lasts = -4;
    given.media[3] = { id: 'n6', kind: 'film', name: 'odd' };
    given.frame = 'round';
    const { project, problems } = read(given);
    expect(problems).toEqual([
      'File 4 could not be read.',
      // The song is gone, and what was heard of it goes with it.
      'Item 1 of layer 1 could not be read.',
      'Item 2 of layer 2 could not be read.',
      'The shape of the frame is not known, so it is wide.',
    ]);
    expect(line(project)).toBe('0-300 300-420');
    expect(project.layers[1]!.items[1]).not.toHaveProperty('transition');
    expect(broken(project)).toEqual([]);
  });

  it('is an item where three would be at once, or that is there twice', () => {
    const given = loose(full());
    const items = given.layers[1]!.items;
    items.push({ ...items[2]!, id: 'n90', at: 310 }, { ...items[2]!, at: 700 });
    expect(read(given).problems).toEqual(['Item 4 of layer 2 could not be read.', 'Item 5 of layer 2 could not be read.']); // prettier-ignore
  });

  it('is an item one frame past what a layer can hold, and not one just within', () => {
    const opens = (...spans: [number, number][]) => {
      const given = loose(full());
      const [, , image] = given.layers[1]!.items;
      given.layers[1]!.items = spans.map(([at, end], i) => ({ ...image, id: `n${50 + i}`, at, lasts: end - at }));
      return read(given).problems.length === 0;
    };
    expect([opens([0, 100], [50, 200], [100, 300]), opens([0, 100], [50, 200], [99, 300])]).toEqual([true, false]);
    expect([opens([0, 300], [150, 400]), opens([0, 300], [149, 400])]).toEqual([true, false]);
    expect([opens([0, 100], [0, 100]), opens([10, 100], [9, 200]), opens([0, 100], [50, 99])]).toEqual([
      true,
      false,
      false,
    ]);
    expect([opens([8000, 9000]), opens([8000, 9001])]).toEqual([true, false]);
  });

  it('is not in what comes of it, however it is named', () => {
    const text = writeProject(full()).replace('"radius":0.2', '"radius":0.2,"__proto__":{"a":1},"a b":3,"constructor":4,"c":"x"'); // prettier-ignore
    const { project } = read({ ...(JSON.parse(text) as Open), extra: 1 });
    const { settings } = project.layers[1]!.items[0]!.effects[0]!;
    expect(Object.entries(settings)).toEqual([['radius', 0.2], ['constructor', 4]]); // prettier-ignore
    expect(Object.getPrototypeOf(settings)).toBe(Object.prototype);
    expect(project).not.toHaveProperty('extra');
  });

  describe('in the settings of an effect that go from point to point', () => {
    const points = (count: number) => Array.from({ length: count }, (_, i) => ({ at: i - 3, value: i / 7, ease: 'soft' as const })); // prettier-ignore
    const withSettings = (settings: unknown) => {
      const given = loose(full());
      given.layers[1]!.items[0]!.effects = [{ id: 'Blur', settings, strength: points(2) }, { id: 'Grain', settings: { size: 2 }, strength: 0.5 }]; // prettier-ignore
      return given;
    };
    const effectsOf = (project: Project) => project.layers[1]!.items[0]!.effects;

    it('is nothing where they are any good, which are read and written as they were', () => {
      const settings = { radius: points(3), soft: points(100), angle: [{ at: -900, value: -1e9, ease: 'hold' }], plain: 0.2 }; // prettier-ignore
      const given = withSettings(settings);
      const { project, problems } = read(given);
      expect(problems).toEqual([]);
      expect(effectsOf(project)).toEqual([{ id: 'Blur', settings, strength: points(2) }, { id: 'Grain', settings: { size: 2 }, strength: 0.5 }]); // prettier-ignore
      expect(loose(project).layers).toEqual(given.layers);
      expect(broken(project)).toEqual([]);
    });

    it('is left out alone, with the rest of the effect as it was', () => {
      const [one, two] = points(2) as [object, object];
      const bad = {
        ...{ none: [], back: [two, one], twice: [one, one], many: points(101), word: [{ at: 0, value: 'x' }] },
        ...{
          nothing: [{ at: 0 }],
          half: [{ at: 0.5, value: 1 }],
          nested: [[one]],
          deep: [{ at: [0], value: { a: 1 } }],
        },
        ...{ empty: [null], endless: [one, { at: 9, value: null }], object: { at: 0, value: 1 }, text: 'x', yes: true, 'a b': [one] }, // prettier-ignore
      };
      const text = JSON.stringify(withSettings({ radius: points(3), ...bad, last: 4 })).replace('"none":', '"__proto__":[{"at":0,"value":1}],"none":'); // prettier-ignore
      const { project, problems } = read(JSON.parse(text));
      expect(problems).toEqual([]);
      const [blur, grain] = effectsOf(project);
      expect(blur).toEqual({ id: 'Blur', settings: { radius: points(3), last: 4 }, strength: points(2) });
      expect(Object.keys(blur!.settings)).toEqual(['radius', 'last']);
      expect(Object.getPrototypeOf(blur!.settings)).toBe(Object.prototype);
      expect(grain).toEqual({ id: 'Grain', settings: { size: 2 }, strength: 0.5 });
      expect(read(loose(project))).toEqual({ project, problems: [] });
    });

    it('is only what is known of a point, which goes evenly where nothing else is known', () => {
      const { project } = read(withSettings({ radius: [{ at: 1, value: 2, ease: 'bounce', more: 1 }, { at: 4, value: 0 }] })); // prettier-ignore
      expect(effectsOf(project)[0]!.settings).toEqual({ radius: [{ at: 1, value: 2, ease: 'straight' }, { at: 4, value: 0, ease: 'straight' }] }); // prettier-ignore
    });

    it('is not those of a transition, which are numbers alone', () => {
      const given = loose(full());
      given.layers[1]!.items[1]!.transition = { id: 'WhipPan', settings: { blur: points(2), other: 0.3 } };
      const { project } = read(given);
      expect(project.layers[1]!.items[1]!.transition).toEqual({ id: 'WhipPan', settings: { other: 0.3 } });
    });
  });

  it('never has an id given out again that is there', () => {
    const { project } = read({ ...loose(full()), made: 3 });
    expect(project.made).toBe(full().made);
  });
});

/** Something else in one place of it. */
function spoilt(value: unknown, random: Random): unknown {
  if (typeof value === 'object' && value !== null && random() < 0.9) {
    const keys = Object.keys(value);
    if (keys.length) {
      const key = oneOf(random, keys);
      const made = (Array.isArray(value) ? [...(value as unknown[])] : { ...value }) as Record<string, unknown>;
      made[key] = spoilt(made[key], random);
      return made;
    }
  }
  return oneOf(random, [null, undefined, -1, 0, 0.5, 1e9, NaN, Infinity, '', 'n5', [], {}, true, [{}], between(random, 0, 9000)]); // prettier-ignore
}
it('gives a project that keeps every rule, or none, whatever is done to it', () => {
  let [opened, named] = [0, 0];
  // With points in all that can have them.
  const { id } = full().layers[1]!.items[0]!;
  const radius = [
    { at: 0, value: 0.2, ease: 'soft' as const },
    { at: 40, value: 3, ease: 'hold' as const },
  ];
  const moving = setEffects(full(), id, [{ id: 'Blur', settings: { radius }, strength: radius.slice(0, 1) }]);
  for (let seed = 1; seed <= 6000; seed++) {
    const random = randomFrom(seed);
    let value: unknown = loose(moving);
    for (let i = between(random, 1, 4); i; i--) value = spoilt(value, random);
    const got = readProject(value);
    if ('refused' in got) continue;
    opened++;
    if (got.problems.length) named++;
    // A file that is said to be shorter than what is shown of it holds its last frame, and is no fault.
    const wrong = broken(got.project).filter((one) => !one.endsWith('past its file'));
    expect(wrong, `seed ${seed}`).toEqual([]);
    expect(read(JSON.parse(writeProject(got.project)))).toEqual({ project: got.project, problems: [] });
  }
  expect(opened).toBeGreaterThan(2000);
  expect(named).toBeGreaterThan(1000);
});

describe('a card and how it looks', () => {
  const words = { topic: 'Work', odd: 4, 'no name': 'x', empty: '', long: 'x'.repeat(900) };
  const given = () => {
    const all = loose(full());
    all.media.push({ id: 'n50', kind: 'font', name: 'one.ttf', heard: true });
    const title = all.layers.flatMap(({ items }) => items).find(({ what }) => (what as Open).kind === 'title')!;
    const image = all.media.find(({ kind }) => kind === 'image')!.id;
    return { all, image, what: title.what as Open };
  };
  const titleIn = (project: Project) => project.layers.flatMap(({ items }) => items).find(({ what }) => what.kind === 'title')!.what; // prettier-ignore

  it('is read with what is known of it', () => {
    const { all, image, what } = given();
    Object.assign(what, { words, picture: image });
    all.pack = { colours: { ink: '#123456', paper: 'red', odd: '#000000' }, fonts: { heading: 'n50', body: image, label: 4 }, always: { name: 'Ada' } }; // prettier-ignore
    const { project, problems } = read(all);
    expect(problems).toEqual([]);
    expect(titleIn(project)).toMatchObject({ words: { topic: 'Work', long: 'x'.repeat(500) }, picture: image });
    expect(Object.keys((titleIn(project) as { words: object }).words)).toEqual(['topic', 'long']);
    expect(project.pack).toEqual({ colours: { ...USUAL_PACK.colours, ink: '#123456' }, fonts: { heading: 'n50' }, always: { name: 'Ada' } }); // prettier-ignore
    expect(project.media.at(-1)).toMatchObject({ kind: 'font', lasts: 0, heard: false });
    expect(read(loose(project)).project).toEqual(project);
  });
  it('is as it was before there was any of it, where nothing is said', () => {
    const { all, what } = given();
    Object.assign(what, { words: [], picture: 'n50' });
    all.pack = 'none';
    const { project } = read(all);
    expect(titleIn(project)).toEqual({ kind: 'title', text: 'Two days', style: 'plain' });
    expect(project).not.toHaveProperty('pack');
  });
});
