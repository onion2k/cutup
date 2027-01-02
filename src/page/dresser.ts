/** Every effect there is, on the image or video it would be put on. A press puts one on, and another takes it off again. */
import { findItem, setEffects } from '../core/edits';
import { offered } from '../core/pack';
import { type Effect, type Project } from '../core/project';
import { settingsAt } from '../core/varying';
import { EFFECTS } from '../draw/effects';
import { bearing, itemName } from './choosing';
import type { Around, Picker } from './picker';
import { seenIn } from '../core/recordings';
import { createGrid, thumbOf } from './previews';

/** At what second they stand, where each that moves has something to show. */
const STANDS = 0.5;

/** The effects of an item, made others. */
export const dressed = (project: Project, id: string, by: (effects: readonly Effect[]) => readonly Effect[]): Project =>
  setEffects(project, id, by(findItem(project, id)?.item.effects ?? []));

export function createDresser({ editor, thumbs, previews, frame, plays, say }: Around): Picker {
  const words = document.getElementById('on')!;
  const target = () => bearing(editor.project, editor.chosen, frame());
  /** As the pack has it, where it says. */
  const settingsOf = (id: string) => editor.project.pack?.effects?.find((one) => one.id === id)?.settings ?? {};
  const grid = createGrid({
    box: document.getElementById('effects')!,
    shaders: [...EFFECTS.values()].sort((a, b) => a.name.localeCompare(b.name)),
    ...{ previews, plays },
    press(id) {
      const its = target();
      if (!its) return;
      const { name } = EFFECTS.get(id)!;
      const on = its.effects.some((one) => one.id === id);
      const done = editor.edit((project) => dressed(project, its.id, (all) => on ? all.filter((one) => one.id !== id) : [...all, { id, settings: settingsOf(id), strength: 1 }])); // prettier-ignore
      editor.choose({ kind: 'item', id: its.id });
      if (!done) say('There is no room for another effect');
      else say(on ? `${name} taken off ${itemName(editor.project, its)}` : `${name} on ${itemName(editor.project, its)}`); // prettier-ignore
      if (done && !on) grid.run(id);
    },
    draw(id, moves) {
      const its = target()?.effects.find((one) => one.id === id);
      // It comes on as it begins to move, for it to be seen what it does.
      const strength = moves && !moves.times ? Math.min(1, moves.part * 1.6) : 1;
      const seconds = STANDS + (moves ? (moves.times + moves.part) * 1.4 : 0);
      previews.draw({
        kind: 'effect',
        look: { id, settings: its ? settingsAt(its.settings, 0) : settingsOf(id) },
        strength,
        seconds,
      });
    },
  });

  let shot: ImageBitmap | undefined;
  let drawnFor: string | undefined;
  return {
    show() {
      const its = target();
      words.textContent = its
        ? `On ${itemName(editor.project, its)}`
        : 'Put an image or a video on a layer, and it can have any of these.';
      grid.show(!!its, new Set(its?.effects.map(({ id }) => id)), offered(editor.project).effects);
      if (!grid.inSight) return;
      const next = thumbOf(thumbs, its && seenIn(editor.project, its), (its?.lasts ?? 0) / 2);
      const looks =
        JSON.stringify([its?.effects.map(({ id, settings }) => [id, settings]), editor.project.pack?.effects]) ??
        'none';
      if (next === shot && looks === drawnFor) return;
      if (next !== shot || drawnFor === undefined) previews.sample('on', next);
      [shot, drawnFor] = [next, looks];
      grid.draw();
    },
  };
}
