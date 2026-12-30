/** What the parts of the pack editor share: the pack as it is worked on, and a place for rows that say what it is now. */
import type { Packed } from '../core/pack';
import type { Row } from './rows';

export interface Bench {
  readonly pack: Packed;
  /** Makes a change, and says if there was any. With `doing`, all that follow by the same word are one step with it. */
  edit(change: (pack: Packed) => Packed, doing?: string): boolean;
  settle(): void;
  fileOf(id: string): File | undefined;
  say(words: string): void;
}

/** A part of the page that is made again only where `key` is another, so that whoever types or drags in it is left to it. */
export interface Panel {
  show(): void;
}
export interface Rows {
  readonly add: (...all: readonly HTMLElement[]) => void;
  readonly row: <T>(row: Row<T>, value: (pack: Packed) => T) => void;
  /** Does this each time the pack is another. */
  readonly each: (show: (pack: Packed) => void) => void;
}
export function createPanel(box: HTMLElement, bench: Bench, key: () => unknown, build: (rows: Rows) => void): Panel {
  let made: string | undefined;
  let shows: ((pack: Packed) => void)[] = [];
  return {
    show() {
      const next = JSON.stringify(key());
      if (next !== made) {
        made = next;
        shows = [];
        // Whoever was on something that is there again is on it again.
        const on = box.contains(document.activeElement) ? nameOf(document.activeElement as HTMLElement) : undefined;
        box.replaceChildren();
        build({
          add: (...all) => box.append(...all),
          row(row, value) {
            box.append(row.element);
            shows.push((pack) => row.show(value(pack)));
          },
          each: (show) => shows.push(show),
        });
        if (on !== undefined) {
          const all = [...box.querySelectorAll<HTMLElement>('button, input, select, textarea')];
          const again = all.find((one) => nameOf(one) === on && !(one as HTMLButtonElement).disabled);
          if (again) again.focus();
          else {
            // What it was at is gone, and the keyboard is not to be sent back to the top of the page.
            box.tabIndex = -1;
            box.focus();
          }
        }
      }
      for (const show of shows) show(bench.pack);
    },
  };
}
/** What someone who does not see it knows a control by. */
const nameOf = (one: HTMLElement): string =>
  one.getAttribute('aria-label') ??
  (one instanceof HTMLButtonElement ? one.textContent : (one as HTMLInputElement).labels?.[0]?.textContent) ??
  '';
