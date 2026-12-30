/**
 * Copying and pasting of items, by the keys everyone knows and by buttons. What is copied is held here and not by the
 * browser, as it is of use to this project alone. Text is copied as it is anywhere.
 */
import { copied, duplicated, lookLike, pasted, type Copied } from '../core/blocks';
import { endOf, type Project } from '../core/project';
import { allOf, idsOf } from './choosing';
import type { Editor } from './editor';

export interface Clipboard {
  copy(): void;
  paste(): void;
  /** Has what is chosen look as what was copied first does. */
  pasteLook(): void;
  duplicate(): void;
  /** Does what a key pressed with Ctrl or Cmd is for, and says if there was anything. */
  key(key: string, shift: boolean): boolean;
  /** Whether there is anything to paste. */
  readonly full: boolean;
  show(): void;
}

export function createClipboard(
  editor: Editor,
  {
    frame,
    go,
    say,
    changed,
  }: { frame: () => number; go: (frame: number) => void; say: (words: string) => void; changed: () => void },
): Clipboard {
  const find = (id: string) => document.getElementById(id) as HTMLButtonElement;
  let held: Copied = [];
  const many = (count: number) => (count === 1 ? '1 item' : `${count} items`);
  /** Puts new items in, chooses them, and gives where the last of them ends. */
  const put = (change: (from: Project) => Project): number | undefined => {
    const { made } = editor.project;
    const had = new Set(editor.project.layers.flatMap(({ items }) => items.map(({ id }) => id)));
    const fresh = (project: Project) => project.layers.flatMap(({ items }) => items.filter(({ id }) => !had.has(id)));
    const done = editor.edit(change, { choose: (next) => allOf(fresh(next).map(({ id }) => id)) });
    if (!done || editor.project.made === made) return undefined;
    return Math.max(...fresh(editor.project).map(endOf));
  };

  const copy = () => {
    const ids = idsOf(editor.chosen);
    if (!ids.length) return say('Nothing is chosen.');
    held = copied(editor.project, ids);
    changed();
    say(`${many(held.length)} copied`);
  };
  const paste = () => {
    if (!held.length) return say('Nothing was copied.');
    const { chosen } = editor;
    const end = put((from) => pasted(from, held, frame(), chosen?.kind === 'layer' ? chosen.id : undefined));
    if (end === undefined) return say('It cannot be pasted: there is no room, or its file is gone.');
    // For the next to go after it, and not before.
    go(end);
    say(`${many(held.length)} pasted`);
  };
  const pasteLook = () => {
    const [from] = held;
    const ids = idsOf(editor.chosen);
    if (!from || !ids.length) return say(from ? 'Nothing is chosen.' : 'Nothing was copied.');
    say(editor.edit((project) => lookLike(project, ids, from.item)) ? 'The look was pasted' : 'It looks like that already.'); // prettier-ignore
  };
  const duplicate = () => {
    const ids = idsOf(editor.chosen);
    if (!ids.length) return say('Nothing is chosen.');
    say(put((from) => duplicated(from, ids)) === undefined ? 'There is no room for another.' : `${many(ids.length)} duplicated`); // prettier-ignore
  };
  for (const [id, press] of [['copy', copy], ['paste', paste], ['duplicate', duplicate]] as const) find(id).addEventListener('click', press); // prettier-ignore

  return {
    ...{ copy, paste, pasteLook, duplicate },
    key(key, shift) {
      const by = { c: copy, v: shift ? pasteLook : paste, d: duplicate }[key.toLowerCase()];
      // Words that are marked anywhere on the page are what is meant to be copied.
      if (!by || (by === copy && (shift || getSelection()?.toString()))) return false;
      by();
      return true;
    },
    get full() {
      return held.length > 0;
    },
    show() {
      const none = !idsOf(editor.chosen).length;
      find('copy').disabled = none;
      find('duplicate').disabled = none;
      find('paste').disabled = !held.length;
    },
  };
}
