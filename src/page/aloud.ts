/**
 * How the script is read aloud, on the page of settings: by which voice, how fast, and how long it stops between sentences, with a
 * button to hear that before any of it is read. What was read by then is as it was until all of it is read again.
 */
import { writeWav } from '../clipkit/wav';
import { aloudOf, setAloud, toReadAgain, type Reads as Chosen } from '../core/aloud';
import { PAUSES, TEMPO } from '../core/project';
import { sentencesOf, speaks, unread } from '../core/voice';
import type { Editor } from './editor';
import { createReads } from './reading';
import { button, numberRow, selectRow } from './rows';
import { readerFor } from './speaking';
import { type KnownVoice, OFFERED, voiceBy } from './voices';

/** Written again only where it is another. */
const put = (to: HTMLElement, words: string) => {
  if (to.textContent !== words) to.textContent = words;
};
export interface Speaker {
  /** `busy` is that another shot is being recorded or read, which this makes way for. */
  show(busy: boolean, doing?: string): void;
}
/** What is said where no shot says anything yet. Two sentences, for the stop between them to be heard. */
const SAMPLE = ['This is how your script sounds.', 'Each shot is read like this.'];

export function createSpeaker(
  editor: Editor,
  { quiet, tell, readAgain }: { quiet: () => void; tell: (words: string) => void; readAgain: () => void },
): Speaker {
  const element = document.getElementById('settings-voice')!;
  /** What leads there, under the script, and says which it is. */
  const leads = document.getElementById('voice-of')!;
  const settle = () => editor.settle();
  const set = (changes: Partial<Chosen>, doing?: string) => {
    stop();
    editor.edit((from) => setAloud(from, changes), doing ? { doing: `aloud ${doing}` } : {});
  };
  const by = selectRow('Voice', (id) => {
    settle();
    set({ by: id });
  });
  const speed = numberRow('Speed', { ...TEMPO, step: 1, unit: '%', settle, set: (to) => set({ speed: to }, 'speed') });
  const pause = numberRow('Pause between sentences', { ...PAUSES, step: 5, shown: 0.01, unit: 's', settle, set: (to) => set({ pause: to }, 'pause') }); // prettier-ignore

  const reads = createReads();
  let hearing: AbortController | undefined;
  const stop = () => hearing?.abort();
  /** Says the beginning of the script, or a line of its own where there is none. */
  const hear = async () => {
    const { signal } = (hearing = new AbortController());
    const { project } = editor;
    quiet();
    tell('');
    put(hears, 'One moment…');
    const its = project.script?.find(speaks);
    const reading = await reads.read(
      readerFor(project).how,
      its ? sentencesOf(its.says).slice(0, 2) : SAMPLE,
      signal,
      (part) => put(hears, part < 1 ? `Fetching, ${Math.floor(part * 100)}%` : 'One moment…'),
    );
    if (!reading || signal.aborted) return;
    const url = URL.createObjectURL(new Blob([writeWav(reading.sound, reading.rate)], { type: 'audio/wav' }));
    const player = new Audio(url);
    try {
      const over = new Promise((resolve) => {
        for (const end of ['ended', 'error']) player.addEventListener(end, resolve);
        signal.addEventListener('abort', resolve);
      });
      await player.play();
      put(hears, 'Stop');
      await over;
    } finally {
      player.pause();
      URL.revokeObjectURL(url);
    }
  };
  const hears = button('Hear it', () => {
    if (hearing) return stop();
    hear()
      .catch((error: unknown) => {
        console.warn(error);
        tell('The voice could not be heard. Reload the page to try again.');
      })
      .finally(() => {
        hearing = undefined;
        put(hears, 'Hear it');
      });
  });
  const again = button('Read all again', () => readAgain());
  again.title = 'Those that a voice read, as it is set now. What you recorded stays';
  const both = document.createElement('div');
  both.className = 'choices';
  both.append(hears, again);
  const large = document.createElement('p');
  large.className = 'soft';
  element.append(by.element, large, speed.element, pause.element, both);

  return {
    show(busy, doing) {
      if (busy) stop();
      hears.disabled = busy;
      const { project } = editor;
      const now = aloudOf(project);
      put(leads, `Voice for new voiceovers: ${readerFor(project).voice.name}`);
      const [its, row] = [
        voiceBy(now.by),
        ({ id, name, who, like }: KnownVoice) => [id, `${name}, ${like}`, who] as const,
      ];
      const all = OFFERED.map(row);
      // One that is offered no more is there for as long as it is the one that reads.
      by.show({ now: now.by, all: !its ? [...all, [now.by, `${now.by}, not known here`]] : its.past ? [...all, row(its)] : all }); // prettier-ignore
      large.hidden = !its?.full;
      if (its?.full)
        put(large, `The first time, some ${its.full} MB is fetched for it. It takes a while over a script.`);
      speed.show(now.speed);
      pause.show(now.pause);
      const some = toReadAgain(project).length > unread(project).length;
      // One that has the keyboard would lose it as it goes.
      again.hidden = !some && document.activeElement !== again;
      // Who pressed it there sees how far it is there.
      put(again, busy && doing ? `${doing}…` : 'Read all again');
      again.disabled = busy || (!some && again.hidden);
      again.setAttribute('aria-disabled', String(!some));
    },
  };
}
