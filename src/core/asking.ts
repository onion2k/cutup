/**
 * What an assistant asks for, read as if anyone had written it. Each thing that can be asked for says what it takes, and by that
 * alone it is described to whoever asks, checked as it comes, and made up at random by the fuzzer. What is not as it was
 * described is refused in words that say how it can be put right, as whoever asked can see nothing else.
 */

/** Thrown with the words for whoever asked, and caught where the asking came in. */
export class Refused extends Error {}
export function refuse(words: string): never {
  throw new Refused(words);
}

interface Said {
  readonly words: string;
  readonly needed?: true;
}
export type Field = Said &
  (
    | { readonly is: 'text'; readonly most?: number }
    | { readonly is: 'texts' }
    | { readonly is: 'number'; readonly least: number; readonly most: number }
    /** A moment of the video, or a length, in seconds. */
    | { readonly is: 'seconds' }
    | { readonly is: 'choice'; readonly of: readonly string[] }
    | { readonly is: 'flag' }
    /** Texts, or numbers, each by its name. */
    | { readonly is: 'words' }
    | { readonly is: 'numbers' }
    /** Each a thing of its own, by what it takes. */
    | { readonly is: 'list'; readonly of: Takes; readonly most: number }
  );
export type Takes = { readonly [name: string]: Field };

type Value<F> = F extends { is: 'text' }
  ? string
  : F extends { is: 'texts' }
    ? readonly string[]
    : F extends { is: 'number' | 'seconds' }
      ? number
      : F extends { is: 'choice'; of: readonly (infer One)[] }
        ? One
        : F extends { is: 'flag' }
          ? boolean
          : F extends { is: 'words' }
            ? Readonly<Record<string, string>>
            : F extends { is: 'numbers' }
              ? Readonly<Record<string, number>>
              : F extends { is: 'list'; of: infer T }
                ? readonly Given<T>[]
                : never;
export type Given<T> = {
  readonly [K in keyof T as T[K] extends { needed: true } ? K : never]: Value<T[K]>;
} & { readonly [K in keyof T as T[K] extends { needed: true } ? never : K]?: Value<T[K]> };

/** The longest that a moment can be, which is that of a video. */
export const MOST_SECONDS = 300;
const MOST_TEXTS = 300;
export const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
/** What anyone gave, short enough to be said back. */
export const shown = (value: unknown): string => {
  const text = JSON.stringify(value) ?? String(value);
  return text.length > 60 ? `${text.slice(0, 57)}…` : text;
};
/** All there are, as far as anyone would read. */
export const listed = (all: readonly string[], most = 40): string =>
  all.length ? `${all.slice(0, most).join(', ')}${all.length > most ? ` and ${all.length - most} more` : ''}` : 'none';

function valueOf(name: string, field: Field, value: unknown): unknown {
  const not = (what: string): never => refuse(`${name} is to be ${what}, and not ${shown(value)}.`);
  const numbered = (value: unknown, least: number, most: number, what: string) =>
    typeof value === 'number' && value >= least && value <= most ? value + 0 : not(`${what} from ${least} to ${most}`);
  switch (field.is) {
    case 'text':
      if (typeof value !== 'string') return not('text');
      if (field.most !== undefined && value.length > field.most)
        return refuse(`${name} has ${value.length} letters, and there is room for ${field.most}.`);
      return value;
    case 'texts':
      return Array.isArray(value) && value.length <= MOST_TEXTS && value.every((one) => typeof one === 'string')
        ? value
        : not('a list of texts');
    case 'number':
      return numbered(value, field.least, field.most, 'a number');
    case 'seconds':
      return numbered(value, 0, MOST_SECONDS, 'a number of seconds');
    case 'choice':
      return typeof value === 'string' && field.of.includes(value) ? value : not(`one of ${field.of.join(', ')}`);
    case 'flag':
      return typeof value === 'boolean' ? value : not('true or false');
    case 'words':
      return isObject(value) && Object.values(value).every((one) => typeof one === 'string')
        ? value
        : not('texts by their names');
    case 'numbers':
      return isObject(value) && Object.values(value).every(Number.isFinite) ? value : not('numbers by their names');
    case 'list':
      if (!Array.isArray(value)) return not('a list');
      if (value.length > field.most) return refuse(`${name} has ${value.length}, and there can be ${field.most}.`);
      return value.map((one, i) => given(field.of, one, `${name}, number ${i + 1}, `));
  }
}
/** What was asked with, as it was described, or `Refused`. */
export function given<const T extends Takes>(takes: T, input: unknown, where = ''): Given<T> {
  const its = input ?? {};
  if (!isObject(its)) return refuse(`${where}takes things by their names: ${listed(Object.keys(takes))}.`);
  const odd = Object.keys(its).filter((name) => !Object.hasOwn(takes, name));
  if (odd.length) refuse(`${where}${listed(odd.map(shown), 5)} is not known. There is: ${listed(Object.keys(takes))}.`);
  const all = Object.entries(takes).flatMap(([name, field]) => {
    const value = Object.hasOwn(its, name) ? its[name] : undefined;
    if (value !== undefined && value !== null) return [[name, valueOf(where + name, field, value)] as const];
    return field.needed ? refuse(`${where}${name} is missing: ${field.words}.`) : [];
  });
  return Object.fromEntries(all) as Given<T>;
}

/** The same as a JSON schema, by which assistants are told of what they call. */
export function schemaOf(takes: Takes): Record<string, unknown> {
  const of = (field: Field): Record<string, unknown> => {
    switch (field.is) {
      case 'text':
        return { type: 'string', ...(field.most ? { maxLength: field.most } : {}) };
      case 'texts':
        return { type: 'array', items: { type: 'string' } };
      case 'number':
        return { type: 'number', minimum: field.least, maximum: field.most };
      case 'seconds':
        return { type: 'number', minimum: 0, maximum: MOST_SECONDS };
      case 'choice':
        return { type: 'string', enum: field.of };
      case 'flag':
        return { type: 'boolean' };
      case 'words':
        return { type: 'object', additionalProperties: { type: 'string' } };
      case 'numbers':
        return { type: 'object', additionalProperties: { type: 'number' } };
      case 'list':
        return { type: 'array', maxItems: field.most, items: schemaOf(field.of) };
    }
  };
  const needed = Object.entries(takes).flatMap(([name, field]) => (field.needed ? [name] : []));
  return {
    type: 'object',
    properties: Object.fromEntries(Object.entries(takes).map(([name, field]) => [name, { ...of(field), description: field.words }])), // prettier-ignore
    ...(needed.length ? { required: needed } : {}),
    additionalProperties: false,
  };
}
