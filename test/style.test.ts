import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/page/style.css', 'utf8');
const tokens = (block: string) =>
  Object.fromEntries([...block.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map(([, name, value]) => [name!, value!]));
const light = tokens(/:root \{[^}]*\}/.exec(css)![0]);
const dark = tokens(/prefers-color-scheme: dark\) \{\s*:root \{[^}]*\}/.exec(css)![0]);

function luminance(colour: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const part = parseInt(colour.slice(i, i + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high! + 0.05) / (low! + 0.05);
}
const TEXT = [['ink', 'ground'], ['ink', 'field'], ['ink', 'item'], ['ink', 'tint'], ['soft', 'ground'], ['soft', 'field'], ['soft', 'tint'], ['ground', 'ink'], ['day', 'night'], ['on-go', 'go']]; // prettier-ignore
/** The edges of controls, and of what is chosen or has the keyboard, on whatever they lie. */
const SHAPES = [['edge', 'ground'], ['edge', 'field'], ['ink', 'field'], ['ink', 'item'], ['go', 'ground']]; // prettier-ignore

describe.each([
  ['light', light],
  ['dark', dark],
])('the %s theme', (_, theme) => {
  it.each(TEXT)('has %s on %s that can be read, at 7 to 1', (a, b) => {
    expect(contrast(theme[a]!, theme[b]!)).toBeGreaterThanOrEqual(7);
  });
  it.each(SHAPES)('has %s on %s that can be seen, at 3 to 1', (a, b) => {
    expect(contrast(theme[a]!, theme[b]!)).toBeGreaterThanOrEqual(3);
  });
});
it('gives every colour in both themes', () => {
  expect(Object.keys(light).length).toBeGreaterThan(6);
  expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort());
});
it('uses no colour but by its token, except on the picture itself', () => {
  const rules = css.replace(/:root \{[^}]*\}/g, '').replace(/\/\*[^]*?\*\//g, '');
  const own = [...rules.matchAll(/([^{}]*)\{([^{}]*#[0-9a-f]{3,8}[^{}]*)\}/g)].map(([, which]) => which!.trim());
  expect(own.filter((which) => !/#handles|#drawing|\.wheel|#making .piece|#picture canvas/.test(which))).toEqual([]);
});
it('moves nothing of itself, or only for whoever has not asked for less motion', () => {
  const always = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{(?:[^{}]*\{[^{}]*\})*\s*\}/g, '');
  expect(always).not.toMatch(/transition\s*:|animation\s*:|[^r]scroll-behavior/);
});
