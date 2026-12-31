// The fuzzer over many seeds, in parts side by side: `npm run fuzz -- 1-20000` for more than the full check's.
import { spawn } from 'node:child_process';

const PARTS = 4;
const [first, last] = (process.argv[2] ?? '1-8000').split('-').map(Number);
if (!(last >= first)) throw new Error('Give the seeds as 1-8000.');
const each = Math.ceil((last - first + 1) / PARTS);
const codes = await Promise.all(
  Array.from({ length: PARTS }, (_, i) => {
    const from = first + i * each;
    if (from > last) return 0;
    const FUZZ_SEEDS = `${from}-${Math.min(last, from + each - 1)}`;
    const args = [
      'vitest',
      'run',
      'test/fuzz.test.ts',
      'test/packfuzz.test.ts',
      'test/askfuzz.test.ts',
      '--no-file-parallelism',
      '--reporter',
      'dot',
    ];
    const run = spawn('npx', args, { env: { ...process.env, FUZZ_SEEDS }, stdio: 'inherit' });
    return new Promise((done) => run.on('close', (code) => done(code ?? 1)));
  }),
);
process.exit(codes.some(Boolean) ? 1 : 0);
