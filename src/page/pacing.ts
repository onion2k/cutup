/**
 * A take of music as it would be cut: how loud it is, with its changes and beats, and every other shot on another ground. The
 * shot that would be on show is lit as it plays, so that the pace is seen as well as heard.
 */
import { changesIn, cutsBy, paceSaid, type Listened, type PaceId } from '../core/pace';
import { PARTS, RATE } from '../core/project';

export interface Heard extends Listened {
  /** How loud it is at each of its frames, from 0 to 1. */
  readonly loud: Float32Array;
}
export interface Pacing {
  readonly element: HTMLElement;
  /** What was heard in it, or nothing where it could not be read. */
  heard(its: Heard | undefined): void;
  show(pace: PaceId): void;
  /** Marks a part of it, in seconds, which can be drawn with a mouse or a finger where somebody is to be told of it. */
  mark(part: readonly [from: number, to: number] | undefined, drawn?: (from: number, to: number) => void): void;
}
/** How far a press goes before it is a drag, in pixels. */
const DRAG = 4;
/** As many strokes as it is drawn with, and how high it is, by which all of it is drawn to any size. */
const [STROKES, HIGH] = [240, 100];

export function createPacing(player: HTMLAudioElement, first: PaceId): Pacing {
  const made = <T extends keyof HTMLElementTagNameMap>(tag: T, name: string) => Object.assign(document.createElement(tag), { className: name }); // prettier-ignore
  const drawn = (tag: string, name: string) => {
    const one = document.createElementNS('http://www.w3.org/2000/svg', tag);
    one.setAttribute('class', name);
    return one;
  };
  const [element, wave, flags, line, words] = [made('div', 'pacing'), made('div', 'wave'), made('div', 'flags'), made('div', 'line'), made('p', 'soft')]; // prettier-ignore
  const marked = made('div', 'marked');
  const svg = drawn('svg', '');
  svg.setAttribute('preserveAspectRatio', 'none');
  const [bands, now, sound, beats, turns] = [drawn('path', 'bands'), drawn('path', 'now'), drawn('path', 'loud'), drawn('path', 'beats'), drawn('path', 'turns')]; // prettier-ignore
  svg.append(bands, now, sound, beats, turns);
  marked.hidden = true;
  wave.append(svg, marked, flags, line);
  wave.setAttribute('role', 'img');
  wave.hidden = true;
  words.textContent = 'Listening for its changes and its beat…';
  element.append(wave, words);

  let its: Heard | undefined;
  let pace = first;
  let ends: readonly number[] = [];
  const whole = () => its!.lasts / PARTS / RATE;
  const box = (from: number, to: number) => `M${from} 0H${to}V${HIGH}H${from}Z`;

  const place = () => {
    if (!its) return;
    const at = Math.min(whole(), player.currentTime);
    line.style.left = `${(100 * at) / whole()}%`;
    const i = ends.findLastIndex((one) => one <= at);
    const lit = at > 0 && ends[i + 1] !== undefined ? box(ends[i]!, ends[i + 1]!) : '';
    if (now.getAttribute('d') !== lit) now.setAttribute('d', lit);
  };
  const go = () => {
    place();
    // One that was taken away is not gone on with.
    if (!player.paused && element.isConnected) requestAnimationFrame(go);
  };
  for (const one of ['play', 'pause', 'seeked', 'ended']) player.addEventListener(one, go);
  const timeAt = (x: number) => {
    const { left, width } = wave.getBoundingClientRect();
    return Math.max(0, Math.min(1, (x - left) / width)) * whole();
  };
  let part: readonly [number, number] | undefined;
  let drawing: ((from: number, to: number) => void) | undefined;
  /** Where the press began, and whether it has become a drag, after which it is no click. */
  let pressed: number | undefined;
  let dragged = false;
  wave.addEventListener('pointerdown', (event) => {
    dragged = false;
    if (!drawing || event.button) return;
    pressed = event.clientX;
    wave.setPointerCapture(event.pointerId);
  });
  wave.addEventListener('pointermove', ({ clientX }) => {
    if (pressed === undefined || !drawing) return;
    dragged ||= Math.abs(clientX - pressed) >= DRAG;
    if (dragged) drawing(timeAt(Math.min(pressed, clientX)), timeAt(Math.max(pressed, clientX)));
  });
  for (const one of ['pointerup', 'pointercancel']) wave.addEventListener(one, () => (pressed = undefined));
  const showPart = () => {
    marked.hidden = !part || !its;
    if (!part || !its) return;
    marked.style.left = `${(100 * part[0]) / whole()}%`;
    marked.style.width = `${(100 * (Math.min(whole(), part[1]) - part[0])) / whole()}%`;
  };
  wave.addEventListener('click', ({ clientX }) => {
    if (dragged) return;
    player.currentTime = timeAt(clientX);
    void player.play().catch(() => undefined);
  });

  const show = () => {
    if (!its) return;
    const cuts = cutsBy(pace, its);
    ends = [0, ...cuts, whole()];
    bands.setAttribute('d', ends.slice(1).map((to, i) => (i % 2 ? box(ends[i]!, to) : '')).join('')); // prettier-ignore
    beats.setAttribute('d', pace === 'turns' ? '' : cuts.map((at) => `M${at} 0V${HIGH}`).join(''));
    words.textContent = paceSaid(pace, its);
    wave.setAttribute('aria-label', `How it would be cut: ${words.textContent}`);
    place();
  };
  return {
    element,
    heard(what) {
      its = what;
      wave.hidden = !its;
      if (!its) {
        words.textContent = 'Its changes and its beat could not be found.';
        return;
      }
      svg.setAttribute('viewBox', `0 0 ${whole()} ${HIGH}`);
      const { loud } = its;
      const most = loud.reduce((a, b) => Math.max(a, b), 0.01);
      const strokes = Array.from({ length: STROKES }, (_, i) => {
        const part = loud.subarray(Math.floor((i * loud.length) / STROKES), Math.max(1, Math.ceil(((i + 1) * loud.length) / STROKES))); // prettier-ignore
        const high = (part.reduce((a, b) => Math.max(a, b), 0) / most) * 0.4 * HIGH;
        const at = ((i + 0.5) * whole()) / STROKES;
        return high < 0.5 ? '' : `M${at} ${HIGH / 2 - high}V${HIGH / 2 + high}`;
      });
      sound.setAttribute('d', strokes.join(''));
      const changes = changesIn(its);
      turns.setAttribute('d', changes.map((at) => `M${at} 0V${HIGH}`).join(''));
      flags.replaceChildren(
        ...changes.map((at) => {
          const flag = document.createElement('i');
          flag.style.left = `${(100 * at) / whole()}%`;
          return flag;
        }),
      );
      show();
      showPart();
    },
    mark(to, drawn) {
      [part, drawing] = [to, drawn];
      wave.classList.toggle('drawn', !!drawn);
      showPart();
    },
    show(to) {
      pace = to;
      show();
    },
  };
}
