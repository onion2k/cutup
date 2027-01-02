/**
 * The page of settings, in the place of the timeline and the panels: what is said once for all of a video, such as whose name is
 * on its cards, and what is seldom set of the one thing that is chosen. The picture stays beside it, for what is changed to be
 * seen. The rest of the page puts its own rows here, each in its section, and whatever has `data-settings` leads to one.
 */
import { ALWAYS } from '../core/cards';
import { setPack } from '../core/edits';
import { FONTS, packOf, type Font } from '../core/pack';
import type { Project } from '../core/project';
import { createColouring } from './colouring';
import type { Editor } from './editor';
import { createOutlining } from './outlining';
import { byFrames, setByFrames } from './times';
import { button, ownUndo, selectRow, textRow, type Row } from './rows';

const FACES: Readonly<Record<Font, string>> = { heading: 'Title font', body: 'Text font', label: 'Label font' };
const KEYS = [
  ['Space', 'Play or pause, anywhere'],
  ['Arrows', 'Go between items'],
  ['Shift and a press', 'Choose one more, or one less'],
  ['Ctrl or Cmd, Shift and arrows', 'Choose what is beside it too'],
  ['Ctrl or Cmd, and A', 'Choose all'],
  ['Shift and arrows', 'Move an item'],
  ['Alt or Option, and a drag', 'Move or trim one clip of a layout without the others'],
  ['S', 'Split at the line'],
  ['[ and ]', 'Begin or end at the line'],
  ['P', 'Punch in at the line, and with Shift out again'],
  ['K', 'Put a point of movement at the line, or take it out'],
  ['Z', 'Draw a part of the picture to zoom in on from the line on, or change the one there'],
  ['A', 'Take the sound off a video'],
  ['B', 'Go to where the music next changes, or to its next beat where those are shown, and with Shift back'],
  ['U', 'Have a sound layer go quieter under speech'],
  ['M', 'Mute the layer of what is chosen while you edit, or hear it again'],
  ['Q', 'Find the silences in what is chosen, and again to cut them'],
  ['Ctrl or Cmd, and D', 'Duplicate'],
  ['And C, or V', 'Copy, or paste at the line'],
  ['And Shift and V', 'Paste only the look'],
  ['Delete', 'Delete'],
  ['Shift and Delete', 'Delete and close the gap'],
] as const;

export interface SettingsPage {
  /** Goes there: to a section of it, or to one part of what is chosen, as `clip` and what that is found by. */
  open(to?: string): void;
  close(): void;
  readonly on: boolean;
  show(): void;
}

export function createSettings(
  editor: Editor,
  {
    opened,
    closed,
    timed,
  }: { opened: () => void; closed: () => void; /** Told once times are written otherwise. */ timed: () => void },
): SettingsPage {
  const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const [page, app, leads] = [find('settings'), find('app'), find('to-settings')];
  const settle = () => editor.settle();
  const refresh: ((project: Project) => void)[] = [];
  const row = <T>({ element, show }: Row<T>, value: (project: Project) => T) => {
    find('settings-look').append(element);
    refresh.push((project) => show(value(project)));
  };
  for (const [name, words] of Object.entries(ALWAYS))
    row(textRow(words, { settle, set: (text) => editor.edit((from) => setPack(from, { always: { [name]: text } }), { doing: `always ${name}` }) }), (from) => packOf(from).always[name] ?? ''); // prettier-ignore
  const files = ({ media }: Project) => [['', 'This device’s own'], ...media.filter(({ kind }) => kind === 'font').map(({ id, name }) => [id, name.replace(/\.(ttf|otf|woff2?)$/i, '')])] as [string, string][]; // prettier-ignore
  for (const font of FONTS)
    row(selectRow(FACES[font], (media) => editor.edit((from) => setPack(from, { fonts: { [font]: media } }))), (from) => ({ now: packOf(from).fonts[font] ?? '', all: files(from) })); // prettier-ignore
  const times = selectRow('Times are in', (to) => {
    setByFrames(to === 'frames');
    timed();
  });
  times.show({ now: byFrames() ? 'frames' : 'tenths', all: [['tenths', 'Seconds, as 0:07.4'], ['frames', 'Seconds and frames, as 0:07.12']] }); // prettier-ignore
  find('settings-times').append(times.element);
  const keys = document.createElement('dl');
  for (const [key, words] of KEYS) {
    const [dt, dd] = [document.createElement('dt'), document.createElement('dd')];
    [dt.textContent, dd.textContent] = [key, words];
    keys.append(dt, dd);
  }
  find('settings-keys').append(keys);
  refresh.push(
    createColouring(editor),
    createOutlining(editor, (words) => (find('settings-said').textContent = words)),
  );
  ownUndo(page, editor);
  // What there is on it, as it is far more than goes in sight.
  const index = document.createElement('nav');
  index.className = 'index';
  index.setAttribute('aria-label', 'Sections of the settings');
  const sections = [...page.querySelectorAll<HTMLElement>('.sets > section')].map((section) => {
    const one = button('', () => open(section.id.replace('settings-', '')));
    index.append(one);
    return { section, one, title: section.querySelector('h3')! };
  });
  page.querySelector('.top')!.append(index);
  const showIndex = () => {
    for (const { section, one, title } of sections) {
      one.hidden = section.hidden;
      if (one.textContent !== title.textContent) one.textContent = title.textContent;
    }
  };

  let shown: Project | undefined;
  const show = () => {
    if (page.hidden || shown === editor.project) return;
    shown = editor.project;
    for (const one of refresh) one(shown);
    showIndex();
  };
  /** What led here, which has the keyboard again after it. */
  let from: Element | null = null;
  let [left, top] = [0, 0];
  const turn = (on: boolean) => {
    page.hidden = !on;
    app.classList.toggle('setting', on);
    leads.setAttribute('aria-expanded', String(on));
  };
  const close = () => {
    if (page.hidden) return;
    // What is being typed is done with as its box is left.
    (document.activeElement as HTMLElement | null)?.blur();
    turn(false);
    closed();
    find('scroll').scrollLeft = left;
    scrollTo(0, top);
    const back = from?.isConnected && from.checkVisibility() ? from : leads;
    (back as HTMLElement).focus({ preventScroll: true });
  };
  const open = (to = '') => {
    if (page.hidden) {
      from = document.activeElement;
      [left, top] = [find('scroll').scrollLeft, scrollY];
    }
    turn(true);
    find('settings-said').textContent = '';
    opened();
    showIndex();
    const [section, of] = to.split(' ');
    const held = section ? find(`settings-${section}`) : undefined;
    const part = of !== undefined && held ? held.querySelector(`[data-of="${CSS.escape(of)}"]`) : undefined;
    const title = held && !held.hidden ? held.querySelector('h3')! : find('settings-title');
    title.focus({ preventScroll: true });
    if (title.id === 'settings-title') {
      page.scrollTop = 0;
      scrollTo(0, 0);
    } else (part ?? held!).scrollIntoView({ block: 'start' });
  };
  document.addEventListener('click', ({ target }) => {
    const one = (target as Element).closest<HTMLElement>('[data-settings]');
    if (one) open(one.dataset.settings);
  });
  leads.addEventListener('click', () => (page.hidden ? open() : close()));
  find('settings-done').addEventListener('click', close);
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]')) close();
  });
  return {
    open,
    close,
    get on() {
      return !page.hidden;
    },
    show,
  };
}
