/**
 * What is heard for each shot of the script, under its words: a button to record it, and what there is of it so far. One is
 * recorded at a time. What comes of it is a file like any other, and an item on the timeline.
 */
import { writeWav } from '../clipkit/wav';
import { MOMENTS } from '../core/mix';
import { LONGEST, PARTS, RATE, type Media, type Project, type Shot, type Voice } from '../core/project';
import { isSaid, ME, voiced, voiceOf } from '../core/voice';
import type { Editor } from './editor';
import { record, Unheard, type Take } from './recording';
import { button } from './rows';
import { clock, lasting } from './scale';

/** What it takes of the rest of the page. */
export interface Around {
  /** Puts files in the project, all in one step. `after` goes on from each, or gives nothing where there is no room. */
  take(files: readonly File[], after: (project: Project, media: Media) => Project | undefined): Promise<{ readonly wrong: string }>; // prettier-ignore
  go(frame: number): void;
  /** Stops what is playing, or it would be recorded too. */
  quiet(): void;
}
export interface VoiceRow {
  readonly element: HTMLElement;
  show(shot: Shot, i: number): void;
}
export interface Voicing {
  /** Of one shot. */
  row(id: string): VoiceRow;
}

/** Quieter than this all through, nothing was said into it. */
const SILENT = 0.01;

export function createVoicing(
  editor: Editor,
  around: Around,
  say: (words: string) => void,
  tell: (words: string) => void,
): Voicing {
  // prettier-ignore
  const rows = new Set<{ readonly again: () => void }>();
  /** The shot that is being recorded, or is about to be. */
  let busy: { readonly id: string; readonly began?: number; readonly take?: Take } | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  const again = () => {
    // It ends with its shot, whose button went too.
    if (busy?.take && place(busy.id) < 0) busy.take.stop();
    rows.forEach((row) => row.again());
  };
  const set = (next: typeof busy) => {
    busy = next;
    clearInterval(timer);
    if (next?.take) timer = setInterval(again, 250);
    again();
  };
  const place = (id: string) => (editor.project.script ?? []).findIndex((one) => one.id === id);

  /** A name that no other file has, as one of the same name could be taken for one that is missing. */
  const nameFor = (id: string, by: string) => {
    const names = new Set(editor.project.media.map(({ name }) => name));
    for (let i = 1; ; i++) {
      const name = `Shot ${place(id) + 1}, ${by}${i > 1 ? ` ${i}` : ''}.wav`;
      if (!names.has(name)) return name;
    }
  };

  const keep = async (id: string, sound: Float32Array) => {
    const shot = editor.project.script?.[place(id)];
    if (!shot) throw new Unheard('Its shot is gone, so the recording was not kept.');
    const file = new File([writeWav(sound, MOMENTS)], nameFor(id, 'recorded'), { type: 'audio/wav' });
    const { wrong } = await around.take([file], (project, media) => {
      const voice: Voice = { by: ME, parts: [{ says: shot.says, ends: media.lasts }] };
      const next = voiced(project, id, media.id, voice);
      return next === project ? undefined : next;
    });
    const there = voiceOf(editor.project, id);
    if (wrong || !there) throw new Unheard(`${wrong} A voice needs a sound layer with nothing else on it, and the video can be ${LONGEST / RATE / 60} minutes at most.`); // prettier-ignore
    around.go(there.items[0]!.at);
    const quiet = !sound.some((value) => Math.abs(value) > SILENT);
    if (quiet) tell('Nothing can be heard in it. The browser may be listening to another microphone.');
    say(`Shot ${place(id) + 1} is recorded, and on the timeline`);
  };
  const begin = async (id: string) => {
    if (busy) return;
    tell('');
    around.quiet();
    set({ id });
    try {
      const take = await record(LONGEST / RATE);
      set({ id, take, began: performance.now() });
      say(`Recording shot ${place(id) + 1}`);
      const sound = await take.done;
      // It is still busy while the file is taken in.
      set({ id });
      if (sound) await keep(id, sound);
      else say('The recording was called off');
    } catch (error) {
      if (!(error instanceof Unheard)) console.warn(error);
      tell(error instanceof Unheard ? error.message : 'It could not be recorded.');
    }
    set(undefined);
  };

  return {
    row(id) {
      const element = document.createElement('div');
      [element.className, element.role] = ['voice', 'group'];
      const [name, state] = [document.createElement('span'), document.createElement('span')];
      name.textContent = 'Voice';
      state.className = 'soft';
      const main = button('Record', () => {
        if (busy?.id === id) busy.take?.stop();
        else void begin(id);
      });
      const off = button('Cancel', () => {
        busy?.take?.cancel();
        main.focus();
      });
      element.append(name, main, off, state);
      let shown: { readonly shot: Shot; readonly i: number } | undefined;
      const write = (to: HTMLElement, words: string) => {
        if (to.textContent !== words) to.textContent = words;
      };
      const show = () => {
        if (!shown) return;
        const { shot, i } = shown;
        const mine = busy?.id === id ? busy : undefined;
        const there = voiceOf(editor.project, id);
        element.setAttribute('aria-label', `Voice of shot ${i + 1}`);
        const does = mine?.take ? 'Stop' : there ? 'Record again' : 'Record';
        write(main, does);
        main.setAttribute('aria-label', mine?.take ? `Stop recording shot ${i + 1}` : `${does}, shot ${i + 1}`);
        main.classList.toggle('strong', !!mine?.take);
        // One that waits goes on having the keyboard, which it would lose if it were disabled.
        main.disabled = !!busy && !mine;
        main.setAttribute('aria-disabled', String(!!mine && !mine.take));
        off.hidden = !mine?.take;
        off.setAttribute('aria-label', `Call off recording shot ${i + 1}`);
        if (mine)
          write(state, mine.began === undefined ? 'One moment…' : clock(((performance.now() - mine.began) / 1000) * RATE).slice(0, -3)); // prettier-ignore
        else if (there)
          write(state, `${lasting(there.media.lasts / PARTS)}${isSaid(shot, there.media.voice!) ? '' : ', of other words'}`); // prettier-ignore
        else write(state, '');
      };
      const row = {
        again() {
          if (element.isConnected) show();
          else if (shown) rows.delete(row);
        },
      };
      return {
        element,
        show(shot, i) {
          shown = { shot, i };
          rows.add(row);
          show();
        },
      };
    },
  };
}
