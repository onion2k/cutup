/** The server that makes sounds: whom it answers, and how it is with a model that fails. What stands in for that is a script. */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answering, createModel, hears, isOurs, makerAt, WITH_SOUND } from '../build/maker';

let server: Server;
let model: ReturnType<typeof createModel>;
let port = 0;
let can = true;
beforeEach(async () => {
  model = createModel(makerAt('smoke/maker.mjs')!);
  can = true;
  const answer = answering(model, () => can);
  server = createServer((asked, response) => void answer(asked, response, () => response.end('next')));
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  port = (server.address() as AddressInfo).port;
});
afterEach(() => {
  model.stop();
  server.close();
});
/** By node's own means, as `fetch` sets some of these headers itself. */
const ask = (body: string | Buffer | undefined, headers: Record<string, string> = {}, path = '/maker') =>
  new Promise<{ status: number; type: string; body: Buffer }>((resolve, reject) => {
    const own = { host: `localhost:${port}`, origin: `http://localhost:${port}`, 'content-type': 'application/json' };
    const asked = request(
      { host: '127.0.0.1', port, path, method: body === undefined ? 'GET' : 'POST', headers: { ...own, ...headers } },
      (answer) => {
        // prettier-ignore
        const parts: Buffer[] = [];
        answer.on('data', (part: Buffer) => parts.push(part));
        answer.on('end', () => resolve({ status: answer.statusCode!, type: answer.headers['content-type'] ?? '', body: Buffer.concat(parts) })); // prettier-ignore
      },
    );
    asked.on('error', reject);
    asked.end(body);
  });
const wish = (says: string, more = {}) => JSON.stringify({ make: 'effect', says, seconds: 1, seed: 1, ...more });

describe('what makes sounds', () => {
  it('gives a file of sound for each take, in the order they were asked for', async () => {
    const all = await Promise.all([ask(wish('slow')), ask(wish('a door')), ask(wish('a bell', { seed: 2 }))]);
    for (const { status, type, body } of all) {
      expect(status).toBe(200);
      expect(type).toMatch(/^audio\/(mpeg|wav)$/);
      expect(body.length).toBeGreaterThan(5000);
    }
    expect(all[1].body.equals(all[2].body)).toBe(false);
  });
  it('says what is wrong, and goes on with the next, also where the model stopped', async () => {
    for (const says of ['broken', 'gone']) {
      const { status, body } = await ask(wish(says));
      expect(status).toBe(500);
      expect(JSON.parse(body.toString())).toHaveProperty('wrong');
      expect((await ask(wish('a door'))).status).toBe(200);
    }
  });
  it('says why where Cutup was started, of that one alone', async () => {
    const told = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await ask(wish('a door'));
    expect(told).not.toHaveBeenCalled();
    await ask(wish('broken'));
    expect(told.mock.calls).toEqual([['Why it is broken.\n']]);
    told.mockRestore();
  });
  it.each(['SIGINT', 'SIGTERM', 'SIGHUP'] as const)(
    'leaves nothing behind when its server is ended by %s',
    async (signal) => {
      const at = mkdtempSync(join(tmpdir(), 'maker-test-'));
      const run = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', '0'], { env: { ...process.env, TMPDIR: at, CUTUP_SOUNDS: 'smoke/maker.mjs' } }); // prettier-ignore
      try {
        port = await new Promise<number>((done) => run.stdout.on('data', (data: Buffer) => {
        const its = /localhost:\D*(\d+)/.exec(data.toString());
        if (its) done(Number(its[1]));
      })); // prettier-ignore
        // It listens by another address here and there, and answers by either.
        const made = await fetch(`http://localhost:${port}/maker`, { method: 'POST', headers: { origin: `http://localhost:${port}`, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' }, body: wish('a door') }); // prettier-ignore
        expect([made.status, readdirSync(at).filter((name) => name.startsWith('cutup-sounds-')).length]).toEqual([200, 1]); // prettier-ignore
        run.kill(signal);
        await new Promise((done) => run.once('exit', done));
        expect(readdirSync(at).filter((name) => name.startsWith('cutup-sounds-'))).toEqual([]);
      } finally {
        run.kill('SIGKILL');
        rmSync(at, { recursive: true, force: true });
      }
    },
  );
  it('makes nothing for whoever has gone', async () => {
    let made = 0;
    const slow = model.make({ make: 'effect', says: 'slow', seconds: 1, seed: 1 }, () => true).then(() => made++);
    const none = await model.make({ make: 'effect', says: 'a door', seconds: 1, seed: 1 }, () => false);
    await slow;
    expect([none, made]).toEqual([undefined, 1]);
  });
  it('answers the page of Cutup on this computer and nobody else', async () => {
    expect((await ask(undefined)).body.toString()).toBe('{"maker":true,"hears":true}');
    const odd: Record<string, string>[] = [
      { origin: 'https://elsewhere.example' },
      { origin: 'null' },
      { origin: `http://localhost:${port + 1}` },
      // A name of somebody else's that leads to this computer.
      { host: 'elsewhere.example', origin: 'http://elsewhere.example' },
      { 'sec-fetch-site': 'cross-site' },
      { 'sec-fetch-site': 'same-site' },
    ];
    for (const headers of odd) {
      expect((await ask(wish('a door'), headers)).status, JSON.stringify(headers)).toBe(403);
      expect((await ask(undefined, headers)).status, JSON.stringify(headers)).toBe(403);
    }
    // What a form on another page can send without asking first.
    expect((await ask(wish('a door'), { 'content-type': 'text/plain' })).status).toBe(403);
    const from = (remoteAddress: string) => isOurs({ headers: { host: 'localhost:1' }, method: 'GET', socket: { remoteAddress } as never }); // prettier-ignore
    expect([from('::1'), from('::ffff:127.0.0.1'), from('192.168.0.7'), from('')]).toEqual([true, true, false, false]);
  });
  it('refuses what is no question of ours, and leaves all other addresses alone', async () => {
    for (const body of ['', '{', 'null', wish('x', { seconds: 1e9 }), wish('x'.repeat(9000))])
      expect((await ask(body)).status).toBe(400);
    expect((await ask(undefined, {}, '/makers')).body.toString()).toBe('next');
    expect((await ask(undefined, {}, '/maker?x')).body.toString()).toBe('{"maker":true,"hears":true}');
  });
  describe('with a sound to go by', () => {
    const SOUND = Buffer.from('RIFF, a sound\nof two lines');
    const base = { way: 'like', far: 0.6 };
    const sent = (says: string, sound: Buffer, more: object = { base }, type = WITH_SOUND) =>
      ask(Buffer.concat([Buffer.from(`${wish(says, more)}\n`), sound]), { 'content-type': type });
    it('hands it on as it came, and leaves nothing of it', async () => {
      const { status, body } = await sent('echo', SOUND);
      expect([status, body.toString()]).toEqual([200, SOUND.toString()]);
    });
    it('refuses one without the other, one that is too large, and what no page of ours sends', async () => {
      expect((await sent('echo', SOUND, {})).status).toBe(400);
      expect((await sent('echo', Buffer.alloc(0))).status).toBe(400);
      expect((await ask(wish('echo', { base }))).status).toBe(400);
      expect((await sent('echo', Buffer.alloc(60_010_000))).status).toBe(400);
      expect((await ask(Buffer.alloc(9000, 'x'), { 'content-type': WITH_SOUND })).status).toBe(400);
      expect((await sent('echo', SOUND, { base }, 'application/x-other')).status).toBe(403);
    });
    it('says so where the part that hears is not here, and makes all else', async () => {
      can = false;
      expect((await ask(undefined)).body.toString()).toBe('{"maker":true,"hears":false}');
      expect((await sent('echo', SOUND)).status).toBe(501);
      expect((await ask(wish('a door'))).status).toBe(200);
      const at = mkdtempSync(join(tmpdir(), 'maker-test-'));
      const its = join(at, 'optimized', 'mlx', 'models', 'mlx');
      expect(hears(['python', 'maker.py', at])).toBe(false);
      mkdirSync(its, { recursive: true });
      writeFileSync(join(its, 'same_l_encoder_f32.npz'), '');
      expect(hears(['python', 'maker.py', at])).toBe(true);
      rmSync(at, { recursive: true });
    });
  });
  it('is not there where nothing is, or where that is wished', () => {
    expect(makerAt('none')).toBeUndefined();
    expect(makerAt('/nowhere/at/all')).toBeUndefined();
    expect(makerAt('/nowhere/at/all.mjs')).toBeUndefined();
    expect(existsSync('build/maker.py')).toBe(true);
  });
});
