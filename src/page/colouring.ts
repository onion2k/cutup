/** What is said once of the colours of a whole video, on the page of settings: the look over it, and how its clips are evened out. */
import { allGrades, evenable, eveningOf, GRADE, gradeBy, gradeNamed, gradeOf, isGradeId, NEUTRAL, setEvened, setGrade, unmeasured } from '../core/grading'; // prettier-ignore
import type { Graded, Project } from '../core/project';
import { EFFECTS } from '../draw/effects';
import type { Editor } from './editor';
import { fold } from './folds';
import { numberRow, selectRow, type Row } from './rows';
import { settingRows } from './settings';

/** What is chosen where it is as the pack has it, where there is none, and where it is one of somebody's own. */
const PACK = 'pack';
const NONE = 'none';
const OWN = 'own';
const EACH = 'each';

export function createColouring(editor: Editor): (project: Project) => void {
  const section = document.getElementById('settings-colour')!;
  const settle = () => editor.settle();
  const refresh: ((project: Project) => void)[] = [];
  let room: HTMLElement = section;
  const row = <T>({ element, show }: Row<T>, value: (project: Project) => T) => {
    room.append(element);
    refresh.push((project) => show(value(project)));
    return element;
  };
  /** One of its own begins as what there is, or as nothing done to it at all. */
  const now = (from: Project): Graded => {
    const its = gradeOf(from);
    return its?.id === GRADE ? its : { id: GRADE, settings: NEUTRAL, strength: 1 };
  };

  const set = (value: string) => {
    editor.edit((from) => {
      if (value === PACK) return setGrade(from, from.pack?.grade);
      if (value === NONE) return setGrade(from, undefined);
      return isGradeId(value) ? setGrade(from, gradeBy(value, gradeOf(from)?.strength || 1)) : from;
    });
  };
  row(selectRow('Look of the whole video', set), (from) => {
    const [its, packed] = [gradeOf(from), from.pack?.grade];
    const named = gradeNamed(its);
    const all: (readonly [string, string])[] = [
      ...(packed ? [[PACK, 'As the pack has it'] as const] : []),
      [NONE, 'None'],
      ...allGrades,
      ...(its && !named ? [[OWN, its.id === GRADE ? 'Your own' : `${its.id}, which is not known here`] as const] : []),
    ];
    return { now: packed && !from.grade ? PACK : !its ? NONE : (named ?? OWN), all };
  });
  const strength = row(numberRow('How strong', { least: 0, most: 1, step: 0.01, unit: '%', shown: 100, settle, set: (to) => editor.edit((from) => { const its = gradeOf(from); return its ? setGrade(from, { ...its, strength: to }) : from; }, { doing: 'grade strength' }) }), (from) => gradeOf(from)?.strength ?? 1); // prettier-ignore
  refresh.push((from) => (strength.hidden = !gradeOf(from)));

  const own = fold('Set it yourself', 'grade');
  section.append(own);
  room = own;
  for (const setting of EFFECTS.get(GRADE)!.settings)
    settingRows(
      setting,
      (changes) => editor.edit((from) => {
        const its = now(from);
        return setGrade(from, { ...its, settings: { ...NEUTRAL, ...its.settings, ...changes } });
      }, { doing: `grade ${setting.name}` }),
      settle,
      (one, value) => row(one, (from) => value(now(from).settings)),
    ); // prettier-ignore
  room = section;

  row(
    selectRow('Even out the clips', (value) => editor.edit((from) => setEvened(from, value === NONE ? undefined : value === EACH ? {} : { to: value }))), // prettier-ignore
    (from) => ({
      now: !from.evened ? NONE : (from.evened.to ?? EACH),
      all: [
        [NONE, 'No'] as const,
        [EACH, 'With each other'] as const,
        ...from.media.filter(({ id, kind }) => kind === 'video' && (evenable(from).some((one) => one.id === id) || from.evened?.to === id)).map(({ id, name }) => [id, `To look like ${name}`] as const), // prettier-ignore
      ],
    }),
  );
  const note = document.createElement('p');
  note.setAttribute('role', 'status');
  section.append(note);
  refresh.push((from) => {
    const clips = evenable(from);
    const [left, odd] = [unmeasured(from), clips.filter(({ id }) => eveningOf(from, id) === 'other')];
    const names = (all: typeof clips) => all.map(({ name }) => `“${name}”`).join(', ');
    const words = !from.evened
      ? ''
      : left.length
        ? `Looking at ${names(left)}…`
        : clips.length < 2 && !from.evened.to
          ? 'There is nothing yet for a clip to be evened out with.'
          : odd.length
            ? `${names(odd)} ${odd.length > 1 ? 'are' : 'is'} too unlike the others, and ${odd.length > 1 ? 'are' : 'is'} left as it was filmed.`
            : '';
    if (note.textContent !== words) note.textContent = words;
  });
  return (project) => {
    for (const one of refresh) one(project);
  };
}
