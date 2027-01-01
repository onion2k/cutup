/**
 * A transition or an effect as it is written in its file. A transition is by the contract of gl-transitions, `vec4
 * transition(vec2 uv)`, and an effect by one like it, `vec4 effect(vec2 uv)`; `compositor.ts` has what each is given. What
 * can be chosen is said in the comments that library uses, so that each is one file, and nothing beside it.
 *
 *     // Name: Whip pan
 *     // Author: gre
 *     // Group: Fast          under which of `GROUPS` it is found
 *     // Alpha: straight       where it works on colours not yet multiplied by how solid they are
 *     // Passes: 2             for an effect that is run again on what it made, with `pass` 0 and then 1
 *     // Levels: on            for one that asks `getSoft` for the average of what lies about a place
 *     // @range(0, 1) Length of the motion blur at full speed
 *     uniform float blur; // = 0.4
 *
 * A `@wheel` is a place on a wheel of colours, no colour being in its middle, and a `@curve(least, most)` how far four points
 * of one are moved. Each number of a setting is one of its own in a project: `blur`, or `direction_x` and `direction_y`.
 */
import type { Look } from '../core/project';

/** What a setting is, for whoever shows it, and for keeping what is read of a project to what the shader can take. */
export type Kind = 'number' | 'whole' | 'switch' | 'direction' | 'spot' | 'colour' | 'wheel' | 'curve';
const TYPES = { float: 1, int: 1, bool: 1, vec2: 2, vec3: 3, vec4: 4 } as const;
type Type = keyof typeof TYPES;

export interface Setting {
  /** As the shader has it. */
  readonly name: string;
  readonly type: Type;
  readonly kind: Kind;
  readonly words: string;
  readonly least: number;
  readonly most: number;
  /** For a number, how far apart those there are to choose lie. For a direction, how many there are. */
  readonly step: number | undefined;
  /** What each number of it goes by in a project, and what it is where nothing was chosen. */
  readonly keys: readonly string[];
  readonly usual: readonly number[];
}
export interface Shader {
  readonly kind: 'transition' | 'effect';
  readonly id: string;
  readonly name: string;
  readonly by: string;
  readonly group: string;
  readonly straight: boolean;
  readonly passes: number;
  readonly levels: boolean;
  readonly settings: readonly Setting[];
  readonly source: string;
}

/** What they are found under, in this order. */
export const GROUPS: Readonly<Record<Shader['kind'], readonly string[]>> = {
  transition: ['Simple', 'Shapes', 'Fast', 'Light', 'Water, fire and air', 'In 3D', 'Space and illusions', 'Glitch and print'], // prettier-ignore
  effect: ['Colour', 'Show, hide and sharpen', 'Light', 'Glass and water', 'Drawn and made', 'Camera and screen'],
};

const PARTS: Partial<Record<Kind, readonly string[]>> = {
  direction: ['x', 'y'],
  spot: ['x', 'y'],
  colour: ['r', 'g', 'b', 'a'],
  wheel: ['x', 'y'],
  curve: ['black', 'dark', 'light', 'white'],
};
const MARKS: Record<string, Kind> = {
  switch: 'switch',
  direction: 'direction',
  spot: 'spot',
  color: 'colour',
  wheel: 'wheel',
  curve: 'curve',
};

const UNIFORM = /^\/\/ @(\w+)(?:\(([^)]*)\))? (.+)\nuniform (\w+) (\w+); *\/\/ *= *(.+)$/gm;

/** Throws where a file is not written so, which a test finds before anybody else does. */
export function shaderFrom(id: string, source: string, kind: Shader['kind'] = 'transition'): Shader {
  const said = (what: string) => new RegExp(`^// ${what}: (.+)$`, 'm').exec(source)?.[1]?.trim();
  const [name, by] = [said('Name'), said('Author')];
  if (!name || !by) throw new Error(`${id} does not say its name and author.`);
  const settings = [...source.matchAll(UNIFORM)].map(([, mark, inside, words, type, name, usual]): Setting => {
    if (!mark || !words || !name || !usual || !type || !Object.hasOwn(TYPES, type)) throw new Error(`${id}: ${name}`);
    const its = type as Type;
    const numbers = (inside ?? '').split(',').filter(Boolean).map(Number);
    const kind = mark === 'range' ? (type === 'int' || numbers[2] === 1 ? 'whole' : 'number') : MARKS[mark];
    if (!kind) throw new Error(`${id}: ${mark} is no kind of setting.`);
    const values = usual.trim().replace(/^vec\d|[()]/g, '').replace('true', '1').replace('false', '0').split(',').map(Number); // prettier-ignore
    if (values.length !== TYPES[its] || !values.every(Number.isFinite)) throw new Error(`${id}: ${name} = ${usual}`);
    const [least = 0, most = 1] =
      mark === 'range' || mark === 'curve' ? numbers : kind === 'direction' || kind === 'wheel' ? [-1, 1] : [];
    const keys = PARTS[kind]?.slice(0, values.length).map((part) => `${name}_${part}`) ?? [name];
    const step = mark === 'range' ? numbers[2] : kind === 'direction' ? numbers[0] : undefined;
    return { name, type: its, kind, words, least, most, step, keys, usual: values };
  });
  const uniforms = source.match(/^\s*uniform /gm)?.length ?? 0;
  if (uniforms !== settings.length) throw new Error(`${id} has a uniform that says nothing of what it can be.`);
  const passes = Number(said('Passes') ?? 1);
  if (!new RegExp(`vec4 ${kind}\\s*\\(`).test(source)) throw new Error(`${id} is no ${kind}.`);
  return { kind, id, name, by, group: said('Group') ?? '', straight: said('Alpha') === 'straight', passes, levels: said('Levels') === 'on', settings, source }; // prettier-ignore
}

/** What a shader is given for one of its settings, whatever a project says: within its limits, and never no direction. */
export function valuesOf(setting: Setting, chosen: Look['settings']): readonly number[] {
  const { keys, usual, least, most, kind, step } = setting;
  const values = keys.map((key, i) => {
    const value = chosen[key] ?? usual[i]!;
    const held = Math.max(least, Math.min(most, Number.isFinite(value) ? value : usual[i]!));
    return kind === 'whole' || kind === 'switch' ? Math.round(held) : held;
  });
  if (kind !== 'direction') return values;
  const [x, y] = Math.hypot(...values) < 1e-3 ? (usual as [number, number]) : (values as [number, number]);
  if (!step) return [x, y];
  const angle = (Math.round((Math.atan2(y, x) / (2 * Math.PI)) * step) / step) * 2 * Math.PI;
  // A direction straight up has nothing at all of right or left in it.
  return [Math.cos(angle), Math.sin(angle)].map((one) => Math.round(one * 1e6) / 1e6 + 0);
}
