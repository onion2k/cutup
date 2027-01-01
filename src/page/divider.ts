/**
 * The two sides of the picture: how wide each is, by the line beside it, which is dragged or moved by the arrows, and whether it
 * is there at all. A line that is dragged to the edge of the window hides its side, and one that is dragged from there brings
 * it back, as its button in the header does. All of it is remembered by the browser. Until then it goes by the window.
 */
export type Side = 'left' | 'right';
const SIDES = ['left', 'right'] as const;
/** What each needs to be of use: the tabs beside each other, and a row of the details. Then the picture, and a press of an arrow. */
const LEAST = { left: 330, right: 240 } as const;
const [PICTURE, STEP] = [360, 24];
/** So far past the least that there is, somebody means to have none of it. */
const GONE = 100;

/** How wide each side is in a window so wide. One that is hidden takes nothing, and what there is no room for the left gives first. */
export function widths(
  window: number,
  wanted: { readonly left?: number | undefined; readonly right?: number | undefined },
  hidden: { readonly left: boolean; readonly right: boolean },
): { left: number; right: number } {
  const usual = { left: Math.max(340, Math.min(0.29 * window, 540)), right: 280 };
  const [left, right] = SIDES.map((side) => (hidden[side] ? 0 : Math.max(LEAST[side], wanted[side] ?? usual[side])));
  const least = { left: hidden.left ? 0 : LEAST.left, right: hidden.right ? 0 : LEAST.right };
  const room = window - PICTURE;
  const its = Math.max(least.left, Math.min(left!, room - right!));
  return { left: Math.round(its), right: Math.round(Math.max(least.right, Math.min(right!, room - its))) };
}

export interface Sides {
  /** Has it be there, for whoever is led to something in it. */
  open(side: Side): void;
}

export function createSides(): Sides {
  const main = document.querySelector<HTMLElement>('main')!;
  const find = (id: string) => document.getElementById(id)!;
  const lines = { left: find('left-edge'), right: find('right-edge') };
  const buttons = { left: find('left-side'), right: find('right-side') };
  const wanted: { left?: number | undefined; right?: number | undefined } = {};
  const hidden = { left: false, right: false };
  const keyOf = (side: Side) => `cutup ${side}`;
  try {
    for (const side of SIDES) {
      const had = Number(localStorage.getItem(keyOf(side)));
      if (had > 0 && Number.isFinite(had)) wanted[side] = had;
      hidden[side] = localStorage.getItem(`${keyOf(side)} hidden`) === 'yes';
    }
  } catch {
    // This browser keeps nothing. It goes by the window then.
  }
  const now = () => widths(innerWidth, wanted, hidden);
  /** As wide as it can be while the other stays as it is. */
  const most = (side: Side) => Math.max(LEAST[side], innerWidth - PICTURE - now()[side === 'left' ? 'right' : 'left']);

  const show = () => {
    const wide = now();
    for (const side of SIDES) {
      main.style.setProperty(`--${side}`, `${wide[side]}px`);
      main.classList.toggle(`no-${side}`, hidden[side]);
      const [line, press] = [lines[side], buttons[side]];
      line.setAttribute('aria-valuemin', '0');
      line.setAttribute('aria-valuemax', String(Math.round(most(side))));
      line.setAttribute('aria-valuenow', String(wide[side]));
      press.setAttribute('aria-expanded', String(!hidden[side]));
      press.title = `${hidden[side] ? 'Show' : 'Hide'} the ${side} side`;
    }
  };
  const keep = () => {
    show();
    try {
      for (const side of SIDES) {
        const its = wanted[side];
        if (its === undefined) localStorage.removeItem(keyOf(side));
        else localStorage.setItem(keyOf(side), String(its));
        if (hidden[side]) localStorage.setItem(`${keyOf(side)} hidden`, 'yes');
        else localStorage.removeItem(`${keyOf(side)} hidden`);
      }
    } catch {
      // Then it is so until the page is closed.
    }
  };
  const hide = (side: Side, is: boolean) => {
    if (hidden[side] === is) return;
    hidden[side] = is;
    keep();
  };
  const make = (side: Side, to: number) => {
    hidden[side] = to < LEAST[side] - GONE;
    // As wide as it was before is what it comes back as.
    if (!hidden[side]) wanted[side] = Math.round(Math.max(LEAST[side], Math.min(to, most(side))));
    keep();
  };

  for (const side of SIDES) {
    const [line, way] = [lines[side], side === 'left' ? 1 : -1];
    line.addEventListener('pointerdown', (event) => {
      if (event.button) return;
      line.setPointerCapture(event.pointerId);
      const [began, was] = [event.clientX, now()[side]];
      const over = new AbortController();
      const { signal } = over;
      line.addEventListener('pointermove', ({ clientX }) => {
        make(side, was + (clientX - began) * way);
      }, { signal }); // prettier-ignore
      for (const end of ['pointerup', 'pointercancel']) line.addEventListener(end, () => over.abort(), { signal });
    });
    line.addEventListener('dblclick', () => {
      [wanted[side], hidden[side]] = [undefined, false];
      keep();
    });
    line.addEventListener('keydown', (event) => {
      const by = { ArrowLeft: -STEP, ArrowRight: STEP }[event.key];
      if (event.key === 'Enter') hide(side, !hidden[side]);
      else if (by && hidden[side]) hide(side, by * way < 0);
      else if (by) make(side, Math.max(LEAST[side], now()[side] + by * way));
      else return;
      event.preventDefault();
    });
    buttons[side].addEventListener('click', () => hide(side, !hidden[side]));
  }
  window.addEventListener('resize', show);
  show();
  return { open: (side) => hide(side, false) };
}
