/** The frames of clips by the browser's own decoder: which is lent for each time, and that none is left open. */
import { afterEach, describe, expect, it } from 'vitest';
import { decoded, type Frames } from '../../src/clipkit/decode';
import { pixelsOf } from '../../src/clipkit/pixels';
import { clip, count, handedOut, numberIn, numberOf, open } from './clip';

afterEach(() => expect(open()).toBe(0));

/** Does this with a clip, and closes it. */
async function using(name: string, work: (frames: Frames) => Promise<void>) {
  const frames = (await decoded(await clip(name)))!;
  try {
    await work(frames);
  } finally {
    frames.close();
  }
}

describe('the frames of a clip', () => {
  it.each([
    ['thirty.mp4', 30, 90],
    ['twenty-four.mp4', 24, 48],
    ['sixty.mov', 60, 120],
  ])('are each lent in turn, and few are open at once: %s', async (name, rate, many) => {
    const before = handedOut();
    await using(name, async (frames) => {
      let most = 0;
      for (let i = 0; i < many; i++) {
        expect(numberIn(await frames.at((i + 0.5) / rate))).toBe(i);
        most = Math.max(most, open());
      }
      expect(most).toBeLessThanOrEqual(16);
    });
    // Each decoded once.
    expect(handedOut() - before).toBe(many);
  });

  it('are the first before it begins and the last after it ends', () =>
    using('thirty.mp4', async (frames) => {
      expect(numberIn(await frames.at(-1))).toBe(0);
      expect(numberIn(await frames.at(60))).toBe(89);
      expect(numberIn(await frames.at(61))).toBe(89);
      expect(numberIn(await frames.at(0))).toBe(0);
    }));

  it('change exactly when the file says', () =>
    using('thirty.mp4', async (frames) => {
      const { timestamp } = await frames.at(10.5 / 30);
      expect(numberIn(await frames.at((timestamp - 1) / 1e6))).toBe(9);
      expect(numberIn(await frames.at(timestamp / 1e6))).toBe(10);
    }));

  it('are the same one where one is on show for several times asked for', () =>
    using('twenty-four.mp4', async (frames) => {
      const one = await frames.at(5.1 / 24);
      expect(await frames.at(5.8 / 24)).toBe(one);
      expect(one.format).not.toBeNull();
    }));

  it('are right in any order, back or far on', () =>
    using('thirty.mp4', async (frames) => {
      for (const i of [50, 49, 12, 13, 89, 88, 0, 46, 44, 45, 3, 80, 3])
        expect(numberIn(await frames.at((i + 0.5) / 30))).toBe(i);
    }));

  it('are not gone through one by one where a later one stands alone', async () => {
    const before = handedOut();
    await using('thirty.mp4', async (frames) => {
      expect(numberIn(await frames.at(0.5 / 30))).toBe(0);
      const begun = count.begun;
      expect(numberIn(await frames.at(46.5 / 30))).toBe(46);
      expect(count.begun).toBe(begun + 1);
      // Going on from there is no new beginning.
      expect(numberIn(await frames.at(70.5 / 30))).toBe(70);
      expect(count.begun).toBe(begun + 1);
    });
    expect(handedOut() - before).toBeLessThan(60);
  });

  it('are gone through where only a few are passed by, as beginning again would cost more', () =>
    using('thirty.mp4', async (frames) => {
      await frames.at(28.5 / 30);
      const { begun } = count;
      expect(numberIn(await frames.at(47.5 / 30))).toBe(47);
      expect(count.begun).toBe(begun);
    }));

  it('come one after another, however soon they are asked for', () =>
    using('thirty.mp4', async (frames) => {
      // Each is read as it comes, before the next takes its place.
      const all = [7, 60, 8, 2].map((i) => frames.at((i + 0.5) / 30).then(numberIn));
      expect(await Promise.all(all)).toEqual([7, 60, 8, 2]);
    }));

  it('say how they are to be turned', async () => {
    await using('turned.mov', (frames) => Promise.resolve(expect(frames.turn).toBe(270)));
    await using('thirty.mp4', (frames) => Promise.resolve(expect(frames.turn).toBe(0)));
  });
});

describe('a clip that is closed', () => {
  it('refuses what is waited for, and what is asked for after', async () => {
    const frames = (await decoded(await clip('thirty.mp4')))!;
    await frames.at(0.5);
    const waited = expect(frames.at(2.5)).rejects.toThrow('closed');
    const next = expect(frames.at(0)).rejects.toThrow('closed');
    frames.close();
    await Promise.all([waited, next]);
    await expect(frames.at(1)).rejects.toThrow('closed');
    frames.close();
  });

  it('keeps nobody waiting, though the decoder says no more', async () => {
    const real = globalThis.VideoDecoder;
    // It takes what it is given, and nothing comes of it.
    const mute = class extends real {
      override decode() {}
      override flush = () => new Promise<void>(() => {});
      // Chromium says once more that its queue is shorter as it closes, which need not be so elsewhere.
      override set ondequeue(_: VideoDecoder['ondequeue']) {}
    };
    globalThis.VideoDecoder = mute;
    try {
      const frames = (await decoded(await clip('twenty-four.mp4')))!;
      const waited = expect(frames.at(1)).rejects.toThrow('closed');
      await new Promise((resolve) => setTimeout(resolve, 100));
      frames.close();
      await waited;
    } finally {
      globalThis.VideoDecoder = real;
    }
  });

  it('lets go of all it had, wherever in its decoding that is', async () => {
    for (let wait = 0; wait < 12; wait++) {
      const frames = (await decoded(await clip('sixty.mov')))!;
      const last = frames.at(1.9).catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, wait));
      frames.close();
      await last;
      expect(open()).toBe(0);
    }
  });
});

describe('a file that will not do', () => {
  it.each(['fragments.mp4', 'vp9.webm', 'sound.mp4'])('has no frames here: %s', async (name) => {
    expect(await decoded(await clip(name))).toBeUndefined();
  });

  it('is refused where its pictures are damaged, and leaves nothing open', async () => {
    const bytes = new Uint8Array(await (await clip('twenty-four.mp4')).arrayBuffer());
    const text = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
    const from = text.indexOf('mdat') + 4;
    const index = text.indexOf('moov');
    bytes.fill(255, from, index > from ? index - 4 : bytes.length);
    const frames = (await decoded(new File([bytes], 'damaged.mp4')))!;
    await expect(frames.at(1)).rejects.toThrow();
    await expect(frames.at(0)).rejects.toThrow();
    frames.close();
  });
});

describe('frames as pixels', () => {
  it('are upright, of the size asked for, and read once each', () =>
    using('twenty-four.mp4', async (frames) => {
      const at = pixelsOf(frames, { width: 80, height: 48 });
      const one = await at(20.2 / 24);
      expect([one.width, one.height, one.data.length]).toEqual([80, 48, 80 * 48 * 4]);
      expect(numberOf(one)).toBe(20);
      expect(await at(20.7 / 24)).toBe(one);
      expect(numberOf(await at(21.5 / 24))).toBe(21);
    }));

  it('stand up where the phone was held on its side', () =>
    using('turned.mov', async (frames) => {
      const { displayWidth, displayHeight } = await frames.at(0);
      const size = { width: displayHeight, height: displayWidth };
      const one = await pixelsOf(frames, size)(0);
      expect({ width: one.width, height: one.height }).toEqual(size);
      // As the browser's own player shows it.
      const film = document.createElement('video');
      film.muted = true;
      // It can be ready to play, and still have nothing to draw.
      const shown = new Promise((resolve, reject) => {
        film.requestVideoFrameCallback(resolve);
        film.onerror = reject;
      });
      film.src = URL.createObjectURL(await clip('turned.mov'));
      await shown;
      expect([film.videoWidth, film.videoHeight]).toEqual([size.width, size.height]);
      const context = new OffscreenCanvas(size.width, size.height).getContext('2d')!;
      context.drawImage(film, 0, 0);
      const { data } = context.getImageData(0, 0, size.width, size.height);
      let off = 0;
      for (let i = 0; i < data.length; i++) off += Math.abs(data[i]! - one.data[i]!);
      expect(off / data.length).toBeLessThan(6);
    }));
});
