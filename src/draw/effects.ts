/** Every effect there is: each file in `effects/`, by its name, which is its id in a project. One that is not known does nothing. */
import type { Project } from '../core/project';
import { shaderFrom, type Shader } from './shader';

const files = import.meta.glob<string>('./effects/*.glsl', { query: '?raw', import: 'default', eager: true });

export const EFFECTS: ReadonlyMap<string, Shader> = new Map(
  Object.entries(files).map(([path, source]) => {
    const id = /([^/]+)\.glsl$/.exec(path)![1]!;
    return [id, shaderFrom(id, source, 'effect')];
  }),
);
/** The ids of those that a project goes by and that are not known here. */
export function unknownEffects({ layers }: Project): string[] {
  const all = new Set(layers.flatMap(({ items }) => items.flatMap(({ effects }) => effects.map(({ id }) => id))));
  return [...all].filter((id) => !EFFECTS.has(id));
}
