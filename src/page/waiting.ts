/**
 * What is said over the picture where an empty place is: what was to be there, and a way to put it there. It is in the page
 * and never in a frame, or it could be in a video that is exported.
 */
import { waitingAt } from '../core/backdrop';
import type { Editor } from './editor';
import { button } from './rows';

export function createWaiting(editor: Editor, frame: () => number, pick: (place: string) => void): { show(): void } {
  const held = document.getElementById('waiting')!;
  const [words, its] = [document.createElement('p'), { id: '' }];
  const adds = button('', () => pick(its.id));
  held.append(words, adds);
  return {
    show() {
      const place = waitingAt(editor.project, frame());
      held.hidden = !place;
      if (!place) return;
      its.id = place.id;
      const shot = editor.project.script?.find(({ id }) => id === place.shot);
      const [says, adding] = [shot?.says || shot?.like || shot?.sees || 'This place is empty', place.what.kind === 'empty' && place.what.of === 'image' ? 'Add a picture' : 'Add a clip']; // prettier-ignore
      if (words.textContent !== says) words.textContent = says;
      if (adds.textContent !== adding) adds.textContent = adding;
    },
  };
}
