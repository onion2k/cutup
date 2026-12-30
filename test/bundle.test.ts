/** A project as one file, there and back, and read as if anyone had made it. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { add, setName } from '../src/core/edits';
import type { Project } from '../src/core/project';
import { readProject } from '../src/core/reading';
import { fileName, readBundle, Unopened, writeBundle } from '../src/page/bundle';
import { between, randomFrom } from './random';
import { files, PICTURES } from './scene';

const bytesOf = async (file: Blob) => Buffer.from(await file.arrayBuffer());
function made(): { project: Project; files: Map<string, File> } {
  const { project, long, image } = files();
  const all = [long, image].reduce((so, media) => add(so, PICTURES, { media }), setName(project, 'Two days'));
  return {
    project: all,
    files: new Map([
      [long, new File([new Uint8Array(3_000_000).map((_, i) => i * 7)], 'long', { type: 'video/mp4' })],
      [image, new File(['<svg/>'], 'image', { type: 'image/svg+xml' })],
    ]),
  };
}
const written = async (by = made()) => bytesOf(await writeBundle(by.project, by.files));

it('comes back as it went, with every file as it was', async () => {
  const its = made();
  const parts: number[] = [];
  const got = await readBundle(await writeBundle(its.project, its.files, (part) => parts.push(part)));
  expect(readProject(got.project)).toEqual({ project: its.project, problems: [] });
  expect([...got.files.keys()]).toEqual([...its.files.keys()]);
  for (const [id, file] of its.files) {
    const back = got.files.get(id)!;
    expect(back.type).toBe(file.type);
    expect((await bytesOf(back)).equals(await bytesOf(file)), id).toBe(true);
    expect(back.name).toBe(its.project.media.find((one) => one.id === id)!.name);
  }
  expect(parts.at(-1)).toBe(1);
  expect(parts).toEqual([...parts].sort((a, b) => a - b));
  // The same project is the same file.
  expect((await written()).equals(await written())).toBe(true);
});

it('is a ZIP that others take for one', async () => {
  const [dir, its] = [mkdtempSync(join(tmpdir(), 'cutup-')), made()];
  const media = its.project.media.map((one) => ({ ...one, name: '../../né/a:b.mp4' }));
  writeFileSync(join(dir, 'a.zip'), await written({ ...its, project: { ...its.project, media } }));
  expect(execFileSync('unzip', ['-t', join(dir, 'a.zip')], { encoding: 'utf8' })).toContain('No errors detected');
  const [, ...paths] = execFileSync('unzip', ['-Z1', join(dir, 'a.zip')], { encoding: 'utf8' })
    .trim()
    .split('\n');
  rmSync(dir, { recursive: true });
  for (const path of paths) expect(path).toMatch(/^media\/n\d+\/[^/]+$/);
  expect(paths).toHaveLength(2);
});

it('is still read as version 1 wrote it', async () => {
  const { project, files } = await readBundle(new Blob([readFileSync('test/bundles/1.cutup')]));
  const read = readProject(project);
  if ('refused' in read) throw new Error(read.refused);
  expect(read.problems).toEqual([]);
  expect(read.project.name).toBe('Leaves and bricks');
  expect(read.project.layers.map(({ items }) => items.length)).toEqual([0, 2]);
  expect([...files.values()].map(({ name, type, size }) => [name, type, size > 100])).toEqual([['leaves.svg', 'image/svg+xml', true], ['bricks.svg', 'image/svg+xml', true]]); // prettier-ignore
});

it('leaves out a file that is damaged, or not at hand, and opens the rest', async () => {
  const its = made();
  const [long, image] = [...its.files.keys()];
  const bytes = await written();
  bytes[bytes.length >> 1]! ^= 1;
  const got = await readBundle(new Blob([bytes]));
  expect(readProject(got.project)).toEqual({ project: its.project, problems: [] });
  expect([...got.files.keys()]).toEqual([image]);
  its.files.delete(long!);
  expect([...(await readBundle(await writeBundle(its.project, its.files))).files.keys()]).toEqual([image]);
});

it('is refused in words, or read, wherever it is cut or damaged', async () => {
  const its = made();
  its.files.delete([...its.files.keys()][0]!);
  const whole = await written(its);
  for (let at = 0; at < whole.length; at += 1 + (at >> 5))
    await expect(readBundle(new Blob([whole.subarray(0, at)])), `cut at ${at}`).rejects.toThrow(Unopened);
  const random = randomFrom(9);
  let read = 0;
  for (let i = 0; i < 1500; i++) {
    const bytes = Buffer.from(whole);
    for (let n = between(random, 1, 4); n--;) bytes[between(random, 0, bytes.length - 1)] = between(random, 0, 255);
    const got = await readBundle(new Blob([bytes])).catch((error: unknown) => {
      if (!(error instanceof Unopened)) throw error;
    });
    // What is taken is as it was, as each part is held to its sum.
    if (!got) continue;
    read++;
    expect(got.project).toEqual(JSON.parse(JSON.stringify(its.project)));
    for (const file of got.files.values()) expect(await file.text()).toBe('<svg/>');
  }
  expect(read).toBeGreaterThan(20);
  for (const other of ['', 'no', 'PK\u0005\u0006'.padEnd(22, '\0')]) await expect(readBundle(new Blob([other]))).rejects.toThrow(Unopened); // prettier-ignore
});

it('has a name that every system takes', () => {
  const names = ['Two days', 'a/b\\c:d', '..', '  .hidden. ', 'line\nend', '', '🎬 film'];
  expect(names.map((name) => fileName(name, 'Untitled'))).toEqual(['Two days', 'a b c d', 'Untitled', 'hidden', 'line end', 'Untitled', '🎬 film']); // prettier-ignore
});
