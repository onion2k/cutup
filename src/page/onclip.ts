/**
 * What is being drawn on a clip, or changed there, by `drawing.ts`: only one thing at a time, for as long as the clip is what is
 * chosen and can be seen. Meanwhile it is shown with none of its zooms, as all of it is to be there to draw on. What is drawn, and
 * what comes of it, is said by whoever opens it, which is `zooming.ts` or `marking.ts`.
 */
import { FRAMES, type Project } from '../core/project';
import type { Ends } from '../core/spots';
import { unzoomed } from '../core/zoom';
import type { Drawing, Looks } from './drawing';
import type { Drag, Editor } from './editor';
import { picturesIn } from './handles';
import { button } from './rows';

export interface Drawable extends Looks {
  /** The item, and what on it is changed, where it is not something new. */
  readonly id: string;
  readonly one?: string | undefined;
  readonly now: (project: Project) => Ends | undefined;
  /** The project with that one somewhere else. */
  readonly change?: (from: Project, ends: Ends) => Project;
  /** Something new has been drawn. */
  readonly put?: (ends: Ends) => void;
  /** The project in which all of the clip is to be seen, where that is more than one with no zooms. */
  readonly bare?: (project: Project) => Project;
  /** The same as it is to be seen while that is still to be put in. */
  readonly seen?: (project: Project, ends: Ends) => Project;
}
export interface OnClip {
  /** What is being drawn or changed, when nothing else on the picture is. */
  readonly on: Drawable | undefined;
  /** The project as it is to be seen here. */
  plain(project: Project): Project;
  /** Goes to where it can be seen first, where that is somewhere else. */
  open(what: Drawable, at?: number): void;
  close(): void;
  show(): void;
}

/** Only for as long as it is on, as a button that is one of several to choose from has no line round it. */
export const lit = (one: HTMLElement, on: boolean) => {
  if (on) one.setAttribute('aria-pressed', 'true');
  else one.removeAttribute('aria-pressed');
};
/** Where a picture lies with none of its zooms, and what of it is shown. */
export const liesAt = (project: Project, id: string, at: number) => picturesIn(unzoomed(project, id), at).find(({ shown }) => shown.item === id); // prettier-ignore

export function createOnClip(
  editor: Editor,
  {
    frame,
    go,
    plays,
    pause,
    again,
    tell,
  }: {
    frame: () => number;
    go: (frame: number) => void;
    plays: () => boolean;
    pause: () => void;
    /** What is to be seen is something else, though the project is not. */
    again: () => void;
    tell: (words: string) => void;
  },
): OnClip {
  let now: Drawable | undefined;
  let drawing: Drawing | undefined;
  let drag: Drag | undefined;
  /** Something new, that is in no project yet. */
  let fresh: Ends | undefined;
  /** Where the keyboard was. */
  let back: Element | null = null;

  const close = () => {
    if (!now) return;
    const held = document.activeElement?.closest('#drawing');
    now = fresh = undefined;
    drag?.cancel();
    drag = undefined;
    drawing?.close();
    drawing = undefined;
    if (held && back instanceof HTMLElement && back.isConnected) back.focus({ preventScroll: true });
    again();
  };
  /** Whether what it is drawn on is still there to be seen, and is what is chosen. */
  const stands = (its: Drawable) => {
    const { chosen, project } = editor;
    return !plays() && chosen?.kind === 'item' && chosen.id === its.id && !chosen.also && !!liesAt(its.bare?.(project) ?? project, its.id, frame()) && (!its.one || !!its.now(project)); // prettier-ignore
  };
  const draw = async (its: Drawable) => {
    const { openDrawing } = await import('./drawing');
    if (now !== its) return;
    drawing = openDrawing({
      ...its,
      frame: () => FRAMES[editor.project.frame],
      lies: () => liesAt(its.bare?.(editor.project) ?? editor.project, its.id, frame())!.pass,
      now: () => its.now(editor.project),
      to(ends) {
        if (its.one) {
          (drag ??= editor.drag()).to((from) => its.change?.(from, ends) ?? from);
          return;
        }
        fresh = ends;
        if (its.seen) again();
      },
      done(how) {
        drag?.[how]();
        drag = undefined;
        const drew = fresh;
        fresh = undefined;
        if (!its.one && how === 'end' && drew) its.put?.(drew);
        else if (drew) again();
      },
      close,
    });
  };

  return {
    get on() {
      return now;
    },
    plain(project) {
      if (!now) return project;
      const all = unzoomed(now.bare?.(project) ?? project, now.id);
      return fresh && now.seen ? now.seen(all, fresh) : all;
    },
    open(what, at) {
      if (now && now.id === what.id && now.name === what.name && now.one === what.one) return close();
      close();
      tell('');
      if (plays()) pause();
      back = document.activeElement;
      editor.choose({ kind: 'item', id: what.id });
      now = what;
      if (at !== undefined) go(at);
      again();
      void draw(what).catch(() => {
        close();
        tell('What is drawn with could not be fetched. Try it again.');
      });
    },
    close,
    show() {
      if (!now) return;
      if (stands(now)) drawing?.show();
      else close();
    },
  };
}

/** What both kinds of rows begin with: a name that has it on the picture, its time played, and out. */
export function headOf(press: { readonly open: () => void; readonly play: () => void; readonly remove: () => void }) {
  const element = document.createElement('div');
  element.className = 'points';
  element.setAttribute('role', 'group');
  const box = button('', press.open);
  return { element, box, all: [box, button('Play it', press.play), button('Remove', press.remove)] };
}
/** Has as many of these as there are of something, each made once and in its place. */
export function createRows<T extends { readonly id: string }>(
  held: HTMLElement,
  make: (id: string) => { readonly element: HTMLElement; show(project: Project, nth: number): void },
) {
  const all = new Map<string, ReturnType<typeof make>>();
  return (project: Project, now: readonly T[]) => {
    for (const [id, { element }] of all)
      if (!now.some((one) => one.id === id)) {
        element.remove();
        all.delete(id);
      }
    now.forEach(({ id }, i) => {
      let its = all.get(id);
      if (!its) all.set(id, (its = make(id)));
      if (held.children[i] !== its.element) held.insertBefore(its.element, held.children[i] ?? null);
      its.show(project, i);
    });
  };
}
