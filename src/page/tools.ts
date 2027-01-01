/** The tools of the timeline that need more than one edit, each by its key there and by a button in the details. */
import { findItem, idOf } from '../core/edits';
import { addPoint, marksOf, movementOf, removePoint, setMovement } from '../core/motion';
import { endOf, type Project } from '../core/project';
import { CLOSER, punch, setUnder, soundApart, USUAL_UNDER } from '../core/tools';
import type { Editor } from './editor';
import { spoken } from './scale';

export interface Tools {
  /** Has the picture be closer in from the line on, or farther out again. */
  punch(way: 'in' | 'out'): void;
  /** Puts a point of where the item is at the line, or takes out the one that is there. */
  point(): void;
  soundApart(): void;
  /** Has the sound layer of what is chosen make way for speech, or no longer. */
  under(): void;
  /** Does what a key pressed in the timeline is for, and says if there was anything. */
  key(key: string, shift: boolean): boolean;
}

export function createTools(
  editor: Editor,
  { frame, say, tell, silences, zoom }: { frame: () => number; say: (words: string) => void; tell: (words: string) => void; silences: () => void; zoom: (id: string | undefined) => void }, // prettier-ignore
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
    point() {
      const { project } = editor;
      const id = target(project);
      const found = id && findItem(project, id);
      if (!found) return tell('There is nothing at the line to put a point of movement on.');
      const { item, layer } = found;
      if (layer.kind === 'sound') return tell('A sound has no movement to put a point of.');
      const line = frame();
      const into = line - item.at;
      if (into < 0 || into >= item.lasts)
        return tell('The line has to be over the item to put a point of movement there.');
      const there = marksOf(item, 'place', project.frame).some(({ at }) => at === into);
      const { kind } = movementOf(item, project.frame);
      // What is ready-made becomes points first. One of them may be at the line already, and is not taken out by this.
      const ready = kind !== 'own' && kind !== 'still';
      use(
        (from, id) => (there ? removePoint(from, id, 'place', into) : addPoint(ready ? setMovement(from, id, 'own', line) : from, id, 'place', line)),
        (_, id) => id,
        there ? `Point taken out at ${spoken(line)}` : `Point put at ${spoken(line)}`,
        'There can be no point of movement here.',
      ); // prettier-ignore
    },
    soundApart() {
      const id = target(editor.project);
      const item = id && findItem(editor.project, id)?.item;
      if (item && item.what.kind === 'video' && item.volume === 0) return tell('This video says nothing already.');
      use(soundApart, idOf, 'Its sound is on a layer of its own', 'There is no sound to take off, or no sound layer with room for it.'); // prettier-ignore
    },
    under() {
      const id = target(editor.project);
      const layer = id && findItem(editor.project, id)?.layer;
      if (!layer || layer.kind !== 'sound') return tell('Choose a sound for its layer to go quieter under speech.');
      const to = layer.under === undefined ? USUAL_UNDER : undefined;
      editor.edit((from) => setUnder(from, layer.id, to));
      tell('');
      say(to === undefined ? 'As loud under speech as ever' : 'Quieter under speech');
    },
    key(key, shift) {
      const by = {
        p: () => tools.punch(shift ? 'out' : 'in'),
        k: () => tools.point(),
        a: () => tools.soundApart(),
        q: silences,
        u: () => tools.under(),
        z: () => zoom(target(editor.project)),
      }[key.toLowerCase()];
      by?.();
      return !!by;
    },
  };
  return tools;
}
