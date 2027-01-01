// Name: Neon trace
// Author: Cutup
// Group: Light

// @color One colour of the light
uniform vec3 neon; // = vec3(0.1, 0.85, 1.0)
// @color The other
uniform vec3 second; // = vec3(1.0, 0.15, 0.7)
// @range(0, 1) How far the glow reaches
uniform float glow; // = 0.5
// @range(1, 5) How thick the lines are, in thousandths of the height
uniform float line; // = 1.8
// @range(0, 1) How far the lines swim as they change
uniform float flow; // = 0.5

float hash(ivec2 p) {
  uvec2 v = uvec2(p) * 1664525u + 1013904223u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u;
  return float(v.x >> 8u) / 16777215.0;
}
float noise(vec2 p) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + ivec2(1, 0)), f.x), mix(hash(i + ivec2(0, 1)), hash(i + ivec2(1)), f.x), f.y);
}

// How light the softened picture is about a place, in z, and which way it grows lighter, in xy.
vec3 relief(bool new, vec2 uv) {
  const float R = 0.0105;
  float sum = 0.0, all = 0.0;
  vec2 rise = vec2(0.0);
  for (int i = 0; i < 13; i++) {
    float ring = i == 0 ? 0.0 : i < 7 ? 1.0 : 2.0;
    float a = float(i) * 1.0471976 + (i < 7 ? 0.0 : 0.5236);
    vec2 o = ring * R * vec2(cos(a), sin(a));
    vec2 at = uv + o / vec2(ratio, 1.0);
    vec3 c = (new ? getToColor(at) : getFromColor(at)).rgb;
    float w = exp(-0.55 * ring * ring), l = sqrt(max(dot(c, vec3(0.3, 0.55, 0.15)), 0.0));
    sum += w * l; all += w; rise += w * l * o;
  }
  // By the spread of the places read, a slope in lightness for each height of the frame.
  return vec3(rise / (all * R * R * 0.72), sum / all);
}

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  vec4 old = getFromColor(uv), new = getToColor(uv);
  float on = smoothstep(0.0, 0.3, p) * (1.0 - smoothstep(0.72, 1.0, p));
  if (on <= 0.0) return p < 0.5 ? old : new;
  float turn = smoothstep(0.3, 0.7, p);
  vec2 q = vec2(uv.x * ratio, uv.y);

  // The lines are where the softened picture is of a few set lightnesses, and between the two shots it is something of
  // both: so its lines are bent from the one into the other, and nothing has to fade.
  float swim = flow * 0.09 * sin(3.14159 * turn);
  vec2 bend = vec2(noise(q * 3.0 + vec2(p * 2.0, 0.0)), noise(q * 3.0 + vec2(7.7, -p * 2.0))) - 0.5;
  vec2 at = uv + swim * bend / vec2(ratio, 1.0) * 2.0;
  vec3 a = turn < 1.0 ? relief(false, at) : vec3(0.0), b = turn > 0.0 ? relief(true, at) : vec3(0.0);
  vec3 f = mix(a, b, turn);
  float steep = length(f.xy);
  const float STEP = 0.17;
  float phase = f.z / STEP + 0.35;
  float which = floor(phase + 0.5);
  float far = abs(phase - which) * STEP / max(steep, 0.15);
  float edge = smoothstep(0.7, 3.0, steep);

  // They are drawn on from many places at once, each with a bright head, and later go the same way.
  float order = 0.6 * noise(q * 2.3 + which * 3.1) + 0.4 * noise(q * 7.0 + 4.0);
  float pen = smoothstep(0.02, 0.42, p) * 1.3 - 0.15 - order;
  float drawn = smoothstep(0.0, 0.05, pen);
  float head = drawn * exp(-max(pen, 0.0) * 12.0) * (1.0 - turn);

  float w = line * 0.001;
  float core = smoothstep(w * 1.3, w * 0.4, far);
  float halo = 0.8 * exp(-far / (w * 2.5)) + glow * (0.8 * exp(-far / 0.012) + 0.45 * exp(-far / 0.04));
  float hue = smoothstep(0.3, 0.7, noise(q * 1.7 + vec2(p, which * 5.0)));
  vec3 tint = mix(neon, second, hue);
  float power = drawn * edge * (1.0 + 1.5 * head + 0.25 * sin(p * 40.0 + order * 20.0) * on);
  vec3 light = (tint * halo * 1.1 + mix(tint, vec3(1.0), 0.75) * core) * power;

  // The first shot goes dark away from its lines, and the second lights up from its own outwards.
  float near = exp(-far / 0.02) * edge;
  float dark = smoothstep(0.0, 1.0, p / 0.3 * 1.5 - 0.5 * near);
  float lit = smoothstep(0.0, 1.0, (p - 0.66) / 0.34 * 1.35 - 0.35 * (1.0 - exp(-far / 0.05) * edge));
  vec3 night = (old.rgb * (1.0 - turn) + new.rgb * turn) * (0.05 + 0.1 * tint);
  vec3 c = mix(mix(old.rgb, night, dark), new.rgb, lit);
  float solid = mix(old.a, new.a, turn);
  c += light * on * solid * (1.0 - 0.5 * lit);
  return vec4(min(c, solid), solid);
}
