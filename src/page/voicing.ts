/**
 * What is heard for each shot of the script, under its words: buttons to record it and to have it read aloud, and what there
 * is of it so far. One is made at a time. What comes of it is a file like any other, and an item on the timeline.
 */
import { writeWav } from '../clipkit/wav';
import { MOMENTS } from '../core/mix';
import { LONGEST, PARTS, RATE, type Media, type Project, type Shot } from '../core/project';
import { putWords } from '../core/following';
import { isSaid, ME, sentencesOf, speaks, speaksItself, unread, voiceOf } from '../core/voice';
import { voicedInLine } from '../core/shots';
import type { Editor } from './editor';
import { record, Unheard, type Take } from './recording';
import { createReads, type Reading } from './reading';
import { button } from './rows';
import { clock, lasting } from './scale';
import { VOICES } from './voices';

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
  /** Shows whether there is anything left to read. */
  show(): void;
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
  /** The shot that is being recorded or read, or is about to be, and how many of how many are read. */
  let busy: { readonly id: string; readonly began?: number; readonly take?: Pick<Take, 'stop' | 'cancel'>; readonly reads?: string } | undefined; // prettier-ignore
  let timer: ReturnType<typeof setInterval> | undefined;
  const again = () => {
    // It ends with its shot, whose button went too.
    if (busy?.take && place(busy.id) < 0) busy.take.stop();
    rows.forEach((row) => row.again());
    showAll();
  };
  const every = document.getElementById('read-all') as HTMLButtonElement;
  const showAll = () => {
    every.textContent = busy?.reads ? 'Stop reading' : 'Read aloud what is left';
    every.disabled = busy ? !busy.reads : !unread(editor.project).length;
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

  /** Puts these in the project and on the timeline, all in one step, and goes to the first. */
  const keep = async (all: readonly { readonly id: string; readonly by: string; readonly reading: Reading }[]) => {
    const there = all.filter(({ id }) => place(id) >= 0);
    if (!there.length) throw new Unheard('Its shot is gone, so its voice was not kept.');
    const of = new Map(there.map((one) => [nameFor(one.id, one.by), one]));
    const files = [...of].map(([name, { reading }]) => new File([writeWav(reading.sound, reading.rate)], name, { type: 'audio/wav' })); // prettier-ignore
    const { wrong } = await around.take(files, (project, media) => {
      const { id, reading } = of.get(media.name)!;
      // The file can be told to be a little shorter than it was made.
      const parts = reading.voice.parts.map((one) => ({ ...one, ends: Math.min(one.ends, media.lasts) }));
      parts.push({ ...parts.pop()!, ends: media.lasts });
      const next = voicedInLine(project, id, media.id, { ...reading.voice, parts });
      return next === project ? undefined : putWords(next, media.id, reading.words ?? []);
    });
    const first = there.map(({ id }) => voiceOf(editor.project, id)?.items[0]!.at ?? Infinity);
    if (Number.isFinite(Math.min(...first))) around.go(Math.min(...first));
    if (wrong) throw new Unheard(`${wrong} A voice needs a sound layer with nothing else on it, and the video can be ${LONGEST / RATE / 60} minutes at most.`); // prettier-ignore
  };
  /** Said of one that was asked for by itself, where the clip of its shot is heard as well. */
  const both = (id: string) => {
    if (speaksItself(editor.project, id)) tell(`The clip of shot ${place(id) + 1} has sound of its own, so both are heard. Turn one of them down in its details.`); // prettier-ignore
  };
  /** Does what makes a voice, one at a time, and says what went wrong. */
  const during = async (id: string, work: () => Promise<void>, wrong: string) => {
    if (busy) return;
    tell('');
    set({ id });
    try {
      await work();
    } catch (error) {
      if (!(error instanceof Unheard)) console.warn(error);
      tell(error instanceof Unheard ? error.message : wrong);
    }
    set(undefined);
  };
  const begin = (id: string) =>
    during(id, async () => {
      around.quiet();
      const take = await record(LONGEST / RATE);
      set({ id, take, began: performance.now() });
      say(`Recording shot ${place(id) + 1}`);
      const sound = await take.done;
      // It is still busy while the file is taken in.
      set({ id });
      if (!sound) {
        say('The recording was called off');
        return;
      }
      const says = editor.project.script?.[place(id)]?.says ?? '';
      const reading = { sound, rate: MOMENTS, voice: { by: ME, parts: [{ says, ends: 0 }] } };
      await keep([{ id, by: 'recorded', reading }]);
      both(id);
      if (!sound.some((value) => Math.abs(value) > SILENT)) tell('Nothing can be heard in it. The browser may be listening to another microphone.'); // prettier-ignore
      say(`Shot ${place(id) + 1} is recorded, and on the timeline`);
    }, 'It could not be recorded.'); // prettier-ignore

  const reads = createReads();
  const [voice] = VOICES;
  const readThem = (shots: readonly Shot[]) =>
    during(shots[0]!.id, async () => {
      const off = new AbortController();
      const all: Parameters<typeof keep>[0][number][] = [];
      for (const [i, { id, says }] of shots.entries()) {
        set({ id, take: { stop: () => off.abort(), cancel: () => off.abort() }, reads: `${i + 1} of ${shots.length}` });
        const reading = await reads.read(voice.id, sentencesOf(says), off.signal);
        if (!reading) {
          say('The reading was called off');
          return;
        }
        // Another language, or marks that are no words to it.
        if (!reading.sound.some((value) => Math.abs(value) > SILENT)) throw new Unheard(`${voice.name} could not say shot ${place(id) + 1}. It reads English alone.`); // prettier-ignore
        all.push({ id, by: voice.name, reading });
      }
      set({ id: shots[0]!.id });
      await keep(all);
      if (shots.length === 1) both(shots[0]!.id);
      say(shots.length > 1 ? `${shots.length} shots are read, and on the timeline` : `Shot ${place(shots[0]!.id) + 1} is read, and on the timeline`); // prettier-ignore
    }, 'The voice could not be used. Reload the page to try again.'); // prettier-ignore
  every.addEventListener('click', () => {
    if (busy?.reads) busy.take?.cancel();
    else if (unread(editor.project).length) void readThem(unread(editor.project));
  });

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
      const aloud = button('Read aloud', () => {
        const shot = editor.project.script?.[place(id)];
        if (shot && !busy) void readThem([shot]);
      });
      element.append(name, main, off, aloud, state);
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
        const recording = !!mine?.take && !mine.reads;
        // There is something to say of it, also while another shot is worked on.
        element.classList.toggle('some', !!mine || !!there);
        const does = recording ? 'Stop' : there ? 'Record again' : 'Record';
        // The rest of it is in its name, as there is little room.
        write(main, recording ? 'Stop' : 'Record');
        main.setAttribute('aria-label', recording ? `Stop recording shot ${i + 1}` : `${does}, shot ${i + 1}`);
        main.classList.toggle('strong', recording);
        // One that waits goes on having the keyboard, which it would lose if it were disabled.
        main.disabled = !!busy && (!mine || !!mine.reads);
        main.setAttribute('aria-disabled', String(!!mine && !mine.take));
        off.hidden = !recording;
        aloud.hidden = recording;
        aloud.setAttribute('aria-label', `Read shot ${i + 1} aloud`);
        aloud.disabled = !speaks(shot) || (!!busy && !mine);
        aloud.setAttribute('aria-disabled', String(!!mine));
        off.setAttribute('aria-label', `Call off recording shot ${i + 1}`);
        if (mine?.reads) write(state, `Reading ${mine.reads}…`);
        else if (mine)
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
    show: showAll,
  };
}
