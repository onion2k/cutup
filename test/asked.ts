/** What an assistant could ask for, made up at random by what each thing says it takes: mostly what can be, and some of what cannot. */
import type { Field, Takes } from '../src/core/asking';
import { captionsIn } from '../src/core/captions';
import { turnsIn } from '../src/core/onmusic';
import { DOINGS, type DoingId, type Known } from '../src/core/doing';
import type { Project } from '../src/core/project';
import { firstEmpty } from '../src/core/shots';
import { marksOf } from '../src/core/motion';
import { filesToHear } from '../src/core/fromscript';
import { captionId } from '../src/core/telling';
import { between, oneOf, type Random } from './random';

const setting = (key: string, least: number, most: number) => ({
  keys: [key],
  usual: [least],
  least,
  most,
  words: key,
});
export const KNOWN: Known = {
  transitions: new Map(['Fade', 'InkBleed'].map((id) => [id, { name: id, settings: [setting('blur', 0, 1)] }])),
  effects: new Map(['Blur', 'Grain', 'Glow'].map((id) => [id, { name: id, settings: [setting('size', 1, 9)] }])),
  // Half a second of speech, and as long a silence.
  loud: (media) => (media === 'n4' ? undefined : Array.from({ length: 700 }, (_, i) => (i % 40 < 20 ? 0.5 : 0))),
};
const JUNK: readonly unknown[] = [null, '', 'n9999', -1, 1e9, NaN, Infinity, 0.5, true, [], {}, ['n3'], [{}], 'x'.repeat(3000), { toString: 1 }, '__proto__']; // prettier-ignore

/** Ids of what is there, by what a name most likely asks for, and now and then of something else. */
function idFor(project: Project, name: string, random: Random): string {
  const items = project.layers.flatMap((one) => one.items);
  const all: Record<string, readonly string[]> = {
    layer: project.layers.map(({ id }) => id),
    file: project.media.map(({ id }) => id),
    picture: project.media.map(({ id }) => id),
    shot: (project.script ?? []).map(({ id }) => id),
    card: ['title', 'credits', 'strip', 'plain', 'list'],
    transition: ['Fade', 'InkBleed'],
    effect: ['Blur', 'Grain', 'Glow'],
  };
  const its = all[random() < 0.04 ? 'file' : name] ?? items.map(({ id }) => id);
  return its.length ? oneOf(random, its) : 'n1';
}
/** A time, most often about where something begins or ends. */
function time(project: Project, random: Random): number {
  const items = project.layers.flatMap((one) => one.items);
  if (!items.length || random() < 0.2) return random() * 60;
  const { at, lasts } = oneOf(random, items);
  return Math.max(0, (at + oneOf(random, [0, lasts, random() * lasts, random() * lasts]) + between(random, -9, 9)) / 30); // prettier-ignore
}

function valueFor(project: Project, does: DoingId, name: string, field: Field, random: Random): unknown {
  if (random() < 0.02) return oneOf(random, JUNK);
  switch (field.is) {
    case 'text': {
      if (does === 'caption' && name === 'id') {
        const all = captionsIn(project);
        return all.length ? captionId(project, oneOf(random, all)) : 'n3@0';
      }
      if (does === 'words_come' && random() < 0.3) return 'captions';
      if (['words', 'words_come'].includes(does) && name === 'id') {
        const cards = project.layers.flatMap(({ items }) => items.filter(({ what }) => what.kind === 'title'));
        if (cards.length) return oneOf(random, cards).id;
      }
      if (['says', 'sees', 'text', 'series', 'name', 'role', 'link'].includes(name))
        return oneOf(random, ['', 'Two words. More', 'a\nb', '\u{1F600}'.repeat(30), 'x'.repeat(199)]);
      return idFor(project, name, random);
    }
    case 'texts':
      return Array.from({ length: between(random, random() < 0.1 ? 0 : 1, 3) }, () => {
        const all = captionsIn(project);
        if (!['remove_captions', 'captions_place'].includes(does)) return idFor(project, name, random);
        return all.length ? captionId(project, oneOf(random, all)) : 'n3@0';
      });
    case 'number':
      return field.least + random() * (Math.min(field.most, field.least + 4) - field.least);
    case 'seconds':
      return name === 'seconds' ? random() * 12 : time(project, random);
    case 'times':
      return [time(project, random)];
    case 'choice':
      return oneOf(random, field.of);
    case 'flag':
      return random() < 0.5;
    case 'words':
      return random() < 0.9 ? { name: 'Somebody' } : { [oneOf(random, ['nowhere', 'series'])]: 'x' };
    case 'numbers':
      return { [oneOf(random, does === 'transition' ? ['blur'] : ['size'])]: 1 + random() * 0.1 * between(random, 0, 1) }; // prettier-ignore
    case 'list':
      return Array.from({ length: between(random, 0, 4) }, () => inputFor(project, does, field.of, random));
  }
}
function inputFor(project: Project, does: DoingId, takes: Takes, random: Random): Record<string, unknown> {
  const all = Object.entries(takes).flatMap(([name, field]) =>
    random() < (field.needed ? 0.99 : 0.4) ? [[name, valueFor(project, does, name, field, random)]] : [],
  );
  return { ...Object.fromEntries(all), ...(random() < 0.01 ? { more: 1 } : {}) } as Record<string, unknown>;
}
/** What few items have, for what is about that, or it would hardly ever be hit. */
function aimed(project: Project, does: DoingId, random: Random): Record<string, unknown> {
  if (random() < 0.3) return {};
  const items = project.layers.flatMap((one) => one.items);
  const own = items.filter(({ effects }) => effects.length);
  const points = items.flatMap((one) => marksOf(one, 'place', project.frame).map(({ at }) => ({ id: one.id, at: (one.at + at) / 30 }))); // prettier-ignore
  const captions = captionsIn(project);
  if (does === 'remove_effect' && own.length) {
    const { id, effects } = oneOf(random, own);
    return { id, effect: oneOf(random, effects).id };
  }
  if (does === 'fill' && firstEmpty(project)) {
    const its = project.media.filter(({ kind }) => kind === 'video' || kind === 'image');
    if (its.length) return { id: oneOf(random, [undefined, firstEmpty(project)!.id]), file: oneOf(random, its).id };
  }
  // In no order it is only ever refused.
  if (does === 'script') {
    const its = DOINGS.script.takes.shots!;
    const rank = (one: Record<string, unknown>) => ['hook', undefined, 'close'].indexOf(one.part as string);
    const shots = Array.from({ length: between(random, 0, 4) }, () => inputFor(project, does, its.is === 'list' ? its.of : {}, random)); // prettier-ignore
    return { shots: shots.sort((a, b) => rank(a) - rank(b)) };
  }
  const gone = items.flatMap(({ id, zooms = [] }) => zooms.map((one) => ({ id, zoom: one.id })));
  if (does === 'remove_zoom' && gone.length) return oneOf(random, gone);
  const others = items.flatMap(({ id, recordings = [] }) => recordings.map(({ media }) => ({ id, file: media })));
  if (does === 'remove_recording' && others.length) return oneOf(random, others);
  if (does === 'recording') {
    const seen = items.filter(({ what }) => what.kind === 'video' || what.kind === 'image');
    if (others.length && random() < 0.25) return oneOf(random, others);
    const its = seen.length ? oneOf(random, seen) : undefined;
    const files = project.media.filter(({ id, kind }) => kind === its?.what.kind && !('media' in its.what && its.what.media === id)); // prettier-ignore
    if (files.length) return { id: its!.id, file: oneOf(random, files).id, later: oneOf(random, [undefined, random() * 4 - 2]) }; // prettier-ignore
  }
  const into = items.filter(({ what }) => what.kind === 'video' || what.kind === 'image');
  if (does === 'zoom' && into.length) {
    if (gone.length && random() < 0.4) return oneOf(random, gone);
    const { id, at, lasts } = oneOf(random, into);
    return { id, zoom: undefined, at: (at + random() * (lasts - 1)) / 30, left: random(), top: random(), wide: 0.3, high: 0.4 }; // prettier-ignore
  }
  const drawn = items.flatMap(({ id, marks = [] }) => marks.map((one) => ({ id, mark: one.id })));
  if (does === 'remove_mark' && drawn.length) return oneOf(random, drawn);
  if (does === 'mark' && into.length) {
    if (drawn.length && random() < 0.4) return oneOf(random, drawn);
    const { id, at, lasts } = oneOf(random, into);
    return { id, mark: undefined, kind: oneOf(random, ['arrow', 'circle', 'box', 'underline']), at: (at + random() * (lasts - 1)) / 30, from_left: random(), from_top: random(), to_left: random(), to_top: random() }; // prettier-ignore
  }
  const parts = items.filter(({ panes }) => panes);
  if (does === 'pane' && parts.length) return { id: oneOf(random, parts).id };
  const lies = items.filter(({ what }) => ['video', 'image', 'empty'].includes(what.kind));
  if (does === 'layout' && lies.length) return { id: oneOf(random, lies).id };
  const framed = items.filter(({ mount }) => mount?.kind === 'browser');
  if (does === 'frame_round' && into.length) return framed.length && random() < 0.4 ? { id: oneOf(random, framed).id, frame: undefined, address: 'a.example' } : { id: oneOf(random, into).id, address: undefined }; // prettier-ignore
  if (does === 'remove_point' && points.length) return oneOf(random, points);
  if (does === 'caption' && captions.length) {
    const one = oneOf(random, captions);
    const near = (frame: number) => Math.max(0, frame + between(random, -12, 12)) / 30;
    return { id: captionId(project, one), ...oneOf(random, [{ from: near(one.at), to: undefined }, { to: near(one.ends), from: undefined }]) }; // prettier-ignore
  }
  return {};
}
/** One thing to ask for. */
export function askFor(project: Project, random: Random): { readonly do: string } & Record<string, unknown> {
  const few = project.layers.flatMap(({ items }) => items).length < 5 && random() < 0.5;
  // Few have points, and those that do are soon gone again.
  const pointed = project.layers.some(({ items }) => items.some((one) => marksOf(one, 'place', project.frame).length));
  const changed = project.layers.some(({ items }) => items.some(({ effects }) => effects.length));
  const [zoomed, drawn] = (['zooms', 'marks'] as const).map((of) => project.layers.some(({ items }) => items.some((one) => one[of]))); // prettier-ignore
  const id = pointed && random() < 0.12 ? 'remove_point' : changed && random() < 0.03 ? 'remove_effect' : captionsIn(project).length && random() < 0.03 ? 'caption' : zoomed && random() < 0.03 ? 'remove_zoom' : drawn && random() < 0.03 ? 'remove_mark' : firstEmpty(project) && random() < 0.1 ? 'fill' : filesToHear(project).length && random() < 0.04 ? 'begin_captions' : turnsIn(project).length && random() < 0.2 ? 'cuts_to_music' : random() < 0.02 ? 'line_up' : oneOf(random, few ? (['add', 'add', 'card', 'script', 'film'] as const) : (Object.keys(DOINGS) as DoingId[])); // prettier-ignore
  return {
    ...inputFor(project, id, DOINGS[id].takes, random),
    ...aimed(project, id, random),
    do: random() < 0.005 ? 'nothing' : id,
  };
}
/** What is no list of things to do at all. */
export const nonsense = (random: Random): unknown =>
  oneOf(random, [
    undefined,
    ...JUNK,
    [null],
    [[]],
    [{ do: 1 }],
    [{ do: 'constructor' }],
    [{ do: 'move', __proto__: 1 }],
  ]);
