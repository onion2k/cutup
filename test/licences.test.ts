/** What is given out with the page has the notices of what it is made from, as they came. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('the notices of what runs the full voices are those of the version that is used', () => {
  const its = 'node_modules/phonon-tts';
  expect(readFileSync('public/phonon-tts.txt', 'utf8')).toBe(readFileSync(`${its}/THIRD_PARTY_LICENSES.md`, 'utf8'));
  const { version } = JSON.parse(readFileSync(`${its}/package.json`, 'utf8')) as { version: string };
  expect(readFileSync('public/licences.txt', 'utf8')).toContain(`phonon-tts ${version},`);
});

it('the notices of what runs Kokoro are those of the version that is used, with where the source of Eigen is', () => {
  const its = JSON.parse(readFileSync('node_modules/onnxruntime-web/package.json', 'utf8')) as { version: string };
  const all = readFileSync('public/licences.txt', 'utf8');
  expect(all).toContain(`onnxruntime-web ${its.version},`);
  expect(all).toContain('https://github.com/eigen-mirror/eigen/tree/');
  const notices = readFileSync('public/onnxruntime.txt', 'utf8');
  expect(notices).toMatch(new RegExp(`^ONNX Runtime ${its.version.replaceAll('.', '\\.')}\n`));
  expect(notices).toContain('Mozilla Public License Version 2.0');
  // The package does not bring them, so these are from the source of that version, and are fetched again with another.
  expect(createHash('sha256').update(notices).digest('hex')).toBe(
    '967c57a99046cfe9ca4f43dd05c6ea5f9dc6747e19296507b5b003046bcaa9be',
  );
});

it('says everywhere that it is under the GPL 3.0, and has the whole of it', () => {
  const whole = readFileSync('LICENSE', 'utf8');
  // As the Free Software Foundation has it, to the letter, as nothing in it may be changed.
  expect(createHash('sha256').update(whole).digest('hex')).toBe(
    '3972dc9744f6499f0f9b2dbf76696f2ae7ad8af9b23dde66d6af86c9dfb36986',
  );
  expect(readFileSync('public/gpl-3.0.txt', 'utf8')).toBe(whole);
  const { license } = JSON.parse(readFileSync('package.json', 'utf8')) as { license: string };
  expect(license).toBe('GPL-3.0-only');
  expect(readFileSync('public/licences.txt', 'utf8')).toContain('version 3 of the GNU General Public License');
});
