/** The files of the project: what each is, and ways to put one on the timeline, by a press or by dragging it there. */
import { add, removeMedia } from '../core/edits';
import { PARTS, type Media, type Project } from '../core/project';
import type { Drag, Editor } from './editor';
import { button } from './rows';
import { lasting } from './scale';
import type { Thumbs } from './thumbs';
import type { Timeline } from './timeline';

export interface Bin {
  show(): void;
}
/** The layer a file goes to by itself: the one chosen, or that something chosen is on, or the first of its kind. */
export function layerFor({ project, chosen }: Pick<Editor, 'project' | 'chosen'>, media: Media): string {
  const kind = media.kind === 'sound' ? 'sound' : 'picture';
  const all = project.layers.filter((layer) => layer.kind === kind);
  const mine = all.find(({ id, items }) => id === chosen?.id || items.some((one) => one.id === chosen?.id));
  return (mine ?? all[0])?.id ?? '';
}

/** Draws a small picture so that it fills all of its canvas. */
export function cover(context: CanvasRenderingContext2D, picture: ImageBitmap): void {
  const { width, height } = context.canvas;
  const scale = Math.max(width / picture.width, height / picture.height);
  const [w, h] = [picture.width * scale, picture.height * scale];
  context.drawImage(picture, (width - w) / 2, (height - h) / 2, w, h);
}

export function createBin(
  editor: Editor,
  timeline: Timeline,
  thumbs: Thumbs,
  say: (words: string) => void,
  elsewhere: (media: string) => boolean,
  /** Keeps a file in the library. */
  keep: (media: Media) => void,
): Bin {
  const [list, none] = [document.getElementById('bin')!, document.getElementById('no-files')!];
  const rows = new Map<string, HTMLElement>();
  const lastOf = (next: Project) => ({ kind: 'item', id: `n${next.made}` }) as const;

  const make = (media: Media): HTMLElement => {
    const [row, canvas, name, length] = [document.createElement('li'), document.createElement('canvas'), document.createElement('span'), document.createElement('span')]; // prettier-ignore
    [canvas.width, canvas.height] = [192, 108];
    canvas.setAttribute('aria-hidden', 'true');
    [name.className, length.className] = ['name', 'soft'];
    name.textContent = name.title = media.name;
    const font = media.kind === 'font';
    length.textContent = font ? 'Font, for the words of cards' : media.kind === 'image' ? 'Image' : lasting(media.lasts / PARTS); // prettier-ignore
    const put = button('Add', () => {
      const layer = layerFor(editor, media);
      const done = editor.edit((from) => add(from, layer, { media: media.id }), { choose: lastOf });
      say(done ? `${media.name} is at the end` : `There is no room for ${media.name}.`);
    });
    put.setAttribute('aria-label', `Add ${media.name} to the timeline`);
    const away = button('Remove', () => {
      editor.edit((from) => removeMedia(from, media.id));
      say(`${media.name} ${font ? 'is gone' : 'and all that showed it is gone'}. Undo brings it back.`);
      (list.querySelector('button') ?? document.getElementById('files')!).focus();
    });
    away.setAttribute('aria-label', `Remove ${media.name}`);
    const library = button('Keep', () => keep(media));
    library.setAttribute('aria-label', `Keep ${media.name} in the library`);
    library.title = 'Keeps it in the library, for any other video';
    const held = document.createElement('span');
    held.className = 'choices';
    held.append(...(font ? [] : [put, library]), away);
    row.append(canvas, name, length, held);

    canvas.addEventListener('pointerdown', (event) => {
      if (event.button || event.pointerType !== 'mouse' || font) return;
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      const drag: Drag = editor.drag();
      const lasts = media.kind === 'image' ? 120 : Math.floor(media.lasts / PARTS);
      let there = false;
      const move = ({ clientX, clientY }: PointerEvent) => {
        const to = timeline.under(clientX, clientY);
        const layer = to && editor.project.layers.find(({ id }) => id === to.layer);
        there = !!layer && (layer.kind === 'sound' ? media.heard : media.kind !== 'sound');
        drag.to((from) => (there ? add(from, to!.layer, { media: media.id }, timeline.near(to!.frame, lasts)) : from));
      };
      const over = new AbortController();
      const stop = (how: 'end' | 'cancel') => () => {
        over.abort();
        drag[how]();
        if (how === 'end' && there) editor.choose(lastOf(editor.project));
      };
      const { signal } = over;
      canvas.addEventListener('pointermove', move, { signal });
      canvas.addEventListener('pointerup', stop('end'), { signal });
      canvas.addEventListener('pointercancel', stop('cancel'), { signal });
      window.addEventListener('keydown', ({ key }) => key === 'Escape' && stop('cancel')(), { signal });
    });
    return row;
  };

  return {
    show() {
      // What is on show as a clip of the pack is not listed twice, nor are its fonts.
      const theirs = Object.values(editor.project.pack?.from?.files ?? {});
      const media = editor.project.media.filter(
        // Nor what came by itself to be heard with a transition or a title, which is chosen on the page of settings.
        ({ id, kind, cue }) => !cue && !(theirs.includes(id) && kind === 'font') && !elsewhere(id),
      );
      none.hidden = media.length > 0;
      for (const [id, row] of rows)
        if (!media.some((one) => one.id === id)) {
          row.remove();
          rows.delete(id);
        }
      media.forEach((one, i) => {
        let row = rows.get(one.id);
        if (!row) rows.set(one.id, (row = make(one)));
        if (list.children[i] !== row) list.insertBefore(row, list.children[i] ?? null);
        const picture = thumbs.at(one.id, one.lasts / PARTS / 60);
        const context = row.querySelector('canvas')!.getContext('2d')!;
        if (one.kind === 'font') {
          context.clearRect(0, 0, 192, 108);
          context.font = 'bold 60px system-ui';
          context.textAlign = 'center';
          context.fillStyle = getComputedStyle(context.canvas).color;
          context.fillText('Aa', 96, 76);
        }
        if (picture) cover(context, picture);
      });
    },
  };
}
