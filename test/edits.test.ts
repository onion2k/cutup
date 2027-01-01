/** Each edit by itself, by hand: what is where afterwards, and what is then on show. The fuzzer does them all together. */
import { describe, expect, it } from 'vitest';
import { seenAt } from '../src/core/at';
import * as edits from '../src/core/edits';
import { type Project } from '../src/core/project';
import { addSound } from '../src/core/tools';
import { files, laid, line, PICTURES, SOUNDS } from './scene';

const { add, addCard, idOf, move, remove, setJoin, setLength, setSpeed, split, trimEnd, trimStart } = edits;
/** Which frame of a file made at 30 to a second is on show. */
const frameAt = (project: Project, frame: number) => {
  const [seen] = seenAt(project, frame);
  return seen && 'one' in seen ? Math.floor(seen.one.seconds * 30) : undefined;
};
const its = (project: Project, id: string) => edits.findItem(project, id)!.item;

describe('files put on a layer', () => {
  it('line up, each becoming the next', () => {
    const { project, long, short, image } = files();
    const all = [long, short, image].reduce((so, media) => add(so, PICTURES, { media }), project);
    expect(line(all)).toBe('0-300 270-330 300-420');
    expect(all.layers[1]!.items.map(({ transition }) => transition?.id)).toEqual([undefined, 'Fade', 'Fade']);
  });

  it('are heard one after another on a layer of sound, where only what is heard can be', () => {
    const { project, long, short, image, song } = files();
    const both = add(add(project, SOUNDS, { media: long }), SOUNDS, { media: song });
    expect(line(both, SOUNDS)).toBe('0-300 300-2100');
    expect(its(both, idOf(both)).what.kind).toBe('sound');
    for (const media of [short, image]) expect(add(project, SOUNDS, { media })).toBe(project);
    expect(add(project, PICTURES, { media: song })).toBe(project);
    expect(add(project, PICTURES, { media: 'n99' })).toBe(project);
  });

  it('go before the credits, which make way, and stay last', () => {
    const { project, image, long } = files();
    const ended = addCard(add(project, PICTURES, { media: image }), 'credits', 0);
    expect(line(ended)).toBe('0-120 90-210');
    const more = add(ended, PICTURES, { media: long });
    expect(line(more)).toBe('0-120 90-390 360-480');
    const kinds = more.layers.find(({ id }) => id === PICTURES)!.items.map(({ what }) => what.kind);
    expect(kinds).toEqual(['image', 'video', 'title']);
    expect(idOf(more)).toBe(more.layers.find(({ id }) => id === PICTURES)!.items[1]!.id);
    // Those that are the only thing there are are last too, and one put down by hand goes where it was put.
    expect(line(add(addCard(project, 'credits', 0), PICTURES, { media: image }))).toBe('0-120 90-210');
    expect(line(add(ended, PICTURES, { media: image }, 300))).toBe('0-120 90-210 300-420');
  });
  it('are cut short at the longest a video can be', () => {
    const { project, long } = files();
    const late = add(project, PICTURES, { media: long }, 8900);
    expect(line(late)).toBe('8900-9000');
    // There is no room left for another.
    expect(add(late, PICTURES, { media: long }, 9000)).toBe(late);
  });
});

describe('part of a file put on a layer', () => {
  const given = (media: string) => ({ media, part: { from: 3000, to: 7550 } });
  it('is that part alone, in whole frames, with the rest of the file still to be had', () => {
    const { project, long } = files();
    const next = add(project, PICTURES, given(long), 0);
    const item = its(next, idOf(next));
    expect([item.at, item.lasts, item.what]).toEqual([0, 45, { kind: 'video', media: long, from: 3000, speed: 100 }]);
    expect(its(trimEnd(next, item.id, 200), item.id).lasts).toBe(200);
  });
  it('is so of a sound, also as music under a picture', () => {
    const { project, song, image } = files();
    const alone = add(project, SOUNDS, given(song));
    expect(its(alone, idOf(alone))).toMatchObject({ lasts: 45, what: { from: 3000 } });
    const under = addSound(add(project, PICTURES, { media: image }), song, given(song).part);
    const items = under.layers.filter(({ kind }) => kind === 'sound').flatMap(({ items }) => items);
    expect(items).toMatchObject([{ at: 0, lasts: 45, what: { media: song, from: 3000 } }]);
  });
});

describe('an item that is moved', () => {
  it('goes where there is room for it, and leaves a gap', () => {
    const { project, ids } = laid([0, 100], [100, 200], [200, 300]);
    expect(line(move(project, ids[1]!, 400))).toBe('0-100 200-300 400-500');
    expect(line(move(project, ids[2]!, 230))).toBe('0-100 100-200 230-330');
  });

  it('becomes its neighbour where it is put a little over it', () => {
    const { project, ids } = laid([0, 100], [200, 300]);
    const over = move(project, ids[1]!, 80);
    expect(line(over)).toBe('0-100 80-180');
    expect(its(over, ids[1]!).transition).toEqual({ id: 'Fade', settings: {} });
    expect(its(move(over, ids[1]!, 100), ids[1]!)).not.toHaveProperty('transition');
  });

  it('is put between two that it is dropped on, and those after it make way together', () => {
    const { project, ids } = laid([0, 200], [200, 400], [380, 500], [600, 700]);
    // Its middle is past the first's, so it goes after that, and what overlapped still does.
    expect(line(move(project, ids[3]!, 160))).toBe('0-200 160-260 260-460 440-560');
    // A little over both, it becomes the next too.
    expect(line(move(project, ids[3]!, 150))).toBe('0-200 150-250 200-400 380-500');
    // Over the first by more than half of itself, it is laid beside it.
    expect(line(move(project, ids[3]!, 60))).toBe('0-200 200-300 300-500 480-600');
  });

  it('goes before one whose middle it has not come to', () => {
    const { project, ids } = laid([0, 200], [300, 340]);
    expect(line(move(project, ids[1]!, 10))).toBe('10-50 50-250');
  });

  it('is held at the start, and never pushes another past the end', () => {
    const { project, ids } = laid([0, 100], [100, 200], [8900, 9000]);
    expect(line(move(project, ids[1]!, -40))).toBe('0-100 100-200 8900-9000');
    expect(move(project, ids[0]!, 8950)).toBe(project);
  });

  it('can go to another layer of its kind, and to no other', () => {
    const { project, ids } = laid([0, 100], [100, 200]);
    const more = edits.addLayer(project, 'picture');
    const moved = move(more, ids[0]!, 50, idOf(more));
    expect([line(moved), line(moved, idOf(more))]).toEqual(['100-200', '50-150']);
    expect(move(project, ids[0]!, 50, SOUNDS)).toBe(project);
  });
});

describe('an item that is trimmed', () => {
  const { project, long } = files();
  const one = add(project, PICTURES, { media: long }, 100);
  const id = idOf(one);

  it('shows at each frame that is left what it did', () => {
    const less = trimEnd(trimStart(one, id, 130), id, 200);
    expect(line(less)).toBe('130-200');
    expect([129, 130, 199, 200].map((frame) => frameAt(less, frame))).toEqual([undefined, 30, 99, undefined]);
    expect(trimEnd(trimStart(less, id, 100), id, 400)).toEqual(one);
  });

  it('goes no farther than its file does, either way, nor to nothing', () => {
    expect(line(trimStart(one, id, 20))).toBe('100-400');
    expect(line(trimEnd(one, id, 900))).toBe('100-400');
    expect(line(trimStart(one, id, 900))).toBe('399-400');
    expect(line(trimEnd(one, id, 0))).toBe('100-101');
  });

  it('can be drawn over its neighbour, as far as that and the one beyond allow', () => {
    const { project, ids } = laid([0, 100], [100, 200], [200, 300]);
    expect(line(trimEnd(project, ids[0]!, 130))).toBe('0-130 100-200 200-300');
    expect(line(trimEnd(project, ids[0]!, 900))).toBe('0-200 100-200 200-300');
    expect(line(trimStart(project, ids[2]!, 50))).toBe('0-100 100-200 100-300');
    const wide = laid([0, 100], [100, 900]);
    expect(line(trimEnd(wide.project, wide.ids[0]!, 900))).toBe('0-250 100-900');
  });
});

describe('an item that is cut in two', () => {
  it('is seen as it was, at any speed, and each part can be moved by itself', () => {
    const { project, long } = files();
    let whole = add(project, PICTURES, { media: long }, 0);
    const id = idOf(whole);
    for (const speed of [100, 37, 250]) {
      whole = setSpeed(whole, id, speed);
      const cut = split(whole, id, 41);
      const all = Array.from({ length: 120 }, (_, frame) => frame);
      expect(all.map((frame) => frameAt(cut, frame))).toEqual(all.map((frame) => frameAt(whole, frame)));
      expect(its(cut, idOf(cut)).what).toMatchObject({ from: 41 * speed, speed });
    }
  });

  it('is what it was at every frame, where that varies', () => {
    const { project, ids } = laid([0, 100]);
    const opacity = [{ at: 10, value: 0, ease: 'soft' }, { at: 90, value: 1, ease: 'hold' }] as const; // prettier-ignore
    const varied = edits.change(project, ids[0]!, { opacity });
    const cut = split(varied, ids[0]!, 33);
    for (let frame = 0; frame < 100; frame++) {
      const [was, is] = [varied, cut].map((one) => seenAt(one, frame)[0] as { one: { opacity: number } });
      expect(is!.one.opacity).toBe(was!.one.opacity);
    }
  });

  it('is not where it becomes another, nor at its ends', () => {
    const { project, ids } = laid([0, 100], [80, 200]);
    for (const at of [80, 90, 100]) {
      const [first, second] = ids.map((id) => split(project, id, at));
      // At the ends of a transition one part of it is all in it.
      expect(first === project).toBe(at !== 80);
      expect(second === project).toBe(at !== 100);
    }
    for (const at of [0, 100, 50.5, -5]) expect(split(laid([0, 100]).project, 'n7', at)).toMatchObject({ made: 7 });
  });
});

describe('an item that is taken away', () => {
  it('leaves a gap, or has those after it come up', () => {
    const { project, ids } = laid([0, 100], [90, 200], [190, 300], [320, 400]);
    expect(line(remove(project, [ids[1]!]))).toBe('0-100 190-300 320-400');
    expect(line(remove(project, [ids[1]!], true))).toBe('0-100 100-210 230-310');
    expect(line(remove(project, [ids[0]!], true))).toBe('0-110 100-210 230-310');
    expect(line(remove(project, ids, true))).toBe('');
    expect(remove(project, ['n99'])).toBe(project);
  });

  it('goes with its file', () => {
    const { project, long, image } = files();
    const both = add(add(project, PICTURES, { media: long }), PICTURES, { media: image });
    const less = edits.removeMedia(both, long);
    expect([line(less), less.media.some(({ id }) => id === long)]).toEqual(['270-390', false]);
  });
});

describe('how one becomes the next', () => {
  it('takes as long as is asked, with all that follows moved together', () => {
    const { project, ids } = laid([0, 100], [100, 200], [190, 300]);
    expect(line(setJoin(project, ids[1]!, 25))).toBe('0-100 75-175 165-275');
    expect(line(setJoin(setJoin(project, ids[1]!, 25), ids[1]!, 0))).toBe(line(project));
    // No longer than is left of either.
    expect(line(setJoin(project, ids[1]!, 500))).toBe('0-100 10-110 100-210');
    expect(setJoin(project, ids[0]!, 20)).toBe(project);
  });

  it('closes a gap, and keeps what was chosen for it', () => {
    const { project, ids } = laid([0, 100], [150, 250]);
    const look = { id: 'WhipPan', settings: { blur: 0.2 } };
    expect(edits.setTransition(project, ids[1]!, look)).toBe(project);
    const joined = edits.setTransition(setJoin(project, ids[1]!, 10), ids[1]!, look);
    expect(line(joined)).toBe('0-100 90-190');
    expect(its(setJoin(joined, ids[1]!, 40), ids[1]!).transition).toEqual(look);
  });
});

describe('an item of another length or speed', () => {
  it('has those after it as far from its end as they were', () => {
    const { project, ids } = laid([0, 100], [90, 200], [210, 300]);
    expect(line(setLength(project, ids[0]!, 150))).toBe('0-150 140-250 260-350');
    expect(line(setLength(project, ids[1]!, 3))).toBe('0-100 90-100 110-200');
  });

  it('shows the same part of its file, in more time or less', () => {
    const { project, long, image } = files();
    const first = add(project, PICTURES, { media: long });
    const id = idOf(first);
    const both = add(first, PICTURES, { media: image });
    const twice = setSpeed(both, id, 200);
    expect(line(twice)).toBe('0-150 120-240');
    expect([0, 1, 50, 119].map((frame) => frameAt(twice, frame))).toEqual([1, 3, 101, 239]);
    const slow = setSpeed(both, id, 25);
    expect(line(slow)).toBe('0-1200 1170-1290');
    expect([0, 1, 3, 4, 7, 8].map((frame) => frameAt(slow, frame))).toEqual([0, 0, 0, 1, 1, 2]);
    expect(line(setSpeed(both, id, 1))).toBe(line(slow));
    expect(setSpeed(both, idOf(both), 200)).toBe(both);
  });

  it('is refused a speed at which its transitions would not go in it', () => {
    const { project, short, image } = files();
    const both = add(add(project, PICTURES, { media: short }), PICTURES, { media: image });
    const id = both.layers[1]!.items[0]!.id;
    expect(line(both)).toBe('0-60 30-150');
    expect(line(setSpeed(both, id, 200))).toBe('0-30 0-120');
    expect(setSpeed(both, id, 210)).toBe(both);
  });

  it('has what varies in it go with its speed', () => {
    const { project, long } = files();
    const one = add(project, PICTURES, { media: long });
    const size = [{ at: 0, value: 1, ease: 'straight' }, { at: 100, value: 2, ease: 'straight' }] as const; // prettier-ignore
    const fast = setSpeed(edits.change(one, idOf(one), { size }), idOf(one), 200);
    expect(its(fast, idOf(one)).place.size).toEqual([size[0], { ...size[1], at: 50 }]);
  });
});

describe('layers', () => {
  it('are no more than there can be, and are put in any order', () => {
    let { project } = files();
    for (let i = 0; i < 6; i++) project = edits.addLayer(edits.addLayer(project, 'picture'), 'sound');
    expect(project.layers.map(({ kind }) => kind).sort()).toEqual(['picture', 'picture', 'picture', 'picture', 'sound', 'sound']); // prettier-ignore
    const [back] = project.layers;
    expect(edits.moveLayer(project, back!.id, 99).layers.at(-1)).toBe(back);
    expect(edits.moveLayer(project, back!.id, -1)).toBe(project);
    expect(edits.removeLayer(project, back!.id).layers).not.toContain(back);
  });
});

describe('what an item is like', () => {
  const { project, ids } = laid([0, 100]);
  it('is held to its limits, and changed not at all by what is no number', () => {
    const changed = its(edits.change(project, ids[0]!, { x: 9, opacity: -1, volume: 1.5 }), ids[0]!);
    expect([changed.place.x, changed.place.y, changed.opacity, changed.volume]).toEqual([3, 0.5, 0, 1.5]);
    expect(edits.change(project, ids[0]!, { x: 1, size: NaN })).toBe(project);
    expect(edits.change(project, ids[0]!, { x: [] })).toBe(project);
    const point = { at: 5, value: 1, ease: 'soft' } as const;
    expect(edits.change(project, ids[0]!, { x: [point, point] })).toBe(project);
  });

  it('has effects in their order, and no more than there can be', () => {
    const blur = { id: 'Blur', settings: {}, strength: 4 };
    expect(its(edits.setEffects(project, ids[0]!, [blur]), ids[0]!).effects).toEqual([{ ...blur, strength: 1 }]);
    expect(edits.setEffects(project, ids[0]!, new Array(9).fill(blur) as (typeof blur)[])).toBe(project);
  });

  it('has no setting that is not a number', () => {
    const bad = { id: 'Blur', settings: { radius: NaN }, strength: 1 };
    expect(edits.setEffects(project, ids[0]!, [bad])).toBe(project);
    const joined = laid([0, 100], [90, 200]);
    expect(edits.setTransition(joined.project, joined.ids[1]!, bad)).toBe(joined.project);
  });

  it('is new words for a title, and for nothing else', () => {
    const titled = add(project, PICTURES, { text: 'One', style: 'plain' });
    const next = edits.setTitle(titled, idOf(titled), { text: 'x'.repeat(900), style: 'bold' });
    expect(its(next, idOf(titled)).what).toEqual({ kind: 'title', text: 'x'.repeat(500), style: 'bold' });
    const smiles = edits.setTitle(titled, idOf(titled), { text: 'x' + '\u{1F600}'.repeat(400) });
    expect(its(smiles, idOf(titled)).what).toMatchObject({ text: 'x' + '\u{1F600}'.repeat(249) });
    expect(edits.setTitle(project, ids[0]!, { text: 'Two' })).toBe(project);
  });
});

it('a new video fills the frame, unless all the others of the project go in it whole', () => {
  const { project, long, short, image } = files();
  const fits = (from: Project) => from.layers.find(({ id }) => id === PICTURES)!.items.map(({ fit }) => fit);
  const one = add(project, PICTURES, { media: long });
  expect(fits(add(add(one, PICTURES, { media: image }), PICTURES, { media: short }))).toEqual(['fill', undefined, 'fill']); // prettier-ignore
  const whole = edits.change(one, idOf(one), { fit: 'whole' });
  expect(fits(add(whole, PICTURES, { media: short }))).toEqual([undefined, undefined]);
});
