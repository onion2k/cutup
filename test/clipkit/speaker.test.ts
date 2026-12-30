/** How the picture and the sound of a video are kept together in the page. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSpeaker, stepFor } from '../../src/clipkit/speaker';
import { MOMENTS } from '../../src/clipkit/stereo';

describe('keeping the picture in step with the sound', () => {
  it('does nothing where they are together', () => {
    expect(stepFor(2, 2, 10, true)).toBe(0);
  });

  it('makes up a little at a time, either way', () => {
    expect(stepFor(2, 2.05, 10, true)).toBeCloseTo(0.005, 9);
    expect(stepFor(2, 1.95, 10, true)).toBeCloseTo(-0.005, 9);
  });

  it('comes together, and stays so, from as far as it eases', () => {
    for (const off of [-0.09, 0.09]) {
      let [picture, sound] = [1, 1 + off];
      for (let i = 0; i < 60; i++) {
        sound += 1 / 60;
        picture += 1 / 60 + (stepFor(picture + 1 / 60, sound, 10, true) as number);
      }
      expect(Math.abs(picture - sound)).toBeLessThan(0.001);
    }
  });

  it('leaps on after a sound that has gone ahead, as where the page was held up', () => {
    expect(stepFor(2, 2.4, 10, false)).toBeCloseTo(0.4, 9);
  });

  it('sends for the sound where that is behind, or far away', () => {
    expect(stepFor(2, 1.8, 10, false)).toBe('send');
    expect(stepFor(2, 5, 10, false)).toBe('send');
    // Once, told of on the way home: the picture begins again and the sound has long ended.
    expect(stepFor(0, 12, 10, false)).toBe('send');
  });

  it('knows them for neighbours round the end of one that goes round, and only there', () => {
    expect(stepFor(9.98, 10.02, 10, true)).toBeCloseTo(0.004, 9);
    expect(stepFor(0.02, 39.98, 10, true)).toBeCloseTo(-0.004, 9);
    expect(stepFor(0.02, 9.98, 10, false)).toBe('send');
  });
});

/**
 * What Chrome was seen to say as sound begins, frame by frame. How late it is heard is said to be nothing until some has
 * been put out, also where it was known before a pause, and its clock hardly goes on until then.
 */
describe('a speaker whose browser does not know yet how late it is heard', () => {
  const sound = { clock: 0, late: 0, out: false };
  /** Where in the sound each one that was begun set off from. */
  let begun: number[] = [];
  class Node {
    readonly gain = { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {} };
    connect() {}
    disconnect() {}
    start(_: number, from: number) {
      begun.push(from);
    }
    stop() {}
  }
  class Context extends Node {
    readonly state = 'running';
    readonly baseLatency = 0;
    get currentTime() {
      return sound.clock;
    }
    get outputLatency() {
      return sound.late;
    }
    getOutputTimestamp = () => ({ contextTime: 0, performanceTime: sound.out ? 1000 : 0 });
    resume = () => Promise.resolve();
    suspend = () => Promise.resolve();
  }
  class Buffer {
    readonly duration: number;
    constructor({ length, sampleRate }: { length: number; sampleRate: number }) {
      this.duration = length / sampleRate;
    }
    copyToChannel() {}
  }
  beforeEach(() => {
    begun = [];
    vi.stubGlobal('AudioContext', Context);
    vi.stubGlobal('GainNode', Node);
    vi.stubGlobal('AudioBufferSourceNode', Node);
    vi.stubGlobal('AudioBuffer', Buffer);
    vi.stubGlobal('document', { hidden: false, addEventListener() {} });
  });
  afterEach(() => vi.unstubAllGlobals());

  const quiet = { left: new Float32Array(MOMENTS * 4), right: new Float32Array(MOMENTS * 4) };
  /** Begins with this said of it, and gives a frame: what is said by then, and how far the picture is moved. */
  const play = (clock: number, late: number) => {
    Object.assign(sound, { clock, late, out: false });
    const speaker = createSpeaker();
    speaker.wake();
    speaker.play(quiet, 0, false);
    let picture = 0;
    return (clock: number, late: number, out = true) => {
      Object.assign(sound, { clock, late, out });
      picture += 1 / 60;
      const step = speaker.step(picture);
      picture += step;
      return step;
    };
  };

  it('does not have the picture leap where it was known before a pause and is forgotten', () => {
    const frame = play(0.019, 0.2);
    for (let i = 0; i < 6; i++) expect(frame(0.024, 0, false)).toBe(0);
    // 0.018 of it has been heard, and the picture is 7 frames on.
    expect(frame(0.037, 0.2)).toBeCloseTo((0.018 - 7 / 60) * 0.1, 9);
    expect(begun).toEqual([0.2]);
  });

  it('leaves the picture alone until it is known, and then has the sound come to it', () => {
    const frame = play(0.008, 0);
    for (let i = 0; i < 4; i++) expect(frame(0.008, 0, false)).toBe(0);
    expect(frame(0.024, 0.192)).toBe(0);
    expect(begun).toEqual([0, 5 / 60 + 0.192]);
    expect(frame(0.024 + 1 / 60, 0.192)).toBeCloseTo(0, 9);
  });

  it('has the sound come to the picture, and not the picture leap, where it was begun by what is no longer so', () => {
    const frame = play(1, 0.3);
    expect(frame(1 + 1 / 60, 0.01)).toBe(0);
    expect(begun).toEqual([0.3, 1 / 60 + 0.01]);
    // But the picture goes after a sound that is far ahead later on, as after a page that was held up.
    expect(frame(1 + 2 / 60 + 0.2, 0.01)).toBeCloseTo(0.2, 9);
  });

  it('goes by the sound after half a second where the browser never says that any was put out', () => {
    const frame = play(0, 0);
    expect(frame(0.01, 0, false)).toBe(0);
    expect(frame(0.5, 0, false)).toBe(0);
    expect(begun).toEqual([0]);
    expect(frame(0.52, 0, false)).toBe(0);
    expect(begun).toEqual([0, 3 / 60]);
    // And from then on at once.
    expect(frame(0.52 + 1 / 60 + 0.05, 0, false)).toBeCloseTo(0.005, 9);
  });

  it('waits again as a page that was hidden is seen again, however long the sound has been going', () => {
    const frame = play(1, 0.2);
    for (let i = 1; i < 120; i++) expect(frame(1 + i / 60, 0.2)).toBeCloseTo(0, 9);
    expect(frame(3, 0, false)).toBe(0);
    expect(frame(3.005, 0, false)).toBe(0);
    expect(Math.abs(frame(3.02, 0.2))).toBeLessThan(0.01);
    expect(begun).toEqual([0.2]);
  });
});
