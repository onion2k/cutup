// Name: Pixel sort
// Author: Cutup
// Group: Glitch and print

// @direction Which way the strands run
uniform vec2 direction; // = vec2(0.0, 1.0)
// @range(0.1, 1.5) How long the strands grow
uniform float stretch; // = 0.9
// @range(1, 12) How thick each strand is, in thousandths of the height
uniform float strand; // = 3.0
// @range(0, 1) How dark a part has to be to be left alone at first
uniform float darkest; // = 0.25
// @range(0, 1) How vivid the strands are
uniform float vivid; // = 0.4

const int READS = 16;

vec4 chance(ivec2 at) {
  uvec4 v = uvec4(uvec2(at), 5u, 31u) * 1664525u + 1013904223u;
  v += v.yzxw * v.wxyz; v ^= v >> 16u; v += v.yzxw * v.wxyz; v ^= v >> 15u;
  return vec4(v >> 8u) / 16777215.0;
}
float light(vec4 c) { return dot(c.rgb, vec3(0.3, 0.59, 0.11)); }

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  vec2 across = vec2(ratio, 1.0), d = direction / max(length(direction), 1e-4), n = vec2(-d.y, d.x);
  vec2 q = (uv - 0.5) * across;
  float along = dot(q, d), wide = strand * 0.001, aside = dot(q, n);
  int row = int(floor(aside / wide));
  float span = abs(n.x) * ratio + abs(n.y), long_ = abs(d.x) * ratio + abs(d.y);
  float mid = (float(row) + 0.5) * wide;

  // Each strand is cut into lengths of its own, and in each of them what is sorted grows from one end.
  vec4 h = chance(ivec2(row, 0)), near = chance(ivec2(row / 14, 3));
  float whole = stretch * mix(0.35, 1.0, h.x * 0.5 + near.x * 0.5);
  float cell = floor((along + h.y * whole) / whole);
  float foot = (cell - h.y) * whole;
  vec4 its = chance(ivec2(row, int(cell) + 9));

  // A wave of it goes across the frame, there and back.
  float wave = 0.22 * (mid / span + 0.5) + 0.12 * near.y + 0.06 * its.x;
  float t = clamp((p - wave * 0.75) / 0.7, 0.0, 1.0);
  float grown = smoothstep(0.0, 0.42, t) * (1.0 - smoothstep(0.58, 1.0, t));
  float turned = smoothstep(0.36, 0.64, t);
  float length_ = whole * grown;
  float in_ = (along - foot) / max(length_, 1e-5);
  vec4 plain = turned < 0.5 ? getFromColor(uv) : getToColor(uv);
  if (grown <= 0.001 || in_ >= 1.0 || in_ < 0.0) return t < 0.5 ? getFromColor(uv) : getToColor(uv);

  // What is too dark breaks a run, less and less as it goes on, so that at the height of it all is sorted.
  float least = darkest * (1.0 - smoothstep(0.3, 0.9, grown));
  int own = int(in_ * float(READS));
  vec4 olds[READS], news[READS];
  for (int i = 0; i < READS; i++) {
    float s = foot + length_ * (float(i) + 0.5) / float(READS);
    vec2 at = clamp((d * s + n * mid) / across + 0.5, 0.0, 1.0);
    vec4 a = turned < 1.0 ? getFromColor(at) : vec4(0.0), b = turned > 0.0 ? getToColor(at) : vec4(0.0);
    olds[i] = a; news[i] = b;
  }
  int lo = own, hi = own;
  for (int i = own; i >= 0; i--) { if (light(mix(olds[i], news[i], turned)) < least) break; lo = i; }
  for (int i = own; i < READS; i++) { if (light(mix(olds[i], news[i], turned)) < least) break; hi = i; }
  if (light(mix(olds[own], news[own], turned)) < least) return plain;
  for (int i = lo + 1; i <= hi; i++) {
    vec4 a = olds[i], b = news[i];
    int j = i - 1, k = i - 1;
    for (; j >= lo; j--) { if (light(olds[j]) <= light(a)) break; olds[j + 1] = olds[j]; }
    olds[j + 1] = a;
    for (; k >= lo; k--) { if (light(news[k]) <= light(b)) break; news[k + 1] = news[k]; }
    news[k + 1] = b;
  }
  float place = clamp(in_ * float(READS) - 0.5, float(lo), float(hi));
  int i = int(floor(place)), j = min(i + 1, hi);
  float f = place - float(i);
  vec4 c = mix(mix(olds[i], olds[j], f), mix(news[i], news[j], f), turned);
  float grey = light(c);
  c.rgb = clamp(grey + (c.rgb - grey) * (1.0 + 1.2 * vivid * grown), 0.0, 1.0);
  c.rgb *= 1.0 + 0.35 * vivid * grown * (h.z - 0.3);
  return vec4(min(c.rgb, c.a), c.a);
}
