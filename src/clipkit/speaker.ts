/** Plays the sound of the video in the page, as it was mixed for the file, and says how the picture keeps in step with it. */
import { MOMENTS, type Stereo } from './stereo';

/** How far apart the two may be, in seconds, before one of them is moved at once and not eased. */
const FAR = 0.1;
/** Farther than this the picture does not leap after the sound. It is somewhere else, and the sound is to come to it. */
const LOST = 1;
/** How much of what is between them is made up with each frame. */
const EASE = 0.1;
/** How long one sound takes to go as another comes, in seconds, or it would be heard as a click. */
const SWAP = 0.02;
/** How much is played, in seconds, before the sound is gone by though the browser never says that any was put out. */
const PATIENCE = 0.5;

/** What brings the two together: how many seconds more the picture is to go on by, or that the sound is to be sent to it. */
export type Step = number | 'send';

/** From where the picture and the sound each are, in seconds, the video going round after so many, or ending. */
export function stepFor(picture: number, sound: number, lasts: number, loops: boolean): Step {
  const apart = sound - picture;
  // Round the end, one is just behind the other and not nearly all of the video before it.
  const off = loops ? apart - lasts * Math.round(apart / lasts) : apart;
  if (off < -FAR || off > LOST) return 'send';
  return off > FAR ? off : off * EASE;
}

export interface Speaker {
  /** To be called in the press itself, as a browser lets nothing be heard before one. */
  wake(): void;
  /** Plays this from so many seconds into it, in place of what is playing, or nothing any more. */
  play(mix: Stereo | undefined, at: number, loops: boolean): void;
  /** What is playing is no longer what the video is, so the picture does not go by it until there is another. */
  doubt(): void;
  /** How much further the picture is to go, in seconds, to be where the sound is. The sound is sent to it where it is far off. */
  step(picture: number): number;
  mute(is: boolean): void;
  stop(): void;
}

export function createSpeaker(): Speaker {
  let context: AudioContext | undefined;
  let master: GainNode | undefined;
  let muted = false;
  let resting = 0;
  let wanted = false;
  /** The time on the clock of the context since when nothing has been put out, as it says. */
  let silent: number | undefined;
  let now:
    | {
        readonly buffer: AudioBuffer;
        readonly loops: boolean;
        readonly source: AudioBufferSourceNode;
        readonly gain: GainNode;
        /** Where in it, less the time on the clock of the context when it was there. */
        readonly shift: number;
        doubted: boolean;
        /** Whether the picture has gone by it yet. */
        followed: boolean;
      }
    | undefined;

  /** What is put out now is heard a little later, and much later by wireless headphones. */
  const late = () => context?.outputLatency || context?.baseLatency || 0;
  const hush = () => {
    if (!now || !context) return;
    const { gain, source } = now;
    const { currentTime } = context;
    gain.gain.setValueAtTime(1, currentTime);
    gain.gain.linearRampToValueAtTime(0, currentTime + SWAP);
    source.stop(currentTime + SWAP);
    now = undefined;
  };
  const begin = (buffer: AudioBuffer, at: number, loops: boolean, followed = false) => {
    if (!context || !master) return;
    hush();
    const { currentTime } = context;
    const from = at + late();
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, currentTime);
    gain.gain.linearRampToValueAtTime(1, currentTime + SWAP);
    gain.connect(master);
    const source = new AudioBufferSourceNode(context, { buffer, loop: loops });
    source.connect(gain);
    source.onended = () => gain.disconnect();
    source.start(currentTime, loops ? from % buffer.duration : from);
    now = { buffer, loops, source, gain, shift: from - currentTime, doubted: false, followed };
  };
  /** Nobody sees the picture while the page is hidden, and it stands still. */
  const seen = () => {
    if (!context) return;
    // It is refused where the browser wants a press first, and then the picture goes by its own clock.
    (wanted && !document.hidden ? context.resume() : context.suspend()).catch(() => {});
  };
  document.addEventListener('visibilitychange', seen);

  return {
    wake() {
      if (!context) {
        try {
          context = new AudioContext({ sampleRate: MOMENTS });
          master = new GainNode(context, { gain: muted ? 0 : 1 });
          master.connect(context.destination);
        } catch (error) {
          // With nothing to play it by, it is seen without being heard.
          console.warn(error);
          return;
        }
      }
      clearTimeout(resting);
      wanted = true;
      seen();
    },
    play(mix, at, loops) {
      if (!mix || !context) {
        hush();
        return;
      }
      const buffer = new AudioBuffer({ length: mix.left.length, numberOfChannels: 2, sampleRate: MOMENTS });
      buffer.copyToChannel(mix.left, 0);
      buffer.copyToChannel(mix.right, 1);
      begin(buffer, at, loops);
    },
    doubt() {
      if (now) now.doubted = true;
    },
    step(picture) {
      if (!now || now.doubted || context?.state !== 'running') return 0;
      const { buffer, loops, shift, followed } = now;
      const { currentTime } = context;
      // Until some has been put out, after a pause as well, Chrome says that it is hardly late, and is wrong by all it is.
      silent = context.getOutputTimestamp().performanceTime === 0 ? (silent ?? currentTime) : undefined;
      if (silent !== undefined && currentTime - silent < PATIENCE) return 0;
      now.followed = true;
      const step = stepFor(picture, currentTime + shift - late(), buffer.duration, loops);
      // It may have been begun by a lateness that was wrong, so at first it comes to the picture, and the picture never leaps.
      if (step !== 'send' && (followed || step <= FAR)) return step;
      begin(buffer, picture, loops, true);
      return 0;
    },
    mute(is) {
      muted = is;
      if (context) master?.gain.setTargetAtTime(is ? 0 : 1, context.currentTime, SWAP / 4);
    },
    stop() {
      hush();
      wanted = false;
      clearTimeout(resting);
      // Once the last of it has gone.
      resting = window.setTimeout(seen, SWAP * 1000 + 100);
    },
  };
}
