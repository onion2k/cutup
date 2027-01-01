/** The files of a video, one kind at a time: which kinds there are, and which of them is on show. */
import { expect, it } from 'vitest';
import type { Media } from '../src/core/project';
import { sorted } from '../src/page/bin';

let id = 0;
const file = (kind: Media['kind'], more: Partial<Media> = {}): Media => ({ id: `n${++id}`, kind, name: kind, lasts: 100, width: 0, height: 0, heard: kind === 'sound', ...more }); // prettier-ignore
const voice = () => file('sound', { voice: { by: 'heart', parts: [] } });

it('has only the kinds there are, in one order, with what is said for a shot apart from music', () => {
  expect(sorted([])).toEqual({ sorts: [], on: undefined });
  const all = [file('font'), voice(), file('sound'), file('image'), voice(), file('video')];
  expect(sorted(all)).toEqual({ sorts: ['video', 'image', 'sound', 'voice', 'font'], on: 'video' });
  expect(sorted([voice()])).toEqual({ sorts: ['voice'], on: 'voice' });
});
it('shows the kind that was asked for, and the first where there is none of it', () => {
  const all = [file('video'), file('sound')];
  expect(sorted(all, 'sound').on).toBe('sound');
  expect(sorted(all, 'image').on).toBe('video');
  expect(sorted([file('sound')], 'video').on).toBe('sound');
});
