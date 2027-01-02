/**
 * Puts the tour together out of its films, as an assistant would: the script, the voice that reads it, a film on each shot, and
 * then what the shots speak of, done on those very shots.
 */
import { ask, backUp, handOver, openApp } from './app.mjs';
import { END, LOOK, NAME, SERIES, SHOTS, TITLE, VOICE } from './script.mjs';

/** What is gone in to in a film, as parts of it, and how long after that has begun. All are as wide as they are high. */
const ZOOMS = {
  Writing: { after: 1.2, left: 0, top: 0.08, wide: 0.46 },
  Reading: { after: 2, left: 0, top: 0.52, wide: 0.48 },
  'Adding clips': { after: 1.9, left: 0, top: 0.52, wide: 0.48 },
  'The timeline': { after: 0.3, left: 0.06, top: 0.48, wide: 0.52 },
  'The steps': { after: 0.6, left: 0.52, top: 0.05, wide: 0.48 },
  Exporting: { after: 3.9, left: 0.26, top: 0.48, wide: 0.48 },
  'Taking it apart': { after: 1.5, left: 0, top: 0.08, wide: 0.5 },
};
/** How each shot comes after the one before, where that is not as the look has it. */
const COMES = { Kettle: ['PaperTear', 0.9], Teapot: ['InkBleed', 1], 'The steps': ['CircleOpen', 0.8] };

const itemsIn = (page) =>
  page.evaluate(() => {
    const { layers, media } = window.cutup.project();
    const names = new Map(media.map(({ id, name }) => [id, name.replace(/\.\w+$/, '')]));
    return layers.flatMap(({ kind, items }) => items.map(({ id, at, lasts, what, shot }) => ({ id, shot, layer: kind, kind: what.kind, style: what.style, name: names.get(what.media), from: at / 30, seconds: lasts / 30 }))); // prettier-ignore
  });

/** The tour as far as it is without any film: its words, and the voice that reads them. */
export async function read(its, base, to) {
  const page = await openApp(its, base);
  await ask(page, 'begin', { shape: 'wide', pack: LOOK, name: NAME });
  await ask(page, 'write_script', { shots: SHOTS.map(({ part, chapter, says, sees }) => ({ says, sees, part, chapter })) }); // prettier-ignore
  await ask(page, 'read_aloud', { voice: VOICE });
  await backUp(page, to);
  await page.context().close();
}

export async function put(its, base, at, to) {
  const page = await openApp(its, base, `${at}said.cutup`);
  const ends = { Playground: 'png', Blueprint: 'png', 'The steps': 'png' };
  const paths = [...SHOTS.map(({ film }) => film), 'Blueprint'].map((name) => `${at}${name}.${ends[name] ?? 'mp4'}`);
  const files = await handOver(page, paths);
  const shots = await page.evaluate(() => window.cutup.project().script.map(({ id }) => id));
  await ask(page, 'film', { shots: shots.map((shot, i) => ({ shot, file: files[i] })) });
  const edit = (...edits) => ask(page, 'edit', { edits });
  const found = async (name) => (await itemsIn(page)).find((one) => one.layer === 'picture' && one.name === name);

  for (const [name, [transition, seconds]] of Object.entries(COMES))
    await edit({ do: 'transition', id: (await found(name)).id, transition, seconds });
  // No longer than what is said over it and a breath, which a clip that came with more would be. What is said begins once it
  // has wholly come, and is over before the next does.
  for (const [i, shot] of shots.entries()) {
    const all = (await itemsIn(page)).filter((one) => one.shot === shot);
    const [voice, film] = ['sound', 'picture'].map((kind) => all.find(({ layer }) => layer === kind));
    const [before, after] = [i, i + 1].map((k) => COMES[SHOTS[k]?.film]?.[1] ?? 0.4);
    const seconds = voice.seconds + before + after + 0.2;
    // How far the one is after the other stays as it is when they are lined up, so that is put right first.
    if (voice.from > film.from + before) await edit({ do: 'move', id: voice.id, at: film.from + before });
    if (film.seconds > seconds) await edit({ do: 'length', id: film.id, seconds });
    await ask(page, 'line_up');
  }
  const cards = (await itemsIn(page)).filter(({ kind }) => kind === 'title');
  await edit(
    { do: 'on_every_card', series: SERIES },
    { do: 'words', id: cards.find(({ style }) => style === 'title').id, text: TITLE },
    { do: 'words', id: cards.find(({ style }) => style === 'credits').id, text: END },
  );

  await edit({ do: 'layout', id: (await found('Playground')).id, layout: 'reveal' });
  const empty = (await itemsIn(page)).find(({ kind }) => kind === 'empty');
  await edit({ do: 'fill', id: empty.id, file: files.at(-1) });
  for (const [name, { after, ...box }] of Object.entries(ZOOMS)) {
    const { id, from, seconds } = await found(name);
    await edit({ do: 'zoom', id, at: from + after, seconds: seconds - after, high: box.wide, ...box });
  }
  const steps = await found('The steps');
  await edit({ do: 'mark', id: steps.id, kind: 'box', at: steps.from + 2.4, seconds: steps.seconds - 2.8, from_left: 0.784, from_top: 0.072, to_left: 0.992, to_top: 0.5, line: 'thick' }); // prettier-ignore
  const pot = await found('Teapot');
  await edit({ do: 'effect', id: pot.id, effect: 'ToyBricks', comes: 'both' });
  const first = await found('The tour itself');
  await edit(
    { do: 'point', id: first.id, at: first.from + 0.9, size: 2.66, x: 0.404, y: 1.09 },
    { do: 'point', id: first.id, at: first.from + 3.2, size: 1, x: 0.5, y: 0.5 },
  );
  await ask(page, 'caption', { from: 'script' });
  await page.evaluate(() => window.cutup.go(0));
  console.log(JSON.stringify((await itemsIn(page)).map(({ name, kind, from, seconds }) => `${name ?? kind} ${from.toFixed(1)}+${seconds.toFixed(1)}`))); // prettier-ignore
  await backUp(page, to);
  const worth = await ask(page, 'look', { at: [0] });
  console.log(JSON.stringify(worth.worth_a_look, null, 1));
  await page.context().close();
}
