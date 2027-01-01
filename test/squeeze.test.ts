/** What the build makes of a shader says the same as the shader did. That it draws the same is seen in `smoke/draw.spec.ts`. */
import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { squeezed, THEIRS } from '../build/squeeze';
import { shaderFrom } from '../src/draw/shader';

const all = (['transition', 'effect'] as const).flatMap((kind) =>
  readdirSync(`src/draw/${kind}s`).map((file) => ({
    kind,
    id: file.replace('.glsl', ''),
    source: readFileSync(`src/draw/${kind}s/${file}`, 'utf8'),
  })),
);

it('keeps all that is read of a shader, and makes each shorter', () => {
  for (const { kind, id, source } of all) {
    const [{ source: before, ...was }, { source: after, ...is }] = [source, squeezed(source)].map((one) => shaderFrom(id, one, kind)) as [ReturnType<typeof shaderFrom>, ReturnType<typeof shaderFrom>]; // prettier-ignore
    expect(is, id).toEqual(was);
    expect(after.length, id).toBeLessThan(before.length);
  }
});

it('calls all of the language that it called before', () => {
  const called = (source: string) => [...source.replace(/\/\/.*/g, '').matchAll(/(\w+)\s*\(/g)].flatMap(([, name]) => (THEIRS.test(name!) ? [name] : [])); // prettier-ignore
  for (const { id, source } of all) expect(called(squeezed(source)), id).toEqual(called(source));
});

it('gives short names to its own alone, and the same one all through', () => {
  const head = '// Name: One\n// Author: Somebody\n// @range(0, 1) How much\nuniform float much; // = 0.5\n';
  const code = `#define HALF 0.5
// Said for whoever reads it.
struct Hit { float far; vec3 tint; };
const float DEEP = 10.0, LOW = 0.25;
float noise(vec2 place, float much_) { return fract(place.x * DEEP) * much_; }
vec4 effect(vec2 uv) {
  Hit hit = Hit(1.0, vec3(0.0)); // here
  float a = noise(uv, much), total = max(a, LOW) * HALF - -1.05;
  for (int step_ = 0; step_ < 3; step_++) total += hit.far * hit.tint.x * 1.0e-3;
  return getColor(uv) * strength * total;
}`;
  expect(squeezed(head + code)).toBe(
    head +
      '#define HALF .5\n' +
      'struct b{float far;vec3 tint;};const float c=10.,d=.25;float f(vec2 g,float h){return fract(g.x*c)*h;}' +
      'vec4 effect(vec2 i){b j=b(1.,vec3(0.));float a=f(i,much),k=max(a,d)*HALF- -1.05;' +
      'for(int l=0;l<3;l++)k+=j.far*j.tint.x*1.0e-3;return getColor(i)*strength*k;}',
  );
});
