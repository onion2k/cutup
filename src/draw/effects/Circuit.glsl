// Name: Circuit board
// Author: Cutup
// Group: Drawn and made
// Passes: 2
// Levels: on
// @range(60, 150, 1) How many traces go in the height
uniform float traces; // = 104.0
// @range(0, 1) How many pulses run along them
uniform float pulses; // = 0.5
// @color The colour of the board
uniform vec3 board; // = vec3(0.01, 0.1, 0.11)
// @color The colour of the light
uniform vec3 light; // = vec3(0.15, 0.95, 0.75)

const float BLOCK = 16.0;
vec3 chance(vec2 at) {
  uvec3 v = uvec3(ivec2(at), 3) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) / 16777215.0;
}
// How light the picture is at a place of the board, beside all of it.
float tone(vec2 p, float wide) {
  vec4 c = getSoft(clamp(p / traces / vec2(ratio, 1.0) + 0.5, 0.0, 1.0), wide * dots.y / traces);
  vec4 all = getSoft(vec2(0.5), 4096.0);
  const vec3 GREY = vec3(0.3, 0.55, 0.15);
  float mean = dot(all.rgb / max(all.a, 0.01), GREY);
  return clamp(0.42 + 1.9 * (dot(c.rgb / max(c.a, 0.01), GREY) - mix(0.42, mean, 0.8)), 0.0, 1.0);
}
// A few have a chip, where the picture is dark: half as wide and half as high as this, or nothing.
vec2 chipIn(vec2 block) {
  vec3 k = chance(block + 7.0);
  return k.x < 0.13 && tone((block + 0.5) * BLOCK, 14.0) < 0.45 ? vec2(3.5, 3.5) + floor(k.yz * 2.5) : vec2(0.0);
}
bool upright(vec2 block) { return chance(block).x < 0.5; }

// Is there any of a trace at so many steps along it? One in four goes nearly everywhere, and the others where it is light.
bool runs(vec2 block, bool up, float row, float i, vec4 bend, out float lit, out vec2 q) {
  q = vec2(i, row) + 0.5;
  q.y += bend.z * (clamp(q.x - bend.x, 0.0, bend.w) - clamp(q.x - bend.y, 0.0, bend.w));
  lit = tone(block * BLOCK + (up ? q.yx : q), 1.0);
  float rank = mod(row, 4.0), least = rank == 0.0 ? 0.07 : rank == 2.0 ? 0.24 : rank == 1.0 ? 0.4 : 0.54;
  if (q.y < 0.3 || q.y > BLOCK - 0.3) return false;
  vec2 chip = chipIn(block), from = abs((up ? q.yx : q) - 0.5 * BLOCK);
  if (chip.x > 0.0 && from.x < chip.x + 1.6 && from.y < chip.y + 1.6) return false;
  if ((i < 0.0 || i >= BLOCK) && upright(block + (up ? vec2(0.0, sign(i)) : vec2(sign(i), 0.0))) != up) return false;
  return lit > least + 0.1 * (chance(vec2(row, floor(i / 5.0)) + block * 31.0).y - 0.5);
}

// Light in red, metal in green and pulses in blue, which is all there is of a chip where there is no light.
vec3 drawn(vec2 p) {
  vec2 block = floor(p / BLOCK), q = p - block * BLOCK, at;
  float w = 0.7 * traces / dots.y;
  vec3 k = chance(block + 50.0);
  bool up = upright(block);
  vec2 chip = chipIn(block), from = abs(q - 0.5 * BLOCK);
  if (chip.x > 0.0 && from.x < chip.x + 1.0 && from.y < chip.y + 1.0) {
    vec2 out_ = from - chip;
    float side = max(out_.x, out_.y), leg = abs(fract(out_.x > out_.y ? q.y : q.x) - 0.5);
    if (side > 0.0) return vec3(0.25, 1.0, 0.0) * smoothstep(0.24 + w, 0.24 - w, leg) * step(min(out_.x, out_.y), -0.4);
    // its edge catches the light, and something within goes slowly brighter and darker
    float core = smoothstep(0.35 + w, 0.35 - w, abs(max(from.x, from.y) - 1.9)) * (0.3 + 0.2 * sin(seconds * 1.3 + k.x * 6.0));
    return vec3(0.35 * smoothstep(0.3 + w, 0.0, -side) + core, 0.5, 0.0);
  }
  if (up) q = q.yx;
  // Traces run side by side, and turn aside together by half a right angle, and back.
  vec4 bend = vec4(2.0 + floor(k.x * 3.0), 9.0 + floor(k.y * 3.0), k.z < 0.5 ? 1.0 : -1.0, 1.0 + floor(fract(k.z * 7.0) * 4.0));
  float rise = clamp(q.x - bend.x, 0.0, bend.w) - clamp(q.x - bend.y, 0.0, bend.w);
  bool slant = (q.x > bend.x && q.x < bend.x + bend.w) || (q.x > bend.y && q.x < bend.y + bend.w);
  float v = q.y - bend.z * rise, row = floor(v), i = floor(q.x), lit, other;
  float off = abs(v - row - 0.5) * (slant ? 0.7071 : 1.0);
  bool here = runs(block, up, row, i, bend, lit, at);
  if (!here) return vec3(0.0);
  vec2 no;
  bool before = runs(block, up, row, i - 1.0, bend, other, no), after = runs(block, up, row, i + 1.0, bend, other, no);
  bool on = q.x < at.x ? before : after;
  float wide = 0.1 + 0.16 * smoothstep(0.1, 0.8, lit);
  float line = on ? smoothstep(wide + w, wide - w, off) : 0.0, pad = 0.0;
  if (!(before && after)) {
    float d = length(q - at);
    pad = smoothstep(0.4 + w, 0.4 - w, d) * smoothstep(0.14 - w, 0.14 + w, d);
    line *= smoothstep(0.14 - w, 0.14 + w, d);
  }
  // a pulse now and then, each trace at its own pace
  vec3 its = chance(vec2(row, up ? block.x : block.y) + 90.0);
  float along = (up ? p.y : p.x) * (its.x < 0.5 ? 1.0 : -1.0), gone = fract((along - seconds * (9.0 + 8.0 * its.y)) / 46.0 + its.z);
  float pulse = its.y < 0.25 + 0.75 * pulses ? exp(-26.0 * (1.0 - gone)) * smoothstep(1.0, 0.985, gone) : 0.0;
  float full = max(line, pad);
  return vec3(full * (0.22 + 0.78 * lit), full, full * pulse * step(0.001, pulses));
}

vec4 effect(vec2 uv) {
  vec2 shape = vec2(ratio, 1.0), p = (uv - 0.5) * shape * traces;
  if (pass == 0) return vec4(drawn(p), tone(p, 0.5));
  vec4 was = getFirst(uv);
  // The picture shines faintly through the board as well, which has in it what is finer than the traces.
  vec4 c = getSoft(uv, 1.0);
  float through = c.a * c.a;
  vec3 glow = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 2.399963, r = sqrt((float(i) + 0.5) / 12.0);
    glow += getSoft(uv + vec2(cos(a), sin(a)) * r * 0.03 / shape, 0.014 * dots.y).rgb / 12.0;
  }
  float n = getSoft(uv + vec2(-0.001, 0.001) / shape, 1.0).g - getSoft(uv - vec2(-0.001, 0.001) / shape, 1.0).g;
  vec3 made = board * (0.5 + 1.8 * through) + 0.06 * n;
  made += light * (c.r * (0.25 + 1.3 * through) + 0.5 * glow.r * glow.r + 0.16 * through) + mix(light, vec3(1.0), 0.7) * (c.b * 1.6) + light * glow.b * 2.0;
  made = 1.0 - exp(-1.6 * max(made, 0.0));
  return vec4(mix(was.rgb, made * was.a, strength), was.a);
}
