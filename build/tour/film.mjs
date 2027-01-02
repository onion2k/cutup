/**
 * Films the page, a frame at a time: each is a picture of it as it is then, held for as many frames as are asked for, so that
 * however long the page takes over anything, none of that is seen. A cursor is drawn on it, as a browser with no window has none.
 */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

export const RATE = 30;
/** How a hand goes from one place to another: off slowly, and slower again as it comes near. */
const eased = (part) => part * part * (3 - 2 * part);

export function encode(to, { rate = RATE, crf = 26, type = 'png' } = {}) {
  const ffmpeg = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', type === 'png' ? 'png' : 'mjpeg', '-r', String(rate), '-i', '-', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', String(crf), '-g', '60', '-bf', '2', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', to], { stdio: ['pipe', 'inherit', 'inherit'] }); // prettier-ignore
  const done = new Promise((good, bad) => ffmpeg.on('close', (code) => (code ? bad(new Error(`ffmpeg said ${code}`)) : good()))); // prettier-ignore
  return {
    async add(picture, times = 1) {
      for (let i = 0; i < times; i++)
        if (!ffmpeg.stdin.write(picture)) await new Promise((on) => ffmpeg.stdin.once('drain', on));
    },
    async end() {
      ffmpeg.stdin.end();
      await done;
    },
  };
}

export async function createFilm(page, to) {
  const file = encode(to);
  let at = { x: 640, y: 420 };
  let frames = 0;
  await page.evaluate(() => {
    document.getElementById('a-hand')?.remove();
    const hand = document.createElement('div');
    hand.id = 'a-hand';
    hand.popover = 'manual';
    Object.assign(hand.style, { position: 'fixed', inset: 'auto', margin: '0', padding: '0', border: '0', background: 'none', pointerEvents: 'none', overflow: 'visible', width: '30px', height: '34px' }); // prettier-ignore
    hand.innerHTML = '<svg width="30" height="34" viewBox="0 0 22 25"><path d="M2 1.500v18l4.600-4 3.100 7.200 3.600-1.600-3.100-7H16.500z" fill="#111" stroke="#fff" stroke-width="1.600" stroke-linejoin="round"/></svg>'; // prettier-ignore
    document.body.append(hand);
  });
  const shoot = async (times = 1) => {
    // Above whatever was opened since, which is above all else.
    await page.evaluate(({ x, y }) => {
      const hand = document.getElementById('a-hand');
      Object.assign(hand.style, { left: `${x - 2}px`, top: `${y - 1}px` });
      if (hand.matches(':popover-open')) hand.hidePopover();
      hand.showPopover();
    }, at);
    await file.add(await page.screenshot({ type: 'png', caret: 'initial' }), times);
    frames += times;
  };
  const middle = async (what) => {
    if ('x' in what) return what;
    await what.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await what.boundingBox();
    return { x: x + width / 2, y: y + height / 2 };
  };
  const film = {
    shoot,
    get seconds() {
      return frames / RATE;
    },
    hold: (seconds) => shoot(Math.max(1, Math.round(seconds * RATE))),
    async move(what, seconds = 0.6) {
      const [from, next] = [at, await middle(what)];
      const many = Math.round(seconds * RATE);
      for (let i = 1; i <= many; i++) {
        const part = eased(i / many);
        at = { x: from.x + (next.x - from.x) * part, y: from.y + (next.y - from.y) * part };
        await page.mouse.move(at.x, at.y);
        await shoot();
      }
    },
    async press(what, seconds) {
      await film.move(what, seconds);
      await shoot(4);
      await page.mouse.down();
      await page.mouse.up();
      await shoot(3);
    },
    async type(words, each = 2) {
      for (const letter of words) {
        await page.keyboard.type(letter);
        await shoot(each);
      }
    },
    end: () => file.end(),
  };
  return film;
}

/** A file, for a field of the page or for its own code. */
export const fileAt = (path, name, mimeType) => ({ name, mimeType, buffer: readFileSync(path) });
