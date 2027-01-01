// Name: Glitch
// Author: Cutup
// Group: Camera and screen
// @range(0, 0.4) How far a band of it slips, as a part of the width
uniform float slip; // = 0.12
// @range(0, 0.05) How far the colours come apart, as a part of the width
uniform float chroma; // = 0.008
// @range(2, 60, 1) How many bands there are from top to bottom
uniform float bands; // = 18.0
// @range(0, 1) How many of them slip at a time
uniform float share; // = 0.35
// @range(0.5, 15) How many times a second it changes
uniform float often; // = 6.0

float hash(float a, float b) {
  uvec2 v = uvec2(ivec2(int(a), int(b)) + 4096) * uvec2(1597334677u, 3812015801u);
  uint n = (v.x ^ v.y) * 1597334677u;
  return float((n ^ (n >> 16u)) >> 8u) / 16777215.0;
}

vec4 effect(vec2 uv) {
  float beat = floor(seconds * often + 0.001);
  // bands of two sizes that lie across each other, so that none is as high as the next
  float wide = floor(uv.y * bands / 3.0 + 3.0 * hash(beat, 7.0));
  float fine = floor(uv.y * bands + hash(beat, 9.0));
  float row = hash(wide, beat) < 0.5 ? wide : fine + 500.0;
  float slips = step(1.0 - share, hash(row, beat + 100.0));
  float by = slips * (2.0 * hash(row, beat + 200.0) - 1.0) * slip * strength;
  float apart = chroma * strength * (0.5 + hash(beat, 11.0) + slips);
  vec4 r = getColor(vec2(uv.x + by + apart, uv.y));
  vec4 g = getColor(vec2(uv.x + by, uv.y));
  vec4 b = getColor(vec2(uv.x + by - apart, uv.y));
  return vec4(r.r, g.g, b.b, max(g.a, max(r.a, b.a)));
}
