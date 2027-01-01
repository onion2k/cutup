/**
 * Plays a project: one clock, which the sound leads where there is any, and the picture and its players go by. An edit made
 * as it plays is seen at once, and heard once it has been mixed.
 */
import { createSpeaker } from '../clipkit/speaker';
import { heardIn } from '../core/at';
import type { Stereo } from '../core/mix';
import { lengthOf, RATE, type Project } from '../core/project';
import type { Sound } from './sound';
import type { Stage } from './stage';

/** The most the clock goes on by between two frames, in seconds, so that a page that was hidden goes on where it was. */
const MOST_STEP = 0.1;

export interface Playing {
  /** Goes on with another project, at the place it is at. Where more changes are to come at once, it is not mixed yet. */
  set(project: Project, more?: boolean): Promise<void>;
  /** To be called in the press itself, or the browser lets nothing be heard. */
  play(): void;
  pause(): Promise<void>;
  /** Goes to a frame, and shows it exactly where it is not playing. */
  go(frame: number): Promise<void>;
  mute(is: boolean): void;
  /** Another file is at hand, so all is to be mixed again. */
  renew(): void;
  readonly on: boolean;
  readonly seconds: number;
  /** How far the picture was from the sound with each of the last frames, in seconds, less what was made up. */
  readonly steps: readonly number[];
  /** Whether the sound there is to hear is what the project now is. */
  readonly heard: boolean;
  /** That sound, for the tests. */
  readonly mix: Stereo | undefined;
}

/** `moved` is told with each frame, and as it begins and stops. `toHear` is the project as it is heard here, which may have less to hear. */
export function createPlaying(
  stage: Stage,
  sound: Sound,
  moved: () => void,
  toHear: (project: Project) => Project,
): Playing {
  const speaker = createSpeaker();
  let project: Project | undefined;
  let mix: Stereo | undefined;
  let mixed = true;
  let [on, seconds, last, asked] = [false, 0, 0, 0];
  const steps: number[] = [];
  let woken = false;
  /** What there was to hear when it was last mixed. */
  let mixedFor = '';

  const length = () => (project ? lengthOf(project) / RATE : 0);
  const frameNow = () => Math.max(0, Math.min(Math.round(length() * RATE) - 1, Math.floor(seconds * RATE + 1e-6)));

  const stop = () => {
    on = false;
    cancelAnimationFrame(asked);
    speaker.stop();
  };
  const tick = (now: number) => {
    if (!on) return;
    seconds += Math.min(MOST_STEP, Math.max(0, now - last) / 1000);
    last = now;
    const step = speaker.step(seconds);
    steps.push(step);
    if (steps.length > 600) steps.shift();
    seconds = Math.max(0, seconds + step);
    if (seconds >= length()) {
      seconds = length();
      stop();
      void stage.still(frameNow());
      moved();
      return;
    }
    stage.play(seconds);
    moved();
    asked = requestAnimationFrame(tick);
  };

  let newest = 0;
  const hear = async () => {
    if (!project) return;
    const its = ++newest;
    mixed = false;
    speaker.doubt();
    const made = await sound.mix(toHear(project));
    if (its !== newest) return;
    mix = made;
    mixed = true;
    if (on) speaker.play(mix, seconds, false);
  };

  return {
    async set(next, more = false) {
      project = next;
      seconds = Math.min(seconds, length());
      // Chrome takes over a tenth of a second to have anything to play sound by, which would hold up the first press on Play.
      if (!woken && length()) {
        woken = true;
        speaker.wake();
        speaker.stop();
      }
      // Most changes leave all that is heard as it was.
      const its = JSON.stringify([lengthOf(next), heardIn(toHear(next))]);
      if (!more && its !== mixedFor) {
        mixedFor = its;
        void hear();
      }
      await stage.set(next);
      if (!on) await stage.still(frameNow());
      moved();
    },
    play() {
      if (on || !length()) return;
      speaker.wake();
      // From its end it begins again.
      if (frameNow() >= Math.round(length() * RATE) - 1) seconds = 0;
      on = true;
      steps.length = 0;
      last = performance.now();
      if (mixed) speaker.play(mix, seconds, false);
      asked = requestAnimationFrame(tick);
      moved();
    },
    async pause() {
      if (!on) return;
      stop();
      moved();
      await stage.still(frameNow());
    },
    async go(frame) {
      // The middle of a frame, so that it is not the one before by some rounding.
      seconds = Math.max(0, Math.min(length(), (frame + 0.5) / RATE));
      if (on) {
        if (mixed) speaker.play(mix, seconds, false);
        return;
      }
      // Said before it is drawn, or a second press on a key would go from where the first one did.
      moved();
      await stage.still(frameNow());
    },
    mute: (is) => speaker.mute(is),
    renew() {
      mixedFor = '';
    },
    get on() {
      return on;
    },
    get seconds() {
      return seconds;
    },
    steps,
    get mix() {
      return mix;
    },
    get heard() {
      return mixed;
    },
  };
}
