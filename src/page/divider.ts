/**
 * The line between the left side and the picture, which is dragged, or moved by the arrows, for one to have more room and the
 * other less. How wide it was made is remembered by the browser. Until then it goes by the window, as the stylesheet says.
 */
const KEY = 'cutup left';
/** What the left side needs for its tabs to be beside each other, and the picture to be seen. The details take 280. */
const [LEAST, PICTURE, DETAILS, STEP] = [330, 360, 280, 24];

/** As wide as was wanted, or as there is room for in a window so wide. */
export const widthOf = (wanted: number, window: number): number =>
  Math.round(Math.max(LEAST, Math.min(wanted, window - DETAILS - PICTURE)));

export function createDivider(): void {
  const [main, line] = [document.querySelector<HTMLElement>('main')!, document.getElementById('divider')!];
  let wanted: number | undefined;
  try {
    const had = Number(localStorage.getItem(KEY));
    if (had > 0 && Number.isFinite(had)) wanted = had;
  } catch {
    // This browser keeps nothing. It goes by the window then.
  }
  const is = () => line.offsetLeft - main.offsetLeft;
  const show = () => {
    if (wanted === undefined) main.style.removeProperty('--left');
    else main.style.setProperty('--left', `${widthOf(wanted, innerWidth)}px`);
    line.setAttribute('aria-valuemin', String(LEAST));
    line.setAttribute('aria-valuemax', String(widthOf(Infinity, innerWidth)));
    line.setAttribute('aria-valuenow', String(is()));
  };
  const make = (to: number | undefined) => {
    wanted = to === undefined ? to : widthOf(to, innerWidth);
    show();
    try {
      if (wanted === undefined) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, String(wanted));
    } catch {
      // Then it is so until the page is closed.
    }
  };
  line.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    line.setPointerCapture(event.pointerId);
    const off = is() - event.clientX;
    const over = new AbortController();
    const { signal } = over;
    line.addEventListener('pointermove', ({ clientX }) => make(clientX + off), { signal });
    for (const end of ['pointerup', 'pointercancel']) line.addEventListener(end, () => over.abort(), { signal });
  });
  line.addEventListener('dblclick', () => make(undefined));
  line.addEventListener('keydown', (event) => {
    const by = { ArrowLeft: -STEP, ArrowRight: STEP }[event.key];
    if (!by) return;
    event.preventDefault();
    make(is() + by);
  });
  window.addEventListener('resize', show);
  show();
}
