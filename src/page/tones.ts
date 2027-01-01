/**
 * How light each clip is and which way its colours lean, measured once a project has its clips evened out. It goes by the small
 * pictures there are of them anyway. What was measured goes in the project as no step of its own, or undoing would take
 * it back and have it measured again.
 */
import { putTones, toneOf, unmeasured } from '../core/grading';
import type { Tone } from '../core/project';
import type { Editor } from './editor';
import type { Thumbs } from './thumbs';

/** How many pictures of a clip are looked at, and how large, in dots. */
const MANY = 8;
const SIZE = { width: 48, height: 27 };
/** How long `ready` waits at most, and how often it looks, in milliseconds. */
const PATIENCE = 15_000;
const LOOK = 100;

export interface Tones {
  /** Measures what can be and is not. To be called whenever the project or the small pictures may have changed. */
  show(): void;
  /** Waits until there is nothing left to measure, or it takes too long. */
  ready(): Promise<void>;
}

function measured(pictures: readonly ImageBitmap[]): Tone | undefined {
  const { width, height } = SIZE;
  const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!;
  return toneOf(pictures.map((one) => {
    context.drawImage(one, 0, 0, width, height);
    return context.getImageData(0, 0, width, height).data;
  })); // prettier-ignore
}

export function createTones(editor: Editor, thumbs: Thumbs): Tones {
  const tones = new Map<string, Tone>();
  /** Those of which there is no picture to be had. */
  const blind = new Set<string>();
  const left = () => unmeasured(editor.project).filter(({ id }) => !blind.has(id));
  const show = () => {
    // It would put back what is being dragged.
    if (editor.drags) return;
    const all = left();
    for (const { id } of all) {
      const pictures = tones.has(id) ? undefined : thumbs.first(id, MANY);
      if (!pictures) continue;
      const tone = measured(pictures);
      if (tone) tones.set(id, tone);
      else blind.add(id);
    }
    if (all.some(({ id }) => tones.has(id))) editor.amend((from) => putTones(from, tones));
  };
  return {
    show,
    async ready() {
      for (let gone = 0; left().length && gone < PATIENCE; gone += LOOK) {
        show();
        if (left().length) await new Promise((resolve) => setTimeout(resolve, LOOK));
      }
    },
  };
}
