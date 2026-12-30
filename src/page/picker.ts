/**
 * Every transition there is, between the two shots it would join. Each stands half way, and goes through while it is
 * pointed at, come to by the keyboard, or just picked. For someone who asked their system for less motion none does.
 */
import { offered } from '../core/pack';
import { findItem, setTransition } from '../core/edits';
import { endOf, RATE, USUAL_TRANSITION, type Item, type Look } from '../core/project';
import { TRANSITIONS } from '../draw/transitions';
import type { ToPicker } from '../draw/picks';
import { itemName, joinBy, meant } from './choosing';
import type { Editor } from './editor';
import type { Thumbs } from './thumbs';

const SIZE = { width: 224, height: 126 };
/** How long one goes through for, in milliseconds, and how often before it stands again. */
const THROUGH = 1400;
const TIMES = 3;

export interface Picker {
  /** Shows what they are for now. Nothing is drawn while it is out of sight. */
  show(): void;
}

export function createPicker({
  editor,
  thumbs,
  frame,
  go,
  plays,
  say,
}: {
  editor: Editor;
  thumbs: Thumbs;
  frame: () => number;
  go: (frame: number) => void;
  plays: () => boolean;
  say: (words: string) => void;
}): Picker {
  const [box, words] = [document.getElementById('picks')!, document.getElementById('for')!];
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let worker: Worker | undefined;
  const buttons = new Map<string, HTMLButtonElement>();
  for (const { id, name } of [...TRANSITIONS.values()].sort(
    (a, b) =>
      Number(b.id === USUAL_TRANSITION.id) - Number(a.id === USUAL_TRANSITION.id) || a.name.localeCompare(b.name),
  )) {
    // prettier-ignore
    const [button, canvas, label] = [document.createElement('button'), document.createElement('canvas'), document.createElement('span')]; // prettier-ignore
    [button.type, label.textContent, canvas.width, canvas.height] = ['button', name, SIZE.width, SIZE.height];
    button.append(canvas, label);
    button.addEventListener('click', () => pick(id));
    button.addEventListener('pointerenter', (event) => event.pointerType === 'mouse' && run(id));
    button.addEventListener('pointerleave', () => rest(id));
    button.addEventListener('focus', () => button.matches(':focus-visible') && run(id));
    button.addEventListener('blur', () => rest(id));
    box.append(button);
    buttons.set(id, button);
  }
  const post = (message: ToPicker, transfer: Transferable[] = []) => worker?.postMessage({ picks: message }, transfer);

  /** The join they are for, and the look it has. */
  const target = () => {
    const id = meant(editor.project, editor.chosen, frame());
    const found = id === undefined ? undefined : findItem(editor.project, id);
    return found && { ...found, id: found.item.id, before: found.items[found.i - 1]! };
  };
  const lookOf = (id: string): Look => {
    const its = target()?.item.transition;
    // By the settings that the pack has for it, where there are any.
    return its?.id === id
      ? its
      : (editor.project.pack?.transitions?.find((one) => one.id === id) ?? { id, settings: {} });
  };
  const draw = (id: string, progress = 0.5) => post({ type: 'draw', look: lookOf(id), progress });

  let running: { readonly id: string; readonly from: number } | undefined;
  const rest = (id: string) => {
    if (running?.id !== id) return;
    running = undefined;
    draw(id);
  };
  const tick = (now: number) => {
    if (!running) return;
    const { id, from } = running;
    const gone = (now - from) / THROUGH;
    if (gone >= TIMES) return rest(id);
    // It stands a little at each end, for the shots themselves to be seen.
    if (!plays()) draw(id, Math.max(0, Math.min(1, (gone % 1) * 1.3 - 0.15)));
    requestAnimationFrame(tick);
  };
  const run = (id: string) => {
    if (still.matches || running?.id === id || buttons.get(id)!.disabled) return;
    if (running) rest(running.id);
    running = { id, from: performance.now() };
    requestAnimationFrame(tick);
  };

  const pick = (id: string) => {
    const its = target();
    if (!its) return;
    const same = its.item.transition?.id === id;
    if (!same) editor.edit((project) => joinBy(project, its.id, lookOf(id)), { choose: () => ({ kind: 'join', id: its.id }) }); // prettier-ignore
    editor.choose({ kind: 'join', id: its.id });
    const now = target()!;
    if (!plays()) go(Math.floor((now.item.at + endOf(now.before)) / 2));
    say(`${TRANSITIONS.get(id)!.name}, ${itemName(editor.project, now.before)} into ${itemName(editor.project, now.item)}`); // prettier-ignore
    run(id);
  };

  /** What an item shows at its beginning or its end. */
  const shot = (item: Item | undefined, into: number): ImageBitmap | undefined =>
    item && 'media' in item.what
      ? thumbs.at(item.what.media, 'speed' in item.what ? (item.what.from + into * item.what.speed) / 100 / RATE : 0)
      : undefined;
  let shots: readonly (ImageBitmap | undefined)[] = [];
  let drawnFor = '';

  return {
    show() {
      const its = target();
      words.textContent = its
        ? `${itemName(editor.project, its.before)} into ${itemName(editor.project, its.item)}`
        : 'Put two images or videos on one layer, and one can become the other by any of these.';
      const { transitions } = offered(editor.project);
      for (const [id, button] of buttons) {
        button.hidden = !!transitions && !transitions.has(id);
        button.disabled = !its;
        button.setAttribute('aria-pressed', String(!!its && its.item.transition?.id === id));
      }
      if (!box.offsetParent) return;
      if (!worker) {
        worker = new Worker(new URL('../draw/draw.worker.ts', import.meta.url), { type: 'module' });
        const canvases = [...buttons].map(([id, button]) => ({ id, canvas: button.querySelector('canvas')!.transferControlToOffscreen() })); // prettier-ignore
        post({ type: 'start', size: SIZE, canvases }, canvases.map(({ canvas }) => canvas)); // prettier-ignore
      }
      const next = [shot(its?.before, its?.before.lasts ?? 0), shot(its?.item, 0)];
      const looks = JSON.stringify(its?.item.transition);
      const fresh = next.some((one, i) => one !== shots[i]) || !drawnFor;
      if (!fresh && looks === drawnFor) return;
      [drawnFor, shots] = [looks ?? 'none', next];
      void (async () => {
        if (fresh) {
          const [from, to] = await Promise.all(next.map((one, i) => createImageBitmap(one ?? drawn(i))));
          // Others were chosen meanwhile.
          if (next !== shots) {
            from!.close();
            to!.close();
            return;
          }
          post({ type: 'shots', from: from!, to: to! }, [from!, to!]);
        }
        for (const id of buttons.keys()) if (running?.id !== id) draw(id);
      })();
    },
  };
}
/** Two shots to go between where there are none yet: a light one and a dark. */
function drawn(i: number): OffscreenCanvas {
  const canvas = new OffscreenCanvas(SIZE.width, SIZE.height);
  const context = canvas.getContext('2d')!;
  const { width, height } = SIZE;
  context.fillStyle = i ? '#3a3a3a' : '#d9d9d9';
  context.fillRect(0, 0, width, height);
  context.fillStyle = i ? '#d9d9d9' : '#3a3a3a';
  context.beginPath();
  if (i) context.rect(width * 0.6, height * 0.2, width * 0.2, height * 0.6);
  else context.arc(width * 0.3, height / 2, height * 0.28, 0, 7);
  context.fill();
  return canvas;
}
/** The look of a join with one of its settings changed. */
export const withSetting = (editor: Editor, id: string, changes: Record<string, number>) =>
  editor.edit((project) => {
    const its = findItem(project, id)?.item.transition;
    return its ? setTransition(project, id, { ...its, settings: { ...its.settings, ...changes } }) : project;
  }, { doing: `${id} ${Object.keys(changes).join()}` }); // prettier-ignore
