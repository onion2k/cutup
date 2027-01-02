/** Every transition there is, between the two shots it would join. Each stands half way, and goes through as it moves. */
import { offered } from '../core/pack';
import { findItem, setTransition } from '../core/edits';
import { endOf, USUAL_TRANSITION, type Look } from '../core/project';
import { TRANSITIONS } from '../draw/transitions';
import { itemName, joinBy, meant } from './choosing';
import type { Editor } from './editor';
import { seenIn } from '../core/recordings';
import { createGrid, thumbOf, type Previews } from './previews';
import type { Thumbs } from './thumbs';

export interface Picker {
  /** Shows what they are for now. Nothing is drawn while it is out of sight. */
  show(): void;
}
/** What pickers are given of the page. */
export interface Around {
  readonly editor: Editor;
  readonly thumbs: Thumbs;
  readonly previews: Previews;
  readonly frame: () => number;
  readonly go: (frame: number) => void;
  readonly plays: () => boolean;
  readonly say: (words: string) => void;
}

export function createPicker({ editor, thumbs, previews, frame, go, plays, say }: Around): Picker {
  const words = document.getElementById('for')!;
  /** The join they are for, and the look it has. */
  const target = () => {
    const id = meant(editor.project, editor.chosen, frame());
    const found = id === undefined ? undefined : findItem(editor.project, id);
    return found && { ...found, id: found.item.id, before: found.items[found.i - 1]! };
  };
  const lookOf = (id: string): Look => {
    const its = target()?.item.transition;
    // By the settings that the pack has for it, where there are any.
    return its?.id === id
      ? its
      : (editor.project.pack?.transitions?.find((one) => one.id === id) ?? { id, settings: {} });
  };
  const grid = createGrid({
    box: document.getElementById('picks')!,
    shaders: [...TRANSITIONS.values()].sort(
      (a, b) =>
        Number(b.id === USUAL_TRANSITION.id) - Number(a.id === USUAL_TRANSITION.id) || a.name.localeCompare(b.name),
    ),
    ...{ previews, plays },
    press: (id) => pick(id),
    draw(id, moves) {
      // It stands a little at each end, for the shots themselves to be seen.
      const progress = moves ? Math.max(0, Math.min(1, moves.part * 1.3 - 0.15)) : 0.5;
      previews.draw({ kind: 'transition', look: lookOf(id), progress });
    },
  });
  const pick = (id: string) => {
    const its = target();
    if (!its) return;
    const same = its.item.transition?.id === id;
    if (!same) editor.edit((project) => joinBy(project, its.id, lookOf(id)), { choose: () => ({ kind: 'join', id: its.id }) }); // prettier-ignore
    editor.choose({ kind: 'join', id: its.id });
    const now = target()!;
    if (!plays()) go(Math.floor((now.item.at + endOf(now.before)) / 2));
    say(`${TRANSITIONS.get(id)!.name}, ${itemName(editor.project, now.before)} into ${itemName(editor.project, now.item)}`); // prettier-ignore
    grid.run(id);
  };

  let shots: readonly (ImageBitmap | undefined)[] = [];
  let drawnFor: string | undefined;
  return {
    show() {
      const its = target();
      words.textContent = its
        ? `${itemName(editor.project, its.before)} into ${itemName(editor.project, its.item)}`
        : 'Put two images or videos on one layer, and one can become the other by any of these.';
      grid.show(
        !!its,
        new Set(its?.item.transition ? [its.item.transition.id] : []),
        offered(editor.project).transitions,
      );
      if (!grid.inSight) return;
      const [before, item] = [its?.before, its?.item].map((one) => one && seenIn(editor.project, one));
      const next = [thumbOf(thumbs, before, before?.lasts ?? 0), thumbOf(thumbs, item, 0)];
      const looks = JSON.stringify(its?.item.transition) ?? 'none';
      const fresh = next.map((one, i) => one !== shots[i] || drawnFor === undefined);
      if (!fresh.some(Boolean) && looks === drawnFor) return;
      [drawnFor, shots] = [looks, next];
      for (const [i, as] of (['from', 'to'] as const).entries()) if (fresh[i]) previews.sample(as, next[i]);
      grid.draw();
    },
  };
}
/** The look of a join with one of its settings changed. */
export const withSetting = (editor: Editor, id: string, changes: Record<string, number>) =>
  editor.edit((project) => {
    const its = findItem(project, id)?.item.transition;
    return its ? setTransition(project, id, { ...its, settings: { ...its.settings, ...changes } }) : project;
  }, { doing: `${id} ${Object.keys(changes).join()}` }); // prettier-ignore
