/**
 * A map that is drawn from what is typed on its card: a place to a line, and a way from one to the next with `>` between them.
 * It begins with the world, goes in to where those places are, and then has them come one after another.
 * It is drawn with east and west as much shorter as they are in the middle of what is seen, so that what is near is in its
 * right form, and the same outline will do for all of them.
 */
import { atlas, FINE, placeOf, type Found, type Land, type Place } from './atlas';
import type { Box } from './cards';
import { COMES, eased, entryOf, headed, LETTER, linesOf, SPREAD, type Draws, type Shape } from './figuring';

interface Row {
  readonly says: string;
  /** One, or as many as the way goes by. */
  readonly stops: readonly (Found & { readonly name: string })[];
}
/** What the text of a map says: what it is of, its places, and what is no place that is known here. */
export function readMap(text: string): { readonly heading: string; readonly rows: readonly Row[]; readonly lost: readonly string[] } {
  const lost: string[] = [];
  const rows = linesOf(text).map((line) => {
    const { label, says } = entryOf(line);
    const names = (label || says).split(/\s*(?:->|[>→])\s*/).map((name) => name.trim()).filter(Boolean); // prettier-ignore
    const stops = names.map((name) => ({ name, found: placeOf(name) }));
    return { line, label, says: label ? says : '', stops };
  });
  // A first line that is no place is what the map is of.
  const first = rows[0];
  const isHeading = !!first && !first.label && first.stops.every(({ found }) => !found);
  const its = rows.slice(isHeading ? 1 : 0).map(({ says, stops }): Row => {
    for (const { name, found } of stops) if (!found) lost.push(name);
    return { says, stops: stops.flatMap(({ name, found }) => (found ? [{ ...found, name: /^-?\d/.test(name) ? '' : name }] : [])) }; // prettier-ignore
  });
  return { heading: isHeading ? first.line : '', rows: its.filter(({ stops }) => stops.length), lost: [...new Set(lost)] }; // prettier-ignore
} // prettier-ignore

/** That these are on no map, in words. */
export const unknownIn = (lost: readonly string[]): string =>
  `The map does not know where ${lost.map((name) => `“${name}”`).join(', ')} ${lost.length > 1 ? 'are' : 'is'}.`;

/** Where it is looked at from: the middle, so many dots to a degree from north to south, and how much less one is across. */
interface View {
  readonly east: number;
  readonly north: number;
  readonly scale: number;
  readonly press: number;
}
/** How much of the room places can take up, as what they are called goes beside them, and how many degrees are seen at least. */
const [WIDE, HIGH, LEAST] = [0.66, 0.62, 9];
/** As far north and south as there is land that is drawn. */
const [TOP, BOTTOM] = [84, -57];
const pressOf = (north: number) => Math.cos((Math.min(60, Math.abs(north)) * Math.PI) / 180);

/** The longitudes as they lie next to each other, across the date line where that is the shorter way. */
function together(easts: readonly number[]): number[] {
  const sorted = easts.toSorted((a, b) => a - b);
  const gaps = sorted.map((east, i) => (sorted[i + 1] ?? sorted[0]! + 360) - east);
  const from = sorted[(gaps.indexOf(Math.max(...gaps)) + 1) % sorted.length]!;
  return easts.map((east) => from + ((((east - from) % 360) + 360) % 360));
}
/** In the middle of it, and no farther from there than that there is land to see. */
function within(view: View, high: number, [south, north]: readonly [number, number]): View {
  const half = high / 2 / view.scale;
  const [least, most] = [Math.min(BOTTOM, south - 4) + half, Math.max(TOP, north + 4) - half];
  return { ...view, north: least > most ? (least + most) / 2 : Math.max(least, Math.min(most, view.north)) };
}

interface Label {
  readonly name: string;
  readonly says: string;
  /** Where it belongs, how far from that it stays, and when it comes. */
  readonly of: readonly [number, number];
  readonly off: number;
  readonly begins: number;
}
const overlap = ([ax, ay, aw, ah]: Box, [bx, by, bw, bh]: Box) =>
  Math.max(0, Math.min(ax + aw, bx + bw) - Math.max(ax, bx)) *
  Math.max(0, Math.min(ay + ah, by + bh) - Math.max(ay, by));
/** A place for each label beside what it is of, where it lies on no other if that can be. They are made smaller for it. */
function laid(all: readonly Label[], room: Box, pins: readonly Box[], ways: readonly Box[]): Laid {
  const key = JSON.stringify([all.map(({ name, says, of, off }) => [name, says, of, off]), room]);
  if (last?.key !== key) last = { key, its: layLabels(all, room, pins, ways) };
  return last.its;
}
interface Laid {
  readonly size: number;
  readonly boxes: readonly Box[];
}
/** The last that were laid, as they lie the same for all the frames of a card and take longer than all the rest of it. */
let last: { readonly key: string; readonly its: Laid } | undefined;
function layLabels(all: readonly Label[], [x, y, w, h]: Box, pins: readonly Box[], ways: readonly Box[]): Laid {
  let best: { size: number; boxes: Box[]; bad: number } | undefined;
  for (const size of w > 1200 ? [46, 40, 34, 28] : [42, 36, 30, 26]) {
    const boxes: Box[] = [];
    let bad = 0;
    for (const { name, says, of, off } of all) {
      const most = 0.46 * w;
      const words = says || name;
      const pad = 0.8 * size;
      const long = Math.max(words.length * LETTER * size, says ? name.length * 0.7 * 0.6 * size : 0);
      const wide = Math.min(most, long + pad);
      const lines = Math.ceil((words.length * LETTER * size * (long + pad > most ? 1.15 : 1)) / (wide - pad) - 1e-6) || 1; // prettier-ignore
      const high = Math.min(h, (lines * 1.3 + 0.35 + (says && name ? 0.8 : 0)) * size);
      const [cx, cy] = of;
      const [left, right, above, below] = [cx - off - wide, cx + off, cy - off - high, cy + off];
      const [midX, midY] = [cx - wide / 2, cy - high / 2];
      const near: (readonly [number, number])[] = [[right, midY], [left, midY], [midX, above], [midX, below], [right, above], [left, above], [right, below], [left, below]]; // prettier-ignore
      // What is of no one spot has its name on it.
      if (!off) near.splice(0, near.length, [midX, midY], [midX, cy + size], [midX, cy - size - high], [cx + size, midY], [cx - size - wide, midY]); // prettier-ignore
      let chosen: { box: Box; cost: number; hides: number } | undefined;
      for (const [nth, [atX, atY]] of near.entries()) {
        const box: Box = [Math.max(x + 12, Math.min(x + w - 12 - wide, atX)), Math.max(y + 12, Math.min(y + h - 12 - high, atY)), wide, high]; // prettier-ignore
        const moved = Math.abs(box[0] - atX) + Math.abs(box[1] - atY);
        const cost = [...boxes, ...pins].reduce((sum, one) => sum + overlap(box, one), 0) + moved * size;
        // A way is better seen, but no name is made smaller for that.
        const hides = nth + ways.reduce((sum, one) => sum + overlap(box, one), 0);
        if (!chosen || cost + hides < chosen.cost + chosen.hides) chosen = { box, cost, hides };
      }
      boxes.push(chosen!.box);
      bad += Math.floor(chosen!.cost / 10);
    }
    if (!best || bad < best.bad) best = { size, boxes, bad };
    if (!bad) break;
  }
  return best!;
}

/** Of a way from one place to another, which goes up in the middle as that of an aeroplane is drawn. */
function bowed(from: readonly [number, number], to: readonly [number, number], top: number): [number, number][] {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const way = dx >= 0 ? 1 : -1;
  const middle = [(from[0] + to[0]) / 2 + 0.36 * dy * way, (from[1] + to[1]) / 2 - 0.36 * dx * way];
  // What bends as far as half of that stays in sight.
  middle[1] = Math.max(middle[1]!, 2 * top - (from[1] + to[1]) / 2);
  const between = (k: 0 | 1, t: number) => (1 - t) ** 2 * from[k] + 2 * t * (1 - t) * middle[k]! + t ** 2 * to[k];
  return Array.from({ length: 41 }, (_, i) => [between(0, i / 40), between(1, i / 40)]);
}
/** So much of a line, from where it begins. */
function partOfLine(line: readonly (readonly [number, number])[], part: number): (readonly [number, number])[] {
  const gone = part * (line.length - 1);
  const some = line.slice(0, Math.floor(gone) + 1);
  const [last, next] = [some.at(-1)!, line[some.length]];
  return next && gone % 1 ? [...some, [last[0] + (next[0] - last[0]) * (gone % 1), last[1] + (next[1] - last[1]) * (gone % 1)]] : some; // prettier-ignore
}

const PIN = 13;
export const map: Draws = (text, all, into, lasts) => {
  const { heading, rows } = readMap(text);
  const { shapes, room } = heading ? headed(`${heading}\n.`, all) : { shapes: [] as Shape[], room: all };
  const [x, y, w, h] = room;
  const stops = rows.flatMap((row) => row.stops);
  // A country is all that it is known by, and any other place a spot.
  const areas = stops.flatMap(({ at: [east, north], land }) => land?.parts.length ? land.parts : [{ west: east, east, south: north, north }]); // prettier-ignore
  const middles = together(areas.map(({ west, east }) => (west + east) / 2));
  const [wests, easts] = areas.map(({ west, east }, i) => [middles[i]! - (east - west) / 2, middles[i]! + (east - west) / 2] as const).reduce<[number, number]>(([a, b], [c, d]) => [Math.min(a, c), Math.max(b, d)], [Infinity, -Infinity]); // prettier-ignore
  const ends = [Math.min(...areas.map(({ south }) => south)), Math.max(...areas.map(({ north }) => north))] as const;

  const world: View = { east: 10, north: 20, scale: Math.max(w / (360 * pressOf(40)), h / 130), press: pressOf(40) };
  let target = within(world, h, [0, 0]);
  if (areas.length) {
    const [east, north] = [(wests + easts) / 2, (ends[0] + ends[1]) / 2];
    const press = pressOf(north);
    // What a country is called can lie on it, and wants no room beside it.
    const more = stops.every(({ land }) => land?.parts.length) ? 1.25 : 1;
    const [wide, high] = [(easts - wests) * press || 1e-9, ends[1] - ends[0] || 1e-9];
    const near = Math.min((more * WIDE * w) / wide, (more * HIGH * h) / high, Math.min(w, h) / LEAST);
    // No part of the world is seen twice, if all that matters can be seen without that.
    const fits = Math.max(near, Math.min(w / (360 * press), (0.9 * h) / high));
    target = within({ east, north, press, scale: fits }, h, ends);
  }
  const start = within({ ...world, east: target.east, north: target.north }, h, [0, 0]);
  const goes = target.scale > 1.25 * start.scale;
  const comes = goes ? Math.min(54, 0.25 * lasts) : 0;
  const t = goes ? Math.max(0, Math.min(1, (into - comes / 8) / (comes * 0.875))) : 1;
  // Slow at either end, and as fast at any size in between.
  const far = t * t * (3 - 2 * t);
  const scale = far === 1 ? target.scale : start.scale * (target.scale / start.scale) ** far;
  const along = far === 1 ? 1 : (1 / scale - 1 / start.scale) / (1 / target.scale - 1 / start.scale);
  const mixed = (key: 'north' | 'press', by: number) => (by === 1 ? target[key] : start[key] + (target[key] - start[key]) * by); // prettier-ignore
  const view: View = { east: target.east, scale, north: mixed('north', along), press: mixed('press', far) };
  const spot = ([east, north]: Place, { scale, press, ...of }: View = target): readonly [number, number] => {
    // The one of all its turns round the earth that is the nearest to the middle.
    const from = ((((east - of.east + 180) % 360) + 360) % 360) - 180;
    return [x + w / 2 + from * press * scale, y + h / 2 + (of.north - north) * scale];
  };

  const across = (view.press * view.scale) / FINE;
  const turn = 360 * view.press * view.scale;
  const middle = x + w / 2 - view.east * view.press * view.scale;
  const turns: number[] = [];
  for (let nth = Math.floor((x - middle) / turn - 0.5); nth <= Math.ceil((x + w - middle) / turn + 0.5); nth++) if (middle + (nth + 0.5) * turn > x && middle + (nth - 0.5) * turn < x + w) turns.push(nth); // prettier-ignore
  const outlined = (path: string, more: { colour: 'ink' | 'paper' | 'accent'; on?: number; wide?: number }): Shape[] =>
    turns.map((nth) => ({ path, by: [middle + nth * turn, y + h / 2 + view.north * view.scale, across, view.scale / FINE], inside: room, round: 24, ...more })); // prettier-ignore

  const { land, borders } = atlas();
  const began = (i: number) => comes + (i * (SPREAD * lasts - comes)) / Math.max(1, rows.length);
  /** How long a way takes from one place to the next. */
  const leg = (many: number) => Math.min(34, (0.6 * (SPREAD * lasts - comes)) / Math.max(1, rows.length * many));
  const lit = new Set<Land>();
  const pins: { at: readonly [number, number]; begins: number }[] = [];
  const labels: Label[] = [];
  const ways: Shape[] = [];
  /** All that the ways go over, however much of them is there yet. */
  const gone: Box[] = [];
  const known = new Map<string, number>();
  const coloured: Shape[] = [];
  rows.forEach(({ says, stops }, i) => {
    const many = stops.length - 1;
    stops.forEach(({ name, at, land, ...rest }, k) => {
      const begins = began(i) + k * (many ? leg(many) : 0);
      const where = spot(at);
      const wide = land ? Math.max(0, ...land.parts.map((one) => Math.max((one.east - one.west) * target.press, one.north - one.south))) * target.scale : 0; // prettier-ignore
      // One that is too small to be seen is a spot too, and on a way all of them are.
      const pinned = many > 0 || wide < 40;
      if (land && !many && !lit.has(land) && land.path) {
        lit.add(land);
        coloured.push(...outlined(land.path, { colour: 'accent', on: eased(into, begins, COMES) }));
      }
      const key = at.join();
      const had = known.get(key);
      const words = many ? '' : says;
      if (had === undefined) {
        known.set(key, labels.length);
        if (pinned) pins.push({ at: where, begins });
        labels.push({
          name,
          says: words,
          of: where,
          off: pinned ? PIN + 12 : wide < 170 ? wide / 2 : 0,
          begins,
          ...rest,
        });
      } else if (words) labels[had] = { ...labels[had]!, says: words, name: name || labels[had]!.name };
      const before = stops[k - 1];
      if (!before) return;
      const line = bowed(spot(before.at), where, y + 20);
      gone.push(...line.map(([px, py]): Box => [px - 8, py - 8, 16, 16]));
      const part = eased(into, begins - leg(many), leg(many));
      if (part > 0 && line.length > 1) {
        const some = partOfLine(line, part);
        ways.push({ line: some, wide: 8, colour: 'ink' });
        if (part < 1) ways.push({ ring: [...some.at(-1)!, 6], part: 1, wide: 12, colour: 'accent' });
      }
      if (k === many && says) labels.push({ name: '', says, of: line[20]!, off: 18, begins });
    });
  });
  const named = labels.filter(({ name, says }) => name || says);
  const { size, boxes } = named.length ? laid(named, room, pins.map(({ at: [px, py] }): Box => [px - PIN - 4, py - PIN - 4, 2 * PIN + 8, 2 * PIN + 8]), gone) : { size: 0, boxes: [] }; // prettier-ignore

  shapes.push(
    { box: room, round: 24, colour: 'ink', on: 0.06 },
    ...outlined(land, { colour: 'ink', on: 0.26 }),
    ...coloured,
    ...outlined(borders, { colour: 'paper', wide: 2.5 }),
    ...ways,
  );
  for (const { at, begins } of pins) {
    const on = eased(into, begins, COMES);
    for (const [far, colour] of [
      [PIN + 5, 'paper'],
      [PIN, 'accent'],
    ] as const)
      // prettier-ignore
      shapes.push({ ring: [...at, (far * on) / 2], part: 1, wide: far * on, colour, on });
  }
  named.forEach(({ name, says, begins }, i) => {
    const on = eased(into, begins + COMES / 3, COMES);
    const [left, top, wide, high] = boxes[i]!;
    const down = top + (1 - on) * 16;
    const at = (from: number, tall: number): Box => [left + 0.3 * size, down + from, wide - 0.6 * size, tall];
    shapes.push({ box: [left, down, wide, high], round: 0.3 * size, colour: 'paper', on });
    const like = { colour: 'ink', least: 20, on } as const;
    const over = says && name ? 0.9 * size : 0;
    if (over) shapes.push({ words: name.toUpperCase(), at: at(0.18 * size, 0.78 * size), font: 'label', most: Math.round(0.6 * size), like: 'where', ...like }); // prettier-ignore
    shapes.push({ words: says || name, at: at(over || 0.1 * size, high - (over || 0.1 * size) - 0.1 * size), font: 'body', most: size, like: 'says', ...like }); // prettier-ignore
  });
  return shapes;
};
