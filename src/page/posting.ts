/**
 * The words that go with a video where it is posted, in a window of their own: as its script has them, to be changed and copied
 * out. Nothing is sent from here. It is only fetched once somebody wants it.
 */
import { chapterTimes, countOf, isBehind, isCut, LONGEST_POST, partsOf, POST_PLACES, postFor, putPost, SEEN_FIRST } from '../core/post'; // prettier-ignore
import { cutShort, type PostPlace } from '../core/project';
import type { Editor } from './editor';
import type { Written } from './journal';
import { button } from './rows';

export interface Posting {
  open(): void;
  /** Shows what it says now, where it is open. */
  show(): void;
}

export function createPosting(editor: Editor, { journal }: { readonly journal: (words: Written) => void }): Posting {
  const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const [dialog, about, seen, notes, does, said] = [find<HTMLDialogElement>('posting'), find('posting-about'), find('posting-seen'), find('posting-notes'), find('posting-does'), find('posting-said')]; // prettier-ignore
  const box = document.createElement('textarea');
  Object.assign(box, { dir: 'auto', maxLength: LONGEST_POST });
  find('posting-held').append(box);
  let place: PostPlace = 'linkedin';
  /** What somebody wrote that the script was put in the place of, for as long as nothing else is done here. */
  let lost: string | undefined;

  const places = Object.entries(POST_PLACES).map(([id, name]) => {
    const one = button(name, () => {
      editor.settle();
      [place, lost] = [id as PostPlace, undefined];
      said.textContent = '';
      show();
    });
    find('posting-places').append(one);
    return [id, one] as const;
  });

  /** Puts part of what is in the box where it can be pasted from, or has that part chosen where the browser will not. */
  const copies = (words: string, part: () => string) =>
    button(words, () => {
      const text = part();
      const what = words.replace('Copy', 'The').replace(/^The$/, 'The post');
      navigator.clipboard.writeText(text).then(
        () => (said.textContent = `${what} is copied. Paste it into ${POST_PLACES[place]}.`),
        () => {
          const at = box.value.indexOf(text);
          box.focus();
          box.setSelectionRange(at, at + text.length);
          said.textContent = `The browser did not let it be copied. ${what} is chosen in the box, to be copied from there.`;
        },
      );
    });
  const copy = copies('Copy', () => box.value);
  copy.className = 'strong';
  const title = copies('Copy title', () => partsOf(box.value).title);
  const rest = copies('Copy description', () => partsOf(box.value).rest);
  const again = button('Begin again from the script', () => {
    const { text } = postFor(editor.project, place);
    editor.settle();
    editor.edit((project) => putPost(project, place, undefined));
    lost = text;
    said.textContent = 'It is as the script has it again.';
    show();
    back.focus();
  });
  const back = button('Have my words back', () => {
    const text = lost;
    lost = undefined;
    editor.edit((project) => putPost(project, place, text));
    said.textContent = 'Your words are back.';
    show();
    box.focus();
  });
  const add = button('Add it to the journal', () => {
    dialog.close();
    journal({ place, says: box.value });
  });
  does.append(copy, title, rest, again, back, add);

  const show = () => {
    if (!dialog.open) return;
    const { project } = editor;
    const { text, own } = postFor(project, place);
    const film = place === 'youtube';
    for (const [id, one] of places) one.setAttribute('aria-pressed', String(id === place));
    box.setAttribute('aria-label', `The post for ${POST_PLACES[place]}`);
    // Written only where it is another, or whoever types would lose their place.
    if (box.value !== text) box.value = text;
    about.textContent = own
      ? 'You have changed it, so it stays as it is whatever is done to the script.'
      : text
        ? 'It is as your script has it, and goes along with that until you change it here.'
        : 'Nothing is said in the script yet. Write the post here, or the script first.';
    const first = document.createElement('mark');
    first.textContent = film ? '' : cutShort(text, SEEN_FIRST);
    // A line that is begun at the end is only as high as the others with something on it.
    seen.replaceChildren(first, `${text.slice(first.textContent.length)}\u200b`);
    const more = !film && text.length > SEEN_FIRST;
    const { words, over } = countOf(place, text);
    const { why } = chapterTimes(project);
    const lines = [
      words,
      more ? 'About as much as is shaded is seen on a phone before “see more”.' : '',
      !own && isCut(project, place) ? 'The script is longer than a post can be, so the end of it is left off.' : '',
      film && !own && text && why ? why : '',
      film && own && isBehind(project, text) ? 'The times in it are not those of the chapters now.' : '',
    ].filter(Boolean);
    notes.replaceChildren(...lines.map((words) => Object.assign(document.createElement('p'), { textContent: words })));
    notes.classList.toggle('over', over);
    [copy.hidden, title.hidden, rest.hidden] = [film, !film, !film];
    [copy.disabled, title.disabled, rest.disabled] = [!text, !partsOf(text).title, !partsOf(text).rest];
    [again.hidden, back.hidden] = [!own, lost === undefined];
  };

  box.addEventListener('input', () => {
    lost = undefined;
    said.textContent = '';
    editor.edit((project) => putPost(project, place, box.value), { doing: `post ${place}` });
    show();
  });
  box.addEventListener('blur', () => editor.settle());
  find('posting-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => editor.settle());
  return {
    open() {
      if (dialog.open) return;
      [said.textContent, lost] = ['', undefined];
      dialog.showModal();
      show();
    },
    show,
  };
}
