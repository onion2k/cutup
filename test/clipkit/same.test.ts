/** That this reads and writes as imgsvg2 did, from which it came. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { writeMp4 } from '../../src/clipkit/mp4';
import { readMp4, readSound } from '../../src/clipkit/mp4read';
import { fingerprints } from './fingerprint';

it('reads every clip, and writes it again, exactly as imgsvg2 did', async () => {
  const before = JSON.parse(readFileSync('test/clipkit/same.json', 'utf8')) as Record<string, string>;
  expect(Object.keys(before).length).toBeGreaterThan(30);
  expect(await fingerprints({ readMp4, readSound, writeMp4 }, 'test/clipkit/clips')).toEqual(before);
});
