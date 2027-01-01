/** What doing something to all of a video is said to come to, against what it does. */
import { expect, it } from 'vitest';
import { add, idOf, move, remove, setEffects, split, trimEnd } from '../src/core/edits';
import { lengthAfter, outcomeOf } from '../src/core/outcome';
import { addShot, moveShot } from '../src/core/script';
import { film, lineUp, withTitles } from '../src/core/shots';
import { files, laid, PICTURES } from './scene';

it('says nothing where nothing is any different, or only how something looks', () => {
  const { project, ids } = laid([0, 100]);
  expect([outcomeOf(project, project), lengthAfter(project, project)]).toEqual([[], '']);
  expect(outcomeOf(project, setEffects(project, ids[0]!, [{ id: 'Blur', settings: {}, strength: 1 }]))).toEqual([]);
});

it('counts what moves, comes, goes and is longer, and says how long the video is', () => {
  const { project, ids } = laid([0, 100], [100, 200], [200, 300]);
  const [a, , c] = ids as [string, string, string];
  expect(outcomeOf(project, move(project, c, 330))).toEqual(['1 clip moves.', 'The video goes from 10.0 s to 14.3 s.']);
  expect(lengthAfter(project, move(project, c, 330))).toBe(' It was 10.0 s long, and is 14.3 s.');
  expect(outcomeOf(project, remove(project, [a], true))).toEqual(['2 clips move.', 'Taken out: 1 clip.', 'The video goes from 10.0 s to 6.7 s.']); // prettier-ignore
  expect(outcomeOf(project, trimEnd(project, a, 70))).toEqual(['1 clip is there for longer or shorter.', 'The video stays 10.0 s long.']); // prettier-ignore
  expect(outcomeOf(project, split(project, a, 50))).toEqual(['1 clip is there for longer or shorter.', 'Added: 1 clip.', 'The video stays 10.0 s long.']); // prettier-ignore
});

it('names the cards that come', () => {
  const { project, short } = files();
  const one = add(project, PICTURES, { media: short }, 0);
  const said = outcomeOf(one, withTitles(one));
  expect(said).toContain('1 clip moves.');
  expect(said).toContain('Added: title and credits.');
});

it('says what lining a video up does before it is done', () => {
  const { project, short } = files();
  const first = addShot(project, { says: 'One.' });
  const both = addShot(first, { says: 'Two.' });
  const all = film(film(both, idOf(first), short), idOf(both), short);
  const turned = moveShot(all, idOf(both), 0);
  expect(outcomeOf(turned, lineUp(turned))).toEqual(['2 clips move.', expect.stringMatching(/^The video stays/)]);
});
