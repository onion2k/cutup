/**
 * The films of Cutup at work that the tour is made of, each by the name it has in `script.mjs`, and what it is made from: nothing,
 * or the video about tea as far as it is by then. How long each is to last is by how long its words take.
 */
import { writeFileSync } from 'node:fs';
import { createFilm } from './film.mjs';
import { afresh, ask, openApp } from './app.mjs';
import { CLIPS, SAYS } from './tea.mjs';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const item = (page, name) => page.locator('.item').filter({ hasText: name }).first();
/** Until nothing that is drawn by itself, as small pictures are, is still to come. */
const settled = (page, time = 1500) => page.waitForTimeout(time);
const scriptOf = (page) => page.getByRole('tab', { name: 'Script' });
const boxes = (page) => page.getByLabel(/^Narration of shot \d+$/);

async function writing(page, film) {
  await film.hold(0.4);
  await film.press(button(page, 'Write a script').first(), 0.6);
  await boxes(page).first().waitFor();
  await settled(page, 600);
  await film.hold(0.3);
  await film.type(SAYS[0], 1);
  await page.keyboard.press('Enter');
  await settled(page, 200);
  await film.hold(0.2);
  await film.type(SAYS[1]);
}

async function reading(page, film) {
  await scriptOf(page).click();
  await boxes(page).first().click();
  await settled(page);
  const all = button(page, 'Generate the voiceover').first();
  await film.hold(0.5);
  await film.press(all, 0.8);
  await settled(page, 1200);
  await film.hold(0.4);
  await page.waitForFunction(() => window.cutup.project().media.filter(({ kind }) => kind === 'sound').length === 3, undefined, { timeout: 120_000 }); // prettier-ignore
  await settled(page, 2500);
  await film.hold(0.6);
  await film.move({ x: 300, y: 625 }, 0.9);
  await film.move({ x: 760, y: 625 }, 0.9);
}

async function adding(page, film, files) {
  await settled(page);
  await film.hold(0.5);
  await film.press(button(page, 'Add files'), 0.9).catch(() => undefined);
  await page.getByLabel('Add files').setInputFiles(files);
  await page.waitForFunction(() => window.cutup.project().layers.flatMap(({ items }) => items).filter(({ what }) => what.kind === 'video').length === 3); // prettier-ignore
  await settled(page, 3500);
  await film.hold(1);
  await film.move({ x: 420, y: 630 }, 0.8);
}

async function timeline(page, film) {
  await settled(page, 3000);
  const drag = async (name, from, by, seconds) => {
    const { x, y, width, height } = await item(page, name).boundingBox();
    const at = { x: from === 'end' ? x + width - 3 : x + width * 0.6, y: y + height * 0.75 };
    await film.move(at, 0.7);
    await page.mouse.down();
    await film.move({ x: at.x + by, y: at.y }, seconds);
    await film.hold(0.1);
    await page.mouse.up();
    await settled(page, 1000);
    await film.hold(0.3);
  };
  await film.hold(0.4);
  await drag('2 Teapot', 'end', -60, 0.9);
  await drag('3 Cup', 'middle', -62, 0.7);
}

async function exporting(page, film) {
  await settled(page, 3000);
  await film.hold(0.2);
  await film.press(button(page, 'All formats'), 0.8);
  await settled(page, 5000);
  await film.hold(0.9);
  await film.press(button(page, 'Export video'), 0.8);
  await settled(page, 4000);
  const dialog = page.getByRole('dialog');
  await film.hold(0.3);
  for (const name of [/^Square/, /^Tall/]) await film.press(dialog.getByLabel(name), 0.6);
  await film.move(dialog.getByRole('button', { name: /^Export \d/ }), 0.6);
}

/** What each is begun from, by the files `make.mjs` has made, and what is done in it. */
export const FILMS = {
  Writing: { does: writing },
  Reading: { from: 'tea-1', does: reading },
  'Adding clips': { from: 'tea-2', does: adding },
  'The timeline': { from: 'tea-3', does: timeline },
  Exporting: { from: 'tea-3', does: exporting },
  'The tour itself': { from: 'tour', does: playing },
  'Taking it apart': { from: 'tour', does: apart },
};

/** The tour as it plays, from a little before the kettle becomes the teapot. It is only seen held still here, a frame at a time. */
async function playing(page, film) {
  // With no captions, or there would be two lots of them in the tour.
  await page.evaluate(async () => {
    const project = window.cutup.project();
    await window.cutup.load({ ...project, media: project.media.map((one) => ({ ...one, captions: undefined })) });
  });
  await settled(page, 4000);
  const from = await page.evaluate(() => {
    const { layers, media } = window.cutup.project();
    const pot = media.find(({ name }) => name === 'Teapot.mp4')?.id;
    return layers.flatMap(({ items }) => items).find(({ what }) => what.media === pot).at - 50;
  });
  for (let frame = 0; frame < 170; frame++) {
    await page.evaluate((frame) => window.cutup.go(frame), from + frame);
    await film.shoot();
  }
}

async function apart(page, film) {
  await settled(page, 2500);
  await film.hold(0.3);
  await film.press(scriptOf(page), 0.8);
  await boxes(page).first().waitFor();
  await settled(page);
  await film.hold(0.5);
  await film.press(page.getByLabel('Narration of shot 2', { exact: true }), 0.8);
  await settled(page);
  await film.hold(1);
  // What there is to try with it.
  await film.move(page.getByLabel('Visuals of shot 2'), 0.8);
}

/** Films one, so that it lasts for at least so many seconds. Nothing is done any more in what is over. */
export async function make(name, { its, base, at, seconds }) {
  const { from, does } = FILMS[name];
  const page = await openApp(its, base, from && `${at}${from}.cutup`);
  if (from) await afresh(page);
  const film = await createFilm(page, `${at}${name}.mp4`);
  await does(page, film, Object.keys(CLIPS).map((one) => `${at}${one}.mp4`)); // prettier-ignore
  console.log(`${name}: ${film.seconds.toFixed(1)} s is done, of ${seconds.toFixed(1)}`);
  await film.hold(Math.max(0.5, seconds - film.seconds));
  await film.end();
  await page.context().close();
}

/** The picture in which something is gone in to, which is a still, and the title card of the video about tea in two looks. */
export async function steps(its, base, at) {
  const page = await openApp(its, base, `${at}tea-3.cutup`);
  await afresh(page);
  await settled(page, 3500);
  writeFileSync(`${at}The steps.png`, await page.screenshot());
  // As large as the card is in the tour, where it has all of the height.
  await page.setViewportSize({ width: 2200, height: 1100 });
  for (const look of ['Playground', 'Blueprint']) {
    await ask(page, 'pack', { pack: look });
    // With all of its words there.
    const title = await page.evaluate(() => window.cutup.project().layers.flatMap(({ items }) => items).find(({ what }) => what.kind === 'title' && what.style === 'title')); // prettier-ignore
    await ask(page, 'edit', { edits: [{ do: 'words_come', id: title.id, way: 'none' }, { do: 'words_leave', id: title.id, way: 'none' }] }); // prettier-ignore
    await page.evaluate((frame) => window.cutup.go(frame), title.at + Math.round(title.lasts / 2));
    await settled(page);
    writeFileSync(`${at}${look}.png`, await page.locator('#stage').screenshot());
  }
  await page.context().close();
}
