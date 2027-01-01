// Name: Watercolour
// Author: Cutup
// Group: Drawn and made
// Passes: 2
// Levels: on
// @range(0, 1) How far the washes run and bleed
uniform float wetness; // = 0.5
// @range(0, 1) How much pigment gathers at their edges
uniform float pigment; // = 0.6
// @range(0, 1) How rough the paper is
uniform float paper; // = 0.5
// @range(0, 1) How much paper is left bare round it
uniform float margin; // = 0.3

float chance(vec2 at, uint k) {
  uvec3 v = uvec3(ivec2(at), k) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return float(v.z >> 8u) / 16777215.0;
}
float noise(vec2 p, uint k) {
  vec2 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(chance(i, k), chance(i + vec2(1, 0), k), f.x), mix(chance(i + vec2(0, 1), k), chance(i + 1.0, k), f.x), f.y);
}
// Water wanders in large bends with small ones on them.
float run(vec2 p, uint k) { return noise(p, k) * 0.55 + noise(p * 2.3, k + 1u) * 0.28 + noise(p * 5.1, k + 2u) * 0.17 - 0.5; }
float tooth(vec2 p) { return noise(p * 190.0, 20u) * 0.6 + noise(p * vec2(330.0, 410.0), 21u) * 0.4; }
float light(vec3 c) { return dot(c, vec3(0.3, 0.55, 0.15)); }

// The picture in flat washes: of eight slices about a place those that are most even count, so edges stay. How light it is
// goes along.
vec4 washes(vec2 uv) {
  vec2 p = uv * vec2(ratio, 1.0);
  uv += vec2(run(p * 16.0, 1u) / ratio, run(p * 16.0, 4u)) * 0.022 * wetness;
  float reach = 0.012 + 0.006 * wetness, all = 0.0;
  vec3 sum = vec3(0.0);
  vec4 c = getSoft(uv, 0.003 * dots.y);
  vec3 middle = c.rgb / max(c.a, 0.01);
  for (int k = 0; k < 8; k++) {
    vec3 mean = middle * 0.4, square = middle * middle * 0.4;
    for (int i = 0; i < 3; i++) {
      float turn = (float(k) + (i == 0 ? 0.0 : float(i) * 0.6 - 0.9)) * 0.785398;
      c = getSoft(uv + vec2(cos(turn) / ratio, sin(turn)) * reach * (i == 0 ? 0.45 : 1.0), 0.005 * dots.y);
      c.rgb /= max(c.a, 0.01);
      mean += c.rgb;
      square += c.rgb * c.rgb;
    }
    mean /= 3.4;
    float w = 1.0 / (0.0004 + pow(dot(max(square / 3.4 - mean * mean, 0.0), vec3(1.0)), 1.5) * 20.0);
    sum += mean * w;
    all += w;
  }
  sum /= all;
  return vec4(sum, light(sum));
}

vec4 effect(vec2 uv) {
  if (pass == 0) return washes(uv);
  vec4 was = getFirst(uv);
  vec2 p = uv * vec2(ratio, 1.0), e = vec2(0.0025 / ratio, 0.0025);
  float gap = 0.004 * dots.y, slow = run(p * 2.5, 7u);
  vec4 c = getSoft(uv, 1.0);
  // Where it is wettest one wash runs into the next.
  vec4 wet = vec4(0.0);
  for (int i = 0; i < 6; i++) {
    float turn = float(i) * 1.0472;
    wet += getSoft(uv + vec2(cos(turn) / ratio, sin(turn)) * 0.02, 0.02 * dots.y) / 6.0;
  }
  c = mix(c, wet, wetness * smoothstep(-0.05, 0.25, run(p * 4.0, 10u)));
  vec2 slope = vec2(getSoft(uv + vec2(e.x, 0), gap).a - getSoft(uv - vec2(e.x, 0), gap).a, getSoft(uv + vec2(0, e.y), gap).a - getSoft(uv - vec2(0, e.y), gap).a) / 0.005;
  float steep = length(slope), high = tooth(p), dark = 1.0 - c.a + 0.10 * run(p * 9.0, 13u);
  // It is painted in layers, each where the picture is darker than the last, and each dries darkest along its edge.
  float much = 0.72, pool = 0.0;
  for (int i = 0; i < 4; i++) {
    float in_ = (dark - 0.2 - 0.18 * float(i)) / (steep + 1.2);
    much += 0.13 * smoothstep(-0.001, 0.002, in_);
    pool += smoothstep(-0.0012, 0.0006, in_) * exp(-max(in_, 0.0) / 0.0035) * smoothstep(0.3, 3.0, steep);
  }
  much *= 1.0 + 1.1 * slow + 0.9 * paper * (0.5 - high);
  much += 0.8 * pigment * pool;
  // the sheet, and the ragged end of the paint on it, which is an edge as well
  vec2 side = min(uv, 1.0 - uv) * vec2(ratio, 1.0);
  float edge = min(side.x, side.y) + 0.05 * run(p * 7.0, 16u) * min(1.0, margin * 5.0) - 0.07 * margin + 0.03 * (1.0 - min(1.0, margin * 5.0));
  much = (much + 0.9 * pigment * exp(-max(edge, 0.0) / 0.004)) * smoothstep(0.0, 0.002, edge);
  // Pigment takes light away, and the lightest places have none.
  float l = light(c.rgb);
  vec3 tint = clamp(l + (c.rgb - l) * 1.45, 0.02, 1.0);
  vec3 took = max(-log(tint) - 0.10, 0.0) * 0.95;
  vec3 sheet = vec3(0.985, 0.97, 0.935) * (1.0 + paper * 0.5 * (high - tooth(p + vec2(-0.0012, 0.0012))));
  return vec4(mix(was.rgb, clamp(sheet * exp(-took * max(much, 0.0)), 0.0, 1.0) * was.a, strength), was.a);
}
