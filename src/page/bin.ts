/** The files of the project: what each is, and ways to put one on the timeline, by a press or by dragging it there. */
import { add, findItem, removeMedia } from '../core/edits';
import { PARTS, RATE, type Media, type Project } from '../core/project';
import { fill, firstEmpty, placeOn } from '../core/shots';
import type { Drag, Editor } from './editor';
import { button } from './rows';
import { lasting } from './scale';
import type { Thumbs } from './thumbs';
import { timeOf } from './times';
import type { Timeline } from './timeline';

export interface Bin {
  show(): void;
  /** Goes to where the files of a lot that somebody has just added are, or to the first of them that is not on show. */
  came(ids: readonly string[]): void;
}
/**
 * What the files are listed by, one kind at a time, in this order. What is read or recorded for a shot is not among the
 * sounds, as there is one for each shot, and music would be lost among them.
 */
const SORTS = [
  { id: 'video', name: 'Video' },
  { id: 'image', name: 'Pictures' },
  { id: 'sound', name: 'Sound' },
  { id: 'voice', name: 'Voices' },
  { id: 'font', name: 'Fonts' },
] as const;
export type Sort = (typeof SORTS)[number]['id'];
export const sortOf = ({ kind, voice }: Media): Sort => (voice ? 'voice' : kind);
/** Which kinds there are of these files, and which is on show: the one asked for, or the first where there is none of it. */
export function sorted(media: readonly Media[], asked?: Sort) {
  const sorts = SORTS.map(({ id }) => id).filter((id) => media.some((one) => sortOf(one) === id));
  return { sorts, on: sorts.find((id) => id === asked) ?? sorts[0] };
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

/** Draws how loud a sound is from its beginning to its end. */
function wave(context: CanvasRenderingContext2D, loud: Float32Array | undefined): void {
  const { width, height } = context.canvas;
  context.clearRect(0, 0, width, height);
  if (!loud) return;
  context.fillStyle = getComputedStyle(context.canvas).color;
  context.globalAlpha = 0.6;
  for (let x = 8; x < width - 8; x += 4) {
    const [from, to] = [x, x + 4].map((x) => Math.floor(((x - 8) / (width - 16)) * loud.length));
    const most = loud.subarray(from, Math.max(from! + 1, to!)).reduce((a, b) => Math.max(a, b), 0);
    const high = Math.max(2, most * (height - 24));
    context.fillRect(x, (height - high) / 2, 2, high);
  }
  context.globalAlpha = 1;
}

export function createBin(
  editor: Editor,
  timeline: Timeline,
  thumbs: Thumbs,
  say: (words: string) => void,
  elsewhere: (media: string) => boolean,
  /** Keeps a file in the library. */
  keep: (media: Media) => void,
  /** How loud a file is at each of its frames, from 0 to 1, as far as is known. */
  loud: (media: string) => Float32Array | undefined,
): Bin {
  const [list, none] = [document.getElementById('bin')!, document.getElementById('no-files')!];
  const [more, noSound] = [document.getElementById('more-sound')!, document.getElementById('no-sound')!];
  const choice = document.getElementById('sorts')!;
  const rows = new Map<string, HTMLElement>();
  let asked: Sort | undefined;
  // All of them are made once, so that the one that has the keyboard is never another.
  const buttons = SORTS.map(({ id, name }) => {
    const one = button(name, () => {
      asked = id;
      show();
    });
    return { id, one };
  });
  choice.append(...buttons.map(({ one }) => one));
  const lastOf = (next: Project) => ({ kind: 'item', id: `n${next.made}` }) as const;
  /** The empty place that is chosen, or the first there is, for what can be seen. */
  const placeFor = ({ kind }: Media) => {
    const { chosen, project } = editor;
    const mine = chosen?.kind === 'item' ? findItem(project, chosen.id)?.item : undefined;
    return kind === 'sound' ? undefined : mine?.what.kind === 'empty' ? mine : firstEmpty(project);
  };

  /** The one that the mouse goes over, and how far along. */
  let through: { readonly id: string; readonly part: number } | undefined;
  /** Its picture, or the one where the mouse is, with a line that says how far into it that is. */
  const drawOf = ({ id, lasts }: Media, canvas: HTMLCanvasElement) => {
    const part = through?.id === id ? through.part : undefined;
    const picture = thumbs.at(id, ((part ?? 0.5) * lasts) / PARTS / RATE);
    const context = canvas.getContext('2d')!;
    if (!picture) return;
    cover(context, picture);
    if (part === undefined) return;
    const x = Math.round(part * (canvas.width - 4));
    context.fillStyle = 'black';
    context.fillRect(x - 1, 0, 6, canvas.height);
    context.fillStyle = 'white';
    context.fillRect(x + 1, 0, 2, canvas.height);
  };
  const make = (media: Media): HTMLElement => {
    const [row, canvas, name, length] = [document.createElement('li'), document.createElement('canvas'), document.createElement('span'), document.createElement('span')]; // prettier-ignore
    [canvas.width, canvas.height] = [192, 108];
    canvas.setAttribute('aria-hidden', 'true');
    [name.className, length.className] = ['name', 'soft'];
    name.textContent = name.title = media.name;
    const font = media.kind === 'font';
    length.textContent = font ? 'For cards' : media.kind === 'image' ? '' : lasting(media.lasts / PARTS);
    const put = button('Add', () => {
      const [layer, place] = [layerFor(editor, media), placeFor(media)];
      const done = editor.edit((from) => (place ? fill(from, place.id, media.id) : add(from, layer, { media: media.id })), { choose: (next) => (place ? { kind: 'item', id: place.id } : lastOf(next)) }); // prettier-ignore
      say(
        done
          ? `${media.name} is ${place ? `at ${timeOf(place.at)}, where it was empty` : 'at the end'}`
          : `There is no room for ${media.name}.`,
      );
    });
    put.setAttribute('aria-label', `Add ${media.name} to the timeline`);
    const away = button('Remove', () => {
      editor.edit((from) => removeMedia(from, media.id));
      say(`${media.name} ${font ? 'is gone' : 'and all that showed it is gone'}. Undo brings it back.`);
      const next = list.querySelector<HTMLElement>('li:not([hidden]) button');
      const create = more.hidden ? null : more.querySelector('button');
      (next ?? create ?? document.getElementById('files')!).focus();
    });
    away.setAttribute('aria-label', `Remove ${media.name}`);
    const library = button('Keep', () => keep(media));
    library.setAttribute('aria-label', `Keep ${media.name} in the library`);
    library.title = 'Keeps it in the library, for any other video';
    const held = document.createElement('span');
    held.className = 'choices';
    held.append(...(font ? [] : [put, library]), away);
    row.append(canvas, name, length, held);
    // All of a video can be looked through by going over its picture, before it is put in.
    if (media.kind === 'video') {
      canvas.addEventListener('pointermove', (event) => {
        if (event.pointerType !== 'mouse' || event.buttons) return;
        const { left, width } = canvas.getBoundingClientRect();
        through = { id: media.id, part: Math.max(0, Math.min(1, (event.clientX - left) / width)) };
        drawOf(media, canvas);
      });
      canvas.addEventListener('pointerleave', () => {
        if (through?.id !== media.id) return;
        through = undefined;
        drawOf(media, canvas);
      });
    }

    canvas.addEventListener('pointerdown', (event) => {
      if (event.button || event.pointerType !== 'mouse' || font) return;
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      const drag: Drag = editor.drag();
      const lasts = media.kind === 'image' ? 120 : Math.floor(media.lasts / PARTS);
      let there = false;
      let place: string | undefined;
      const move = ({ clientX, clientY }: PointerEvent) => {
        const to = timeline.under(clientX, clientY);
        const layer = to && editor.project.layers.find(({ id }) => id === to.layer);
        there = !!layer && (layer.kind === 'sound' ? media.heard : media.kind !== 'sound');
        drag.to((from) => {
          place = there ? placeOn(from, to!.layer, to!.frame)?.id : undefined;
          return place !== undefined
            ? fill(from, place, media.id)
            : there
              ? add(from, to!.layer, { media: media.id }, timeline.near(to!.frame, lasts))
              : from;
        });
      };
      const over = new AbortController();
      const stop = (how: 'end' | 'cancel') => () => {
        over.abort();
        drag[how]();
        if (how === 'end' && there)
          editor.choose(place === undefined ? lastOf(editor.project) : { kind: 'item', id: place });
      };
      const { signal } = over;
      canvas.addEventListener('pointermove', move, { signal });
      canvas.addEventListener('pointerup', stop('end'), { signal });
      canvas.addEventListener('pointercancel', stop('cancel'), { signal });
      window.addEventListener('keydown', ({ key }) => key === 'Escape' && stop('cancel')(), { signal });
    });
    return row;
  };

  /** What is on show as a clip of the pack is not listed twice, nor are its fonts. */
  const listed = () => {
    const theirs = Object.values(editor.project.pack?.from?.files ?? {});
    return editor.project.media.filter(
      // Nor what came by itself to be heard with a transition or a title, which is chosen on the page of settings.
      ({ id, kind, cue }) => !cue && !(theirs.includes(id) && kind === 'font') && !elsewhere(id),
    );
  };
  const show = () => {
    const media = listed();
    const { sorts, on: first } = sorted(media, asked);
    // Sound has its place also before there is any, as that is where whoever wants some looks for it.
    const on = asked === 'sound' && media.length ? asked : first;
    const silent = !sorts.includes('sound');
    choice.hidden = !media.length;
    more.hidden = media.length > 0 && on !== 'sound';
    noSound.hidden = !media.length || !silent;
    for (const { id, one } of buttons) {
      one.hidden = !sorts.includes(id) && id !== 'sound';
      one.setAttribute('aria-pressed', String(id === on));
    }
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
      row.hidden = sortOf(one) !== on;
      if (one.kind === 'video' || one.kind === 'image') drawOf(one, row.querySelector('canvas')!);
      const context = row.querySelector('canvas')!.getContext('2d')!;
      if (one.kind === 'font') {
        context.clearRect(0, 0, 192, 108);
        context.font = 'bold 60px system-ui';
        context.textAlign = 'center';
        context.fillStyle = getComputedStyle(context.canvas).color;
        context.fillText('Aa', 96, 76);
      }
      if (one.kind === 'sound' && !row.hidden) wave(context, loud(one.id));
    });
  };
  return {
    show,
    came(ids) {
      const media = listed();
      // A voice comes by reading or recording a shot, and nobody who does that is looking for it here.
      const theirs = media.filter((one) => ids.includes(one.id) && sortOf(one) !== 'voice');
      const mine = sorted(theirs, sorted(media, asked).on);
      if (!mine.on) return;
      asked = mine.on;
      show();
    },
  };
}
