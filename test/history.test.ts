/** Undo and redo, with drags that are one step. */
import { expect, it } from 'vitest';
import { move, setFrame } from '../src/core/edits';
import { did, historyOf, redone, settled, STEPS, undone } from '../src/core/history';
import { newProject } from '../src/core/project';
import { laid, line } from './scene';

const { project, ids } = laid([0, 100]);
const at = (frame: number) => move(project, ids[0]!, frame);

it('takes back a whole drag at once, and has it again', () => {
  let history = historyOf(project);
  for (const frame of [5, 9, 40]) history = did(history, at(frame), 'move');
  history = undone(history);
  expect(history.now).toBe(project);
  expect(line(redone(history).now)).toBe('40-140');
  expect(undone(history)).toEqual(history);
});

it('has two drags as two steps, once the first is let go of or something else is done', () => {
  const first = did(historyOf(project), at(5), 'move');
  expect(line(undone(did(settled(first), at(9), 'move')).now)).toBe('5-105');
  expect(line(undone(did(first, at(9), 'trim')).now)).toBe('5-105');
  expect(line(undone(did(first, at(9))).now)).toBe('5-105');
});

it('begins a new step where it is undone in the middle of a drag', () => {
  const before = did(historyOf(project), at(5));
  const dragged = undone(did(did(before, at(7), 'move'), at(9), 'move'));
  expect(line(dragged.now)).toBe('5-105');
  expect(line(undone(did(dragged, at(11), 'move')).now)).toBe('5-105');
});

it('has nothing to undo where a drag ends where it began, and does not join what follows to an older step', () => {
  const before = did(historyOf(project), at(5));
  const back = did(did(before, at(9), 'move'), before.now, 'move');
  expect(back.past).toHaveLength(1);
  const on = did(back, at(20), 'move');
  expect(line(undone(on).now)).toBe('5-105');
});

it('forgets what was undone once something else is done, and is not moved by nothing', () => {
  const history = undone(did(historyOf(project), at(5)));
  expect(did(history, project)).toBe(history);
  const other = at(9);
  expect(redone(did(history, other)).now).toBe(other);
});

it(`goes ${STEPS} steps back, and keeps no more`, () => {
  let history = historyOf(newProject());
  const all = [history.now];
  for (let i = 0; i < STEPS + 50; i++) {
    history = did(history, setFrame(history.now, i % 2 ? 'wide' : 'tall'));
    all.push(history.now);
  }
  expect(history.past).toHaveLength(STEPS);
  for (let i = 0; i < STEPS; i++) history = undone(history);
  expect(history.now).toBe(all[50]);
  expect(undone(history).now).toBe(all[50]);
  for (let i = 0; i < STEPS; i++) history = redone(history);
  expect(history.now).toBe(all.at(-1));
});
