// Lint for mistakes, not style: Prettier has the look of the code. The type-aware
// rules are the point, since they catch what the compiler lets through.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'plans', 'src/voices/mesm', 'src/ears/whisper', 'src/voices/espeak', 'models'] },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: { parserOptions: { project: './tsconfig.json', tsconfigRootDir: import.meta.dirname } },
    rules: { eqeqeq: ['error', 'always'], '@typescript-eslint/switch-exhaustiveness-check': 'error' },
  },
  {
    // The core is the thing without its picture: it must run headless, and give the same answer each time.
    files: ['src/core/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['**/page/**', '**/draw/**'] }],
      'no-restricted-globals': ['error', 'document', 'window', 'location', 'performance', 'Date'],
      'no-restricted-properties': ['error', { object: 'Math', property: 'random', message: 'Chance is handed in.' }],
    },
  },
  {
    // Files of video and sound, and nothing of what they are for. All but the speaker runs in a worker.
    files: ['src/clipkit/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: ['**/core/**', '**/page/**', '**/draw/**'] }] },
  },
  {
    files: ['src/clipkit/**'],
    ignores: ['src/clipkit/speaker.ts'],
    rules: { 'no-restricted-globals': ['error', 'document', 'window', 'location'] },
  },
  { files: ['test/*.mjs'], languageOptions: { globals: { process: 'readonly' } } },
  {
    files: ['build/*.mjs'],
    languageOptions: { globals: { process: 'readonly', console: 'readonly', URL: 'readonly' } },
  },
  {
    // What is filmed is a page, and some of what is written here is run there.
    files: ['build/tour/*.mjs'],
    languageOptions: { globals: { process: 'readonly', console: 'readonly', URL: 'readonly', Buffer: 'readonly', window: 'readonly', document: 'readonly', localStorage: 'readonly' } }, // prettier-ignore
  },
  { files: ['**/*.js', '**/*.mjs'], ...tseslint.configs.disableTypeChecked },
);
