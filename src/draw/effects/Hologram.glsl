// Name: Hologram
// Author: Cutup
// Group: Light
// Levels: on
// @color The colour of the light it is made of
uniform vec3 light; // = vec3(0.25, 0.85, 1.0)
// @range(0, 1) How far what is bright stands out as it turns
uniform float depth; // = 0.5
// @range(0, 1) How clearly its lines show
uniform float lines; // = 0.5
// @range(0, 1) How much its edges glow
uniform float glow; // = 0.6
// @range(0, 1) How often it slips and flickers
uniform float flicker; // = 0.4

float chance(int n, int m) {
  uvec2 v = uvec2(n, m) * 1664525u + 1013904223u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u;
  return float(v.x >> 8u) / 16777216.0;
}
vec2 inside(vec2 at) { return 1.0 - abs(1.0 - mod(at, 2.0)); }
float lum(vec4 c) { return dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)); }

vec4 effect(vec2 uv) {
  vec2 one = vec2(1.0 / ratio, 1.0), at = uv;
  // now and then a few bands of it slip aside, and are drawn back
  float beat = seconds * 1.3, i = floor(beat), f = beat - i;
  float slip = step(1.0 - 0.75 * flicker, chance(int(i), 1)) * smoothstep(0.0, 0.05, f) * exp(-7.0 * f) * flicker;
  float band = uv.y * 9.0 + chance(int(i), 2) * 9.0;
  float aside = (chance(int(floor(band)), int(i) + 7) - 0.5) * smoothstep(0.0, 0.08, fract(band)) * smoothstep(1.0, 0.92, fract(band));
  at.x += aside * slip * 0.35 * strength / ratio;
  at.x += 0.0022 * sin(uv.y * 40.0 + seconds * 5.0) * flicker * strength / ratio;

  // it has depth by how bright it is: go in along the way one looks, until there is something there
  vec2 look = vec2(sin(seconds * 0.7), 0.45 * cos(seconds * 0.53)) * depth * 0.1 * strength;
  float soft = 0.022 * dots.y, h = 1.0, was = 1.0, there = 0.0, before = 0.0;
  const int STEPS = 12;
  for (int k = 0; k <= STEPS; k++) {
    h = 1.0 - float(k) / float(STEPS);
    there = lum(getSoft(inside(at + look * (h - 0.4) * one), soft));
    if (there >= h) break;
    was = h; before = there;
  }
  float over = there - h, short_ = was - before;
  h = mix(h, was, clamp(over / max(over + short_, 1e-4), 0.0, 1.0));
  at += look * (h - 0.4) * one;

  // its colours do not quite meet
  vec2 fringe = vec2(0.005 + 0.02 * slip, 0.0) * strength * one;
  vec4 c = getColor(inside(at)), l = getColor(inside(at - fringe)), r = getColor(inside(at + fringe));
  vec3 apart = vec3(l.r, c.g, r.b);
  float a = c.a, bright = lum(vec4(apart, a));
  // where it changes there is an edge, fine and wide
  float e = 0.0028, w = 0.012;
  vec2 fine = vec2(lum(getSoft(inside(at + vec2(e, 0.0) * one), e * dots.y)) - lum(getSoft(inside(at - vec2(e, 0.0) * one), e * dots.y)),
                   lum(getSoft(inside(at + vec2(0.0, e)), e * dots.y)) - lum(getSoft(inside(at - vec2(0.0, e)), e * dots.y)));
  vec2 broad = vec2(lum(getSoft(inside(at + vec2(w, 0.0) * one), w * dots.y)) - lum(getSoft(inside(at - vec2(w, 0.0) * one), w * dots.y)),
                    lum(getSoft(inside(at + vec2(0.0, w)), w * dots.y)) - lum(getSoft(inside(at - vec2(0.0, w)), w * dots.y)));
  float edge = smoothstep(0.03, 0.4, length(fine)) + 0.55 * smoothstep(0.02, 0.5, length(broad));

  // what is dull goes dark, as there is no black in light, and what stands out is the brighter for it
  float rest = lum(getSoft(inside(at), 0.12 * dots.y));
  bright = clamp(bright + 0.7 * (bright - rest), 0.0, 1.0);
  float shone = smoothstep(0.08, 1.0, bright);
  vec3 tint = mix(light, vec3(1.0), 0.55 * smoothstep(0.55, 1.0, bright));
  vec3 made = tint * (0.02 + 1.4 * shone) + (apart - lum(vec4(apart, a))) * (0.12 + 0.4 * shone);
  made += mix(light, vec3(1.0), 0.35) * edge * glow * 1.5;
  // fine lines that creep upwards, a slow band of refresh, and light that is never quite steady
  float gap = 0.0085, sharp = clamp(gap * dots.y * 0.25 - 0.25, 0.0, 1.0);
  float line = 0.5 + 0.5 * cos((uv.y - seconds * 0.012) / gap * 6.283185);
  made *= 1.0 - lines * 0.95 * mix(0.5, line * line, sharp);
  float sweep = fract(uv.y * 0.7 + seconds * 0.16);
  made *= 0.92 + 0.55 * exp(-sweep * 7.0) * smoothstep(0.0, 0.02, sweep);
  made += light * 0.05 * exp(-sweep * 7.0) * smoothstep(0.0, 0.02, sweep);
  made *= 1.0 - flicker * 0.16 * (0.5 + 0.5 * sin(seconds * 23.0) * sin(seconds * 7.3)) - 0.35 * slip;
  vec2 q = uv - 0.5;
  made = 1.0 - exp(-1.45 * max(made, 0.0) * (1.08 - 0.9 * dot(q, q)));
  made = mix(vec3(0.008, 0.014, 0.022), vec3(1.0), made) * a;
  vec4 plain = getColor(inside(at));
  return vec4(mix(plain.rgb, min(made, a), strength), a);
}
