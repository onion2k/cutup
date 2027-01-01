/**
 * What is asked beneath a take of a sound that is to be gone on from: which part of it is made again, how long it becomes, or how
 * far off the others are. It says nothing to whoever makes them, and is there for one take at a time.
 */
import { baseSaid, FARS, LEAST_PART, LONGEST_WISH, MAKES, MOST_TAKES, usualBase, WAYS, waysOf, type Base, type Making, type Way } from '../core/takes'; // prettier-ignore
import type { Pacing } from './pacing';
import { button, group, numberRow, selectRow, textRow, type Row } from './rows';

/** What a take is that can be gone on from. */
export interface Source {
  readonly make: Making;
  readonly says: string;
  /** In seconds. */
  readonly lasts: number;
  readonly file: File;
  /** What it is called by now. */
  readonly name: () => string;
  /** Where it goes in the list: what comes of it is put there. */
  readonly line: HTMLElement;
}
/** What is asked for, of which there are to be so many. */
export interface Going {
  readonly source: Source;
  readonly base: Base;
  readonly says: string;
  readonly seconds: number;
  readonly count: number;
}
export interface Redoing {
  readonly element: HTMLElement;
  /** Nothing can be asked as something is made, but for that to stop. */
  show(busy: boolean, able: boolean): void;
  close(): void;
}
/** How much longer one becomes at first, in seconds. */
const MORE = 30;
const HINTS: Record<Way, string> = {
  redo: 'Drag over the picture to choose the part. The rest stays as it is, and counts for more than the words.',
  longer: 'Most music comes to an end, so the last of it is made again as well. All before that stays as it is.',
  like: 'The same words give another of its kind, and other words take it that way.',
};

export function createRedoing(
  source: Source,
  {
    pacing,
    opens,
    create,
    stop,
  }: {
    /** The picture of it, where there is one, to mark the part on. */
    readonly pacing: Pacing | undefined;
    /** It was opened, and whatever else is open is to close. */
    readonly opens: () => void;
    readonly create: (of: Going) => void;
    readonly stop: () => void;
  },
): Redoing {
  const { make, lasts } = source;
  const { most } = MAKES[make];
  const element = document.createElement('div');
  element.className = 'redoing';
  const held = document.createElement('div');
  held.className = 'asked';
  held.hidden = true;
  const ways = waysOf(make, lasts);
  let way: Way | undefined;
  const bases: Partial<Record<Way, Base>> = {};
  let says = source.says;
  let seconds = Math.min(most, Math.ceil(lasts) + MORE);
  let count = 2;
  let [busy, able] = [false, false];

  const buttons = ways.map((one) => [one, button(WAYS[one], () => open(way === one ? undefined : one))] as const);
  const hint = document.createElement('p');
  hint.className = 'soft';
  const tenths = { step: 0.1, unit: 's', settle: () => undefined };
  const from = numberRow('From', { ...tenths, least: 0, most: Math.max(0, lasts - LEAST_PART), set: (to) => part(to, undefined) }); // prettier-ignore
  const to = numberRow('To', { ...tenths, least: LEAST_PART, most: Math.max(LEAST_PART, lasts), set: (at) => part(undefined, at) }); // prettier-ignore
  const on = numberRow('Go on from', { ...tenths, least: 0, most: Math.max(0, lasts - LEAST_PART), set: (to) => part(to, undefined) }); // prettier-ignore
  const length = numberRow('New length', {
    ...{ least: Math.min(most, Math.ceil(lasts + LEAST_PART)), most, step: 1, unit: 's', settle: () => undefined },
    set(at) {
      seconds = Math.round(at);
      show();
    },
  });
  const far = selectRow('How far off', (at) => {
    bases.like = { way: 'like', far: Number(at) };
    show();
  });
  const words = textRow('How it is to sound', {
    lines: 3,
    set(text) {
      says = text;
      show();
    },
    settle: () => undefined,
  });
  words.element.querySelector('textarea')!.maxLength = LONGEST_WISH;
  const many = numberRow('Takes', {
    ...{ least: 1, most: MOST_TAKES, step: 1, settle: () => undefined },
    set(at) {
      count = Math.round(at);
      show();
    },
  });
  const go = button('', () => {
    const base = way && bases[way];
    if (!base || busy) return;
    const whole = way === 'longer' ? seconds : Math.ceil(lasts);
    create({ source, base, says: says.trim(), seconds: Math.max(MAKES[make].least, Math.min(most, whole)), count });
  });
  go.className = 'strong';
  const halt = button('Stop', stop);
  held.append(hint, ...[from, to, on, length, far, words, many].map((row: Row<never>) => row.element), group(go, halt));
  element.append(group(...buttons.map(([, one]) => one)), held);

  /** Another beginning or end of the part, by which the other makes way where it is too near. In tenths, as it is read. */
  const part = (begins: number | undefined, ends: number | undefined) => {
    const now = bases[way!];
    if (!now || now.way === 'like') return;
    const whole = Math.floor(lasts * 10) / 10;
    const tenth = (at: number) => Math.round(Math.max(0, Math.min(whole, at)) * 10) / 10;
    let first = Math.min(tenth(begins ?? now.from), tenth(whole - LEAST_PART));
    if (now.way === 'longer') bases.longer = { way: 'longer', from: first };
    else {
      let last = Math.max(tenth(ends ?? now.to), LEAST_PART);
      if (last - first < LEAST_PART) {
        if (begins === undefined) first = tenth(last - LEAST_PART);
        else last = tenth(first + LEAST_PART);
      }
      bases.redo = { way: 'redo', from: first, to: last };
    }
    show();
  };
  const open = (to: Way | undefined) => {
    if (to) opens();
    way = to;
    if (way) bases[way] ??= usualBase(way, lasts);
    show();
  };
  const show = () => {
    for (const [one, its] of buttons) {
      its.setAttribute('aria-pressed', String(one === way));
      its.disabled = busy && one !== way;
    }
    element.hidden = !able;
    held.hidden = !way;
    const base = way && able ? bases[way] : undefined;
    pacing?.mark(
      base?.way === 'redo' ? [base.from, base.to] : base?.way === 'longer' ? [base.from, lasts] : undefined,
      base?.way === 'redo' ? part : undefined,
    );
    if (!way || !base) return;
    hint.textContent = HINTS[way];
    from.element.hidden = to.element.hidden = way !== 'redo';
    on.element.hidden = length.element.hidden = way !== 'longer';
    far.element.hidden = way !== 'like';
    if (base.way === 'redo') {
      from.show(base.from);
      to.show(base.to);
    }
    if (base.way === 'longer') on.show(base.from);
    length.show(seconds);
    far.show({ now: String(base.way === 'like' ? base.far : ''), all: FARS.map(([at, words]) => [String(at), words]) });
    words.show(says);
    many.show(count);
    for (const one of held.querySelectorAll<HTMLInputElement>('input, select, textarea')) one.disabled = busy;
    go.disabled = busy || !says.trim();
    go.textContent = count === 1 ? 'Create 1 take' : `Create ${count} takes`;
    go.title = baseSaid(base, source.name());
    halt.hidden = !busy;
  };
  show();
  return {
    element,
    show(is, can) {
      [busy, able] = [is, can];
      show();
    },
    close: () => way && open(undefined),
  };
}
