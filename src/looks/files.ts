/**
 * The files of the looks that come with Cutup, each fetched as a look that has it is drawn or put on. Fonts come as scripts, as
 * the page may open no connection. They have the letters of western Europe alone, and all are under the Apache License. The
 * pictures are our own, in the colours of the look they are of.
 */
import { bytesOf } from '../voices/bytes';

type Text = () => Promise<string>;
const of = (file: Promise<{ readonly default: string }>) => file.then((one) => one.default);
const FONTS: Readonly<Record<string, Text>> = {
  'Aclonica.woff2': () => of(import('./fonts/Aclonica.woff2?bytes')),
  'Chewy.woff2': () => of(import('./fonts/Chewy.woff2?bytes')),
  'LuckiestGuy.woff2': () => of(import('./fonts/LuckiestGuy.woff2?bytes')),
  'PermanentMarker.woff2': () => of(import('./fonts/PermanentMarker.woff2?bytes')),
  'Redressed.woff2': () => of(import('./fonts/Redressed.woff2?bytes')),
  'Roboto-Light.woff2': () => of(import('./fonts/Roboto-Light.woff2?bytes')),
  'RobotoCondensed-Bold.woff2': () => of(import('./fonts/RobotoCondensed-Bold.woff2?bytes')),
  'RobotoMono-Bold.woff2': () => of(import('./fonts/RobotoMono-Bold.woff2?bytes')),
  'RobotoMono-Medium.woff2': () => of(import('./fonts/RobotoMono-Medium.woff2?bytes')),
  'RobotoSlab-SemiBold.woff2': () => of(import('./fonts/RobotoSlab-SemiBold.woff2?bytes')),
  'SpecialElite.woff2': () => of(import('./fonts/SpecialElite.woff2?bytes')),
  'Syncopate-Bold.woff2': () => of(import('./fonts/Syncopate-Bold.woff2?bytes')),
  'Tinos-Bold.woff2': () => of(import('./fonts/Tinos-Bold.woff2?bytes')),
  'Ultra.woff2': () => of(import('./fonts/Ultra.woff2?bytes')),
  'Yellowtail.woff2': () => of(import('./fonts/Yellowtail.woff2?bytes')),
};
const ART = import.meta.glob<string>('./art/*.svg', { query: '?raw', import: 'default' });
export const FONT_FILES: readonly string[] = Object.keys(FONTS);
export async function lookFile(name: string): Promise<File> {
  const font = FONTS[name];
  if (font) return new File([await bytesOf(await font())], name, { type: 'font/woff2' });
  return new File([await ART[`./art/${name}`]!()], name, { type: 'image/svg+xml' });
}
