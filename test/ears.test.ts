/** What hears words, by the files of it that are kept here. That it hears them takes minutes, and is in ears.slow.test.ts. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('has its files as they were made', () => {
  const lines = readFileSync('src/ears/whisper/SHA256SUMS', 'utf8').trim().split('\n');
  expect(lines).toHaveLength(6);
  for (const line of lines) {
    const [sum, name] = line.split(/\s+/);
    const file = readFileSync(`src/ears/whisper/${name}`);
    expect(createHash('sha256').update(file).digest('hex'), name).toBe(sum);
  }
});
