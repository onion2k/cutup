// Name: Silk
// Author: Cutup
// Group: In 3D
// The shot is printed on silk, which the wind gets under and draws away. How high the cloth stands is a sum of slow folds; its slope
// is what bends the print and what the light goes by, and the hem behind turns over and shows the lining.
// @direction Where the wind takes it
uniform vec2 direction; // = vec2(0.906, 0.423)
// @range(0.5, 2) How many folds there are
uniform float folds; // = 1.0
// @range(0.2, 1) How hard it blows, and how deep the folds are
uniform float wind; // = 0.65
// @range(0, 1) How much the silk shines
uniform float sheen; // = 0.6
// @color The lining, where the hem turns over
uniform vec3 lining; // = vec3(0.93, 0.87, 0.78)

float woken, blown, reach, drawn;
vec2 along, beside;

float chance(vec2 at) {
  uvec2 v = uvec2(ivec2(at) + 4096) * uvec2(1597334677u, 3812015801u);
  uint n = (v.x ^ v.y) * 1597334677u;
  return float((n ^ (n >> 15u)) >> 8u) / 16777215.0;
}
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i;
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(chance(i), chance(i + vec2(1.0, 0.0)), f.x), mix(chance(i + vec2(0.0, 1.0)), chance(i + 1.0), f.x), f.y);
}
// how high the cloth stands: long folds the way it is drawn, and swells that run through them
float high(vec2 m) {
  float a = dot(m, along), b = dot(m, beside), t = progress * 2.2 * (0.5 + wind);
  float bend = noise(vec2(a * 1.4 - t, b * 1.7 + 3.0) * folds) - 0.5;
  float long_ = noise(vec2(b * 5.0 + 3.2 * bend, a * 1.1 - 0.8 * t + 9.0) * folds);
  float swell = noise(vec2(a * 2.6 - 2.2 * t + 1.6 * bend, b * 1.5 + 31.0) * folds);
  float fine = noise(vec2(b * 11.0 + 6.0 * bend + 2.0 * a, a * 1.8 - 1.4 * t + 57.0) * folds);
  long_ = 2.0 * long_ - 1.0;
  long_ = max(1.14 - sqrt(long_ * long_ + 0.02), 0.0);
  return woken * wind * (0.075 * long_ * long_ + 0.13 * swell + 0.018 * fine) / folds;
}
// how far a place of the frame is inside the hem, with the cloth drawn out more the farther ahead it is
float within(vec2 p) {
  float a = dot(p, along), b = dot(p, beside);
  float wave = (noise(vec2(b * 1.6 + 5.0, progress * 1.6)) - 0.5) * 0.5 + (noise(vec2(b * 4.5 * folds, progress * 3.0 + 20.0)) - 0.5) * 0.13;
  return a + reach - drawn * (1.0 + 0.22 * a / reach) - wave * blown * (0.4 + wind) * (1.0 - 0.6 * smoothstep(0.55, 1.0, progress));
}

vec4 transition(vec2 uv) {
  along = normalize(direction);
  beside = vec2(-along.y, along.x);
  vec2 half_ = 0.5 * vec2(ratio, 1.0), p = (uv - 0.5) * vec2(ratio, 1.0);
  reach = dot(abs(along), half_);
  float t = clamp(progress, 0.0, 1.0), rest = clamp((t - 0.12) / 0.88, 0.0, 1.0);
  woken = smoothstep(0.0, 0.3, t);
  blown = smoothstep(0.1, 0.45, t);
  drawn = rest * (0.35 + 0.65 * rest) * (2.0 * reach + 0.3) / 1.22;
  float x = within(p), dot_ = fwidth(uv.y);
  float b = dot(p, beside);
  // the hem lies turned over, here wide and there not at all
  float hem = blown * (0.03 + 0.26 * smoothstep(0.3, 0.75, noise(vec2(b * 2.3 + 40.0, progress * 1.5))));

  // the shadow on what lies below, softer where the hem is high
  vec2 away = vec2(-0.5, 0.75) * (0.05 + 0.09 * wind) * blown;
  float under = smoothstep(-0.09, 0.07, within(p + away)) * blown;
  vec4 below = getToColor(uv);
  below.rgb *= 1.0 - 0.62 * under * under;
  if (x < -dot_) return below;

  float step_ = 0.004, h = high(p);
  vec2 slope = vec2(high(p + vec2(step_, 0.0)) - h, high(p + vec2(0.0, step_)) - h) / step_;
  bool turned = x < hem;
  // round where it turns
  float round_ = blown * exp(-max(x, 0.0) / 0.028);
  vec2 lean = -slope * (turned ? 0.8 : 1.0) - along * round_ * 1.6;
  if (turned) lean += along * 0.35 * smoothstep(0.5, 1.0, x / max(hem, 1e-4));
  vec3 n = normalize(vec3(lean, 1.0));
  // the print goes with the cloth: as far into it as here, and round the turn
  float in_ = turned ? hem - x : x + hem;
  vec2 m = along * (in_ - reach) + beside * b;
  m += (slope * 0.09 + p * h * -0.5) * woken;
  vec2 at = m / vec2(ratio, 1.0) + 0.5;
  vec4 c = getFromColor(1.0 - abs(1.0 - mod(at, 2.0)));
  if (turned) c.rgb = mix(c.rgb, lining * c.a, 0.86);
  else c.rgb *= 1.0 - 0.5 * blown * smoothstep(0.1, 0.0, x - hem) * smoothstep(0.03, 0.06, hem);

  vec3 light = normalize(vec3(-0.5, 0.62, 0.72)), half1 = normalize(light + vec3(0.0, 0.0, 1.0)), half2 = normalize(vec3(0.75, 0.2, 0.9) + vec3(0.0, 0.0, 1.0));
  float sun = max(dot(n, light), 0.0) / light.z, hollow = smoothstep(0.0, 0.11 * wind / folds, h);
  float shade = 0.34 + 0.66 * sun;
  shade *= mix(0.72, 1.0, hollow);
  float gloss = pow(max(dot(n, half1), 0.0), 26.0), rim = pow(max(dot(n, half2), 0.0), 40.0), graze = pow(1.0 - n.z, 1.5);
  // silk shines in a paler colour of its own
  vec3 pale = mix(c.rgb, vec3(c.a), 0.55);
  vec3 lit = c.rgb * shade + sheen * pale * (0.55 * (gloss - 0.32) * step(0.32, gloss) + 0.30 * rim + 0.5 * graze * sun);
  c.rgb = clamp(mix(c.rgb, lit, woken), 0.0, c.a);
  return mix(below, c, blown > 0.0 ? smoothstep(-dot_, dot_, x) : 1.0);
}
