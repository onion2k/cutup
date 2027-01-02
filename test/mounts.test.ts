/** Frames round recordings: where each part of one is, what that leaves for the clip, and how it is drawn as one with it. */
import { describe, expect, it } from 'vitest';
import { again, USUALLY } from '../src/core/again';
import { seenAt, type Shown } from '../src/core/at';
import { backdropsIn } from '../src/core/backdrop';
import { add, addCard, addMedia, change, findItem, idOf, setEffects } from '../src/core/edits';
import { setAddress, setMount, whyNoMount } from '../src/core/mounting';
import { mountOn, MOUNTS, nameOfMount, NEUTRAL, shapesOfMount } from '../src/core/mounts';
import { layOut, layoutOf, setSide, whyNot } from '../src/core/panes';
import { FRAMES, type FrameId, type Item, type MountKind, type Pane, type Project } from '../src/core/project';
import { readProject } from '../src/core/reading';
import { fill, firstEmpty } from '../src/core/shots';
import { soundApart } from '../src/core/tools';
import { addZoom } from '../src/core/zoom';
import { contrast } from '../src/core/packing';
import { insideOf, passesFor, type Pass } from '../src/draw/passes';
import { broken } from './rules';
import { files, PICTURES } from './scene';

const KINDS = Object.keys(MOUNTS) as MountKind[];
const SHAPES = Object.keys(FRAMES) as FrameId[];
function clip() {
  const { project, long, ...rest } = files();
  const next = add(project, PICTURES, { media: long });
  return { project: next, id: idOf(next), long, ...rest };
}
const itemOf = (project: Project, id: string): Item => findItem(project, id)!.item;
const shownIn = (project: Project, id: string, frame = 10): Shown =>
  seenAt(project, frame).flatMap((one) => ('one' in one ? [one.one] : [one.from, one.to])).find(({ item }) => item === id)!; // prettier-ignore
const within = ({ x, y, wide, high }: Pane, { width, height }: { width: number; height: number }) =>
  [x * width, y * height, wide * width, high * height].map((one) => Math.round(one * 100) / 100);

describe('where it is', () => {
  it('is in the middle, and 84 parts of 100 of the frame one way, in every shape and with every kind', () => {
    for (const kind of KINDS) {
      const { project, id } = clip();
      const next = setMount(project, id, kind);
      expect(broken(next)).toEqual([]);
      for (const shape of SHAPES) {
        const { x, y, wide, high } = itemOf(next, id).panes![shape];
        expect(Math.max(wide, high)).toBeCloseTo(0.84, 9);
        expect([x + wide / 2, y + high / 2]).toEqual([expect.closeTo(0.5, 9), expect.closeTo(0.5, 9)]);
      }
    }
  });
  it('has room for all of the recording, under a bar or not, and for a phone goes by the phone', () => {
    const { project, id } = clip();
    const room = (kind: MountKind, frame: FrameId) => {
      const { mount, pane } = shownIn({ ...setMount(project, id, kind), frame }, id);
      return { box: mount!.box, screen: within(pane!, FRAMES[frame]) };
    };
    // 84% of 1920 by 1080, rounded to whole pixels.
    expect(room('plain', 'wide')).toEqual({ box: [154, 86, 1612, 908], screen: [154, 86, 1612, 908] });
    // (907.2 - 64) * 16 / 9 = 1499.02 wide, with 64 of it the bar.
    expect(room('browser', 'wide')).toEqual({ box: [210, 86, 1500, 908], screen: [210, 150, 1500, 844] });
    // 907.2 wide, by 510.3 and a bar of a twentieth of that.
    expect(room('browser', 'tall')).toEqual({ box: [86, 682, 908, 556], screen: [86, 727, 908, 511] });
    const { box, screen } = room('phone', 'tall');
    // From 154 to 1766 down, and so 773 wide, in the middle of from 153 to 927, with an edge of 27 all round.
    expect([box, screen]).toEqual([[154, 154, 773, 1612], [181, 181, 719, 1558]]); // prettier-ignore
    expect(screen[2]! / screen[3]!).toBeCloseTo(9 / 19.5, 2);
  });
  it('stands back from the edge of the video in a layout, and not where there is room round it already', () => {
    const mount = { kind: 'plain' } as const;
    // 4% of 1080 is 43.2.
    expect(mountOn(mount, { x: 0, y: 0, wide: 0.5, high: 1 }, FRAMES.wide).box).toEqual([43, 43, 874, 994]);
    expect(mountOn(mount, { x: 0.1, y: 0.1, wide: 0.5, high: 0.5 }, FRAMES.wide).box).toEqual([192, 108, 960, 540]);
    // Half of that away it goes back by the other half.
    expect(mountOn(mount, { x: 21.6 / 1920, y: 0.1, wide: 0.5, high: 0.5 }, FRAMES.wide).box[0]).toBe(43);
  });
  it('gets thinner in a small part, and then goes, and always leaves something', () => {
    const at = (kind: MountKind, wide: number, high = wide) => mountOn({ kind }, { x: 0.3, y: 0.3, wide, high }, FRAMES.wide); // prettier-ignore
    const bar = (wide: number) => at('browser', wide).pane.y * 1080 - at('browser', wide).box[1];
    expect([0.5, 0.3, 0.15, 0.1].map(bar).map(Math.round)).toEqual([48, 29, 14, 0]);
    expect([at('browser', 0.1).kind, at('phone', 0.05).kind, at('phone', 0.3).kind]).toEqual(['plain', 'plain', 'phone']);
    for (const kind of KINDS)
      for (let wide = 0.05; wide <= 1; wide += 0.05)
        for (let high = 0.05; high <= 1; high += 0.05)
          for (const shape of SHAPES) {
            const its = mountOn({ kind, says: 'a' }, { x: (1 - wide) / 2, y: 0, wide, high }, FRAMES[shape]);
            const [x, y, w, h] = within(its.pane, FRAMES[shape]) as [number, number, number, number];
            const [X, Y, W, H] = its.box;
            if (!(x >= X && y >= Y && x + w <= X + W && y + h <= Y + H && w > 20 && h > 20 && its.round >= 0 && its.round * 2 <= Math.min(w, h))) throw new Error(`${kind} ${wide} ${high} ${shape}`); // prettier-ignore
          }
  }); // prettier-ignore
  it('goes by the file, however long that is, and where its form is not known', () => {
    for (const [width, height] of [[9000, 300], [300, 9000], [0, 0], [1179, 2556]] as const) {
      const { project } = files();
      const has = addMedia(project, { kind: 'image', name: 'a', lasts: 0, width, height, heard: false });
      const next = add(has, PICTURES, { media: idOf(has) });
      for (const kind of KINDS) expect(broken(setMount(next, idOf(next), kind))).toEqual([]);
    } // prettier-ignore
  });
});

describe('a frame put round a clip', () => {
  it('has it cover what is left in it, and can be another, and taken off with all that came with it', () => {
    const { project, id } = clip();
    const was = itemOf(project, id);
    for (const kind of KINDS) {
      const next = setMount(project, id, kind);
      expect(itemOf(next, id)).toMatchObject({ mount: { kind }, fit: 'cover' });
      expect(layoutOf(next, id)).toBe('none');
      expect(setMount(next, id, kind)).toBe(next);
      for (const other of KINDS) expect(itemOf(setMount(next, id, other), id)).toEqual(itemOf(setMount(project, id, other), id)); // prettier-ignore
      expect(itemOf(setMount(next, id, 'none'), id)).toEqual(was);
    }
    expect(setMount(project, id, 'none')).toBe(project);
    expect(setMount(project, id, 'laptop' as MountKind)).toBe(project);
  });
  it('leaves the part of the picture that somebody has changed, in the shape it was changed in', () => {
    const { project, id } = clip();
    const moved = setSide(setMount(project, id, 'browser'), id, 'left', 0.3);
    const mine = itemOf(moved, id).panes!;
    const phone = itemOf(setMount(moved, id, 'phone'), id).panes!;
    expect(phone.wide).toEqual(mine.wide);
    expect(phone.tall).not.toEqual(mine.tall);
    const off = itemOf(setMount(moved, id, 'none'), id);
    expect([off.panes, off.mount]).toEqual([mine, undefined]);
  });
  it('stays in its layout, and has a part of its own again once it is in none', () => {
    const { project, id } = clip();
    const both = setMount(layOut(project, id, 'beside'), id, 'browser');
    expect(layoutOf(both, id)).toBe('beside');
    expect(itemOf(both, id).panes).toEqual(itemOf(layOut(project, id, 'beside'), id).panes);
    const first = layOut(setMount(project, id, 'browser'), id, 'beside');
    expect(itemOf(first, id)).toEqual(itemOf(both, id));
    expect(itemOf(layOut(both, id, 'none'), id)).toEqual(itemOf(setMount(project, id, 'browser'), id));
    expect(itemOf(setMount(both, id, 'none'), id)).toEqual(itemOf(layOut(project, id, 'beside'), id));
  });
  it('is not for a card or a sound, nor for what is before and after', () => {
    const { project, id } = clip();
    const carded = addCard(project, 'title', 0);
    expect(setMount(carded, idOf(carded), 'plain')).toBe(carded);
    expect(whyNoMount(carded, idOf(carded))).toMatch(/Only a clip/);
    const apart = soundApart(setMount(project, id, 'phone'), id);
    const sound = apart.layers.flatMap(({ kind, items }) => (kind === 'sound' ? items : []))[0]!;
    expect([sound.mount, sound.panes, setMount(apart, sound.id, 'plain') === apart]).toEqual([undefined, undefined, true]); // prettier-ignore
    const revealed = layOut(project, id, 'reveal');
    expect([setMount(revealed, id, 'plain') === revealed, whyNoMount(revealed, id)]).toEqual([true, expect.stringMatching(/before and after/)]); // prettier-ignore
    expect(whyNot(setMount(project, id, 'plain'), id, 'reveal')).toMatch(/Take the frame off/);
  });
  it('goes by the form of a file that is put in an empty place', () => {
    const { project, id, image } = clip();
    const alone = again(setMount(project, id, 'browser'), USUALLY);
    const place = firstEmpty(alone)!.id;
    expect(itemOf(alone, place).mount).toEqual({ kind: 'browser' });
    const square = { ...alone, media: project.media.map((one) => (one.id === image ? { ...one, width: 500, height: 500 } : one)) }; // prettier-ignore
    const filled = itemOf(fill(square, place, image), place);
    expect(filled.mount).toEqual({ kind: 'browser' });
    // (907.2 - 64) of 907.2 each way.
    expect(filled.panes!.wide.wide * 1920).toBeCloseTo(Math.max(843.2, 907.2 / 1.05), 6);
  });
  it('is on the background of the pack, whatever part it is in, and not where a picture is beneath it', () => {
    const { project, id, image } = clip();
    for (const kind of KINDS) expect(backdropsIn(setMount(project, id, kind))).toEqual([{ from: 0, to: 300, part: true }]); // prettier-ignore
    const halves = layOut(project, id, 'beside');
    const both = setMount(fill(halves, firstEmpty(halves)!.id, image), id, 'plain');
    expect(backdropsIn(both)).toEqual([{ from: 0, to: 300, part: true }]);
    const corner = layOut(project, id, 'corner');
    const small = fill(corner, firstEmpty(corner)!.id, image);
    expect(backdropsIn(setMount(small, firstEmpty(corner)!.id, 'phone'))).toEqual([]);
  });
  it('stays where it is as a zoom goes on inside it', () => {
    const { project, id } = clip();
    const next = addZoom(setMount(project, id, 'browser'), id, 0, [0.5, 0, 0.5, 0.5]);
    const [before, during] = [0, 45].map((frame) => shownIn(next, id, frame));
    expect(during!.larger).toBeCloseTo(2, 1);
    expect([during!.mount, during!.pane]).toEqual([before!.mount, before!.pane]);
  });
});

describe('an address', () => {
  it('is one line of 80 letters at most, and of a browser alone', () => {
    const { project, id } = clip();
    const browser = setMount(project, id, 'browser');
    const says = (text: string) => itemOf(setAddress(browser, id, text), id).mount;
    expect(says(' bakery.example \n /orders ')).toEqual({ kind: 'browser', says: 'bakery.example /orders' });
    expect(says(`${'x'.repeat(79)}😀`)).toEqual({ kind: 'browser', says: 'x'.repeat(79) });
    expect(setAddress(browser, id, ' ')).toBe(browser);
    const its = setAddress(browser, id, 'a.example');
    expect(setAddress(its, id, 'a.example')).toBe(its);
    expect(itemOf(setAddress(its, id, ''), id).mount).toEqual({ kind: 'browser' });
    const phone = setMount(its, id, 'phone');
    expect(setAddress(phone, id, 'b')).toBe(phone);
    // It is there again with the browser.
    expect(itemOf(setMount(phone, id, 'browser'), id).mount!.says).toBe('a.example');
    expect(nameOfMount(shownIn(phone, id).mount!)).not.toContain('a.example');
  });
  it('can be read on what it is on', () => {
    const { paper, second, subject } = NEUTRAL.colours;
    expect(contrast(subject, paper)).toBeGreaterThan(7);
    expect(contrast(subject, second)).toBeGreaterThan(4.5);
  });
});

it('is read as it was written, and left out where it is none or has no part of the picture', () => {
  const { project, id } = clip();
  const next = setAddress(setMount(project, id, 'browser'), id, 'a.example');
  const read = (mount: unknown, more = {}) => {
    const layers = next.layers.map((layer) => ({ ...layer, items: layer.items.map((one) => ({ ...one, mount, ...more })) })); // prettier-ignore
    const got = readProject(JSON.parse(JSON.stringify({ ...next, layers })));
    if (!('project' in got)) throw new Error('not read');
    expect(broken(got.project)).toEqual([]);
    return itemOf(got.project, id).mount;
  };
  expect(read({ kind: 'browser', says: 'a.example' })).toEqual({ kind: 'browser', says: 'a.example' });
  expect(read({ kind: 'phone', says: 7, more: 1 })).toEqual({ kind: 'phone' });
  expect(read({ kind: 'plain', says: `\n${'y'.repeat(200)}` })).toEqual({ kind: 'plain', says: 'y'.repeat(80) });
  for (const odd of [null, 7, 'phone', [], {}, { kind: 'laptop' }, { kind: 'toString' }, { kind: ['phone'] }]) expect(read(odd)).toBeUndefined(); // prettier-ignore
  expect(read({ kind: 'phone' }, { panes: undefined })).toBeUndefined();
});

describe('how it is drawn', () => {
  const sizes = (project: Project, id: string) => {
    const { mount } = shownIn(project, id);
    return new Map([[id, { width: 1920, height: 1080 }], [nameOfMount(mount!), FRAMES[project.frame]]]); // prettier-ignore
  };
  const brief = (passes: readonly Pass[], id: string) =>
    passes.map((one) => (one.kind === 'place' ? `${one.source === id ? 'clip' : one.inside ? 'top' : 'frame'} ${one.to}${one.over ? ' over' : ''} ${one.opacity}` : one.kind === 'join' ? `join ${one.progress}` : one.kind === 'fade' ? `fade ${one.to} ${one.opacity}` : `${one.kind}${'to' in one ? ` ${one.to}` : ''}`)); // prettier-ignore
  const { project, id } = clip();
  const phone = setMount(project, id, 'phone');
  const shown = shownIn(phone, id);
  const its = sizes(phone, id);

  it('has the frame first, the clip cut off in it, and what lies over that last', () => {
    expect(brief(passesFor([{ layer: 'a', one: shown }], its, FRAMES.wide), id)).toEqual(['frame screen 1', 'clip screen 1', 'top screen 1']); // prettier-ignore
    const browser = shownIn(setMount(project, id, 'browser'), id);
    const passes = passesFor([{ layer: 'a', one: browser }], its, FRAMES.wide);
    // Round at the bottom alone, as the bar is above it, and with no white edge.
    expect(passes[0]).toMatchObject({ source: id, inside: { box: [210, 150, 1710, 994], round: 20, sharp: true } });
    expect(passes[0]).not.toHaveProperty('inside.rim');
  });
  it('is put together before it is made less solid, by itself or on its way to something else', () => {
    const half = { ...shown, opacity: 0.5 };
    expect(brief(passesFor([{ layer: 'a', one: half }], its, FRAMES.wide), id)).toEqual(['frame to 1', 'clip to over 1', 'top to over 1', 'clear from', 'join 0.5']); // prettier-ignore
    const transition = { id: 'Fade', settings: {} };
    const joined = passesFor([{ layer: 'a', from: half, to: { ...shown, item: 'gone' }, transition, progress: 0.25 }], its, FRAMES.wide); // prettier-ignore
    expect(brief(joined, id)).toEqual(['frame from 1', 'clip from over 1', 'top from over 1', 'fade from 0.5', 'clear to', 'join 0.25']); // prettier-ignore
  });
  it('goes without what is not at hand, and has nothing where there is no clip', () => {
    const one = (left: string) => passesFor([{ layer: 'a', one: { ...shown, opacity: 0.5 } }], new Map([...its].filter(([key]) => (key === id) === (left === 'clip'))), FRAMES.wide); // prettier-ignore
    expect(brief(one('clip'), id)).toEqual(['clip to 1', 'clear from', 'join 0.5']);
    expect(one('frame')).toEqual([]);
  });
  it('keeps the effects of a clip to the clip', () => {
    const worn = { ...shown, effects: [{ id: 'Blur', settings: {}, strength: 1 }] };
    const passes = passesFor([{ layer: 'a', one: worn }], its, FRAMES.wide);
    expect(passes.map(({ kind }) => kind)).toEqual(['place', 'take', 'effect', 'place', 'place']);
  });
  it('has its own colours, whatever the pack, and an address in one line', () => {
    const its = setAddress(setMount(project, id, 'browser'), id, 'a b');
    const shapes = shapesOfMount(shownIn(its, id).mount!, FRAMES.wide);
    // Another address is another picture, or the one before would go on being shown.
    expect(nameOfMount(shownIn(its, id).mount!)).not.toBe(nameOfMount(shownIn(setAddress(its, id, 'a c'), id).mount!));
    expect(shapes[0]).toHaveProperty('shade', [210, 86, 1500, 908]);
    expect(shapes.at(-1)).toMatchObject({ words: 'a b', across: 'centre', single: true });
    expect(shapesOfMount(shownIn(setMount(project, id, 'plain'), id).mount!, FRAMES.wide)).toHaveLength(1);
    const other = { ...its, pack: { colours: { paper: '#000000', ink: '#ffffff', accent: '#ff0000', second: '#00ff00', subject: '#0000ff' }, fonts: {}, always: {} } }; // prettier-ignore
    expect(shownIn(other, id)).toEqual(shownIn(its, id));
  });
  it('leaves the effects of a clip as they are, also one by which it was shown little by little', () => {
    const shown = setEffects(project, id, [{ id: 'Reveal', settings: {}, strength: 1 }]);
    expect(itemOf(shown, id).effects).toHaveLength(1);
    expect(setMount(setMount(shown, id, 'phone'), id, 'none').layers).toEqual(shown.layers);
  });
  it('leaves a clip that has none as it was', () => {
    const plain = change(project, id, { opacity: 0.5 });
    expect(passesFor([{ layer: 'a', one: shownIn(plain, id) }], its, FRAMES.wide)).toHaveLength(1);
    // One that lies over another in a layout has its white edge still.
    expect(insideOf({ x: 0.6, y: 0.6, wide: 0.3, high: 0.3 }, FRAMES.wide).rim).toBeCloseTo(4.32);
  });
});
