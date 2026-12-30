/** What there is to make of a value that anyone could have written, for whatever reads one: `reading.ts`, `look.ts` and `brief.ts`. */
import { isName } from './pack';

export type Loose = Readonly<Record<string, unknown>>;
export const loose = (value: unknown): Loose | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Loose) : undefined;
export const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);
export const textOf = (value: unknown): string | undefined =>
  typeof value === 'string' ? value.slice(0, 200) : undefined;
/** The name of a shader, a style or a setting. */
export const nameOf = (value: unknown): string | undefined => (isName(value) ? value : undefined);
