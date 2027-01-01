/**
 * What there is to say of a part of the plan that is pressed: what belongs in it, and the quickest way to have it, or how long
 * it is and what is in it. All of it goes through the script, which is where the parts are kept.
 */
import { addPart, joinChapter, KINDS, planOf, setChapter, setPart, spare, type Section } from '../core/plan';
import { idOf } from '../core/edits';
import { filled, HOOKS } from '../core/hooks';
import { lengthOf, LONGEST_NAME, LONGEST_SAID, type Project, type Shot } from '../core/project';
import { lineUp } from '../core/shots';
import { speaks } from '../core/voice';
import type { Editor } from './editor';
import { button, group, heading, selectRow, textRow, type Row } from './rows';

export interface Planning {
  /** What would have the rows be others, and not only say something else. */
  key(project: Project, id: string): unknown;
  rows(id: string, add: (...all: HTMLElement[]) => void, row: <T>(one: Row<T>, value: (project: Project) => T) => void, refresh: (by: (project: Project) => void) => void): void; // prettier-ignore
}
type Written = 'hook' | 'chapter' | 'close';

/** A shot in a list, by its number and how it begins. */
const named = ({ says, sees }: Shot, i: number) =>
  `${i + 1}. ${(says || sees).replace(/\s+/g, ' ').trim().slice(0, 40) || 'Nothing yet'}`;
const OWN = '';
/**
 * The ready-made ways to begin, over the box that says it all: one is chosen, and its blanks are filled in. The words in the
 * box are what counts, and can be changed by hand at any time, when the blanks go away. What was typed there is never lost by looking at one.
 */
function beginnings(box: HTMLTextAreaElement, enter: () => void) {
  const blanks = document.createElement('div');
  blanks.className = 'its-blanks';
  const words = new Map<string, string[]>();
  let own = '';
  const all = [[OWN, 'Your own words'], ...HOOKS.map(({ id, name }) => [id, name] as const)] as const;
  const pick = selectRow('Begin with', (id) => {
    const hook = HOOKS.find((one) => one.id === id);
    if (!hook) {
      blanks.replaceChildren();
      box.value = own;
      return box.focus();
    }
    const its = words.get(id) ?? hook.blanks.map(() => '');
    words.set(id, its);
    const write = () => (box.value = filled(hook, its));
    const rows = hook.blanks.map(({ asks, such }, i) => {
      const one = textRow(asks, { set: (to) => ((its[i] = to), write()), settle: () => {} });
      const typed = one.element.querySelector('input')!;
      [typed.placeholder, typed.maxLength] = [such, 200];
      typed.addEventListener('keydown', (event) => event.key === 'Enter' && !event.isComposing && enter());
      one.show(its[i]!);
      return one.element;
    });
    blanks.replaceChildren(...rows);
    write();
    rows[0]!.querySelector('input')!.focus();
  });
  pick.show({ now: OWN, all });
  box.addEventListener('input', () => {
    own = box.value;
    blanks.replaceChildren();
    pick.show({ now: OWN, all });
  });
  /** The first blank with nothing in it. */
  const empty = () => [...blanks.querySelectorAll('input')].find((one) => !one.value.trim());
  return { rows: [pick.element, blanks], empty };
}
const paragraph = (words: string) => Object.assign(document.createElement('p'), { textContent: words });

export function createPlanning(
  editor: Editor,
  does: { readonly say: (words: string) => void; /** Goes to a shot in the script. */ readonly toShot: (id: string) => void; /** Has a shot be seen, or be heard. */ readonly make: (id: string, by: 'film' | 'voice') => void; readonly cards: () => void; /** Asks before it lines the video up. */ readonly lineUp: () => void }, // prettier-ignore
): Planning {
  const find = (project: Project, id: string) => planOf(project).find((one) => one.id === id);
  const part = (id: string) => ({ kind: 'part', id }) as const;
  /** How it stands, in a few words. */
  const stands = ({ best, seconds, spans, shots }: Section) => {
    const planned = best ? ` The plan has ${best}.` : ' The plan has no such chapter.';
    if (spans.length) return `${Math.round(seconds)} s in the video.${planned}`;
    return shots.length ? `About ${Math.round(seconds)} s to say.${planned}` : planned.trim();
  };
  const full = 'There is no room for more shots.';

  const missing = ({ kind, id }: Section, project: Project, add: (...all: HTMLElement[]) => void) => {
    const box = document.createElement('textarea');
    [box.rows, box.maxLength, box.placeholder] = [3, LONGEST_SAID, 'What you say'];
    box.setAttribute('aria-label', `What you say in the ${KINDS[kind].name.toLowerCase()}`);
    const written = kind as Written;
    const adds = button(kind === 'chapter' ? 'Add this chapter' : `Add the ${kind}`, () => {
      const says = box.value.trim();
      const empty = ready?.empty();
      if (empty || !says) return (empty ?? box).focus();
      const choose = (next: Project) => part(kind === 'chapter' ? idOf(next) : kind);
      const done = editor.edit((from) => addPart(from, written, says, Number(/^chapter (\d+)$/.exec(id)?.[1] ?? 0)), {
        choose,
      });
      does.say(done ? `The ${KINDS[kind].name.toLowerCase()} is in the script` : full);
    });
    adds.classList.add('strong');
    const ready = kind === 'hook' ? beginnings(box, () => adds.click()) : undefined;
    add(...(ready?.rows ?? []), box, group(adds));
    const others = (project.script ?? []).filter((one) => (one.part ?? 'chapter') !== kind);
    if (others.length) {
      const pick = selectRow('Or take a shot you have', (id) => {
        if (!id) return;
        editor.edit((from) => setPart(from, id, written), { choose: () => part(kind === 'chapter' ? id : kind) });
        does.say(`It is the ${KINDS[kind].name.toLowerCase()} now`);
      });
      const at = (one: Shot) => project.script!.indexOf(one);
      pick.show({ now: '', all: [['', 'Choose one'], ...others.map((one) => [one.id, named(one, at(one))] as const)] });
      add(pick.element);
    }
    if (kind === 'hook' || kind === 'close')
      add(
        group(
          button(`This video needs no ${kind}`, () => {
            editor.edit((from) => spare(from, kind, true));
            does.say(`Nothing asks for a ${kind} any more. Undo brings it back.`);
          }),
        ),
      );
  };

  return {
    key(project, id) {
      const one = find(project, id);
      const inLine = lineUp(project, { cards: false }) === project;
      return one && [one.name && one.kind, one.shots, one.spans.length > 0, inLine, !!lengthOf(project), (project.script ?? []).length]; // prettier-ignore
    },
    rows(id, add, row, refresh) {
      const { project } = editor;
      const section = find(project, id)!;
      const { kind, shots, spans } = section;
      const head = heading(section.name, stands(section));
      add(head);
      refresh((from) => {
        const now = find(from, id);
        if (!now) return;
        head.querySelector('h2')!.textContent = now.name;
        head.querySelector('p')!.textContent = stands(now);
      });
      if (section.long)
        add(paragraph(kind === 'chapter' ? 'It is long. Fewer words, or a new chapter partway, would keep it moving.' : 'It is long. Fewer words would keep it moving.')); // prettier-ignore
      else add(paragraph(section.hint === KINDS[kind].hint ? KINDS[kind].words : section.hint));

      if (section.best) {
        const leads = button('Change the plan', () => {});
        leads.dataset.settings = 'plan';
        add(group(leads));
      }
      if (kind === 'title' || kind === 'credits') {
        if (lengthOf(project)) add(group(button('Add title and credits', does.cards)));
        else add(paragraph('It comes by itself with your first clip, or once a voice reads your script.'));
        return;
      }
      if (!shots.length) {
        if (spans.length) add(paragraph('It is of clips that are in no shot of the script.'));
        else missing(section, project, add);
        return;
      }
      if (kind === 'chapter') {
        const name = textRow('Name', {
          set: (to) => editor.edit((from) => setChapter(from, id, to), { doing: `${id} chapter` }),
          settle: () => editor.settle(),
        });
        name.element.querySelector('input')!.maxLength = LONGEST_NAME;
        name.element.querySelector('input')!.placeholder = section.name;
        row(name, (from) => from.script?.find((one) => one.id === id)?.chapter ?? '');
      }
      // Whoever fills in the plan goes on from one part to the next. The cards come by themselves.
      const all = planOf(project);
      const next = all.slice(all.findIndex((one) => one.id === id) + 1).find((one) => one.kind !== 'title' && one.kind !== 'credits' && !one.shots.length && !one.spans.length); // prettier-ignore
      const goesOn = () => {
        if (!next) return;
        const goes = button(`Next: ${next.name.toLowerCase()}`, () => {
          editor.choose(part(next.id));
          document.querySelector<HTMLElement>('#details-panel textarea')?.focus();
        });
        // With a video there it is only one of the things that could be done.
        goes.classList.toggle('strong', !lengthOf(project));
        add(group(goes));
      };
      const at = (one: Shot) => project.script!.indexOf(one);
      const list = document.createElement('div');
      list.className = 'its-shots';
      list.append(
        ...shots.map((one) => {
          const goes = button(named(one, at(one)), () => does.toShot(one.id));
          goes.title = 'Go to it in the script';
          return goes;
        }),
      );
      if (kind !== 'chapter') add(list);
      if (!spans.length) {
        add(
          paragraph('Nothing of it is in the video yet.'),
          group(
            button('Add a clip', () => does.make(shots[0]!.id, 'film')),
            ...(speaks(shots[0]!) ? [button('Generate its voiceover', () => does.make(shots[0]!.id, 'voice'))] : []),
          ),
        );
      }
      if (spans.length && lineUp(project, { cards: false }) !== project)
        add(group(button('Arrange from script', does.lineUp)));
      if (kind !== 'chapter') {
        add(
          group(
            button(`Not the ${kind} any more`, () => {
              const all = kind === 'hook' ? [...shots].reverse() : shots;
              editor.edit((from) => all.reduce((so, one) => setPart(so, one.id, 'chapter'), from));
              does.say(`Its shots are in the ${kind === 'hook' ? 'first' : 'last'} chapter now`);
            }),
          ),
        );
        goesOn();
        return;
      }
      if (shots.length > 1) {
        const begins = selectRow('Begin another chapter at', (to) => {
          if (to) editor.edit((from) => setChapter(from, to), { choose: () => part(to) });
        });
        begins.show({ now: '', all: [['', 'Choose a shot'], ...shots.slice(1).map((one) => [one.id, named(one, at(one))] as const)] }); // prettier-ignore
        add(begins.element);
      }
      const chapters = planOf(project).filter((one) => one.kind === 'chapter' && one.shots.length);
      const before = chapters[chapters.findIndex((one) => one.id === id) - 1];
      add(
        group(
          button('Add another chapter', () => {
            if (editor.edit((from) => addPart(from, 'chapter'), { choose: (next) => part(idOf(next)) }))
              does.toShot(idOf(editor.project)); // prettier-ignore
            else does.say(full);
          }),
          ...(before
            ? [button('Join it to the one before', () => editor.edit((from) => joinChapter(from, id), { choose: () => part(before.id) }))] // prettier-ignore
            : []),
        ),
        list,
      );
      goesOn();
    },
  };
}
