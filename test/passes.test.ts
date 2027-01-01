/** What there is to draw for a frame, without anything that draws. */
import { expect, it } from 'vitest';
import type { Seen, Shown } from '../src/core/at';
import { passesFor, SHOT } from '../src/draw/passes';

const FRAME = { width: 1920, height: 1080 };
const shown = (item: string, more: Partial<Shown> = {}): Shown => ({
  ...{ item, what: { kind: 'video', media: 'm', from: 0, speed: 100 }, seconds: 0, clock: 0 },
  ...{ place: { x: 0.5, y: 0.5, size: 1, turn: 0 }, opacity: 1, effects: [], ...more },
});
const sizes = new Map([
  ['a', { width: 100, height: 100 }],
  ['b', { width: 400, height: 100 }],
]);
const join = (from: string, to: string): Seen => ({ layer: 'n1', from: shown(from), to: shown(to), transition: { id: 'Fade', settings: {} }, progress: 0.25 }); // prettier-ignore

it('lays each whole in the frame, by its own proportions, and then by its place', () => {
  expect(
    passesFor(
      [
        { layer: 'n1', one: shown('a') },
        { layer: 'n1', one: shown('b') },
      ],
      sizes,
      FRAME,
    ),
  ).toMatchObject([
    { source: 'a', to: 'screen', middle: [960, 540], half: [540, 540], turn: 0, opacity: 1 },
    { source: 'b', to: 'screen', middle: [960, 540], half: [960, 240] },
  ]);
  const place = { x: 0.25, y: 1, size: 0.5, turn: 90 };
  expect(passesFor([{ layer: 'n1', one: shown('a', { place, opacity: 0.5 }) }], sizes, FRAME)).toMatchObject([
    { middle: [480, 1080], half: [270, 270], turn: Math.PI / 2, opacity: 0.5 },
  ]);
});

it('covers the frame with one that is to, over its edges and not up to them, and then goes by its place', () => {
  const portrait = { width: 1080, height: 1350 };
  const place = { x: 0.25, y: 0.5, size: 2, turn: 0 };
  const laid = (item: string, frame: typeof FRAME, more: Partial<Shown> = {}) =>
    passesFor([{ layer: 'n1', one: shown(item, { fit: 'cover', ...more }) }], sizes, frame);
  // Square in a wide frame goes by the width, and one four times as wide as it is high by the height of either.
  expect(laid('a', FRAME)).toMatchObject([{ middle: [960, 540], half: [960, 960] }]);
  expect(laid('b', FRAME)).toMatchObject([{ half: [2160, 540] }]);
  expect(laid('b', portrait)).toMatchObject([{ middle: [540, 675], half: [2700, 675] }]);
  expect(laid('a', portrait, { place })).toMatchObject([{ middle: [270, 675], half: [1350, 1350] }]);
  const joined = passesFor([{ ...join('a', 'b'), to: shown('b', { fit: 'cover' }) }], sizes, FRAME);
  expect(joined).toMatchObject([{ to: 'from', half: [540, 540] }, { to: 'to', half: [2160, 540] }, { kind: 'join' }]);
});

it('has a video fill a shape near its own, and in any other be whole with its edges going on round it', () => {
  const clips = new Map([
    ['tall', { width: 1080, height: 1920 }],
    ['laptop', { width: 1600, height: 1000 }],
    ['phone', { width: 1000, height: 2000 }],
  ]);
  const lies = (item: string, frame: typeof FRAME, more: Partial<Shown> = {}) => {
    const [pass] = passesFor([{ layer: 'n1', one: shown(item, { fit: 'fill', ...more }) }], clips, frame);
    return pass?.kind === 'place' ? [...pass.half, pass.around] : undefined;
  };
  const shapes = [FRAME, { width: 1080, height: 1080 }, { width: 1080, height: 1350 }, { width: 1080, height: 1920 }];
  // By its height in each but its own, which it fills to the last dot with nothing round it.
  expect(shapes.map((frame) => lies('tall', frame))).toEqual([
    [303.75, 540, 1],
    [303.75, 540, 1],
    [379.6875, 675, 1],
    [540, 960, undefined],
  ]);
  // Just a tenth of this is cut off, which is as much as can be, and a little more than that of a long phone.
  expect(lies('laptop', FRAME)).toEqual([960, 600, undefined]);
  expect(lies('phone', shapes[3]!)).toEqual([480, 960, 1]);
  // What is round it goes as it is made smaller, until it is one that lies over others.
  const sized = (size: number) => lies('tall', FRAME, { place: { x: 0.5, y: 0.5, size, turn: 0 } })?.[2];
  expect([2, 1, 0.9, 0.8, 0.3].map(sized)).toEqual([1, 1, expect.closeTo(0.5, 6), undefined, undefined]);
  // One that was told to covers it all the same, as does an image, of which nobody said so but on purpose.
  expect(lies('tall', FRAME, { fit: 'cover' })).toEqual([960, expect.closeTo(1706.667, 3), undefined]);
  const image = { ...shown('n9', { fit: 'fill' }), what: { kind: 'image', media: 'tall' } as const };
  expect(passesFor([{ layer: 'n1', one: image }], clips, FRAME)).toMatchObject([
    { half: [960, expect.closeTo(1706.667, 3)] },
  ]);
});

it('lays the two of a transition aside, the one before in from and the other in to, and joins them', () => {
  const passes = passesFor([{ layer: 'n1', one: shown('a') }, join('a', 'b')], sizes, FRAME);
  expect(passes.map((pass) => [pass.kind, 'to' in pass && pass.to, 'source' in pass && pass.source])).toEqual([['place', 'screen', 'a'], ['place', 'from', 'a'], ['place', 'to', 'b'], ['join', false, false]]); // prettier-ignore
  expect(passes.at(-1)).toMatchObject({ progress: 0.25, transition: { id: 'Fade' } });
});

it('makes a shot of what has effects, as large as it is laid, runs them in their order, and lays that', () => {
  const effects: Shown['effects'] = [
    { id: 'Blur', settings: { size: 0.1 }, strength: 0.5 },
    { id: 'Grain', settings: {}, strength: 0 },
    { id: 'Bend', settings: {}, strength: 1 },
  ];
  const place = { x: 0.5, y: 0.5, size: 0.5, turn: 90 };
  const passes = passesFor(
    [{ layer: 'n1', one: shown('b', { effects, place, opacity: 0.5, clock: 3 }) }],
    sizes,
    FRAME,
  );
  expect(passes).toEqual([
    { kind: 'take', source: 'b', width: 960, height: 240 },
    { kind: 'effect', look: { id: 'Blur', settings: { size: 0.1 } }, strength: 0.5, seconds: 3 },
    { kind: 'effect', look: { id: 'Bend', settings: {} }, strength: 1, seconds: 3 },
    {
      kind: 'place',
      source: SHOT,
      to: 'screen',
      middle: [960, 540],
      half: [480, 120],
      turn: Math.PI / 2,
      opacity: 0.5,
    },
  ]);
  // At no strength it is the picture itself, and one in a transition is made before it is laid aside.
  const none = [{ id: 'Blur', settings: {}, strength: 0 }];
  expect(passesFor([{ layer: 'n1', one: shown('b', { effects: none }) }], sizes, FRAME)).toMatchObject([{ kind: 'place', source: 'b' }]); // prettier-ignore
  const both = passesFor([{ ...(join('a', 'b') as object), to: shown('b', { effects }) } as Seen], sizes, FRAME);
  expect(both.map(({ kind }) => kind)).toEqual(['place', 'take', 'effect', 'effect', 'place', 'join']);
});

it('leaves out what is not at hand, but clears its side of a transition, or the last one there would show', () => {
  expect(passesFor([{ layer: 'n1', one: shown('gone') }], sizes, FRAME)).toEqual([]);
  expect(passesFor([join('gone', 'b')], sizes, FRAME)).toMatchObject([{ kind: 'clear', to: 'from' }, { kind: 'place', to: 'to' }, { kind: 'join' }]); // prettier-ignore
  expect(passesFor([join('a', 'gone')], sizes, FRAME)).toMatchObject([{ kind: 'place', to: 'from' }, { kind: 'clear', to: 'to' }, { kind: 'join' }]); // prettier-ignore
});
