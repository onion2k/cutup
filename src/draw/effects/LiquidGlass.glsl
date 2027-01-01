// Name: Glass drops
// Author: Cutup
// Group: Glass and water
// Levels: on
// @range(1, 5, 1) How many drops there are
uniform int drops; // = 3
// @range(0.08, 0.4) How large they are, as a part of the height
uniform float size; // = 0.22
// @range(0, 1) How strongly their edges bend what is behind them
uniform float bend; // = 0.6
// @range(0, 1) How far the colours come apart at the edges
uniform float colours; // = 0.5
// @range(0, 2) How fast they float about
uniform float speed; // = 1.0

vec2 inside(vec2 at) { return 1.0 - abs(1.0 - mod(at, 2.0)); }

vec3 blobs[5];
// each goes by sums of slow waves of its own
void placed() {
  float t = seconds * speed * 0.4;
  for (int i = 0; i < drops; i++) {
    float k = float(i), a = k * 2.399963 + 0.7;
    vec2 home = drops == 1 ? vec2(0.0) : vec2(cos(a), sin(a)) * (0.16 + 0.035 * k);
    vec2 sway = vec2(sin(t * (0.61 + 0.07 * k) + k * 2.1) + 0.5 * sin(t * 1.13 + k * 4.0), cos(t * (0.53 + 0.09 * k) + k * 1.3) + 0.5 * sin(t * 0.97 + k * 5.1));
    blobs[i] = vec3((home + sway * vec2(0.13, 0.11)) * vec2(1.0 + 0.75 * max(ratio - 1.0, 0.0), 1.0 + 0.6 * max(1.0 / ratio - 1.0, 0.0)), size * (1.0 - 0.13 * k + 0.05 * sin(t * 1.7 + k * 2.0)));
  }
}
// how far outside of them all this is, where those that come near run into each other
float off(vec2 p) {
  float d = 9.0, melt = size * 0.75;
  for (int i = 0; i < drops; i++) {
    float one = length(p - blobs[i].xy) - blobs[i].z, h = max(melt - abs(d - one), 0.0) / melt;
    d = min(d, one) - h * h * h * melt / 6.0;
  }
  return d;
}

vec4 effect(vec2 uv) {
  placed();
  vec2 p = (uv - 0.5) * vec2(ratio, 1.0), one = vec2(1.0 / ratio, 1.0);
  float d = off(p), dot_ = 1.0 / dots.y;
  vec4 c = getColor(uv);
  // the shadow lies under them, to one side, and is the softest far off
  float under = off(p + vec2(-0.012, 0.035));
  float shadow = 0.5 * smoothstep(0.09, -0.06, under) * smoothstep(-0.01, 0.005, d);
  c.rgb *= 1.0 - shadow * strength;
  float cover = smoothstep(dot_, -dot_, d);
  if (cover <= 0.0) return c;

  float e = 0.004;
  vec2 n = vec2(off(p + vec2(e, 0.0)) - off(p - vec2(e, 0.0)), off(p + vec2(0.0, e)) - off(p - vec2(0.0, e)));
  // where two of them meet the ways out of both cancel, and the glass is level
  n /= 2.0 * e;
  // a thick round rim, going over into a top that is nearly flat
  float rim = size * 0.62, k = clamp(1.0 + d / rim, 0.0, 1.0);
  float steep = k * k * k * k / sqrt(1.12 - k * k) * 0.346;
  vec2 middle = vec2(0.0);
  float sum = 0.0;
  for (int i = 0; i < drops; i++) {
    float w = exp(-(length(p - blobs[i].xy) - blobs[i].z) / (size * 0.3));
    middle += blobs[i].xy * w; sum += w;
  }
  vec2 larger = (middle / max(sum, 1e-6) - p) * 0.24;
  vec2 to = larger - n * steep * bend * size * 1.5;

  // each colour is bent by a little more than the one before it
  const int TAPS = 12;
  vec4 all = vec4(0.0), weights = vec4(0.0);
  float soft = 1.0 + steep * steep * bend * 6.0 * strength * dots.y / 1080.0;
  for (int i = 0; i < TAPS; i++) {
    float s = (float(i) + 0.5) / float(TAPS);
    vec4 w = vec4(smoothstep(0.55, 0.05, s), max(0.0, 1.0 - abs(s - 0.5) * 2.6), smoothstep(0.45, 0.95, s), 1.0);
    vec2 at = to - n * steep * colours * (s - 0.5) * size * 0.7;
    all += w * getSoft(inside(uv + at * strength * one), soft);
    weights += w;
  }
  vec4 glass = all / weights;

  // light from above goes round them slowly, comes through on the far side, and the edge mirrors the room
  float turn = 2.1 + 0.5 * sin(seconds * speed * 0.3);
  float facing = dot(n, vec2(cos(turn), sin(turn)));
  float edge = smoothstep(0.55, 1.0, k), line = smoothstep(max(0.006, 1.5 * dot_), 0.0, abs(d + max(0.004, dot_)));
  vec4 room = getSoft(inside(uv + n * 0.25 * one), dots.y * 0.1);
  vec3 light = room.rgb * edge * edge * edge * 0.3 + room.a * (line * (0.1 + 0.9 * pow(abs(facing), 4.0)));
  float bright = smoothstep(0.7, 0.78, k) * smoothstep(0.88, 0.8, k) * smoothstep(0.86, 0.98, facing);
  light += room.a * (bright * 0.7 + 0.22 * pow(max(facing, 0.0), 3.0) * edge + 0.03);
  glass.rgb *= 1.0 - 0.3 * strength * edge * edge * (0.5 - 0.5 * facing);
  glass.rgb += min(light * strength, 1.0) * max(glass.a - glass.rgb, 0.0);
  return mix(c, glass, cover);
}
