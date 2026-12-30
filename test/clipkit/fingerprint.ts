/**
 * What the reader and the writer make of every clip here, as hashes. imgsvg2's own, at its commit 82a09bf, are in
 * same.json: this code came from there, and what it made of a file it must go on making.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import type { writeMp4 } from '../../src/clipkit/mp4';
import type { readMp4, readSound } from '../../src/clipkit/mp4read';

interface Code {
  readonly readMp4: typeof readMp4;
  readonly readSound: typeof readSound;
  readonly writeMp4: typeof writeMp4;
}

const hash = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex').slice(0, 32);
/** As text, in which bytes are their hash, and what is not there is said. */
const told = (value: unknown) =>
  hash(JSON.stringify(value ?? 'nothing', (_, one: unknown) => (one instanceof Uint8Array ? hash(one) : one)));

export async function fingerprints(code: Code, folder: string): Promise<Record<string, string>> {
  const all: Record<string, string> = {};
  for (const name of readdirSync(folder).sort()) {
    const file = new Uint8Array(readFileSync(`${folder}/${name}`));
    const read = (from: number, to: number) => Promise.resolve(file.slice(from, to));
    const pictures = await code.readMp4(read, file.length);
    const sound = await code.readSound(read, file.length);
    all[`${name}: pictures`] = told(pictures);
    all[`${name}: sound`] = told(sound);
    if (!pictures) continue;
    const bytes = ({ at, size }: { at: number; size: number }) => file.slice(at, at + size);
    const samples = pictures.samples.map((one) => ({ data: bytes(one), key: one.key }));
    const film = { width: 160, height: 96, rate: 30, samples, description: pictures.description };
    all[`${name}: written`] = hash(code.writeMp4(film));
    if (!sound || sound === 'none') continue;
    const { description, rate, channels } = sound;
    const track = { samples: sound.samples.map(bytes), description, rate, channels, delay: 1024, length: 90_000 };
    all[`${name}: written with its sound`] = hash(code.writeMp4({ ...film, sound: track }));
  }
  return all;
}
