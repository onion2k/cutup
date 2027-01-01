/** What is drawn at a frame that is held still. */
import { readdirSync, readFileSync } from 'node:fs';
import type { Shown } from '../src/core/at';
import { shaderFrom } from '../src/draw/shader';
import { apart, BRICKS, colourAt, expect, go, item, lay, LEAVES, mediaOf, numbers, open, PLACE, project, see, shown, svg, test, video, WHOLE, type Drawn } from './app'; // prettier-ignore

const [TRANSITIONS, EFFECTS] = ['transitions', 'effects'].map((all) => readdirSync(`src/draw/${all}`).map((name) => name.replace('.glsl', ''))) as [string[], string[]]; // prettier-ignore
/** All that can be chosen for one, by what its file says. */
const keysOf = (id: string) => shaderFrom(id, readFileSync(`src/draw/transitions/${id}.glsl`, 'utf8')).settings.flatMap(({ keys }) => keys); // prettier-ignore
const effectKeys = (id: string) => shaderFrom(id, readFileSync(`src/draw/effects/${id}.glsl`, 'utf8'), 'effect').settings.flatMap(({ keys }) => keys); // prettier-ignore
const image = (media: string) => ({ kind: 'image', media }) as const;
const join = (from: Shown, to: Shown, id: string, progress: number, settings: Record<string, number> = {}) => [
  { layer: 'a', from, to, transition: { id, settings }, progress },
];

for (const id of TRANSITIONS)
  test(`${id} is all the one at its start and all the other at its end, and the same each time`, async ({ page }) => {
    const [leaves, bricks] = (await open(page, LEAVES, BRICKS)) as [string, string];
    const [a, b] = [shown('n1', image(leaves)), shown('n2', image(bricks))];
    const [from, to, start, end, half, other, late, again] = await see(
      page,
      [{ layer: 'a', one: a }],
      [{ layer: 'a', one: b }],
      ...[0, 1, 0.5, 0.2, 0.8, 0.5].map((progress) => join(a, b, id, progress)),
    );
    expect(apart(from!, to!).mean).toBeGreaterThan(30);
    expect(apart(from!, start!).most).toBeLessThanOrEqual(1);
    expect(apart(to!, end!).most).toBeLessThanOrEqual(1);
    for (const one of [half!, other!, late!]) {
      // Some are slow to begin, or soon over.
      expect(apart(from!, one).mean).toBeGreaterThan(0.1);
      expect(apart(to!, one).mean).toBeGreaterThan(0.01);
    }
    expect(apart(half!, again!).most).toBe(0);
  });

for (const id of TRANSITIONS)
  test(`${id} keeps to that at the limits of its settings, and past them, and over what is behind`, async ({
    page,
  }) => {
    const small = svg('<circle cx="160" cy="90" r="60" fill="#fff"/>');
    const [leaves, bricks, dot] = (await open(page, LEAVES, BRICKS, small)) as [string, string, string];
    const [a, b, clear] = [shown('n1', image(leaves)), shown('n2', image(bricks)), shown('n3', image(dot))];
    const keys = keysOf(id);
    const [from, to] = await see(page, [{ layer: 'a', one: a }], [{ layer: 'a', one: b }]);
    for (const value of [-1e9, 0, 1e9]) {
      const settings = Object.fromEntries(keys.map((key) => [key, value]));
      const [start, end] = await see(page, ...[0, 1].map((progress) => join(a, b, id, progress, settings)));
      expect(apart(from!, start!).most, `start at ${value}`).toBeLessThanOrEqual(1);
      expect(apart(to!, end!).most, `end at ${value}`).toBeLessThanOrEqual(1);
    }
    // One that is clear all round, coming from itself to itself over another layer: what is behind it stays as it was.
    const behind = { layer: 'b', one: a };
    const [with_, start, half] = await see(
      page,
      [behind, { layer: 'a', one: clear }],
      [behind, ...join(clear, { ...clear, item: 'n4' }, id, 0)],
      [behind, ...join(clear, { ...clear, item: 'n4' }, id, 0.5)],
    );
    expect(apart(with_!, start!).most).toBeLessThanOrEqual(1);
    if (id === 'Fade') expect(apart(with_!, half!).most).toBeLessThanOrEqual(1);
    // It darkens nothing where it is clear.
    if (!['FilmBurn', 'LightWipe', 'FadeColor', 'ColourPanels', 'Cards'].includes(id)) expect(colourAt(half!, 0.02, 0.97)).toEqual(colourAt(from!, 0.02, 0.97)); // prettier-ignore
  });

/** What is fine enough for there to be something to sharpen. */
const STRIPES = svg(Array.from({ length: 40 }, (_, i) => `<rect x="${i * 8}" width="4" height="180" fill="#777"/><rect x="${i * 8 + 4}" width="4" height="180" fill="#999"/>`).join('')); // prettier-ignore
for (const id of EFFECTS)
  test(`${id} comes on from nothing without a jump, and is the same each time and at any size`, async ({ page }) => {
    const [leaves, bricks] = (await open(page, id === 'Sharpen' ? STRIPES : LEAVES, BRICKS)) as [string, string];
    const on = (strength: number, more: Partial<Shown> = {}, media = leaves, settings = {}) => [
      { layer: 'a', one: shown('n1', image(media), { clock: 0.5, effects: [{ id, settings, strength }], ...more }) },
    ];
    const [plain, none, little, half, near, all, again, later] = await see(
      page,
      [{ layer: 'a', one: shown('n1', image(leaves)) }],
      ...[0, 0.004, 0.5, 0.504, 1, 1].map((strength) => on(strength)),
      on(1, { clock: 2.3 }),
    );
    expect(apart(plain!, none!).most).toBe(0);
    expect(apart(plain!, little!).mean).toBeLessThan(0.6);
    expect(apart(half!, near!).mean).toBeLessThan(0.6);
    expect(apart(plain!, all!).mean).toBeGreaterThan(1);
    expect(apart(plain!, half!).mean).toBeLessThan(apart(plain!, all!).mean);
    expect(apart(all!, again!).most).toBe(0);
    const moves = [
      'Aurora',
      'Bend',
      'Circuit',
      'Crystal',
      'Fireflies',
      'Flames',
      'Foil',
      'FractalGlass',
      'GlassBlocks',
      'Glitch',
      'Grain',
      'Handheld',
      'Hologram',
      'InsectEye',
      'Kaleidoscope',
      'Lasers',
      'Letters',
      'LightLeak',
      'LightRays',
      'LiquidChrome',
      'LiquidGlass',
      'Melt',
      'Mosaic',
      'NeonEdges',
      'OldScreen',
      'PaperCut',
      'PencilSketch',
      'PinArt',
      'RainOnGlass',
      'Relief',
      'RibbedGlass',
      'RidgeLines',
      'Ripples',
      'Snow',
      'SoapFilm',
      'StainedGlass',
    ].includes(id);
    expect(apart(all!, later!).mean > 0.5, 'it moves').toBe(moves);

    // Wherever it is laid, the right way up and as large as it was.
    const place = { place: { x: 0.4, y: 0.55, size: 0.6, turn: 30 }, opacity: 0.8 };
    const [laid, laidOn] = await see(page, [{ layer: 'a', one: shown('n1', image(bricks), place) }], on(0.004, place, bricks)); // prettier-ignore
    expect(apart(laid!, laidOn!).mean).toBeLessThan(0.8);

    // Drawn twice as large it is the same, but for what is finer than a dot.
    const size = all!.width;
    await page.evaluate((width) => window.cutup.stage.resize(width), size * 2);
    const [large] = await see(page, on(1));
    expect(large!.width).toBe(size * 2);
    let off = 0;
    const tiles = 40;
    for (let i = 0; i < tiles * tiles; i++) {
      const mean = ({ width, height, data }: typeof all & object) => {
        const [w, h] = [Math.floor(width / tiles), Math.floor(height / tiles)];
        const [x0, y0] = [Math.floor(((i % tiles) / tiles) * width), Math.floor((Math.floor(i / tiles) / tiles) * height)]; // prettier-ignore
        let sum = 0;
        for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) sum += data[(y * width + x) * 4 + 1]!;
        return sum / (w * h);
      };
      off += Math.abs(mean(all!) - mean(large!)) / tiles ** 2;
    }
    expect(off).toBeLessThan(4);
  });

for (const id of EFFECTS)
  test(`${id} leaves what is whole whole and what is clear clear, whatever is chosen for it`, async ({ page }) => {
    const [white, leaves, dot] = (await open(page, svg('<rect width="320" height="180" fill="#fff"/>'), LEAVES, svg('<circle cx="160" cy="90" r="30" fill="#fff"/>'))) as [string, string, string]; // prettier-ignore
    const behind = { layer: 'a', one: shown('n1', image(white)) };
    for (const value of [undefined, -1e9, 0, 1e9]) {
      const settings = value === undefined ? {} : Object.fromEntries(effectKeys(id).map((key) => [key, value]));
      const on = (media: string, strength = 1) => ({
        layer: 'b',
        one: shown('n2', image(media), { clock: 0.5, effects: [{ id, settings, strength }] }),
      });
      const [plain, alone, over, little, clear] = await see(
        page,
        [{ layer: 'b', one: shown('n2', image(leaves)) }],
        [on(leaves)],
        [behind, on(leaves)],
        [on(leaves, 0.002)],
        [behind, on(dot)],
      );
      // White behind it does not show, not even along its edges, but for those that are there to cut some of it away.
      if (!['Corners', 'GreenScreen', 'Reveal'].includes(id)) expect(apart(alone!, over!).most, `over white at ${value}`).toBeLessThanOrEqual(2); // prettier-ignore
      expect(apart(plain!, little!).mean, `a little at ${value}`).toBeLessThan(1);
      expect(colourAt(clear!, 0.02, 0.97), `clear at ${value}`).toEqual([255, 255, 255]);
    }
  });

test('a face goes in a circle, a green screen goes, and what is hidden or shown is the part that was said', async ({
  page,
}) => {
  const [white, busy, screen] = (await open(
    page,
    svg('<rect width="320" height="180" fill="#fff"/>'),
    STRIPES,
    svg('<rect width="320" height="180" fill="#1a9a3c"/><rect width="320" height="60" fill="#0f6a28"/><rect x="120" y="50" width="80" height="80" fill="#c98f70"/><rect x="220" y="50" width="60" height="80" fill="#888"/>'),
  )) as [string, string, string]; // prettier-ignore
  const on = (media: string, id: string, settings: Record<string, number>) => [
    { layer: 'a', one: shown('n1', image(media), { effects: [{ id, settings, strength: 1 }] }) },
  ];
  const [circle, keyed, plain, hidden, lit] = await see(
    page,
    on(white, 'Corners', { square: 1, rounding: 1, center_x: 1, line: 0.05, color_g: 0, color_b: 0 }),
    on(screen, 'GreenScreen', { spill: 0 }),
    [{ layer: 'a', one: shown('n1', image(busy)) }],
    on(busy, 'Pixelate', { spot_x: 0.75, spot_y: 0.75, width: 0.5, height: 0.5, size: 0.2 }),
    on(white, 'Highlight', { spot_x: 0.25, spot_y: 0.75, width: 0.3, height: 0.3, dark: 1 }),
  );
  const [black, full, red] = [[0, 0, 0], [255, 255, 255], [255, 0, 0]]; // prettier-ignore
  // A circle as high as the frame, all the way to the right, with a red line round it and nothing beyond.
  const middle = 1 - 9 / 32;
  expect([[middle, 0.5], [middle, 0.03], [0.98, 0.5], [0.98, 0.05], [0.3, 0.5]].map(([x, y]) => colourAt(circle!, x!, y!))).toEqual([full, red, red, black, black]); // prettier-ignore
  // The screen goes in the light and in the shade, and skin and grey stay as they were.
  expect([[0.1, 0.9], [0.1, 0.1], [0.5, 0.5], [0.8, 0.5]].map(([x, y]) => colourAt(keyed!, x!, y!))).toEqual([black, black, [201, 143, 112], [136, 136, 136]]); // prettier-ignore
  // Up is up: only the top right is in blocks, where no stripe is left.
  const spread = (seen: typeof plain & object, x0: number, y: number) => {
    const all = Array.from({ length: 60 }, (_, i) => colourAt(seen, x0 + i / 400, y)[0]!);
    return Math.max(...all) - Math.min(...all);
  };
  expect(spread(plain!, 0.7, 0.25)).toBeGreaterThan(25);
  expect(spread(hidden!, 0.7, 0.25)).toBeLessThan(6);
  for (const [x, y] of [
    [0.1, 0.25],
    [0.7, 0.75],
  ] as const)
    expect(spread(hidden!, x, y)).toBe(spread(plain!, x, y));
  expect([[0.25, 0.25], [0.25, 0.75], [0.75, 0.25]].map(([x, y]) => colourAt(lit!, x!, y!))).toEqual([full, black, black]); // prettier-ignore
});

test('a blur spreads as far down as across, and as far at any size', async ({ page }) => {
  const [dot] = (await open(page, svg('<rect width="320" height="180"/><circle cx="160" cy="90" r="10" fill="#fff"/>'))) as [string]; // prettier-ignore
  const blurred = [
    { layer: 'a', one: shown('n1', image(dot), { effects: [{ id: 'Blur', settings: { size: 0.1 }, strength: 1 }] }) },
  ];
  const spreads: number[] = [];
  const { width } = await page.evaluate(() => window.cutup.pixels());
  for (const wide of [width, width * 2]) {
    await page.evaluate((to) => window.cutup.stage.resize(to), wide);
    const [seen] = await see(page, blurred);
    const { height, data } = seen!;
    const [x0, y0] = [Math.floor(seen!.width / 2), Math.floor(height / 2)];
    const at = (x: number, y: number) => data[(y * seen!.width + x) * 4]!;
    // How far from the middle it is half as light, as a part of the height.
    const half = (value: (off: number) => number) => {
      let off = 0;
      while (off < y0 && value(off) > value(0) / 2) off++;
      return off / height;
    };
    spreads.push(
      half((off) => at(x0 + off, y0)),
      half((off) => at(x0, y0 + off)),
    );
  }
  const [across] = spreads;
  expect(across).toBeGreaterThan(0.08);
  for (const spread of spreads) expect(Math.abs(spread - across!), spreads.join()).toBeLessThan(0.02);
});

test('effects are put on in their order, go into a transition, and one that is not known does nothing', async ({
  page,
}) => {
  const [leaves, bricks] = (await open(page, LEAVES, BRICKS)) as [string, string];
  const [two, blur, odd] = [
    { id: 'Duotone', settings: {}, strength: 1 },
    { id: 'Colour', settings: { saturation: -1 }, strength: 1 },
    { id: 'Aura', settings: {}, strength: 1 },
  ];
  const on = (media: string, ...effects: Shown['effects']) => shown('n1', image(media), { effects });
  const [plain, unknown, first, second, both, start, end, other] = await see(
    page,
    [{ layer: 'a', one: on(leaves) }],
    [{ layer: 'a', one: on(leaves, odd) }],
    [{ layer: 'a', one: on(leaves, two, blur) }],
    [{ layer: 'a', one: on(leaves, blur, two) }],
    [{ layer: 'a', one: on(leaves, blur, odd, two) }],
    join(on(leaves, two), { ...on(bricks, blur), item: 'n2' }, 'WhipPan', 0),
    join(on(leaves, two), { ...on(bricks, blur), item: 'n2' }, 'WhipPan', 1),
    [{ layer: 'a', one: on(bricks, blur) }],
  );
  expect(apart(plain!, unknown!).most).toBeLessThanOrEqual(1);
  // With the colours taken out last there are none.
  const grey = ([r, g, b]: number[]) => Math.max(r!, g!, b!) - Math.min(r!, g!, b!);
  expect(grey(colourAt(first!, 0.2, 0.3))).toBeLessThanOrEqual(1);
  expect(grey(colourAt(second!, 0.2, 0.3))).toBeGreaterThan(40);
  expect(apart(second!, both!).most).toBe(0);
  const [alone] = await see(page, [{ layer: 'a', one: on(leaves, two) }]);
  expect(apart(start!, alone!).most).toBeLessThanOrEqual(1);
  expect(apart(end!, other!).most).toBeLessThanOrEqual(1);
});

test('every place, size, turn and opacity is where it is said to be, from the back to the front', async ({ page }) => {
  const plain = (colour: string) => svg(`<rect width="320" height="180" fill="${colour}"/>`);
  const [red, blue] = (await open(page, plain('#f00'), plain('#00f'))) as [string, string];
  const at = (media: string, place: Partial<typeof PLACE>, opacity = 1) => ({
    layer: 'a',
    one: shown(media, image(media), { place: { ...PLACE, ...place }, opacity }),
  });
  const [corner, turned, over, whole] = await see(
    page,
    [at(red, { x: 0.25, y: 0.25, size: 0.5 })],
    [at(red, { size: 0.5, turn: 90 })],
    [at(red, {}), at(blue, { x: 0.75, size: 0.5 }, 0.5)],
    [at(red, {})],
  );
  const [none, full] = [[0, 0, 0], [255, 0, 0]]; // prettier-ignore
  expect([[0.1, 0.1], [0.45, 0.45], [0.55, 0.45], [0.45, 0.55]].map(([x, y]) => colourAt(corner!, x!, y!))).toEqual([full, full, none, none]); // prettier-ignore
  // It stands on end: as high as it was wide, 16 to 9 of the frame.
  expect([[0.5, 0.08], [0.5, 0.92], [0.4, 0.5], [0.3, 0.5]].map(([x, y]) => colourAt(turned!, x!, y!))).toEqual([full, full, full, none]); // prettier-ignore
  expect(colourAt(over!, 0.2, 0.5)).toEqual(full);
  const mixed = colourAt(over!, 0.75, 0.5);
  for (const [i, value] of [128, 0, 128].entries()) expect(Math.abs(mixed[i]! - value)).toBeLessThanOrEqual(1);
  // Right to the edge, with no line round it.
  for (const [x, y] of [[0, 0], [0.999, 0.999], [0, 0.999], [0.5, 0]] as const) expect(colourAt(whole!, x, y)).toEqual(full); // prettier-ignore
});

test('a clear edge does not darken, and a turn is clockwise', async ({ page }) => {
  const [white, half] = (await open(page,
    svg('<rect width="320" height="180" fill="#fff"/>'),
    svg('<rect width="320" height="90" fill="#fff"/><rect x="0" y="0" width="40" height="40" fill="#f00"/>'),
  )) as [string, string]; // prettier-ignore
  const back = { layer: 'a', one: shown('n1', image(white)) };
  const front = (turn: number) => ({
    layer: 'b',
    one: shown('n2', image(half), { place: { ...PLACE, size: 0.5, turn } }),
  });
  const [, tilted, upright, quarter] = await see(page, [back], [back, front(10)], [front(0)], [front(90)]);
  // White on white, wherever it is not the red corner.
  const dark = Array.from({ length: tilted!.data.length / 4 }, (_, i) => tilted!.data[i * 4]!).filter(
    (red) => red < 253,
  );
  expect(dark.length).toBe(0);
  // The red corner is at the top left, and a quarter on at the top right.
  expect(colourAt(upright!, 0.28, 0.3)).toEqual([255, 0, 0]);
  expect(colourAt(quarter!, 0.6, 0.12)).toEqual([255, 0, 0]);
});

test('a video shows exactly the frame it should, wherever it is gone to', async ({ page }) => {
  const [thirty, sixty, slow] = (await open(page, 'thirty.mp4', 'sixty.mov', 'twenty-four.mp4')) as [
    string,
    string,
    string,
  ];
  expect((await mediaOf(page)).map(({ lasts, width, heard }) => [lasts, width, heard])).toEqual([[9000, 160, true], [6000, 160, false], [6000, 160, false]]); // prettier-ignore
  await lay(page, [
    item('n10', 5, 60, video(thirty, 1000)),
    item('n11', 70, 20, video(thirty, 0, 250)),
    item('n12', 90, 40, video(thirty, 3000, 25)),
    item('n13', 130, 50, video(sixty)),
    item('n14', 180, 50, video(slow, 300)),
  ]);
  const frames = [5, 6, 64, 20, 70, 71, 89, 90, 93, 94, 129, 130, 131, 179, 180, 181, 200, 5];
  const want = (frame: number) => {
    if (frame < 65) return frame - 5 + 10;
    if (frame < 90) return Math.floor((frame - 70 + 0.5) * 2.5);
    if (frame < 130) return 30 + Math.floor((frame - 90 + 0.5) / 4);
    if (frame < 180) return (frame - 130) * 2 + 1;
    return Math.floor(((frame - 180 + 3.5) / 30) * 24 + 0.024);
  };
  for (const frame of frames) {
    await go(page, frame);
    expect(await numbers(page, WHOLE), `at ${frame}`).toEqual({ frame, numbers: [want(frame)] });
  }
  // Nothing is there between them.
  await go(page, 67);
  expect((await numbers(page, WHOLE)).numbers).toEqual([0]);
});

test('both videos go on through a transition, and one that has run out holds its last frame', async ({ page }) => {
  const [thirty] = (await open(page, 'thirty.mp4')) as [string];
  const left = { place: { x: 0.25, y: 0.5, size: 0.5, turn: 0 } };
  const right = { place: { x: 0.75, y: 0.5, size: 0.5, turn: 0 }, transition: { id: 'Fade', settings: {} } };
  await lay(page, [item('n10', 0, 100, video(thirty), left), item('n11', 70, 60, video(thirty, 500), right)]);
  const half = (x: number) => ({ x: x - 0.9375 / 4, y: 0.25, width: 0.9375 / 2, height: 0.5 });
  for (const frame of [71, 80, 88, 97, 84]) {
    await go(page, frame);
    expect(await numbers(page, half(0.25), half(0.75))).toEqual({
      frame,
      numbers: [Math.min(89, frame), frame - 70 + 5],
    });
  }
});

test('one held on its side by the phone stands upright', async ({ page }) => {
  const [turned] = (await open(page, 'turned.mov')) as [string];
  const { width, height } = (await mediaOf(page))[0]!;
  // Its pixels are not square: it is 160 by 96 of them, on its side, and each is higher than it is wide.
  expect([width, height]).toEqual([96, 256]);
  await lay(page, [item('n10', 0, 40, video(turned))]);
  await go(page, 10);
  // Its bars, along the top of the file, are now up its left side, the least at the bottom.
  const [drawn] = await see(page, [{ layer: 'a', one: shown('n10', video(turned), { seconds: 10.5 / 30 + 0.001 }) }]);
  const wide = (9 / 16) * (width / height);
  const x = 0.5 - wide / 2;
  const bars = Array.from({ length: 8 }, (_, i) => colourAt(drawn!, x + wide / 6, 1 - (i + 0.5) / 8)[0]!);
  expect(bars.reduce((sum, bar, i) => sum + (bar > 128 ? 1 << i : 0), 0)).toBe(8);
});

test('the edges of a clip go on round it: turned by the phone, with an effect on it, and as it becomes another', async ({
  page,
}) => {
  const [turned, tall] = (await open(page, 'turned.mov', 'tall.mp4')) as [string, string];
  await lay(page, [item('n10', 0, 30, video(turned)), item('n11', 30, 30, video(tall))]);
  const its = (id: string, media: string, more: Partial<Shown> = {}) => shown(id, video(media), { seconds: 10.5 / 30 + 0.001, fit: 'fill', ...more }); // prettier-ignore
  const transition = { id: 'Fade', settings: {} };
  const [upright, plain, bent, joined, clear] = (await see(
    page,
    [{ layer: 'a', one: its('n10', turned) }],
    [{ layer: 'a', one: its('n11', tall) }],
    [{ layer: 'a', one: its('n11', tall, { effects: [{ id: 'Blur', settings: {}, strength: 0.1 }] }) }],
    [{ layer: 'a', from: its('n11', tall), to: its('n11', tall), transition, progress: 0.5 }],
    [{ layer: 'a', one: its('n11', tall, { opacity: 0.5 }) }],
  )) as [Drawn, Drawn, Drawn, Drawn, Drawn];
  // Its bars are up its left side, and right beside that they are as they are in it.
  const left = 0.5 - ((9 / 16) * (96 / 256)) / 2;
  const bars = (x: number) => Array.from({ length: 8 }, (_, i) => colourAt(upright, x, 1 - (i + 0.5) / 8)[0]! > 128);
  expect(bars(left - 0.01)).toEqual(bars(left + 0.01));
  expect(bars(left - 0.01).filter(Boolean)).toHaveLength(1);
  // All along the edge of the other is one colour, and that is all there is beside it, right out to the corners.
  const ground = colourAt(plain, 0.5, 0.5);
  for (const [drawn, by] of [
    [plain, 1],
    [bent, 1],
    [joined, 1],
    [clear, 0.5],
  ] as const)
    // prettier-ignore
    for (const [x, y] of [[0.01, 0.01], [0.3, 0.1], [0.34, 0.5], [0.7, 0.9], [0.99, 0.99]] as const) // prettier-ignore
      colourAt(drawn, x, y).forEach((part, i) => expect(Math.abs(part - ground[i]! * by)).toBeLessThanOrEqual(3));
});

test('the same frame is the same picture, however it was come to', async ({ page }) => {
  const [thirty, bricks] = (await open(page, 'thirty.mp4', BRICKS)) as [string, string];
  const ink = { transition: { id: 'InkBleed', settings: {} } };
  await lay(page, [item('n10', 0, 60, video(thirty)), item('n11', 40, 60, image(bricks), ink)]);
  const sums: string[] = [];
  for (const frame of [50, 10, 50, 90, 51, 50]) {
    await go(page, frame);
    const text = await page.evaluate(async () => {
      const { data } = await window.cutup.pixels();
      return data.reduce((hash, value) => (Math.imul(hash, 31) + value) | 0, 7).toString();
    });
    sums.push(`${frame} ${text}`);
  }
  expect(sums[2]).toBe(sums[0]);
  expect(sums[5]).toBe(sums[0]);
  expect(new Set(sums).size).toBe(4);
});

test('what is not known or not here is named, and the rest is shown', async ({ page }) => {
  const [bricks] = (await open(page, BRICKS)) as [string];
  const odd = { transition: { id: 'FromTheFuture', settings: { blur: 4 } } };
  const problems = await lay(page, [item('n10', 0, 60, image(bricks)), item('n11', 40, 60, image(bricks), odd)]);
  expect(problems).toEqual([]);
  await expect(page.locator('#status')).toHaveText('FromTheFuture is not known here, so there is a fade in its place.');
  await go(page, 50);
  const whole = await see(page, [{ layer: 'a', one: shown('n10', image(bricks)) }]);
  expect(colourAt(whole[0]!, 0.5, 0.5)).toEqual([204, 85, 34]);
  const strange = { effects: [{ id: 'Aura', settings: {}, strength: 1 }] };
  await lay(page, [item('n10', 0, 60, image(bricks), strange)]);
  await expect(page.locator('#status')).toHaveText('Aura is not known here, and is left out.');
  // A project whose files are elsewhere, with one of them here.
  await page.evaluate(async () => {
    const project = window.cutup.project();
    const gone = { id: 'n500', kind: 'video', name: 'holiday.mp4', lasts: 9000, width: 160, height: 96, heard: false };
    const over = {
      ...project.layers[0]!.items[0]!,
      id: 'n501',
      what: { kind: 'video', media: 'n500', from: 0, speed: 100 },
    };
    const front = { id: 'n600', kind: 'picture', items: [over] };
    await window.cutup.load({ ...project, media: [...project.media, gone], layers: [...project.layers, front] });
  });
  await expect(page.locator('#status')).toContainText(
    'holiday.mp4 is not here, and is left out. Add it again to have it back.',
  );
  await go(page, 5);
  expect((await project(page)).layers).toHaveLength(2);
});

test('it goes on after the graphics card was taken away', async ({ page }) => {
  const [thirty, bricks] = (await open(page, 'thirty.mp4', BRICKS)) as [string, string];
  const small = { place: { x: 0.9, y: 0.9, size: 0.2, turn: 0 }, effects: [{ id: 'Colour', settings: { saturation: 0 }, strength: 1 }] }; // prettier-ignore
  await lay(page, [item('n10', 0, 60, video(thirty))], [item('n11', 0, 60, image(bricks), small)]);
  await go(page, 33);
  /** Out of the picture laid in the corner. */
  const corner = () =>
    page.evaluate(async () => {
      const { data, width, height } = await window.cutup.pixels();
      return [...data.slice((Math.floor(height * 0.9) * width + Math.floor(width * 0.9)) * 4)].slice(0, 3);
    });
  const before = await corner();
  expect(before[0]).toBeGreaterThan(before[2]! + 50);
  await page.evaluate(() => window.cutup.stage.lose(300));
  await expect(page.locator('#status')).toContainText('taken away');
  await expect(page.locator('#status')).toHaveText('');
  await expect.poll(async () => (await numbers(page, WHOLE)).numbers).toEqual([33]);
  expect(await corner()).toEqual(before);
  await go(page, 34);
  expect((await numbers(page, WHOLE)).numbers).toEqual([34]);
});

test('one video in place of another of a different size is all there', async ({ page }) => {
  const [thirty, larger] = (await open(page, 'thirty.mp4', 'larger.mp4')) as [string, string];
  await lay(page, [item('n10', 0, 30, video(larger))]);
  await go(page, 4);
  await lay(page, [item('n10', 0, 30, video(thirty))]);
  await go(page, 12);
  expect(await numbers(page, WHOLE)).toEqual({ frame: 12, numbers: [12] });
});

test('a picture that is half clear is as light as it should be, over black and over another', async ({ page }) => {
  const [clear, bricks] = (await open(page, 'clear.png', BRICKS)) as [string, string];
  const front = { layer: 'b', one: shown('n1', image(clear)) };
  const [alone, over, under] = await see(page, [front], [{ layer: 'a', one: shown('n2', image(bricks)) }, front], [{ layer: 'a', one: shown('n2', image(bricks)) }]); // prettier-ignore
  const near = (got: number[], want: number[]) => got.forEach((value, i) => expect(Math.abs(value - want[i]!), `${got.join()} for ${want.join()}`).toBeLessThanOrEqual(2)); // prettier-ignore
  near(colourAt(alone!, 0.5, 0.5), [128, 64, 0]);
  const behind = colourAt(under!, 0.5, 0.5);
  near(colourAt(over!, 0.5, 0.5), [128, 64, 0].map((value, i) => value + behind[i]! / 2)); // prettier-ignore
});

test('one that is shown up to an edge is clear beyond it, with a line there, and has no line at either end', async ({
  page,
}) => {
  const [white, blue] = (await open(page, ...['#fff', '#2040e0'].map((one) => svg(`<rect width="320" height="180" fill="${one}"/>`)))) as [string, string]; // prettier-ignore
  const on = (edge: number, more: Record<string, number> = {}) => [
    { layer: 'a', one: shown('n1', image(blue)) },
    { layer: 'b', one: shown('n2', image(white), { effects: [{ id: 'Reveal', settings: { edge, line: 0.05, color_g: 0, color_b: 0, ...more }, strength: 1 }] }) }, // prettier-ignore
  ];
  const [before, half, after, down] = await see(page, on(0), on(0.5), on(1), on(0.25, { direction_x: 0, direction_y: -1 })); // prettier-ignore
  const [behind, full, red] = [[32, 64, 224], [255, 255, 255], [255, 0, 0]]; // prettier-ignore
  const row = (seen: typeof before, y = 0.5) => [0.002, 0.45, 0.5, 0.55, 0.998].map((x) => colourAt(seen!, x, y));
  expect(row(before)).toEqual([behind, behind, behind, behind, behind]);
  expect(row(half)).toEqual([behind, behind, red, full, full]);
  expect(row(after)).toEqual([full, full, full, full, full]);
  // From the top, a quarter of the way down.
  expect([0.1, 0.23, 0.5].map((y) => colourAt(down!, 0.5, y))).toEqual([full, red, behind]);
});
