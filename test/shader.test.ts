/** Every transition there is, as it is written, and what is made of its settings whatever a project says. */
import { expect, it } from 'vitest';
import { GROUPS, shaderFrom, valuesOf } from '../src/draw/shader';
import { EFFECTS, unknownEffects } from '../src/draw/effects';
import { TRANSITIONS, transitionBy, unknownTransitions } from '../src/draw/transitions';
import type { Project } from '../src/core/project';

const file = (line: string, uniform: string) =>
  `// Name: One\n// Author: Somebody\n// ${line}\nuniform ${uniform}\nvec4 transition(vec2 uv) { return getToColor(uv); }`;
const setting = (line: string, uniform: string) => shaderFrom('One', file(line, uniform)).settings[0]!;

it('has all that were chosen, each with a name of its own, an author and settings that are within their own limits', () => {
  expect([TRANSITIONS.size, EFFECTS.size]).toEqual([68, 43]);
  for (const all of [TRANSITIONS, EFFECTS]) expect(new Set([...all.values()].map(({ name }) => name)).size).toBe(all.size); // prettier-ignore
  for (const [id, { kind, name, by, group, source, settings }] of [...TRANSITIONS, ...EFFECTS]) {
    expect(GROUPS[kind], id).toContain(group);
    expect(name && by, id).toBeTruthy();
    // An address in what is served would be sent to everyone.
    expect(source, id).not.toContain('@gmail');
    for (const { usual, least, most, keys, words } of settings) {
      expect(usual.every((value) => value >= least && value <= most), `${id}: ${words}`).toBe(true); // prettier-ignore
      expect(keys, id).toHaveLength(usual.length);
    }
    const keys = settings.flatMap(({ keys }) => keys);
    expect(new Set(keys).size, id).toBe(keys.length);
  }
});

it('keeps a number within its limits, and takes the usual one for what is no number', () => {
  const one = setting('@range(0, 2) How much', 'float much; // = 0.5');
  const given: Record<string, number>[] = [
    {},
    { much: 1 },
    { much: 9 },
    { much: -9 },
    { much: NaN },
    { much: Infinity },
  ];
  expect(given.map((chosen) => valuesOf(one, chosen)[0])).toEqual([0.5, 1, 2, 0, 0.5, 0.5]);
  const whole = setting('@range(1, 9) How many', 'int many; // = 3');
  expect([whole.kind, valuesOf(whole, { many: 4.6 })]).toEqual(['whole', [5]]);
  const on = setting('@switch Whether', 'bool on; // = true');
  const switched: Record<string, number>[] = [{}, { on: 0 }, { on: 7 }];
  expect(switched.map((chosen) => valuesOf(on, chosen))).toEqual([[1], [0], [1]]);
});

it('takes a direction to the nearest there is, and never none at all', () => {
  const four = setting('@direction(4) Which way', 'vec2 way; // = vec2(1.0, 0.0)');
  expect(four.keys).toEqual(['way_x', 'way_y']);
  expect(valuesOf(four, { way_x: 0.2, way_y: 0.9 })).toEqual([0, 1]);
  expect(valuesOf(four, { way_x: -1, way_y: 0.3 })).toEqual([-1, 0]);
  expect(valuesOf(four, { way_x: 0, way_y: 0 })).toEqual([1, 0]);
  const any = setting('@direction Which way', 'vec2 way; // = vec2(1.0, 0.0)');
  expect(valuesOf(any, { way_x: 0.6, way_y: 0.3 })).toEqual([0.6, 0.3]);
  expect(valuesOf(any, { way_x: 0, way_y: 0 })).toEqual([1, 0]);
  // A place on a wheel can be its middle, and a curve is held to what it says.
  const wheel = setting('@wheel Which colour', 'vec2 hue; // = vec2(0.5, 0.0)');
  expect([wheel.keys, valuesOf(wheel, { hue_x: 0 }), valuesOf(wheel, { hue_x: -7 })]).toEqual([['hue_x', 'hue_y'], [0, 0], [-1, 0]]); // prettier-ignore
  const curve = setting('@curve(-0.3, 0.3) How', 'vec4 line; // = vec4(0.0, 0.1, 0.0, 0.0)');
  expect(curve.keys).toEqual(['line_black', 'line_dark', 'line_light', 'line_white']);
  expect(valuesOf(curve, { line_black: 1, line_white: -1 })).toEqual([0.3, 0.1, 0, -0.3]);
});

it('refuses a file that does not say all there is to know', () => {
  const plain = 'float much; // = 0.5';
  expect(() => shaderFrom('One', file('@range(0, 1) How much', plain).replace('// Name: One\n', ''))).toThrow('name');
  expect(() => setting('How much', plain)).toThrow('uniform');
  expect(() => setting('@guess How much', plain)).toThrow('guess');
  expect(() => setting('@range(0, 1) How much', 'vec2 much; // = 0.5')).toThrow('much');
  expect(() => setting('@range(0, 1) How much', 'float much;')).toThrow('uniform');
});

it('has a fade for one that is not known, and says which those are', () => {
  expect(transitionBy('FromTheFuture').id).toBe('Fade');
  expect(transitionBy('constructor').id).toBe('Fade');
  const items = ['Fade', 'FromTheFuture', 'Fade'].map((id) => ({ effects: [], transition: { id, settings: {} } }));
  const project = {
    layers: [{ items: [{ effects: [{ id: 'Blur' }, { id: 'Aura' }] }, ...items] }],
  } as unknown as Project;
  expect(unknownTransitions(project)).toEqual(['FromTheFuture']);
  expect(unknownEffects(project)).toEqual(['Aura']);
});
