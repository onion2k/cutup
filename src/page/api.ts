/** `window.cutup`: how the tests work the app, and how anyone can look into it. */
import type { Project } from '../core/project';
import { readProject } from '../core/reading';
import type { Assistant } from './assistant';
import type { Editor } from './editor';
import type { Keeping } from './keeping';
import type { Playing } from './playing';
import type { Saver } from './saver';
import type { Shaping } from './shaping';
import type { Stage } from './stage';

export interface Api {
  /** Opens files, in this order, and gives the ids they are known by. They are not put on any layer. */
  open(files: readonly File[]): Promise<string[]>;
  /** The project as it is, to be written down. */
  project(): Project;
  /** Goes on with this one, read as if anyone had written it, and gives what was left out of it. */
  load(project: unknown): Promise<readonly string[]>;
  /** Shows a frame, and waits until it is drawn. */
  go(frame: number): Promise<void>;
  pixels: Stage['pixels'];
  readonly playing: Playing;
  readonly stage: Stage;
  readonly editor: Editor;
  readonly saver: Saver;
  readonly shaping: Shaping;
  readonly keeping: Keeping;
  /** The tools an assistant works the page by, fetched as they are first asked for. */
  assistant(): Promise<Assistant>;
}
declare global {
  interface Window {
    cutup: Api;
  }
}

export function giveApi(
  rest: Pick<Api, 'open' | 'project' | 'playing' | 'stage' | 'editor' | 'saver' | 'shaping' | 'keeping' | 'assistant'>,
  use: (project: Project) => Promise<void>,
): void {
  window.cutup = {
    ...rest,
    async load(given) {
      const read = readProject(given);
      if ('refused' in read) return [read.refused];
      await use(read.project);
      return read.problems;
    },
    go: (frame) => rest.playing.go(frame),
    pixels: () => rest.stage.pixels(),
  };
}
