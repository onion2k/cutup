/**
 * The colours of a whole video: one look over all of its pictures, and its clips evened out, so that those of other days or
 * other cameras look like one video. Neither is put on any item. Both are worked out, by `gradingOf` alone, from what the
 * project says once, so that a clip that is added later has them too. Cards are left as they are, as their colours are the pack's.
 *
 * All of it is done by one shader, `Grade`, by its settings. A look is kept as those, and not by a name, so that a video goes
 * on looking as it did whatever is ready-made here later.
 */
import { seenIn } from './recordings';
import { filesOf } from './project';
import { STOP, type Graded, type Item, type Look, type Media, type Project, type Tone } from './project';

export const GRADE = 'Grade';
/** Every number that `Grade` has, where it changes nothing. As it is put on by hand it has a look of its own. */
export const NEUTRAL: Look['settings'] = {
  ...{ exposure: 0, warmth: 0, tint: 0, contrast: 0, saturation: 0 },
  ...{ shadows_x: 0, shadows_y: 0, midtones_x: 0, midtones_y: 0, highlights_x: 0, highlights_y: 0 },
  ...{ curve_black: 0, curve_dark: 0, curve_light: 0, curve_white: 0 },
};
const grade = (name: string, settings: Look['settings']) => ({ name, settings: { ...NEUTRAL, ...settings } });
/** The looks that are ready-made. Whoever has put one on keeps its settings, so these can be changed. */
export const GRADES = {
  warm: grade('Warm', { exposure: 0.15, warmth: 0.35, saturation: 0.08, highlights_x: 0.15, highlights_y: 0.1 }),
  cool: grade('Cool', { warmth: -0.35, contrast: 0.12, shadows_x: -0.12, shadows_y: -0.16 }),
  crisp: grade('Crisp', { exposure: 0.2, contrast: 0.4, saturation: 0.18, curve_dark: -0.02, curve_light: 0.03 }),
  faded: grade('Faded', { contrast: -0.1, saturation: -0.25, warmth: 0.08, curve_black: 0.1, curve_dark: 0.03, curve_white: -0.07 }), // prettier-ignore
  film: grade('Teal and orange', { contrast: 0.25, saturation: 0.06, shadows_x: -0.4, shadows_y: -0.12, highlights_x: 0.34, highlights_y: 0.2 }), // prettier-ignore
  golden: grade('Golden hour', { exposure: 0.25, warmth: 0.55, contrast: 0.1, saturation: 0.12, midtones_x: 0.18, midtones_y: 0.12, curve_black: 0.03 }), // prettier-ignore
  night: grade('Night', { exposure: -0.9, warmth: -0.55, contrast: 0.2, saturation: -0.3, shadows_x: -0.2, shadows_y: -0.35 }), // prettier-ignore
  mono: grade('Black and white', { contrast: 0.3, saturation: -1 }),
} as const;
export type GradeId = keyof typeof GRADES;
export const GRADE_IDS = Object.keys(GRADES) as GradeId[];
/** The same with what each is called, for whoever chooses. */
export const allGrades = GRADE_IDS.map((id) => [id, GRADES[id].name] as const);
export const isGradeId = (value: string): value is GradeId => Object.hasOwn(GRADES, value);
/** What a project says that wants none though its pack has one. */
export const NO_GRADE: Graded = { id: 'none', settings: {}, strength: 0 };

export const gradeBy = (id: GradeId, strength = 1): Graded => ({ id: GRADE, settings: GRADES[id].settings, strength });
/** Which of those that are ready-made it is, however strong, or nothing where it is one of somebody's own. */
export const gradeNamed = (look: Look | undefined): GradeId | undefined =>
  look?.id === GRADE ? GRADE_IDS.find((id) => sameSettings(GRADES[id].settings, look.settings)) : undefined;
const sameSettings = (a: Look['settings'], b: Look['settings']): boolean =>
  Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([key, value]) => b[key] === value);
const same = (a: Graded | undefined, b: Graded | undefined): boolean =>
  a === b || (!!a && !!b && a.id === b.id && a.strength === b.strength && sameSettings(a.settings, b.settings));

/** The look over all of a video, as it says itself, or else as its pack does. */
export function gradeOf({ grade, pack }: Pick<Project, 'grade' | 'pack'>): Graded | undefined {
  const its = grade ?? pack?.grade;
  return its && its.id !== NO_GRADE.id ? its : undefined;
}
/** Puts a look over all of it, or none. What its pack says anyway is left to that. */
export function setGrade(project: Project, to: Graded | undefined): Project {
  const { grade: was, ...rest } = project;
  if (to && !isGrade(to)) return project;
  const grade = same(to, project.pack?.grade) ? undefined : (to ?? NO_GRADE);
  if (same(grade, was)) return project;
  return grade ? { ...rest, grade } : rest;
}
/** Whether it is one that would be read again as it is. */
export const isGrade = ({ settings, strength }: Graded): boolean =>
  strength >= 0 && strength <= 1 && Object.values(settings).every(Number.isFinite);

/** Has all clips evened out with each other, or to look like one of them, or left as they are. */
export function setEvened(project: Project, to: { readonly to?: string } | undefined): Project {
  const { evened: was, ...rest } = project;
  if (to?.to !== undefined && !project.media.some(({ id, kind }) => id === to.to && kind === 'video')) return project;
  if (!!to === !!was && to?.to === was?.to) return project;
  return to ? { ...rest, evened: to.to === undefined ? {} : { to: to.to } } : rest;
}
/** Has the colours of one item left as they are, by the look and by evening out alike, or no longer. */
export function setUngraded(project: Project, id: string, is: boolean): Project {
  const item = project.layers.flatMap(({ items }) => items).find((one) => one.id === id);
  if (!item || !takesGrade(item) || !!item.ungraded === is) return project;
  const rest = { ...item };
  delete rest.ungraded;
  const next: Item = is ? { ...rest, ungraded: true } : rest;
  return { ...project, layers: project.layers.map((layer) => layer.items.includes(item) ? { ...layer, items: layer.items.map((one) => (one === item ? next : one)) } : layer) }; // prettier-ignore
}
/** Whether it is something that was filmed or drawn, and no card. */
export const takesGrade = ({ what }: Item): boolean => what.kind === 'video' || what.kind === 'image';

// How a clip is measured. It is by the same sums as `Grade.glsl` does them, so that what is measured is put right by its settings.

/** As light as a value of 0 to 255 is, by how much light there is. */
const LIGHT = Float64Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);
/** How far it is from half as light as can be, each step being twice as light, or half, where it is dark. */
const stops = (light: number): number => {
  const held = Math.max(1e-4, Math.min(1 - 1e-4, light));
  return Math.log2(held / (1 - held));
};
const middle = (all: number[]): number => {
  all.sort((a, b) => a - b);
  const half = all.length >> 1;
  return all.length % 2 ? all[half]! : (all[half - 1]! + all[half]!) / 2;
};
/** What is as dark as this is a bar at the side, or nothing. */
const BLACK = 8;
/** What is nearly grey is what a light has coloured, and not a thing of that colour, as wood is. How far its parts lie apart at most, beside the lightest of them. */
const GREYISH = 0.3;
/** How much of it has to be so for its colour to be known. */
const ENOUGH = 0.04;

/** How light a clip is and which way its colours lean, by the dots of some pictures of it, four numbers to each. */
export function toneOf(pictures: readonly ArrayLike<number>[]): Tone | undefined {
  const [lights, greys]: [number[], number[][]] = [[], [[], [], []]];
  for (const dots of pictures)
    for (let i = 0; i + 3 < dots.length; i += 4) {
      const [r, g, b] = [dots[i]!, dots[i + 1]!, dots[i + 2]!];
      const [least, most] = [Math.min(r, g, b), Math.max(r, g, b)];
      if (most <= BLACK) continue;
      lights.push(0.2126 * LIGHT[r]! + 0.7152 * LIGHT[g]! + 0.0722 * LIGHT[b]!);
      if (most - least <= GREYISH * most && most > 40 && least < 235) [r, g, b].forEach((one, part) => greys[part]!.push(LIGHT[one]!)); // prettier-ignore
    }
  if (!pictures.length) return undefined;
  if (!lights.length) return { light: Math.round(stops(0) * STOP) };
  const whole = (stops: number) => Math.round(stops * STOP) + 0;
  const light = whole(stops(middle(lights)));
  if (greys[0]!.length < lights.length * ENOUGH) return { light };
  const [r, g, b] = greys.map((all) => stops(middle(all))) as [number, number, number];
  return { light, warmth: whole((r - b) / 2), tint: whole((r + b) / 2 - g) };
}

/** The clips that are seen somewhere where their colours are not to be left alone. */
export function evenable({ layers, media }: Pick<Project, 'layers' | 'media'>): readonly Media[] {
  const seen = new Set(layers.flatMap(({ items }) => items.flatMap((item) => (item.what.kind === 'video' && !item.ungraded ? filesOf(item) : [])))); // prettier-ignore
  return media.filter(({ id }) => seen.has(id));
}
/** Those that have to be measured before they can be evened out. */
export const unmeasured = (project: Project): readonly Media[] =>
  project.evened
    ? project.media.filter((one) => !one.tone && (one.id === project.evened!.to || evenable(project).includes(one)))
    : [];
/** Puts in what was measured of some of its files. */
export function putTones(project: Project, tones: ReadonlyMap<string, Tone>): Project {
  if (!project.media.some(({ id, kind, tone }) => kind === 'video' && !tone && tones.has(id))) return project;
  const media = project.media.map((one) => one.kind === 'video' && !one.tone && tones.has(one.id) ? { ...one, tone: tones.get(one.id)! } : one); // prettier-ignore
  return { ...project, media };
}

/** As far as each is ever put right, in hundredths of a stop, so that what was meant to be dark stays darker. */
const FAR = { light: 150, warmth: 50, tint: 35 } as const;
/** One that is farther off than this is another kind of picture, such as what is on a screen, and is left alone. A guess. */
export const OTHER = 300;
/** Colours that lie farther apart than this are those of the place, and of no camera or lamp, and are left as they are. A guess. */
const PLACE = 120;
/** How light a clip is that is lit as most are: the middle of it as light as the grey card of a photographer, 18%. */
const USUAL = Math.round(stops(0.18) * STOP);
/** Less than this is not seen. */
const LITTLE = 3;

/** The most of them that are of one kind, by how near they are to one of them. The middle of all would lie between two kinds, and be neither. */
function alike(tones: readonly Tone[]): readonly Tone[] {
  const groups = tones.map(({ light }) => tones.filter((one) => Math.abs(one.light - light) <= OTHER));
  return groups.reduce((most, one) => (one.length > most.length ? one : most), []);
}
/** What each clip is to become: as light as the better lit half of them, or one at night would have all others darker, and of the colours in the middle of all. */
function target(project: Project): Tone | undefined {
  const { evened, media } = project;
  if (!evened) return undefined;
  const one = media.find(({ id }) => id === evened.to);
  if (one) return one.tone;
  const tones = alike(evenable(project).flatMap(({ tone }) => tone ?? []));
  if (!tones.length) return undefined;
  const of = (key: 'warmth' | 'tint') => {
    const all = tones.flatMap((tone) => tone[key] ?? []);
    return all.length ? middle(all) : undefined;
  };
  const [warmth, tint] = [of('warmth'), of('tint')];
  const lit = tones.map(({ light }) => light).sort((a, b) => Math.abs(a - USUAL) - Math.abs(b - USUAL));
  const light = middle(lit.slice(0, Math.ceil(lit.length / 2)));
  return { light, ...(warmth === undefined || tint === undefined ? {} : { warmth, tint }) };
}
/** What is done to a clip to have it look like the others, `other` where it is too unlike them, or nothing. */
export function eveningOf(project: Project, media: string): Look | 'other' | undefined {
  const [to, its] = [target(project), project.media.find(({ id }) => id === media)?.tone];
  if (!to || !its) return undefined;
  if (Math.abs(to.light - its.light) > OTHER) return 'other';
  const by = (key: keyof Tone) => {
    const [a, b] = [to[key], its[key]];
    const apart = a === undefined || b === undefined || (key !== 'light' && Math.abs(a - b) > PLACE);
    const off = apart ? 0 : Math.max(-FAR[key], Math.min(FAR[key], a - b));
    return Math.abs(off) < LITTLE ? 0 : off / STOP;
  };
  const [exposure, warmth, tint] = [by('light'), by('warmth'), by('tint')];
  return exposure || warmth || tint ? { id: GRADE, settings: { ...NEUTRAL, exposure, warmth, tint } } : undefined;
}

type Effects = readonly (Look & { readonly strength: number })[];
/** What was worked out of a project, as it is asked for with every frame. */
const known = new WeakMap<Project, Map<string, Effects>>();
/** What is done to the colours of an item by what is said of all the video, after its own effects. */
export function gradingOf(project: Project, item: Item): Effects {
  if (item.ungraded || !takesGrade(item) || !('media' in item.what)) return [];
  const all = known.get(project) ?? new Map<string, Effects>();
  known.set(project, all);
  const { kind, media } = item.what;
  const was = all.get(media);
  if (was) return was;
  const evening = kind === 'video' ? eveningOf(project, media) : undefined;
  const over = gradeOf(project);
  const its: Effects = [
    ...(typeof evening === 'object' ? [{ ...evening, strength: 1 }] : []),
    ...(over?.strength ? [over] : []),
  ];
  all.set(media, its);
  return its;
}
/** What does all that, by which it can be made ready before it is first seen. */
export function gradersIn(project: Project): readonly Pick<Look, 'id'>[] {
  const over = gradeOf(project);
  return [...(project.evened ? [{ id: GRADE }] : []), ...(over ? [over] : [])];
}
/** The project as it is seen, with all of that among the effects of its items, for one that is to have fewer of them. */
export function baked(project: Project): Project {
  if (!gradeOf(project) && !project.evened) return project;
  const rest = { ...project };
  delete rest.grade;
  delete rest.evened;
  const layers = project.layers.map((layer) => ({ ...layer, items: layer.items.map((item) => {
    const more = gradingOf(project, seenIn(project, item));
    return more.length ? { ...item, effects: [...item.effects, ...more] } : item;
  }) })); // prettier-ignore
  return { ...rest, layers, ...(project.pack?.grade ? { grade: NO_GRADE } : {}) };
}
