/** The rows of what can be set of a transition or an effect, by what its shader says of itself, for a video and for a pack. */
import type { Look } from '../core/project';
import { valuesOf, type Setting } from '../draw/shader';
import { curveRow, wheelRow } from './wheels';
import { choiceRow, colourRow, numberRow, switchRow, type Row } from './rows';

/** How the library says some words, and how they are said here. */
const WORDS: Record<string, string> = { center: 'Centre', color: 'Colour', chroma: 'Colour split', card: 'Card', wave: 'Wave size', often: 'Changes a second', share: 'Slipping', coloured: 'In colour', Seed: 'Pattern', seed: 'Pattern', smoothness: 'Softness' }; // prettier-ignore
const wordFor = (name: string) => WORDS[name] ?? name[0]!.toUpperCase() + name.slice(1).replace(/([A-Z])/g, ' $1').toLowerCase(); // prettier-ignore

/** Has wheels that come after each other lie side by side, as they are set by looking from one to the next. */
function beside(wheel: HTMLElement) {
  const before = wheel.previousElementSibling;
  if (before?.classList.contains('wheels')) return before.append(wheel);
  const wheels = document.createElement('div');
  wheels.className = 'wheels';
  wheel.replaceWith(wheels);
  wheels.append(wheel);
}

/** Which ways there are, as a shader has them: up is up. */
const WAYS = { left: ['Left', -1, 0], right: ['Right', 1, 0], up: ['Up', 0, 1], down: ['Down', 0, -1], upleft: ['Up left', -1, 1], upright: ['Up right', 1, 1], downleft: ['Down left', -1, -1], downright: ['Down right', 1, -1] } as const; // prettier-ignore
type Way = keyof typeof WAYS;
const ways = Object.keys(WAYS) as Way[];
const wayOf = ([x, y]: readonly number[]): Way | undefined =>
  ways.find((way) => {
    const [, a, b] = WAYS[way];
    return Math.abs(Math.atan2(y! * a - x! * b, x! * a + y! * b)) < 0.05;
  });

/** Gives `row` each that a setting has, with how it finds what to show. `write` is told of the numbers that change. */
export function settingRows(
  setting: Setting,
  write: (changes: Record<string, number>) => void,
  settle: () => void,
  row: <T>(row: Row<T>, value: (settings: Look['settings']) => T) => void,
): void {
  const { name, kind, keys, least, most, step, words } = setting;
  const now = (settings: Look['settings']) => valuesOf(setting, settings);
  const set = (values: readonly number[]) => write(Object.fromEntries(values.map((value, i) => [keys[i]!, value]))); // prettier-ignore
  const word = wordFor(name);
  switch (kind) {
    case 'switch':
      row(switchRow(word, (is) => { set([Number(is)]); settle(); }, words), (from) => !!now(from)[0]); // prettier-ignore
      return;
    case 'direction':
      row(choiceRow(word, ways.map((way) => [way, WAYS[way][0]] as const), (way) => { set([WAYS[way][1], WAYS[way][2]]); settle(); }), (from) => wayOf(now(from))); // prettier-ignore
      return;
    case 'colour':
      row(colourRow(word, set, settle, words), now);
      return;
    case 'wheel': {
      const wheel = wheelRow(word, { words, set, settle });
      row(wheel, now);
      beside(wheel.element);
      return;
    }
    case 'curve':
      row(curveRow(word, { words, set, settle, least, most }), now);
      return;
    case 'spot':
      // Its second number goes up from the bottom, and everything else here down from the top.
      row(numberRow(`${word} across`, { least: 0, most: 1, step: 0.01, unit: '%', shown: 100, words, settle, set: (to) => write({ [keys[0]!]: to }) }), (from) => now(from)[0]!); // prettier-ignore
      row(numberRow(`${word} down`, { least: 0, most: 1, step: 0.01, unit: '%', shown: 100, words, settle, set: (to) => write({ [keys[1]!]: 1 - to }) }), (from) => 1 - now(from)[1]!); // prettier-ignore
      return;
    case 'number':
    case 'whole': {
      const parts = kind === 'number' && least >= -1 && most <= 1;
      // In steps that are fine enough for the least of them, as some go no farther than a twentieth.
      const by = step ?? (parts ? (most <= 0.1 ? 0.001 : 0.01) : kind === 'whole' ? 1 : 0.05);
      row(numberRow(word, { least, most, step: by, ...(parts ? { unit: '%', shown: 100 } : {}), words, settle, set: (to) => set([to]) }), (from) => now(from)[0]!); // prettier-ignore
    }
  }
}
