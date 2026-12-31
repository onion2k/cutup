/** What is given out with the page has the notices of what it is made from, as they came. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('the notices of what runs the full voices are those of the version that is used', () => {
  const its = 'node_modules/phonon-tts';
  expect(readFileSync('public/phonon-tts.txt', 'utf8')).toBe(readFileSync(`${its}/THIRD_PARTY_LICENSES.md`, 'utf8'));
  const { version } = JSON.parse(readFileSync(`${its}/package.json`, 'utf8')) as { version: string };
  expect(readFileSync('public/licences.txt', 'utf8')).toContain(`phonon-tts ${version},`);
});
