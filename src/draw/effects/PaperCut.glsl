// Name: Paper cut
// Author: Cutup
// Group: Drawn and made
// Passes: 3
// Levels: on
// @range(3, 9, 1) How many sheets of card there are
uniform float sheets; // = 7.0
// @range(0, 1) How much of its own colours the picture keeps
uniform float keep; // = 0.2
// @color The colour of the front sheet
uniform vec3 front; // = vec3(0.16, 0.05, 0.28)
// @color The colour of the light at the back
uniform vec3 back; // = vec3(1.0, 0.83, 0.5)

float chance(vec2 at) {
  uvec2 v = uvec2(ivec2(at)) * 1664525u + 1013904223u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u;
  v ^= v >> 16u;
  v.x += v.y * 1664525u;
  return float((v.x ^ v.x >> 16u) >> 8u) / 16777215.0;
}
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(chance(i), chance(i + vec2(1, 0)), f.x), mix(chance(i + vec2(0, 1)), chance(i + 1.0), f.x), f.y);
}
vec3 own(vec4 c) { return c.rgb / max(c.a, 0.01); }

vec4 effect(vec2 uv) {
  vec2 shape = vec2(ratio, 1.0), p = uv * shape;
  float t = seconds;
  if (pass == 0) {
    // the tones, as round as scissors can follow
    vec4 sum = vec4(0.0);
    for (int i = 0; i < 16; i++) {
      float k = sqrt((float(i) + 0.5) / 16.0) * 0.016, a = float(i) * 2.399963;
      sum += getSoft(uv + vec2(cos(a), sin(a)) * k / shape, 0.007 * dots.y);
    }
    vec3 c = own(sum), all = own(getSoft(vec2(0.5), 4096.0));
    const vec3 GREY = vec3(0.3, 0.55, 0.15);
    return vec4(c, clamp(0.5 + 1.6 * (dot(c, GREY) - mix(0.5, dot(all, GREY), 0.7)), 0.0, 1.0));
  }
  if (pass == 1) {
    // How deep one sees, from sheet to sheet. Each is nearer than the next, and moves more as the eye does.
    vec2 eye = vec2(sin(0.5 * t), cos(0.37 * t)) * 0.0022;
    // Many looks at the tones together are finer than the steps in which one is kept.
    float deep = 0.0, open_ = 1.0, tone = 0.0;
    vec2 slope = vec2(0.0);
    for (int i = 0; i < 20; i++) {
      float k = sqrt((float(i) + 0.5) / 20.0), a = float(i) * 2.399963;
      vec2 to = vec2(cos(a), sin(a)) * k;
      float one = getSoft(uv + to * 0.011 / shape, 0.004 * dots.y).a / 20.0;
      tone += one;
      slope += 4.0 * to / 0.011 * one;
    }
    float w = max(0.7 * length(slope) / dots.y, 0.0005);
    for (float i = 1.0; i < sheets; i++) {
      float edge = i / sheets - dot(slope, eye) * (sheets - i);
      open_ *= smoothstep(edge - w, edge + w, tone);
      deep += open_;
    }
    return vec4(own(getSoft(uv, 0.03 * dots.y)), deep / (sheets - 1.0));
  }
  vec4 was = getFirst(uv), here = getSoft(uv, 1.0);
  float deep = here.a, one = 1.0 / (sheets - 1.0), a = 2.2 + 0.5 * sin(0.4 * t);
  vec2 lamp = vec2(cos(a), sin(a)) / shape;
  // Whatever stands nearer towards the lamp keeps the light away, and softer the farther it is.
  float shade = 0.0, close = 0.0;
  for (int i = 1; i <= 8; i++) {
    float k = float(i) / 8.0;
    shade = max(shade, smoothstep(0.0, 1.0, (deep - getSoft(uv + lamp * 0.05 * k, (0.003 + 0.02 * k) * dots.y).a) / one - 1.6 * k + 0.1));
    vec2 to = vec2(cos(float(i) * 0.785398), sin(float(i) * 0.785398)) * 0.012 / shape;
    close += clamp((deep - getSoft(uv + to, 0.01 * dots.y).a) / one, 0.0, 1.0) / 8.0;
  }
  // the cut edge, which is as wide as the card is thick
  float edge = (getSoft(uv - lamp * 0.0016, 1.0).a - getSoft(uv + lamp * 0.0016, 1.0).a) / one;
  float grain = noise(p * 420.0) * 0.6 + noise(p * vec2(90.0, 160.0)) * 0.4 - 0.5;
  vec3 card = mix(front, back, pow(deep, 1.15));
  // between the two the colours are fuller than either
  float l = dot(card, vec3(0.3, 0.55, 0.15)), mid = deep * (1.0 - deep) * 4.0;
  card = mix(card, clamp(here.rgb * (0.35 + l) * 1.35, 0.0, 1.0), keep);
  card = max(l + (card - l) * (1.0 + 1.1 * mid), 0.0);
  float glow = smoothstep(1.3, 0.0, length((uv - 0.5) * shape)) * deep;
  card *= (1.0 + 0.1 * grain) * mix(vec3(1.0), 0.25 + 0.5 * front, max(shade, 0.0) * 0.85) * (1.0 - 0.45 * close) * (0.92 + 0.3 * glow);
  card += (1.0 - min(card, 1.0)) * clamp(edge, 0.0, 1.0) * 0.5 * (0.4 + 0.6 * card);
  card *= 1.0 - 0.25 * clamp(-edge, 0.0, 1.0);
  return vec4(mix(was.rgb, clamp(card, 0.0, 1.0) * was.a, strength), was.a);
}
