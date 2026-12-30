/** Draws, away from the page, so that a shader being made or a heavy frame never holds up a press. */
import { createCompositor, type Compositor } from './compositor';
import type { FromDraw, ToDraw } from './messages';
import { passesFor } from './passes';
import { pick, type ToPicker } from './picks';
import { createReels } from './reels';

// The types here are the page's, which know nothing of a worker's own scope.
const scope = self as unknown as {
  onmessage: (event: MessageEvent<ToDraw | { readonly picks: ToPicker }>) => void;
  postMessage(message: FromDraw, transfer?: Transferable[]): void;
};
let canvas: OffscreenCanvas | undefined;
let compositor: Compositor | undefined;
let wanted: readonly string[] = [];
const reels = createReels();
/** The videos whose last frame the graphics card has. */
const there = new Set<string>();

function begin(): void {
  there.clear();
  compositor = createCompositor(canvas!);
}

async function handle(message: ToDraw): Promise<void> {
  switch (message.type) {
    case 'start':
      canvas = message.canvas;
      canvas.addEventListener('webglcontextlost', (event) => {
        // Or it would never be given back.
        event.preventDefault();
        compositor = undefined;
        scope.postMessage({ type: 'lost' });
      });
      canvas.addEventListener('webglcontextrestored', () => {
        begin();
        compositor!.ready(wanted);
        scope.postMessage({ type: 'back' });
      });
      begin();
      scope.postMessage({ type: 'started' });
      return;
    case 'open':
      scope.postMessage({ type: 'opened', id: message.id, reads: await reels.open(message.media, message.file) });
      return;
    case 'ready':
      wanted = message.transitions;
      scope.postMessage({ type: 'ready', id: message.id, refused: compositor?.ready(wanted) ?? [] });
      return;
    case 'draw': {
      const { id, size, frame, seen, films, soon, given, gone, read } = message;
      const start = performance.now();
      const left = reels.keep(new Set([...films, ...soon].map(({ key }) => key)));
      await compositor?.free();
      // Before what is new is taken in, as one can have gone and come again.
      for (const key of [...gone, ...left]) {
        compositor?.forget(key);
        there.delete(key);
      }
      for (const { key, picture, as } of given) {
        compositor?.take(key, picture, as);
        picture.close();
      }
      const before = performance.now();
      const { failed } = await reels.at(films, ({ key, width, height }, picture, turn, again) => {
        if (again && there.has(key)) return;
        compositor?.take(key, picture, { width, height, turn });
        there.add(key);
      });
      reels.soon(soon);
      const waited = performance.now() - before;
      const is = compositor;
      if (!is) {
        scope.postMessage({ type: 'drawn', id, waited, work: 0, made: 0, failed });
        return;
      }
      is.resize(size);
      is.draw(passesFor(seen, is.sizes, frame), frame);
      const drawn = {
        type: 'drawn',
        id,
        waited,
        work: performance.now() - start - waited,
        made: is.made,
        failed,
      } as const;
      const pixels = read ? is.read() : undefined;
      if (pixels) scope.postMessage({ ...drawn, pixels }, [pixels.buffer]);
      else scope.postMessage(drawn);
      return;
    }
    case 'lose': {
      const its = canvas?.getContext('webgl2')?.getExtension('WEBGL_lose_context');
      its?.loseContext();
      setTimeout(() => its?.restoreContext(), message.ms);
    }
  }
}

/** One after another, as a frame that is waited for is not to have the next drawn under it. */
let before: Promise<void> = Promise.resolve();
scope.onmessage = ({ data }) => {
  if ('picks' in data) {
    pick(data.picks);
    return;
  }
  before = before
    .then(() => handle(data))
    .catch((error: unknown) => {
      console.error(error);
      scope.postMessage({ type: 'broken', why: String(error) });
    });
};
