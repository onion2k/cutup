/**
 * The script in large type over the whole window, to be read from while filming. It goes by itself, as fast as somebody
 * reads, and is turned about for a mirror in front of the lens.
 */
import type { Shot } from '../core/project';
import { runs, WORDS_A_MINUTE } from '../core/script';
import { button } from './rows';

/** How long a shot in which nothing is said is taken to be there, in seconds, where that is all there is. */
const UNSAID = 4;
/** The most it goes on by at once, in seconds, however long the page was out of sight. */
const MOST = 0.1;

export interface Prompter {
  open(script: readonly Shot[]): void;
}

export function createPrompter(): Prompter {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, id = '') => {
    const made = document.createElement(tag);
    if (id) made.id = id;
    return made;
  };
  const [dialog, view, lines, here, bar] = [make('dialog', 'prompter'), make('div', 'prompt'), make('div', 'lines'), make('div', 'here'), make('div', 'prompt-bar')]; // prettier-ignore
  dialog.setAttribute('aria-label', 'Teleprompter');
  view.tabIndex = 0;
  view.setAttribute('role', 'region');
  view.setAttribute('aria-label', 'The script');
  view.append(lines);

  let script: readonly Shot[] = [];
  /** How far down it is, in parts of a pixel, which the browser does not always keep. */
  let place = 0;
  let height = 0;
  let speed = WORDS_A_MINUTE;
  let asked = 0;
  let last = 0;
  let lock: WakeLockSentinel | undefined;

  const put = (to: number) => {
    place = Math.max(0, Math.min(lines.offsetHeight, to));
    view.scrollTop = place;
  };
  const awake = async () => {
    if (lock && !lock.released) return;
    // Only so that a phone does not go dark while it is read from. It is no matter where that cannot be had.
    lock = await navigator.wakeLock?.request('screen').catch(() => undefined);
    if (!dialog.open) void lock?.release();
  };
  const hold = () => {
    cancelAnimationFrame(asked);
    asked = 0;
    dialog.classList.remove('going');
    go.textContent = 'Start';
  };
  const tick = (now: number) => {
    const by = Math.min(MOST, (now - last) / 1000);
    last = now;
    const seconds = ((runs(script) || script.length * UNSAID) * WORDS_A_MINUTE) / speed;
    put(place + (lines.offsetHeight / seconds) * by);
    if (place >= lines.offsetHeight) hold();
    else asked = requestAnimationFrame(tick);
  };
  const toggle = () => {
    if (asked) {
      hold();
      return;
    }
    // From its end it begins again.
    if (place >= lines.offsetHeight - 1) put(0);
    void awake();
    // On a phone the sliders make way for the words, and the keyboard is not to go with them.
    if (document.activeElement instanceof HTMLInputElement) view.focus();
    dialog.classList.add('going');
    go.textContent = 'Hold';
    last = performance.now();
    asked = requestAnimationFrame(tick);
  };
  const step = (by: -1 | 1) => {
    const all = [...lines.children].map((one) => (one as HTMLElement).offsetTop);
    const to = by > 0 ? all.find((top) => top > place + 2) : all.findLast((top) => top < place - 2);
    if (to !== undefined) put(to);
  };

  const slider = (
    name: string,
    least: number,
    most: number,
    by: number,
    shown: (value: number) => string,
    set: (value: number) => void,
  ) => {
    // prettier-ignore
    const [label, words, range] = [make('label'), make('span'), make('input')];
    Object.assign(range, { type: 'range', min: String(least), max: String(most), step: String(by) });
    range.setAttribute('aria-label', name);
    const show = (value: number) => {
      range.value = String(value);
      words.textContent = `${name}: ${shown(value)}`;
      range.setAttribute('aria-valuetext', shown(value));
      set(value);
    };
    range.addEventListener('input', () => show(Number(range.value)));
    label.append(words, range);
    return { label, show };
  };
  const pace = slider('Speed', 60, 260, 5, (value) => `${value} words a minute`, (value) => (speed = value)); // prettier-ignore
  const size = slider('Size', 20, 160, 2, String, (value) => (lines.style.fontSize = `${value}px`)); // prettier-ignore
  pace.show(WORDS_A_MINUTE);
  size.show(Math.max(32, Math.min(72, 2 * Math.round(innerWidth / 22))));

  const go = button('Start', toggle);
  go.className = 'strong';
  const mirror = button('Mirror', () => {
    const is = lines.classList.toggle('mirrored');
    mirror.setAttribute('aria-pressed', String(is));
  });
  mirror.setAttribute('aria-pressed', 'false');
  const [before, after] = [button('Previous', () => step(-1)), button('Next', () => step(1))];
  before.setAttribute('aria-label', 'Previous shot');
  after.setAttribute('aria-label', 'Next shot');
  const shots = make('div');
  shots.className = 'choices';
  shots.append(go, before, after, mirror, button('Close', () => dialog.close())); // prettier-ignore
  bar.append(shots, pace.label, size.label);
  dialog.append(view, here, bar);
  document.body.append(dialog);

  // It is turned by a finger or a wheel as well.
  view.addEventListener('scroll', () => {
    if (Math.abs(view.scrollTop - place) > 2) place = view.scrollTop;
  });
  view.addEventListener('click', toggle);
  dialog.addEventListener('keydown', (event) => {
    // Whatever was pressed last, the space bar holds it, and never turns the picture about in the middle of a shot.
    if (event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) toggle();
    } else if (!(event.target as HTMLElement).matches('input') && /^Arrow(Left|Right)$/.test(event.key)) {
      event.preventDefault();
      step(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  dialog.addEventListener('keyup', (event) => event.key === ' ' && event.preventDefault());
  dialog.addEventListener('close', () => {
    hold();
    void lock?.release();
  });
  // Larger, or on a phone that was turned, it is still at the same words.
  new ResizeObserver(() => {
    const was = height;
    height = lines.offsetHeight;
    if (was && height) put((place / was) * height);
  }).observe(lines);

  return {
    open(next) {
      script = next.filter(({ says, sees }) => says.trim() || sees.trim());
      lines.replaceChildren(
        ...script.map(({ id, says, sees }) => {
          const [one, about, words] = [make('section'), make('p'), make('p')];
          about.className = 'about';
          about.textContent = [`Shot ${next.findIndex((shot) => shot.id === id) + 1}`, sees].filter(Boolean).join(': ');
          words.textContent = says;
          one.append(about, words);
          return one;
        }),
      );
      dialog.showModal();
      height = lines.offsetHeight;
      put(0);
      view.focus();
      void awake();
    },
  };
}
