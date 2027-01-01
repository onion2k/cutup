// The browser tests: all but those of playing side by side, and then those, which measure time, with nothing beside them.
// What is asked for goes to both: `npm run smoke -- looks`.
import { spawnSync } from 'node:child_process';
import process from 'node:process';

const codes = ['page', 'timed'].map(
  (project) =>
    spawnSync('npx', ['playwright', 'test', `--project=${project}`, '--pass-with-no-tests', ...process.argv.slice(2)], {
      stdio: 'inherit',
    }).status,
);
process.exit(codes.some((code) => code !== 0) ? 1 : 0);
