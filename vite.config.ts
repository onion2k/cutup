import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, renameSync, rmSync } from 'node:fs';
import { promisify } from 'node:util';
import { deflateRawSync } from 'node:zlib';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** The headers that are sent with every page, so that the built site is tried under them. */
function liveHeaders(): Record<string, string> {
  const section = readFileSync('netlify.toml', 'utf8')
    .split('[[headers]]')
    .find((part) => part.includes('for = "/*"'));
  return Object.fromEntries(
    [...(section ?? '').matchAll(/^ +([A-Z][\w-]+) = "(.*)"$/gm)].map(([, name, value]) => [name!, value!]),
  );
}

/** Shaders without what is only for whoever reads them, which is a third of them. What `shaderFrom` reads is kept. */
const shaders: Plugin = {
  name: 'shaders',
  apply: 'build',
  transform(code, id) {
    if (!id.endsWith('.glsl?raw')) return undefined;
    const source = JSON.parse(/^export default (".*")/s.exec(code)![1]!) as string;
    const lines = source
      .split('\n')
      .map((line) =>
        /^uniform /.test(line) ? line : line.replace(/\/\/(?! (Name|Author|Alpha|Passes|Levels):|\s@).*/, ''),
      )
      .map((line) =>
        line
          .trim()
          .replace(
            / ?([-+*/=<>,;(){}?:]) ?/g,
            line.startsWith('//') || line.startsWith('uniform') || line.startsWith('#') ? '$&' : '$1',
          ),
      )
      .filter(Boolean);
    return { code: `export default ${JSON.stringify(lines.join('\n'))}`, map: null };
  },
};

const scriptOf = (path: string) =>
  `export default '${deflateRawSync(readFileSync(path), { level: 9 }).toString('base64')}'`;
/** A file as a script that has its bytes, squeezed, as text. `bytesOf` in `src/voices/bytes.ts` makes them bytes again. */
const bytes: Plugin = {
  name: 'bytes',
  enforce: 'pre',
  load(id) {
    if (!id.endsWith('?bytes')) return undefined;
    return { code: scriptOf(id.slice(0, -'?bytes'.length)), map: null };
  },
};

/** What a voice reads its files by outside of a browser, which it never comes to here. */
const noFiles: Plugin = {
  name: 'no-files',
  apply: 'build',
  enforce: 'pre',
  resolveId: (id) => (id === 'node:fs' ? '\0no-files' : undefined),
  load: (id) => (id === '\0no-files' ? 'export {}' : undefined),
};

/** A model that is too much to keep with the code, at one commit of where it is given out, by what it does. */
interface Model {
  readonly does: string;
  readonly path: string;
  readonly url: string;
  readonly size: number;
  readonly sha256: string;
}
/** What hears words, 57 MB. Those that are as large have a name, by which `models` gives them out. */
const MODEL = {
  name: 'ears',
  does: 'hears words',
  path: 'models/ggml-base.en-q5_1.bin',
  url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-base.en-q5_1.bin',
  size: 59_721_011,
  sha256: '4baf70dd0d7c4247ba2b81fafd9c01005ac77c2f9ef064e00dcf195d0e2fdd2f',
};
/** What says all of the full voices, 65 MB, as Gradium gives it out. */
const FULL = {
  name: 'full',
  does: 'says the full voices',
  path: 'models/phonon-31m-en.q8.gguf',
  url: 'https://huggingface.co/gradium/phonon-31m-en/resolve/a924866d9e6e2ad91fc3c797d3ef28587f021026/model.q8.gguf',
  size: 64_512_352,
  sha256: 'a7d9aad2cd6dc66473f24a08bc6d2939030ef4d751ef82349361fbef3272dbae',
};
/** The voices beside Heart, some 6 MB each. */
const SPEAK: Readonly<Record<string, readonly [sha256: string, size: number]>> = {
  wren: ['9a48ecf23b295d7d1c6f5f59d87bcf88fa0b8d43b88d2f04bc77530e4b6b6340', 5753308],
  everly: ['a3a06359a091039a0e4a18822a93b9da7819b87e8ec8ef7be30cae32ad7b05ec', 5753308],
  hadley: ['585aea65fef7f6b7482b738da9810c60424c41d2ded416e558a21911ab01b4d4', 5753308],
  miles: ['6a7d64b949e11cc03d6997f723c6cc4c431a9d8e337efc41e0e7c796d89db54e', 5753308],
  trevor: ['44423ad1ebf9bbcd50fd10abc5b7718d26edecf2a7875eed0b32dfbbd4129055', 5753308],
  bryony: ['78e91f5027a260912d360632f7e72f5e1121b69f3a371a3b520a48c893e25c32', 5753308],
  maeve: ['ae22f81f29eef92d9908fff3b57ee1a293fd3a32de558bedc8768905005b4b90', 5753308],
  edwin: ['504402db4acb29f69e73247a8782b13d9ef22a881de94f53c2f6802c51f5d38c', 6914412],
  hugh: ['4d6e7ec992c973ef097fbc08b838367160708f6f1a1ce0ddc31eef086f94e328', 5753308],
};
/** What the full voices go by beside that: how each sounds, a quarter of a megabyte, and what is the same for all. */
const [ALL, EACH] = [
  'gradium/phonon-31m-en/resolve/a924866d9e6e2ad91fc3c797d3ef28587f021026',
  'gradium/phonon-voices/resolve/48cc4f312168a83651a71485b58640f09ad4bc36/voices',
];
const FULLS: Readonly<Record<string, readonly [from: string, sha256: string, size: number]>> = {
  'full-config': [`${ALL}/config.json`, 'b5d0f88353638370d94035b7d73d7d6577c0554d78f8d7ecfd40490aae39ae85', 4634],
  'full-letters': [
    `${ALL}/tokenizer.json`,
    '691a00068fa7b989f2f3e5ae5daa2d1a5bb319f2d5360deafcfb19a8bb6e7936',
    277_967,
  ],
  'hadley-full': [`${EACH}/bXwrkHhURL1VFJdG.safetensors`, 'a879938aa9a2df0a8220bdadef88137929f71e887bd91e7db205bd5fa11661d2', 256_136], // prettier-ignore
  'harper-full': [`${EACH}/4SZHfMpw-p46Ywgs.safetensors`, '6b3da6e2d796a20c51af892c482bd6509fb88267a221aff83c870843dee2a123', 256_136], // prettier-ignore
  'easton-full': [`${EACH}/LMDIYE0Oa377Qh6Z.safetensors`, '45c582673cb20edb04ddcca2b5a8865ddfb0a82599efadb269021e87d20fbdd4', 256_136], // prettier-ignore
  'miles-full': [`${EACH}/d9XCyhjo4JhkHF1d.safetensors`, 'eab20e4f159b48cfbc01b1885804e24f681f80e7a64f909182763a4e3361bee8', 256_136], // prettier-ignore
  'tilly-full': [`${EACH}/4rdlkbxRv4m3UQTW.safetensors`, '1825368996affd46d115dc77a8e3b0b07dbc375e86109f8e3db44897d842c079', 256_136], // prettier-ignore
};
function voiceModel(name: string): Model | undefined {
  const [does, one, full] = [`has the voice ${name}`, SPEAK[name], FULLS[name]];
  if (full) {
    const [from, sha256, size] = full;
    return { does, path: `models/${name}${/\.\w+$/.exec(from)![0]}`, url: `https://huggingface.co/${from}`, sha256, size }; // prettier-ignore
  }
  if (!one) return undefined;
  const [sha256, size] = one;
  const url = `https://huggingface.co/mesmertech/mesm-tts/resolve/ddaed5ab13f595e2913afa1915325c9ee3c14ed0/web/voices/${name}.pdn`;
  return { does, path: `models/${name}.pdn`, url, sha256, size };
}

/** Has a model where it is looked for, fetched if it never was. It is by curl, which goes by the proxies there are. */
async function fetched({ does, path, url, size, sha256 }: Model): Promise<void> {
  const isIt = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex') === sha256;
  if (existsSync(path)) {
    if (isIt(path)) return;
    throw new Error(`${path} is not the model that it ought to be. Delete it, and it is fetched again.`);
  }
  // To another name first, so that one cut short is never taken for it, whoever else is at it.
  const coming = `${path}.${process.pid}`;
  mkdirSync('models', { recursive: true });
  console.log(`Fetching the model that ${does}, ${Math.round(size / 1e6)} MB, once.`);
  try {
    await promisify(execFile)('curl', ['-sSfL', '--retry', '5', '-o', coming, url]);
    if (!isIt(coming)) throw new Error('what came is not what was asked for');
    renameSync(coming, path);
  } catch (error) {
    throw new Error(`The model that ${does} could not be fetched from ${url}: ${String(error)}`);
  } finally {
    rmSync(coming, { force: true });
  }
}
/** One after another, as whoever gives them out turns away many at once. One that failed is tried again when it is next wanted. */
const here = new Map<string, Promise<void>>();
let last: Promise<unknown> = Promise.resolve();
function modelHere(model: Model): Promise<void> {
  const is = here.get(model.path) ?? last.then(() => fetched(model));
  here.set(model.path, is);
  last = is.catch(() => here.delete(model.path));
  return is;
}

/** How much of a large model is in each script of it. */
const PART = 4_000_000;
/**
 * A large model as scripts of 4 MB, as the page may open no connection to fetch it by, and as one script of all of it would take
 * a browser, and the build, more than there is room for. It is not squeezed, as that would save a tenth and take long.
 */
const models: Plugin = {
  name: 'models',
  enforce: 'pre',
  // The last of its name is what the build calls the script.
  resolveId: (id) => (/^virtual:model\/(ears|full)(\/\1-\d+)?$/.test(id) ? `\0${id}` : undefined),
  async load(id) {
    if (!id.startsWith('\0virtual:model/')) return undefined;
    const its = [MODEL, FULL].find(({ name }) => name === id.split('/')[1])!;
    await modelHere(its);
    const which = /\d+$/.exec(id);
    if (!which) {
      const parts = Array.from({ length: Math.ceil(its.size / PART) }, (_, i) => {
        return `{ at: ${i * PART}, get: () => import('virtual:model/${its.name}/${its.name}-${i}') }`;
      });
      return { code: `export const size = ${its.size};\nexport const parts = [${parts.join(', ')}];`, map: null };
    }
    const bytes = Buffer.alloc(PART);
    const file = openSync(its.path, 'r');
    const length = readSync(file, bytes, 0, PART, Number(which[0]) * PART);
    closeSync(file);
    return { code: `export default '${bytes.toString('base64', 0, length)}'`, map: null };
  },
};

/** The model of a voice, as a script of its own, as those that are kept with the code are. */
const voices: Plugin = {
  name: 'voices',
  enforce: 'pre',
  resolveId: (id) => (id.startsWith('virtual:voice/') && voiceModel(id.split('/')[1]!) ? `\0${id}` : undefined),
  async load(id) {
    if (!id.startsWith('\0virtual:voice/')) return undefined;
    const its = voiceModel(id.split('/')[1]!)!;
    await modelHere(its);
    return { code: scriptOf(its.path), map: null };
  },
};

/** Phonon's own way to its engine, which the build would follow, and have 5 MB that nothing asks for: `full.ts` hands it over. */
const handed: Plugin = {
  name: 'handed',
  apply: 'build',
  enforce: 'pre',
  transform(code, id) {
    if (!id.includes('/phonon-tts/wasm/phonon_tts.js')) return undefined;
    const less = code.replace("new URL('phonon_tts_bg.wasm', import.meta.url)", 'undefined');
    if (less === code) throw new Error('Phonon asks for its engine in another way than it did.');
    return { code: less, map: null };
  },
};

export default defineConfig({
  plugins: [shaders, bytes, noFiles, models, voices, handed],
  // Relative, so that the built site works from any folder it is served from.
  base: './',
  // There is one script and nothing to load before it.
  // It makes 13 KB less of the scripts, squeezed, than what Vite has for it. A model is one long text, of which nothing is saved.
  build: {
    minify: 'terser',
    terserOptions: { compress: { passes: 2 } },
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 8000,
  }, // A voice is one, fetched as it is wanted.
  worker: { format: 'es', plugins: () => [bytes, noFiles, models, voices, handed] },
  preview: { headers: liveHeaders() },
  // Those of the browser's own decoders are run by vitest.browser.config.ts.
  test: {
    include: ['test/**/*.test.ts'],
    exclude: [
      ...['test/**/*.browser.test.ts', 'node_modules/**'],
      // Those that take a minute are for the full check alone.
      ...(process.env.SLOW ? [] : ['test/**/*.slow.test.ts']),
    ],
    // Its engine is a file that `bytes` makes a script of, which it does of no package that is left to node.
    server: { deps: { inline: ['phonon-tts'] } },
    testTimeout: 60_000,
  },
});
