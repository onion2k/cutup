/**
 * What a clip shows in each format, in its details: other recordings of the same thing, each where it suits the frame better than
 * the first, and the part of it that is to be seen where there is no such recording, by a box on the picture.
 */
import { crop, formIn, partIn, uncropped } from '../core/cropping';
import { findItem } from '../core/edits';
import { PARTS, RATE, type FrameId, type Media, type Project } from '../core/project';
import { addRecording, removeRecording, setRecordingBy, shapesOf, whyNoRecording } from '../core/recordings';
import { boxFrom, boxOf, endsFrom } from '../core/spots';
import { canZoom } from '../core/zoom';
import type { Editor } from './editor';
import { createRows, lit, type OnClip } from './onclip';
import { button, group, numberRow, selectRow } from './rows';

export interface Formats {
  rows(id: string, add: (...all: HTMLElement[]) => void, shows: (show: (project: Project) => void) => void): void;
}

/** What the box is called, by which it is told from others that are drawn. */
const PART = 'The part that is shown';
/** What is chosen where the file is not in the project yet. */
const NEW = 'new';
/** Farther out of step than this, in seconds, is typed in no one's video. */
const FAR = 600;

export function createFormats(
  editor: Editor,
  {
    onclip,
    frame,
    take,
    say,
    tell,
  }: {
    onclip: OnClip;
    frame: () => number;
    /** Brings files into the project, each of which is then given to `after` in the same step. */
    take: (all: readonly File[], after: (project: Project, media: Media) => Project) => Promise<{ readonly ids: readonly string[]; readonly wrong: string }>; // prettier-ignore
    say: (words: string) => void;
    tell: (words: string) => void;
  },
): Formats {
  const names = Object.fromEntries([...document.querySelectorAll<HTMLOptionElement>('#frame option')].map(({ value, text }) => [value, text.split(',')[0]!])) as Record<FrameId, string>; // prettier-ignore
  const itemOf = (project: Project, id: string) => findItem(project, id)!.item;
  const listed = (shapes: readonly FrameId[]) => shapes.map((shape) => names[shape]).join(', ');
  const nameOf = ({ media }: Project, file: string) => media.find(({ id }) => id === file)?.name ?? '';
  const isOn = (id: string) => onclip.on?.id === id && onclip.on.name === PART;

  const choose = (id: string) => {
    const shape = editor.project.frame;
    const part = partIn(editor.project, id);
    if (!part) return tell('There is no picture or video here to show a part of.');
    // What is in the box from the start is what is seen, or nothing would come of it until it was moved.
    if (!isOn(id) && !part.covers) editor.edit((from) => crop(from, id, part.box));
    const { at, lasts } = itemOf(editor.project, id);
    const out = frame() < at || frame() >= at + lasts;
    onclip.open(
      {
        ...{ id, one: 'part', name: PART },
        hint: `Drag the box over what to show in ${names[shape]}`,
        darkens: true,
        form: () => formIn(editor.project, id) ?? 1,
        holds: ([from, to]) => !!boxOf(boxFrom(from, to)),
        bare: (project) => uncropped(project, id),
        now(project) {
          const now = project.frame === shape ? partIn(project, id) : undefined;
          return now && endsFrom(now.box);
        },
        change: (from, ends) => crop(from, id, boxFrom(...ends)),
      },
      out ? at + (lasts >> 1) : undefined,
    );
  };
  const put = (id: string, file: string) => {
    const why = whyNoRecording(editor.project, id, file);
    if (why) return tell(why);
    editor.edit((from) => addRecording(from, id, file));
    say(`${nameOf(editor.project, file)} is shown in ${listed(shapesOf(editor.project.media, itemOf(editor.project, id), file))}`); // prettier-ignore
  };
  const bring = async (id: string, file: File) => {
    let why: string | undefined;
    const { ids, wrong } = await take([file], (from, media) => {
      why = whyNoRecording(from, id, media.id);
      return addRecording(from, id, media.id);
    });
    if (wrong || why) return tell(wrong || `${why} ${file.name} is among your files.`);
    const item = findItem(editor.project, id)?.item;
    if (item && ids[0]) say(`${file.name} is shown in ${listed(shapesOf(editor.project.media, item, ids[0]))}`);
  };

  return {
    rows(id, add, shows) {
      const { what } = itemOf(editor.project, id);
      if (!canZoom({ what })) return;
      const still = what.kind === 'image';
      const begin = button('Choose the part to show', () => choose(id));
      const first = document.createElement('p');
      const held = document.createElement('div');
      held.className = 'zooms';
      const file = document.createElement('input');
      [file.type, file.hidden, file.accept] = ['file', true, still ? 'image/*' : 'video/*,.mov,.mkv'];
      file.setAttribute('aria-label', 'Another recording');
      file.addEventListener('change', () => {
        const its = file.files?.[0];
        file.value = '';
        if (its) void bring(id, its);
      });
      const more = selectRow(still ? 'Another picture' : 'Another recording', (value) => {
        if (value === NEW) file.click();
        else if (value) put(id, value);
        show(editor.project);
      });
      more.element.title = 'The same thing in another form, shown where it suits the format better';
      add(group(begin), first, held, more.element, file);

      const rows = createRows<{ readonly id: string }>(held, (media) => {
        const element = document.createElement('div');
        element.className = 'points';
        element.setAttribute('role', 'group');
        const words = document.createElement('p');
        const by = numberRow('Comes later by', { least: -FAR, most: FAR, step: 1 / RATE, unit: 's', slider: false, settle: () => editor.settle(), set: (to) => editor.edit((from) => setRecordingBy(from, id, media, Math.round(to * RATE) * PARTS), { doing: `${id} ${media} by` }) }); // prettier-ignore
        by.element.title = 'How much later the same thing happens in this recording than in the first';
        const away = button('Remove', () => {
          editor.edit((from) => removeRecording(from, id, media));
          say('The recording is taken off. It is still among your files');
          begin.focus({ preventScroll: true });
        });
        element.append(words, ...(still ? [] : [by.element]), group(away));
        return {
          element,
          show(project) {
            const item = itemOf(project, id);
            const name = nameOf(project, media);
            element.setAttribute('aria-label', name);
            const where = listed(shapesOf(project.media, item, media));
            words.textContent = where ? `${name} is shown in ${where}.` : `${name} is shown in no format now.`;
            away.setAttribute('aria-label', `Remove ${name} from this clip`);
            by.show((item.recordings?.find((one) => one.media === media)?.by ?? 0) / PARTS / RATE);
          },
        };
      });
      const show = (project: Project) => {
        const { what, recordings = [] } = itemOf(project, id);
        if (!('media' in what)) return;
        const where = listed(shapesOf(project.media, itemOf(project, id), what.media));
        first.hidden = !recordings.length;
        first.textContent = `${nameOf(project, what.media)} is ${where ? `shown in ${where}` : 'only heard'}.`;
        rows(project, recordings.map(({ media }) => ({ id: media }))); // prettier-ignore
        const others = project.media.filter((one) => one.kind === what.kind && !whyNoRecording(project, id, one.id));
        more.show({ now: '', all: [['', 'Add one'], ...others.map((one) => [one.id, one.name, 'Among your files'] as const), [NEW, 'A file from this device']] }); // prettier-ignore
        begin.textContent = `Choose the part to show in ${names[project.frame]}`;
        lit(begin, isOn(id));
      };
      shows(show);
    },
  };
}
