/** Every transition there is: each file in `transitions/`, by its name in gl-transitions, which is its id in a project. */
import { USUAL_TRANSITION, type Project } from '../core/project';
import { shaderFrom, type Shader } from './shader';

const files = import.meta.glob<string>('./transitions/*.glsl', { query: '?raw', import: 'default', eager: true });

export const TRANSITIONS: ReadonlyMap<string, Shader> = new Map(
  Object.entries(files).map(([path, source]) => {
    const id = /([^/]+)\.glsl$/.exec(path)![1]!;
    return [id, shaderFrom(id, source)];
  }),
);
/** The one asked for, or a plain fade in place of one that is not known here. */
export const transitionBy = (id: string): Shader => TRANSITIONS.get(id) ?? TRANSITIONS.get(USUAL_TRANSITION.id)!;

/** The ids of those that a project goes by and that are not known here. */
export function unknownTransitions({ layers }: Project): string[] {
  const all = new Set(layers.flatMap(({ items }) => items.flatMap(({ transition }) => transition?.id ?? [])));
  return [...all].filter((id) => !TRANSITIONS.has(id));
}
