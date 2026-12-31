/** Captions begun, typed, cut, joined and timed at random, for `fuzz.test.ts`, with what ought to be true of each. */
import * as core from '../src/core/captions';
import { begun } from '../src/core/fromscript';
import { stretchesOf, written, type Said } from '../src/core/fromspeech';
import { lengthOf, type Project } from '../src/core/project';
import { between, oneOf, type Random } from './random';
import type { Done } from './tools';

export const CAPTIONING = [
  'begin',
  'writeDown',
  'say',
  'cutCaption',
  'joinCaption',
  'starts',
  'ends',
  'shifts',
  'addCaption',
  'dropCaption',
  'clear',
];

/** What all captions of a project say, one after another. */
const words = ({ media }: Project) => media.flatMap(({ captions = [] }) => captions.map(({ says }) => says)).join('').replace(/\s/g, ''); // prettier-ignore
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function captioned(project: Project, random: Random): Done {
  const all = core.captionsIn(project);
  const one = all.length ? oneOf(random, all) : undefined;
  const frame = random() < 0.7 && one ? between(random, one.at - 20, one.ends + 20) : between(random, 0, lengthOf(project)); // prettier-ignore
  /** No item is touched by it, and the words are what they were, unless it is said otherwise. */
  const told =
    (next: Project, is: (next: Project) => string | undefined, but = false) =>
    () => {
      if (!same(next.layers, project.layers) || !same(next.script, project.script)) return 'more than captions was changed'; // prettier-ignore
      if (!but && words(next) !== words(project)) return 'they do not say what they did';
      return is(next);
    };
  const fine = () => undefined;
  // The first of a file has none before it to be joined to, so there is seldom one that has: it is asked for more.
  const later = all.filter(({ i }) => i > 0);
  const kind =
    later.length && random() < 0.35
      ? 'joinCaption'
      : one
        ? // One that has others on both sides can seldom be moved, so that is asked for more as well.
          oneOf(random, [...CAPTIONING, 'shifts'])
        : random() < 0.8
          ? oneOf(random, ['begin', 'writeDown'])
          : 'addCaption';
  const at = ({ media }: Project, which: core.Which) => media.find(({ id }) => id === which.media)?.captions?.[which.i];
  switch (kind) {
    case 'begin': {
      const speech = Float32Array.from({ length: 700 }, () => 0);
      for (let i = 0; i < 700; i += between(random, 5, 60)) speech.fill(0.4, i, (i += between(random, 5, 90)));
      const next = begun(project, () => (random() < 0.8 ? speech : undefined));
      return { name: 'begin', next, check: told(next, fine, true) };
    }
    case 'writeDown': {
      const loud = () => (random() < 0.8 ? Float32Array.from({ length: 700 }, () => random()) : undefined);
      const stretches = stretchesOf(project, loud);
      const heard = stretches.map((stretch) => {
        const lasts = (stretch.to - stretch.from) / 3000;
        const words: Said[] = [];
        for (let at = random(); at < lasts - 0.1; at += random() < 0.1 ? 2 : 0.05) {
          const from = at;
          at = Math.min(lasts, at + 0.05 + random() / 2);
          words.push({ says: oneOf(random, ['So', 'then,', 'it', 'happened.', 'Really?']), from, to: at });
        }
        return { stretch, words: random() < 0.2 ? [] : words };
      });
      const next = written(project, heard, loud);
      const check = told(next, () => (stretches.some(({ from, to }) => !(to > from && to - from <= 81_000)) ? 'more is listened to than can be heard at once' : undefined), true); // prettier-ignore
      return { name: 'writeDown', next, check };
    }
    case 'say': {
      const says = oneOf(random, ['', 'Two days', 'x'.repeat(400), '\u{1F600}'.repeat(120)]);
      const next = core.setCaption(project, one!, says);
      return { name: `say ${one!.i} of ${one!.media}`, next, check: told(next, (next) => (says.startsWith(at(next, one!)!.says) ? undefined : 'it says something else'), true) }; // prettier-ignore
    }
    case 'cutCaption': {
      const place = between(random, 0, one!.says.length);
      const next = core.splitCaption(project, one!, place);
      return { name: `cutCaption ${one!.i} of ${one!.media} at ${place}`, next, check: told(next, fine) };
    }
    case 'joinCaption': {
      const which = later.length ? oneOf(random, later) : one!;
      const next = core.joinCaption(project, which);
      return { name: `joinCaption ${which.i} of ${which.media}`, next, check: told(next, fine) };
    }
    case 'starts': {
      const next = core.startCaption(project, one!, frame);
      const place = core.placeAt(project, frame, one!.media);
      return { name: `starts ${one!.i} of ${one!.media} at ${frame}`, next, check: told(next, (next) => (at(next, one!)!.from === place!.from ? undefined : 'it does not start there')) }; // prettier-ignore
    }
    case 'ends': {
      const next = core.endCaption(project, one!, frame);
      const place = core.placeAt(project, frame, one!.media);
      return { name: `ends ${one!.i} of ${one!.media} at ${frame}`, next, check: told(next, (next) => (at(next, one!)!.to === place!.to ? undefined : 'it does not end there')) }; // prettier-ignore
    }
    case 'shifts': {
      const by = between(random, -80, 80);
      const next = core.shiftCaption(project, one!, by);
      const long = ({ from, to }: { from: number; to: number }) => to - from;
      const [was, now] = [at(project, one!)!, at(next, one!)!];
      return { name: `shifts ${one!.i} of ${one!.media} by ${by}`, next, check: told(next, () => (long(was) === long(now) && (now.from - was.from) * by >= 0 ? undefined : 'it went wrong')) }; // prettier-ignore
    }
    case 'addCaption': {
      const made = core.addCaption(project, frame);
      if (!made) return { name: 'addCaption', next: project };
      const next = core.setCaption(made.project, made.which, 'New');
      const check = told(next, (next) => (core.captionAt(next, frame)?.says === 'New' ? undefined : `it is not there at ${frame}`), true); // prettier-ignore
      return { name: `addCaption at ${frame}`, next, check };
    }
    case 'dropCaption': {
      const next = core.removeCaption(project, one!);
      return { name: `dropCaption ${one!.i} of ${one!.media}`, next, check: told(next, fine, true) };
    }
    default: {
      const next = random() < 0.5 ? core.clearCaptions(project) : project;
      return { name: 'clear', next, check: told(next, (next) => (core.captionsIn(next).length ? 'there are some left' : undefined), true) }; // prettier-ignore
    }
  }
}
