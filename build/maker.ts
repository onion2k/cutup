/**
 * What makes music and effects for the page, on the computer that Cutup runs on: a model that is far too large for a browser,
 * run by Python beside the server that gives out the page. So there is nothing else to start, and no other door to keep shut: it
 * is asked at the address of the page, and answers that page alone. Where there is no model there is none of this.
 *
 * A take is one question and one answer, a file of sound. Whatever is asked is read as if anyone had written it, and goes to
 * the model as a line of text, and never as a command.
 */
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import type { Plugin } from 'vite';
import { wishFrom, type Wish } from '../src/core/takes';

/** Where it is asked, beside the page. */
export const ASKED = '/maker';
/** The most that a question can be, in bytes, and the sound that comes after it, which is three minutes as large as we make them. */
const [LONGEST, LARGEST] = [8_000, 60_000_000];
/** What a question is that has a sound after it: a line of text, and then the file. A page elsewhere would have to ask to send it. */
export const WITH_SOUND = 'application/x-cutup-sound';
/** How long what runs the model waits for more, and how long one take can need. */
const [IDLE, PATIENCE] = [5 * 60_000, 10 * 60_000];

/** What runs the model, or nothing where it is not here. `CUTUP_SOUNDS` says where it is, or what stands in for it. */
export function makerAt(said = process.env.CUTUP_SOUNDS): readonly [command: string, ...args: string[]] | undefined {
  if (said === 'none') return undefined;
  const place = resolve(said || join(homedir(), 'music-models', 'stable-audio-3'));
  if (/\.mjs$/.test(place)) return existsSync(place) ? [process.execPath, place] : undefined;
  const python = join(place, 'optimized', 'mlx', '.venv', 'bin', 'python');
  return existsSync(python) ? [python, '-u', resolve('build/maker.py'), place] : undefined;
}

/** Whether what runs the model can go by a sound: that takes a part of it which came later than the rest. */
export function hears([, ...args]: readonly string[]): boolean {
  const place = args.at(-1)!;
  return /\.mjs$/.test(place) || existsSync(join(place, 'optimized', 'mlx', 'models', 'mlx', 'same_l_encoder_f32.npz'));
}

/** Whether it is the page itself that asks, and not another site that is open in the same browser, or somebody elsewhere. */
export function isOurs({ headers, method, socket }: Pick<IncomingMessage, 'headers' | 'method' | 'socket'>): boolean {
  const { host = '', origin } = headers;
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) return false;
  if (!/^(::1|(::ffff:)?127\.\d+\.\d+\.\d+)$/.test(socket.remoteAddress ?? '')) return false;
  // A browser says so by itself, and no page can have it say otherwise.
  const site = headers['sec-fetch-site'];
  if (site !== undefined && site !== 'same-origin') return false;
  if (method === 'GET') return origin === undefined || origin === `http://${host}`;
  return origin === `http://${host}` && /^application\/(json|x-cutup-sound)\b/.test(headers['content-type'] ?? '');
}

/** The model, which is begun as it is first asked and let go of once nobody has asked for a while. One take is made at a time. */
export function createModel([command, ...args]: readonly [string, ...string[]], idle = IDLE) {
  let child: ChildProcess | undefined;
  let folder: string | undefined;
  let answer: ((of: { done?: boolean; wrong?: string }) => void) | undefined;
  let rest: ReturnType<typeof setTimeout> | undefined;
  let last: Promise<unknown> = Promise.resolve();
  let made = 0;

  const stop = () => {
    clearTimeout(rest);
    child?.kill();
    child = undefined;
    if (folder) rmSync(folder, { recursive: true, force: true });
    folder = undefined;
  };
  const begin = () => {
    if (child) return child;
    folder ??= mkdtempSync(join(tmpdir(), 'cutup-sounds-'));
    const mine = spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let said = '';
    const over = (words: string) => {
      if (child !== mine) return;
      child = undefined;
      // What it said is for whoever runs the server. The page is told only that it did.
      if (said) console.error(said);
      answer?.({ wrong: words });
    };
    mine.stderr.on('data', (data: Buffer) => (said = (said + data.toString()).slice(-4000)));
    mine.on('error', () => over('The model could not be started.'));
    mine.on('exit', () => over('The model stopped before it was done. What it said is where Cutup was started.'));
    // It may be gone as it is written to, which `exit` tells of.
    mine.stdin.on('error', () => undefined);
    createInterface({ input: mine.stdout }).on('line', (line) => {
      // Whatever else it prints is not for us.
      if (child !== mine || !line.startsWith('{')) return;
      try {
        const of = JSON.parse(line) as { done?: boolean; wrong?: string };
        if (of.wrong && said) console.error(said);
        said = '';
        answer?.(of);
      } catch {
        // No answer of ours.
      }
    });
    return (child = mine);
  };
  const one = async (wish: Wish, sound?: Buffer): Promise<Buffer> => {
    clearTimeout(rest);
    const its = begin();
    const to = join(folder!, `${++made}.wav`);
    const of = sound && `${to}.of`;
    try {
      if (of) await writeFile(of, sound);
      const told = await new Promise<{ done?: boolean; wrong?: string }>((resolve) => {
        const slow = setTimeout(() => {
          stop();
          resolve({ wrong: 'The model took too long.' });
        }, PATIENCE);
        answer = (of) => {
          clearTimeout(slow);
          resolve(of);
        };
        its.stdin!.write(`${JSON.stringify({ ...wish, to, of })}\n`);
      });
      answer = undefined;
      if (!told.done) throw new Error(told.wrong ?? 'The model gave nothing.');
      return await readFile(await smaller(to));
    } finally {
      for (const path of [to, `${to}.mp3`, `${to}.of`]) rmSync(path, { force: true });
      if (child) {
        rest = setTimeout(stop, idle);
        rest.unref();
      }
    }
  };
  return {
    stop,
    /** Makes one after those that were asked for before it, unless nobody waits for it any more by then. */
    make(wish: Wish, wanted: () => boolean, sound?: Buffer): Promise<Buffer | undefined> {
      const mine = last.then(() => (wanted() ? one(wish, sound) : undefined));
      last = mine.catch(() => undefined);
      return mine;
    },
  };
}
/** Where `ffmpeg` is. A server that no terminal started is not told of the folders that Homebrew has. */
const FFMPEG = ['ffmpeg', '/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg'];
/** The same as an MP3, which is a tenth as large, where there is something here to make one. */
async function smaller(path: string): Promise<string> {
  const to = `${path}.mp3`;
  for (const ffmpeg of FFMPEG) {
    const made = await new Promise<boolean>((resolve) =>
      execFile(ffmpeg, ['-v', 'error', '-y', '-i', path, '-codec:a', 'libmp3lame', '-b:a', '192k', to], (error) =>
        resolve(!error && existsSync(to) && statSync(to).size > 0),
      ),
    );
    if (made) return to;
  }
  return path;
}

/** What was asked, and the sound that came with it, or nothing of what is no question. */
async function bodyOf(request: IncomingMessage): Promise<{ readonly wish?: unknown; readonly sound?: Buffer }> {
  const has = request.headers['content-type']!.startsWith(WITH_SOUND);
  const parts: Buffer[] = [];
  let length = 0;
  for await (const part of request as AsyncIterable<Buffer>) {
    length += part.length;
    if (length > LONGEST + (has ? LARGEST : 0)) return {};
    parts.push(part);
  }
  const all = Buffer.concat(parts);
  const ends = has ? all.indexOf('\n') : all.length;
  if (ends < 0 || ends > LONGEST) return {};
  try {
    const wish = JSON.parse(all.subarray(0, ends).toString()) as unknown;
    return has ? { wish, sound: all.subarray(ends + 1) } : { wish };
  } catch {
    return {};
  }
}

/** Answers at `ASKED`, and leaves all else to whoever is next. */
export function answering(model: Pick<ReturnType<typeof createModel>, 'make'>, can: () => boolean) {
  return async (request: IncomingMessage, response: ServerResponse, next: () => void): Promise<void> => {
    if (request.url?.split('?')[0] !== ASKED) return next();
    const say = (status: number, of: object) => {
      response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify(of));
    };
    if (!isOurs(request)) return say(403, { wrong: 'Only the page of Cutup on this computer can ask.' });
    if (request.method === 'GET') return say(200, { maker: true, hears: can() });
    if (request.method !== 'POST') return say(405, { wrong: 'It is asked by POST.' });
    const { wish: said, sound: of } = await bodyOf(request);
    const wish = wishFrom(said);
    if ('refused' in wish) return say(400, { wrong: wish.refused });
    if (!wish.base !== !of?.length) return say(400, { wrong: 'A sound goes with what is to be done with it.' });
    if (of && !can()) return say(501, { wrong: 'The part of the model that hears is not on this computer.' });
    let here = true;
    response.on('close', () => (here = false));
    try {
      const sound = await model.make(wish, () => here, of);
      if (!sound || !here) return;
      const type = sound.subarray(0, 4).toString('latin1') === 'RIFF' ? 'audio/wav' : 'audio/mpeg';
      response.writeHead(200, { 'Content-Type': type, 'Content-Length': sound.length, 'Cache-Control': 'no-store' });
      response.end(sound);
    } catch (error) {
      if (here) say(500, { wrong: error instanceof Error ? error.message : 'It could not be made.' });
    }
  };
}

/** Has the servers of Vite answer, where the model is on this computer. */
export function maker(): Plugin {
  const at = makerAt();
  const serve = (server: {
    middlewares: { use: (by: ReturnType<typeof answering>) => unknown };
    httpServer: unknown;
  }) => {
    if (!at) return;
    const model = createModel(at);
    server.middlewares.use(answering(model, () => hears(at)));
    process.once('exit', model.stop);
    // Each can come twice, as npx hands on what the terminal sent to both, so it is listened for to the end.
    process.on('SIGTERM', model.stop);
    // These would end it with no `exit`, and what it has on disk would stay.
    process.on('SIGINT', () => process.exit(130));
    process.on('SIGHUP', () => process.exit(129));
  };
  return { name: 'maker', configureServer: serve, configurePreviewServer: serve };
}
