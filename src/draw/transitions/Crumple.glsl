// Name: Crumple
// Author: Cutup
// Group: In 3D
// The shot is a sheet of paper, pressed into a ball and thrown away. It is one solid all the way, from a flat box to a ball, and its
// folds are waves with straight sides, each bent at the creases of those before it.
// @range(0, 1) How deep the folds are
uniform float folds; // = 0.6
// @range(0.5, 1.5) How large the ball is
uniform float size; // = 1.0
// @direction Where it is thrown
uniform vec2 direction; // = vec2(0.9, 0.436)
// @color The back of the paper
uniform vec3 paper; // = vec3(0.95, 0.94, 0.91)

const vec3 CREASES[6] = vec3[6](vec3(0.85, 0.16, 0.5), vec3(0.24, 0.88, -0.41), vec3(-0.51, 0.61, 0.61), vec3(0.67, 0.56, -0.49),
  vec3(-0.9, 0.33, 0.29), vec3(-0.14, 0.79, -0.6));
const vec3 LIGHT = vec3(-0.53, 0.62, 0.578);
vec3 flat_, moved;
vec2 half_;
float round_, deep, tone, ball, thin;
mat3 spun;

float ease(float a, float b, float x) { return smoothstep(a, b, x); }
// how far out the folds stand; `moved` is where the paper there came from
float folded(vec3 p) {
  // as large as the ball asks for
  float h = 0.0, f = 2.3, k = ball * 4.0;
  p /= k;
  for (int i = 0; i < 6; i++) {
    vec3 n = CREASES[i];
    float x = dot(p, n) * f + 0.37 * float(i * i) + 0.2, t = abs(fract(x) - 0.5) - 0.25;
    p += n.yzx * t * 0.9 / f;
    h += t / f;
    if (i == 2) tone = t;
    f *= 1.37;
  }
  moved = p * k;
  return h * k;
}
float solid(vec3 p) {
  p = p * spun;
  // a sheet is bent by its folds, and a ball has them on it
  float h = deep * folded(p), all = round_ / ball;
  p.z -= h * (1.0 - all);
  vec3 q = abs(p) - flat_;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - round_ - 0.005 * thin - h * all;
}

vec4 transition(vec2 uv) {
  half_ = 0.5 * vec2(ratio, 1.0);
  vec2 p = (uv - 0.5) * vec2(ratio, 1.0);
  float shut = ease(0.03, 0.6, progress), gone = clamp((progress - 0.52) / 0.48, 0.0, 1.0);
  ball = 0.25 * size * min(1.0, 0.4 + 0.6 * ratio);
  vec4 under = getToColor(uv);
  if (progress <= 0.0) return getFromColor(uv);
  if (gone >= 1.0) return under;
  flat_ = vec3(half_ * (1.0 - shut), 0.0);
  round_ = ball * shut * shut;
  deep = (0.25 + 0.75 * folds) * ease(0.0, 0.3, progress) * mix(0.4, 0.52, shut);
  thin = ease(0.0, 0.1, progress);
  // drawn back a little before it flies
  float far = (abs(direction.x) * ratio + abs(direction.y)) * 0.5 + 2.2 * ball;
  vec3 mid = vec3(direction * far * (1.7 * gone * gone - 0.7 * gone * (1.0 - gone) - 0.7 * gone * gone * gone), 0.0);
  mid.z = 0.9 * gone * (1.0 - gone);
  float a = 5.0 * gone * gone, co = cos(a), si = sin(a);
  vec3 k = vec3(-direction.y, direction.x, 0.0);
  spun = mat3(co) + (1.0 - co) * outerProduct(k, k) + si * mat3(0.0, k.z, -k.y, -k.z, 0.0, k.x, k.y, -k.x, 0.0);

  vec3 o = vec3(0.0, 0.0, 2.0) - mid, d = normalize(vec3(p, -2.0));
  float t = o.z - round_ - 0.2 * deep * size, s = 1.0, dot_ = fwidth(uv.y), near = 9.0;
  t = max(t, 0.0);
  for (int i = 0; i < 48; i++) {
    s = solid(o + d * t);
    near = min(near, s);
    if (s < 0.0006 || t > 2.6) break;
    t += s * 0.6;
  }
  // its shadow on what lies behind
  vec2 q = max(abs(p - mid.xy - vec2(0.05, -0.07) * (1.0 + 3.0 * mid.z)) - flat_.xy, 0.0);
  float shade = 0.55 * smoothstep(0.16 + mid.z * 0.3, -0.06, length(q) - ball * shut) * ease(0.0, 0.1, progress);
  under.rgb *= 1.0 - shade * (1.0 - gone * gone);
  float cover = smoothstep(2.0 * dot_, 0.3 * dot_, near);
  if (cover <= 0.0) return under;

  vec3 x = o + d * t;
  vec2 e = vec2(0.0025, 0.0);
  s = solid(x);
  vec3 from = moved, own = x * spun;
  float side = tone;
  vec3 n = vec3(solid(x + e.xyy), solid(x + e.yxy), solid(x + e.yyx)) - s;
  n = normalize(n + vec3(0.0, 0.0, 1e-5));
  float lit = 1.0;
  for (float l = 0.02; l < 0.2; l *= 1.6) lit = min(lit, 0.5 + 6.0 * solid(x + n * 0.006 + LIGHT * l) / l);
  lit = clamp(lit, 0.0, 1.0);
  vec2 on = mix(own.xy, from.xy, deep) / (flat_.xy + round_) * 0.5 + 0.5;
  on = 1.0 - abs(1.0 - mod(on, 2.0));
  vec4 c = getFromColor(on);
  // here and there a fold shows the back of the sheet
  float white = smoothstep(0.2, 0.205, side) * ease(0.25, 0.5, progress);
  c.rgb = mix(c.rgb, paper * c.a, white);
  vec3 light = vec3(0.36, 0.40, 0.47) * (0.75 + 0.25 * n.y) + vec3(1.0, 0.96, 0.9) * max(dot(n, LIGHT), 0.0) * lit * 1.15;
  c.rgb *= mix(vec3(1.0), light, ease(0.0, 0.14, progress));
  return mix(under, vec4(clamp(c.rgb, 0.0, c.a), c.a), cover);
}
