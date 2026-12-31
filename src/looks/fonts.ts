/**
 * The fonts of the looks that come with Cutup, each fetched as a look that has it is drawn or put on. They come as scripts, as
 * the page may open no connection. All are as they came, with the letters of western Europe alone, under the Apache License.
 */
import { bytesOf } from '../voices/bytes';

const FILES: Readonly<Record<string, () => Promise<{ readonly default: string }>>> = {
  'Ultra.woff2': () => import('./fonts/Ultra.woff2?bytes'),
  'RobotoCondensed-Bold.woff2': () => import('./fonts/RobotoCondensed-Bold.woff2?bytes'),
  'RobotoMono-Bold.woff2': () => import('./fonts/RobotoMono-Bold.woff2?bytes'),
  'RobotoMono-Medium.woff2': () => import('./fonts/RobotoMono-Medium.woff2?bytes'),
  'RobotoSlab-SemiBold.woff2': () => import('./fonts/RobotoSlab-SemiBold.woff2?bytes'),
  'Syncopate-Bold.woff2': () => import('./fonts/Syncopate-Bold.woff2?bytes'),
};
export const FONT_FILES: readonly string[] = Object.keys(FILES);
export async function fontFile(name: string): Promise<File> {
  const { default: text } = await FILES[name]!();
  return new File([await bytesOf(text)], name, { type: 'font/woff2' });
}
