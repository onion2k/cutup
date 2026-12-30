/** The tools of the timeline that need more than one edit, each by its key there and by a button in the details. */
import { findItem, idOf } from '../core/edits';
import { endOf, type Project } from '../core/project';
import { CLOSER, punch, soundApart } from '../core/tools';
import type { Editor } from './editor';

export interface Tools {
  /** Has the picture be closer in from the line on, or farther out again. */
  punch(way: 'in' | 'out'): void;
  soundApart(): void;
  /** Does what a key pressed in the timeline is for, and says if there was anything. */
  key(key: string, shift: boolean): boolean;
}

export function createTools(
  editor: Editor,
  { frame, say, tell, silences }: { frame: () => number; say: (words: string) => void; tell: (words: string) => void; silences: () => void }, // prettier-ignore
): Tools {
  /** The item that is chosen, or the picture in front under the line. */
  const target = (project: Project) => {
    const { chosen } = editor;
    if (chosen?.kind === 'item') return chosen.id;
    const pictures = project.layers.filter(({ kind }) => kind === 'picture');
    return pictures.flatMap(({ items }) => items.filter((one) => one.at <= frame() && frame() < endOf(one))).at(-1)?.id;
  };
  /** Makes a change to it, chooses what comes of that, and says how it went, a refusal where all can see it. */
  const use = (
    change: (from: Project, id: string) => Project,
    choose: (next: Project, id: string) => string,
    done: string,
    not: string,
  ) => {
    // prettier-ignore
    const id = target(editor.project);
    const did = !!id && editor.edit((from) => change(from, id), { choose: (next) => ({ kind: 'item', id: choose(next, id) }) }); // prettier-ignore
    tell(did ? '' : not);
    if (did) say(done);
  };
  const tools: Tools = {
    punch(way) {
      const layers = (project: Project) => project.layers.reduce((sum, { items }) => sum + items.length, 0);
      const before = layers(editor.project);
      use(
        (from, id) => punch(from, id, frame(), way === 'in' ? CLOSER : 1 / CLOSER),
        (next, id) => (layers(next) > before ? idOf(next) : id),
        way === 'in' ? 'Closer from here on' : 'Farther out from here on',
        `It cannot go ${way} here: the line has to be over an image or a video, and not in a transition.`,
      );
    },
    soundApart() {
      const id = target(editor.project);
      const item = id && findItem(editor.project, id)?.item;
      if (item && item.what.kind === 'video' && item.volume === 0) return tell('This video says nothing already.');
      use(soundApart, idOf, 'Its sound is on a layer of its own', 'There is no sound to take off, or no sound layer with room for it.'); // prettier-ignore
    },
    key(key, shift) {
      const by = { p: () => tools.punch(shift ? 'out' : 'in'), a: () => tools.soundApart(), q: silences }[
        key.toLowerCase()
      ];
      by?.();
      return !!by;
    },
  };
  return tools;
}
