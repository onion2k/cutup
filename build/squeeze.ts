/**
 * A shader as short as it can be written, for the build: without what is only for whoever reads it, and with short names for all
 * that is its own. What `shaderFrom` reads is kept, as are the names that a shader shares with what `compositor.ts` puts round
 * it. A name goes to one other all through a file, so that whatever hid another before still does.
 */
const TYPES = 'void|bool|int|uint|float|[biu]?vec[234]|mat[234](?:x[234])?|sampler2D';
const SHARED = /^(main|transition|effect|progress|ratio|strength|seconds|dots|pass|get[A-Z]\w*|cut_\w+|gl_\w+)$/;
/** What the language has. One of them may be the name of something of a shader's own as well, which then keeps it. */
export const THEIRS = /^(radians|degrees|a?(sin|cos|tan)h?|pow|exp2?|log2?|sqrt|inversesqrt|abs|sign|floor|trunc|round(Even)?|ceil|fract|mod|modf|min|max|clamp|mix|(smooth)?step|isnan|isinf|length|distance|dot|cross|normalize|faceforward|reflect|refract|transpose|inverse|determinant|(less|greater)Than(Equal)?|(notE|e)qual|any|all|not|texture\w*|texelFetch|dFdx|dFdy|fwidth|float\w+To\w+|u?intBitsToFloat)$/; // prettier-ignore
const READ = /^(uniform |\/\/ @|\/\/ (Name|Author|Group|Alpha|Passes|Levels): )/;
const WORD = /[A-Za-z_]\w*/g;
const LETTERS = [...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'];

/** What is given a name after a type: `a = f(b, c), d[2]`, up to where that ends. */
function namesIn(said: string): string[] {
  const parts = [''];
  let depth = 0;
  for (const letter of said) {
    if ('([{'.includes(letter)) depth++;
    if (')]}'.includes(letter) && --depth < 0) break;
    if (letter === ',' && !depth) parts.push('');
    else parts[parts.length - 1] += letter;
  }
  return parts.flatMap((part) => /^\s*(\w+)\s*(?:$|[=[(])/.exec(part)?.[1] ?? []);
}

export function squeezed(source: string): string {
  const lines = source.split('\n').map((line) => (READ.test(line) ? line : line.replace(/\/\/.*/, '').trim()));
  const read = lines.filter((line) => READ.test(line));
  let code = lines
    .filter((line) => line && !READ.test(line))
    .map((line) => (line.startsWith('#') ? `\n${line}\n` : line))
    .join(' ');

  const structs = [...code.matchAll(/\bstruct (\w+)/g)].map(([, name]) => name!);
  const types = [TYPES, ...structs].join('|');
  const own = new Set(structs);
  for (const [, said] of code.matchAll(new RegExp(`\\b(?:${types})\\s+(?=(\\w[^;{]*))`, 'g')))
    for (const name of namesIn(said!)) own.add(name);
  // What is asked for after a dot may be one of theirs, and is left as it is, as is what anybody else knows of.
  for (const [, name] of code.matchAll(/\.([A-Za-z_]\w*)/g)) own.delete(name!);
  const taken = new Set([...(code.match(WORD) ?? []), 'do', 'if', 'in']);
  for (const line of read) {
    const name = /^uniform \w+ (\w+)/.exec(line)?.[1];
    if (!name) continue;
    own.delete(name);
    taken.add(name);
  }
  const free = [...LETTERS, ...LETTERS.flatMap((a) => LETTERS.map((b) => a + b))].filter((name) => !taken.has(name));
  const type = new RegExp(`^(?:${TYPES})$`);
  const long = [...own].filter(
    (name) => name.length > 1 && !SHARED.test(name) && !THEIRS.test(name) && !type.test(name),
  );
  const short = new Map(long.map((name, i) => [name, free[i] ?? name]));
  code = code
    .replace(/(\.?)\b([A-Za-z_]\w*)/g, (all, dot: string, name: string) => (dot ? all : (short.get(name) ?? name)))
    .replace(/(?<![\w.])(\d+)\.0+(?![\de])/g, '$1.')
    .replace(/(?<![\w.])0\.(?=\d)/g, '.')
    .split('\n')
    .map((line) =>
      (line.startsWith('#')
        ? line
        : line
            .replace(/\s+/g, ' ')
            .replace(/([-+]) (?=\1)/g, '$1\0')
            .replace(/ ?([-+*/=<>,;(){}?:&|!]) ?/g, '$1')
            .replaceAll('\0', ' ')
      ).trim(),
    )
    .filter(Boolean)
    .join('\n');
  return [...read, code].join('\n');
}
