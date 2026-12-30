/**
 * One player for each video in sight, and for each that soon will be, made ready at the place it begins. While it plays a
 * player goes by itself and is only steered, which is what lets the graphics card have each frame without a copy. Held
 * still, it is sent to exactly the frame that is wanted.
 */
import { heard, letGo, Unreadable } from './files';

/** What of a file is wanted on show. */
export interface Wanted {
  /** Whose it is: an item's id. */
  readonly key: string;
  readonly media: string;
  /** How far into its file, and how fast it goes. */
  readonly seconds: number;
  readonly speed: number;
}

/** How far from its place a player may be before it is sent there, and how far a held one, in seconds as they pass. */
const ADRIFT = 0.12;
const HELD = 0.004;
/** One nearer than that goes faster or slower to come to it: by so much for each second it is off, and no more. */
const PULL = 4;
const MOST_PULL = 0.3;
/** Nearer than this it is left as it is. */
const NEAR = 0.012;
/** A player takes a while to come to a place, and is sent as far on as that, or it would always come too late. */
const MOST_LEAD = 1;
/** How long the time of one is thought to stand still once it is told to play, in seconds, and the most that is believed. */
const BEGINS = 0.04;
const MOST_BEGINS = 0.2;
/**
 * How long it is left alone once it has set off, in seconds. Where a video has sound, though it is muted, Chrome holds its
 * picture for a third of a second if its speed is changed as it begins.
 */
const SETTLES = 0.4;
/** Sent to its very end some show nothing. */
const BEFORE_END = 0.002;

export interface Player {
  readonly media: string;
  /** Sends it to exactly this place, and waits until it shows it. */
  hold(seconds: number): Promise<void>;
  /**
   * Said again with each frame. It is to be here just now and go on; or to be here and wait; or it is only `coming`, and is
   * here on its way to where it is first seen, which may be before its file begins. It sets off in time to be going by then.
   */
  steer(seconds: number, speed: number, how: 'goes' | 'waits' | 'coming'): void;
  /** What it shows, if that is new since it was last asked, or `again` all the same. Whoever has it closes it. */
  frame(again: boolean): VideoFrame | undefined;
  /** How far it is from its place, in seconds as they pass, as it was last steered. */
  readonly apart: number;
  close(): void;
}

/** How long players here take to begin. It is much the same for all. */
let begins = BEGINS;

function createPlayer(media: string, file: Blob): Player {
  const player = document.createElement('video');
  player.muted = true;
  // Or a phone would play it over the whole screen.
  player.playsInline = true;
  player.preload = 'auto';
  const url = URL.createObjectURL(file);
  let closed = false;
  let ready = false;
  const opened = heard(player, 'loadeddata').then(() => {
    ready = true;
  });
  opened.catch(() => {});
  player.src = url;

  let fresh = false;
  let [sent, lead, apart] = [0, 0, 0];
  /** When it was last told to play, and from where, and whether it has been seen to go since. */
  let set = { when: -Infinity, from: 0, seen: true };
  const next = (now: number, { mediaTime }: { mediaTime: number }) => {
    if (closed) return;
    fresh = true;
    if (!set.seen && mediaTime > set.from) {
      const took = (now - set.when) / 1000 - (player.currentTime - set.from) / player.playbackRate;
      begins += (Math.max(0, Math.min(MOST_BEGINS, took)) - begins) / 4;
      set.seen = true;
    }
    player.requestVideoFrameCallback(next);
  };
  player.requestVideoFrameCallback(next);
  player.addEventListener('seeked', () => {
    fresh = true;
    if (sent) lead = Math.min(MOST_LEAD, (performance.now() - sent) / 1000);
  });
  const placeFor = (seconds: number) => Math.max(0, Math.min(player.duration - BEFORE_END, seconds));
  /** One after another: a player sent on before it has come to a place says only once that it is there. */
  let holding: Promise<unknown> = Promise.resolve();

  return {
    media,
    hold(seconds) {
      const there = holding.then(async () => {
        await opened;
        if (closed) throw new Unreadable('It was closed.');
        if (!player.paused) player.pause();
        if (player.seeking) await heard(player, 'seeked');
        const place = placeFor(seconds);
        if (Math.abs(player.currentTime - place) < 1e-4) return;
        const seeked = heard(player, 'seeked');
        sent = 0;
        player.currentTime = place;
        await seeked;
      });
      holding = there.catch(() => {});
      return there;
    },
    steer(seconds, speed, how) {
      if (!ready || closed || player.seeking) return;
      const place = placeFor(seconds);
      const off = (place - player.currentTime) / speed;
      if (how === 'waits') {
        apart = 0;
        if (player.playbackRate !== speed) player.playbackRate = speed;
        if (!player.paused) player.pause();
        if (Math.abs(off) > HELD) {
          sent = 0;
          player.currentTime = place;
        }
        return;
      }
      // One that has come to its end holds its last frame, and would begin again.
      if (player.ended || (place < seconds && place > 0)) {
        apart = 0;
        return;
      }
      if (player.paused) {
        // It is where it will be wanted, and it is not time yet.
        if (how === 'coming' && (player.currentTime - seconds) / speed > begins) return;
        if (how === 'goes' && Math.abs(off) > ADRIFT) {
          sent = performance.now();
          player.currentTime = placeFor(seconds + (lead + begins) * speed);
        }
        if (player.playbackRate !== speed) player.playbackRate = speed;
        set = { when: performance.now(), from: player.currentTime, seen: false };
        // It is refused where it is held again before it has begun.
        player.play().catch(() => {});
        return;
      }
      apart = how === 'goes' ? off : 0;
      const settling = performance.now() - set.when < SETTLES * 1000;
      if (Math.abs(off) > ADRIFT * (settling ? 2 : 1)) {
        sent = performance.now();
        player.currentTime = placeFor(seconds + lead * speed);
      }
      if (settling) return;
      const pull = Math.abs(off) < NEAR ? 0 : Math.max(-MOST_PULL, Math.min(MOST_PULL, off * PULL));
      const rate = Math.round(speed * (1 + pull) * 50) / 50;
      if (player.playbackRate !== rate) player.playbackRate = rate;
    },
    frame(again) {
      if (closed || player.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || (!fresh && !again)) return undefined;
      fresh = false;
      return new VideoFrame(player, { timestamp: Math.round(player.currentTime * 1e6) });
    },
    get apart() {
      return apart;
    },
    close() {
      closed = true;
      letGo(player);
      URL.revokeObjectURL(url);
    },
  };
}

export interface Players {
  /** The player for this, made if there is none, or nothing where its file is not at hand. */
  for(wanted: Pick<Wanted, 'key' | 'media'>): Player | undefined;
  /** Lets go of all but these, and says which those were. */
  keep(keys: ReadonlySet<string>): string[];
  readonly all: ReadonlyMap<string, Player>;
}
export function createPlayers(fileOf: (media: string) => Blob | undefined): Players {
  const all = new Map<string, Player>();
  return {
    all,
    for({ key, media }) {
      const known = all.get(key);
      if (known?.media === media) return known;
      known?.close();
      all.delete(key);
      const file = fileOf(media);
      if (!file) return undefined;
      const player = createPlayer(media, file);
      all.set(key, player);
      return player;
    },
    keep(keys) {
      const gone = [...all.keys()].filter((key) => !keys.has(key));
      for (const key of gone) {
        all.get(key)!.close();
        all.delete(key);
      }
      return gone;
    },
  };
}
