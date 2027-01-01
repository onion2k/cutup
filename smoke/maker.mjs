// Stands in for the model that makes sounds, which is far too large to test with: it is asked as `build/maker.py` is, a line
// for each take, and answers with a tone that is loudest half way through. Words with "broken" in them it cannot make, and for "echo" it gives back the sound that came with them.
import { Buffer } from 'node:buffer';
import { copyFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { createInterface } from 'node:readline';
import { setTimeout } from 'node:timers';

const RATE = 44100;
process.stdout.write('This is no answer.\n');
createInterface({ input: process.stdin }).on('line', (line) => {
  const { says, seconds, seed, to, of } = JSON.parse(line);
  const answer = (of) => process.stdout.write(`${JSON.stringify(of)}\n`);
  // Said all the time, and wanted only where something went wrong.
  process.stderr.write(says.includes('broken') ? 'Why it is broken.\n' : 'All is well.\n');
  if (says.includes('broken')) return setTimeout(() => answer({ wrong: 'The model could not make it.' }), 50);
  if (says.includes('gone')) process.exit(1);
  if (says.includes('echo')) {
    copyFileSync(of, to);
    return answer({ done: true });
  }
  const length = seconds * RATE;
  const bytes = Buffer.alloc(44 + length * 2);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(RATE, 24);
  bytes.writeUInt32LE(RATE * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(length * 2, 40);
  const hertz = 200 + (seed % 600);
  for (let i = 0; i < length; i++) {
    // A short swell, as a hit is. Where a long one is loudest goes by its pitch, which is another each time.
    const near = Math.exp(-(((i / length - 0.5) * 60) ** 2));
    bytes.writeInt16LE(Math.round(20000 * near * Math.sin((i * hertz * 2 * Math.PI) / RATE)), 44 + i * 2);
  }
  writeFileSync(to, bytes);
  setTimeout(() => answer({ done: true }), says.includes('slow') ? 1500 : 50);
});
