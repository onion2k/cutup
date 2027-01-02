/**
 * An assistant that asks for anything at all, over and over: whatever comes of it is a project by every rule, whatever does not
 * is refused in words, and all of it can be told. A failing seed says its number and does it again, as in `fuzz.test.ts`.
 */
import { again, USUALLY } from '../src/core/again';
import { isDeepStrictEqual } from 'node:util';
import { expect, it, vi } from 'vitest';
import { putHeard } from '../src/core/onbeat';
import { DOINGS, doAll } from '../src/core/doing';
import { addMedia } from '../src/core/edits';
import { readProject, writeProject } from '../src/core/reading';
import { withMusic } from '../src/core/tools';
import { differs, telling } from '../src/core/telling';
import { askFor, KNOWN, nonsense } from './asked';
import { between, oneOf, randomFrom, timeFor } from './random';
import { broken, frozen } from './rules';
import { files } from './scene';

const [first, last = first] = (process.env.FUZZ_SEEDS ?? '1-150').split('-').map(Number) as [number, number?];
vi.setConfig({ testTimeout: timeFor(first, last) });
const STEPS = 75;

/** What there is to begin from, with a song that was listened to, as it is once the page has it. */
function sung() {
  const { project, song } = files();
  const turns = { at: [3000, 7000, 12_000, 20_000], size: [200, 200, 200, 200], marked: 4 };
  return putHeard(project, new Map([[song, { beats: { at: [], bar: 0 }, turns }]]));
}

it(`does what an assistant asks for, or says why not, from seeds ${first} to ${last}`, () => {
  const [made, refused] = [new Map<string, number>(), new Map<string, number>()];
  const count = (all: Map<string, number>, id: string) => all.set(id, (all.get(id) ?? 0) + 1);
  for (let seed = first; seed <= last; seed++) {
    const random = randomFrom(seed);
    const others = ([['video', 1080, 1920], ['video', 1080, 1080], ['image', 1080, 1350]] as const).reduce((from, [kind, width, height]) => addMedia(from, { kind, name: 'other', lasts: kind === 'video' ? 15_000 : 0, width, height, heard: false }), sung()); // prettier-ignore
    let project = addMedia(others, { kind: 'sound', name: 'x'.repeat(150), lasts: 9000, width: 0, height: 0, heard: true }); // prettier-ignore
    frozen(project);
    const asks: string[] = [];
    const fail = (what: string) => expect.fail(`Seed ${seed}: ${what}.\n${asks.slice(-8).join('\n')}`);
    for (let step = 0; step < STEPS; step++) {
      const many = random() < 0.85 ? 1 : between(random, 2, 4);
      const asked = random() < 0.01 ? nonsense(random) : Array.from({ length: many }, () => askFor(project, random));
      asks.push(JSON.stringify(asked) ?? 'undefined');
      const done = doAll(project, asked, KNOWN);
      const one = Array.isArray(asked) && asked.length === 1 ? (asked[0] as { do: string } | null)?.do : undefined;
      if ('refused' in done) {
        if (!/^[^\s].{8,}\.$/s.test(done.refused) || /undefined|NaN|\[object/.test(done.refused.replace(/"[^"]*"|and not .*/g, ''))) fail(`it is refused with “${done.refused}”`); // prettier-ignore
        if (one) count(refused, one);
        continue;
      }
      const { said } = done;
      if (said.length !== (asked as unknown[]).length || said.some((words) => !/\S{2}.*\.$/s.test(words) || /undefined|NaN|\[object/.test(words))) fail(`it says ${JSON.stringify(said)}`); // prettier-ignore
      const nothing = said.every((words) => words.includes('nothing was changed'));
      if (one && nothing !== (done.project === project)) fail(`it says “${said.join()}” and it is ${nothing ? 'changed' : 'not'}`); // prettier-ignore
      if (done.project === project) continue;
      if (one && isDeepStrictEqual(done.project, project)) fail('it is a step that changes nothing');
      frozen(done.project);
      const next = withMusic(project, done.project);
      const wrong = broken(next)[0];
      if (wrong) fail(wrong);
      const read = readProject(JSON.parse(writeProject(next)));
      if (!('project' in read) || read.problems.length || !isDeepStrictEqual(read.project, next)) fail('it is not read as it was written'); // prettier-ignore
      const told = JSON.stringify([telling(next), differs(project, next)]);
      if (/NaN|null|undefined/.test(told)) fail('it is told wrongly');
      if (one) count(made, one);
      project = frozen(next);
      // Now and then from the start again, or most of the time would be spent in a full one.
      if (random() < 0.01) project = frozen(oneOf(random, [sung(), project]));
      // Or begun from this one, with the files there to fill its places.
      if (random() < 0.01)
        project = frozen({ ...again(project, { ...USUALLY, pictures: random() < 0.5 }), media: project.media });
    }
  }
  if (process.env.FUZZ_SAY) process.stderr.write(`${JSON.stringify(Object.fromEntries(made))}\n${JSON.stringify(Object.fromEntries(refused))}\n`); // prettier-ignore
  if (last - first >= 100)
    for (const id of Object.keys(DOINGS)) {
      expect(made.get(id) ?? 0, id).toBeGreaterThan(5);
      expect(refused.get(id) ?? 0, `${id}, refused`).toBeGreaterThan(0);
    }
});
