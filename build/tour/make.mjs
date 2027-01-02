/**
 * Makes `src/tour/tour.cutup`, the project that anyone can open to see how Cutup is used, by Cutup itself: it makes a small video
 * about tea and is filmed at it, and out of those films and a voice that reads it puts the tour together. It is run by hand, and
 * has to be again where what is filmed looks another way than it did. It needs ffmpeg, and takes some four minutes:
 *
 *     npm run serve &
 *     node build/tour/make.mjs
 *
 * The notes of `script.mjs` name what is on the page, which `smoke/tour.spec.ts` holds them to.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afresh, ask, backUp, browser, openApp } from './app.mjs';
import { encode, RATE } from './film.mjs';
import { make, steps } from './films.mjs';
import { put, read } from './put.mjs';
import { PLAN, SHOTS, VOICE } from './script.mjs';
import { CLIPS, HEIGHT, LONGER, ROUND, SAYS, WIDTH } from './tea.mjs';
import { packed, unpacked } from './zip.mjs';

const base = process.env.CUTUP ?? 'http://localhost:5270/';
const at = `${process.env.WORK ?? mkdtempSync(join(tmpdir(), 'tour-'))}/`;
/** With `WORK` as it was the last time, only the films that are named are made again. */
const only = process.argv.slice(2);
const to = new URL('../../src/tour/', import.meta.url).pathname;
const its = await browser();
console.log(`What it makes on the way is in ${at}`);

/** The clips about tea, drawn a frame at a time. */
async function draw([name, from, seconds]) {
  const page = await its.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
  const file = encode(`${at}${name}.mp4`);
  for (let i = 0; i < seconds * RATE; i++) {
    const inside = CLIPS[from](i / RATE);
    await page.setContent(`<body style="margin:0"><svg width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">${inside}</svg>`); // prettier-ignore
    await file.add(await page.screenshot());
  }
  await file.end();
  await page.close();
}

/** The video about tea, kept as far as it is at each step. */
async function tea() {
  const page = await openApp(its, base);
  await ask(page, 'begin', { shape: 'wide', pack: 'Playground', name: 'A good cup of tea' });
  const parts = [{ part: 'hook' }, { chapter: 'The pot' }, { part: 'close' }];
  await ask(page, 'write_script', { shots: SAYS.map((says, i) => ({ says, ...parts[i] })) });
  await backUp(page, `${at}tea-1.cutup`);
  await ask(page, 'read_aloud', { voice: VOICE });
  await backUp(page, `${at}tea-2.cutup`);
  await page.getByLabel('Add files').setInputFiles(Object.keys(CLIPS).map((name) => `${at}${name}.mp4`));
  const items = () => window.cutup.project().layers.flatMap(({ items }) => items);
  await page.waitForFunction(() => window.cutup.project().layers.flatMap(({ items }) => items).filter(({ what }) => what.kind === 'video').length === 3); // prettier-ignore
  await ask(page, 'caption', { from: 'script' });
  const cards = (await page.evaluate(items)).filter(({ what }) => what.kind === 'title');
  const idOf = (style) => cards.find(({ what }) => what.style === style).id;
  await ask(page, 'edit', { edits: [{ do: 'words', id: idOf('title'), text: 'A good cup of tea' }, { do: 'words', id: idOf('credits'), text: 'Put the kettle on' }] }); // prettier-ignore
  await backUp(page, `${at}tea-3.cutup`);
  await afresh(page);
  await page.context().close();
}

/** The same with its voice as MP3s, which are a tenth as large, and called so. */
function smaller(from) {
  const all = unpacked(readFileSync(from));
  const about = JSON.parse(all.get('project.json').toString());
  const files = new Map([['project.json', undefined]]);
  for (const [id, one] of Object.entries(about.files)) {
    const bytes = all.get(one.path);
    if (!one.path.endsWith('.wav')) {
      files.set(one.path, bytes);
      continue;
    }
    const options = ['-v', 'error', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '64k', '-f', 'mp3'];
    // By a file, as how much of its beginning is to be left out is written there last.
    const path = `${at}${id}.mp3`;
    execFileSync('ffmpeg', ['-y', ...options, path], { input: bytes });
    about.files[id] = { path: one.path.replace(/wav$/, 'mp3'), type: 'audio/mpeg' };
    files.set(about.files[id].path, readFileSync(path));
    const media = about.project.media.find((one) => one.id === id);
    media.name = media.name.replace(/wav$/, 'mp3');
  }
  files.set('project.json', Buffer.from(JSON.stringify(about)));
  return packed(files);
}

await Promise.all(Object.entries(LONGER).filter(([name]) => !only.length || only.includes(name)).map(([name, its]) => draw([name, ...its]))); // prettier-ignore
if (!only.length)
  await Promise.all([
    read(its, base, `${at}said.cutup`),
    Promise.all(Object.keys(CLIPS).map((name) => draw([name, name, ROUND]))).then(tea),
  ]);
const said = JSON.parse(
  unpacked(readFileSync(`${at}said.cutup`))
    .get('project.json')
    .toString(),
).project;
/** All of it put together, with its plan, which is in its pack, where nothing an assistant can do changes it. */
async function together() {
  await put(its, base, at, `${at}tour.cutup`);
  const all = unpacked(readFileSync(`${at}tour.cutup`));
  const about = JSON.parse(all.get('project.json').toString());
  about.project.pack.plan = PLAN;
  all.set('project.json', Buffer.from(JSON.stringify(about)));
  writeFileSync(`${at}tour.cutup`, packed(all));
}
/** As long as its words, and the time it has in common with the shots beside it, at the least. */
const long = (name) => {
  const { id } = said.script[SHOTS.findIndex(({ film }) => film === name)];
  const voice = said.layers.flatMap(({ items }) => items).find((one) => one.shot === id && one.what.kind === 'sound');
  return voice.lasts / RATE + 1.3;
};
/** All of them that are to be made, side by side. */
const films = (...names) =>
  Promise.all(names.filter((name) => !only.length || only.includes(name)).map((name) => (name === 'The steps' ? steps(its, base, at) : make(name, { its, base, at, seconds: long(name) })))); // prettier-ignore
await films('Writing', 'Adding clips', 'The steps');
await films('Reading', 'The timeline', 'Exporting');
// The first and the last show the tour itself, so it is put together once without them.
const own = ['The tour itself', 'Taking it apart'];
if (!only.length) {
  for (const name of own) writeFileSync(`${at}${name}.mp4`, readFileSync(`${at}Exporting.mp4`));
  await together();
}
await films(...own);
await together();
await its.close();
mkdirSync(to, { recursive: true });
const whole = smaller(`${at}tour.cutup`);
writeFileSync(`${to}tour.cutup`, whole);
console.log(`src/tour/tour.cutup is there, ${(whole.length / 1e6).toFixed(1)} MB.`);
