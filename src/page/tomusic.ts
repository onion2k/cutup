/** What is asked before the cuts go to where the music changes: how far one may be moved, with what that would do to the video as it is now. */
import { RATE } from '../core/project';
import { fittedSaid, fitToMusic, REACHES, USUAL_WISH, type Wish } from '../core/onmusic';
import type { Editor } from './editor';
import { numberRow, switchRow } from './rows';

/** Gives what opens it. What was chosen is as it was left for as long as the page is open. */
export function createToMusic(editor: Editor, done: (words: string) => void): () => void {
  const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const [dialog, comes, go] = [find<HTMLDialogElement>('to-music'), find('to-music-comes'), find<HTMLButtonElement>('to-music-go')]; // prettier-ignore
  let wish: Wish = USUAL_WISH;
  const reach = numberRow('Move a cut by up to', {
    ...{ least: REACHES.least, most: REACHES.most, step: 3, unit: 's', shown: 1 / RATE },
    words: 'A cut with no change as near as this stays where it is',
    settle() {},
    set(to) {
      wish = { ...wish, reach: Math.round(to) };
      show();
    },
  });
  const heard = switchRow(
    'Clips with sound of their own too',
    (is) => {
      wish = { ...wish, heard: is };
      show();
    },
    'Something that is said in them can be cut off',
  );
  const show = () => {
    const fitted = fitToMusic(editor.project, wish);
    reach.show(wish.reach);
    heard.show(wish.heard);
    // Where no clip is heard there is nothing to choose.
    heard.element.hidden = !wish.heard && !fitted.heard;
    go.disabled = !fitted.moved;
    comes.replaceChildren(
      ...fittedSaid(fitted).map((words) => {
        const line = document.createElement('li');
        line.textContent = words;
        return line;
      }),
    );
  };
  find('to-music-rows').append(reach.element, heard.element);
  find('to-music-close').addEventListener('click', () => dialog.close());
  go.addEventListener('click', () => {
    const [words] = fittedSaid(fitToMusic(editor.project, wish));
    const moved = editor.edit((from) => fitToMusic(from, wish).project);
    dialog.close();
    if (moved) done(words!.replace(' goes ', ' went ').replace(' go ', ' went '));
  });
  return () => {
    show();
    dialog.showModal();
  };
}
