// Name: Neon edges
// Author: Cutup
// Group: Light
// Passes: 4
// Levels: on
// @color One colour of the light
uniform vec3 first; // = vec3(1.0, 0.12, 0.55)
// @color The colour it flows into
uniform vec3 second; // = vec3(0.05, 0.75, 1.0)
// @range(0, 1) How faint an edge can be and still have a tube
uniform float detail; // = 0.5
// @range(0, 1) How far and how brightly it shines
uniform float glow; // = 0.6
// @range(0, 1) How dark the picture goes
uniform float dark; // = 0.8

const float TAU = 6.283185307179586;

float chance(ivec2 at) {
  uvec3 v = uvec3(at, 7) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return float(v.z >> 8u) / 16777215.0;
}
float noise(vec2 p) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(chance(i), chance(i + ivec2(1, 0)), f.x), mix(chance(i + ivec2(0, 1)), chance(i + 1), f.x), f.y);
}

// How far apart the places lie by which an edge is found: finer where more of them are asked for.
float reach() { return mix(0.0075, 0.0032, detail); }

vec4 softened(vec2 uv) {
  float s = reach() * 1.5;
  vec4 sum = vec4(0.0);
  float all = 0.0;
  for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) {
    float w = exp(-0.4 * float(i * i + j * j));
    sum += w * getSoft(uv + vec2(float(i) / ratio, float(j)) * s * 0.8, s * 0.8 * dots.y);
    all += w;
  }
  return sum / all;
}
// Which way the colours change most, and how much: by all three of them, as red beside green is an edge as well.
vec4 slope(vec2 uv) {
  float s = reach();
  vec2 e = vec2(s / ratio, s);
  float gap = s * dots.y;
  vec4 x = getSoft(uv + vec2(e.x, 0.0), gap) - getSoft(uv - vec2(e.x, 0.0), gap);
  vec4 y = getSoft(uv + vec2(0.0, e.y), gap) - getSoft(uv - vec2(0.0, e.y), gap);
  vec2 twice = vec2(dot(x, x) - dot(y, y), 2.0 * dot(x, y));
  float turn = 0.5 * atan(twice.y, abs(twice.x) + abs(twice.y) > 1e-9 ? twice.x : 1.0);
  float much = sqrt(0.5 * (dot(x, x) + dot(y, y) + length(twice)));
  // a dark picture has edges too
  much /= 0.35 + dot(getSoft(uv, 1.0).rgb, vec3(0.33));
  return vec4(cos(turn) * 0.5 + 0.5, sin(turn) * 0.5 + 0.5, sqrt(clamp(much, 0.0, 1.0)), 1.0);
}
// The tube lies on the ridge of that: where it is higher than on either side, to a part of a dot, so that it is as
// thin and as smooth at any size.
vec4 tube(vec2 uv) {
  vec4 here = getColor(uv);
  vec2 way = normalize(here.rg - 0.502 + vec2(1e-5, 0.0));
  float s = reach() * 1.1;
  vec2 e = way * vec2(1.0 / ratio, 1.0) * s;
  float m = here.b, a = getColor(uv - e).b, b = getColor(uv + e).b;
  float bend = a - 2.0 * m + b;
  float off = bend < -1e-3 ? 0.5 * (a - b) / bend : 9.0;
  float width = max(0.0022, 0.9 / dots.y);
  float least = mix(0.42, 0.2, detail);
  // a scratch is no contour: it has to go on for a while along itself
  vec2 on_ = vec2(-way.y / ratio, way.x) * s;
  float along = 0.25 * (getColor(uv + on_ * 1.6).b + getColor(uv - on_ * 1.6).b + getColor(uv + on_ * 3.4).b + getColor(uv - on_ * 3.4).b);
  float there = smoothstep(least, least + 0.16, min(m, 0.3 * m + 0.75 * along)) * smoothstep(0.004, 0.02, -bend);
  float d = abs(off) * s / width;
  float core = there * exp(-d * d) * smoothstep(1.3, 0.7, abs(off));
  // the colours drift as a slow liquid does, and brighter beads run along the glass
  vec2 p = uv * vec2(ratio, 1.0);
  float t = seconds;
  vec2 bent = p + 0.35 * vec2(noise(p * 1.7 + vec2(0.11 * t, 3.0)), noise(p * 1.7 + vec2(9.0, -0.13 * t)));
  float field = noise(bent * 1.9 + vec2(-0.09 * t, 0.05 * t)) + 0.45 * noise(bent * 4.0 + 20.0);
  float blend = 0.5 + 0.5 * sin(TAU * (field * 1.5 + 0.10 * t));
  float bead = pow(0.5 + 0.5 * sin(TAU * (field * 3.0 - 0.33 * t)), 6.0);
  vec3 colour = mix(first, second, smoothstep(0.15, 0.85, blend));
  return vec4(colour * core * (0.62 + 0.38 * bead), core * (0.62 + 0.38 * bead));
}

vec4 effect(vec2 uv) {
  if (pass == 0) return softened(uv);
  if (pass == 1) return slope(uv);
  if (pass == 2) return tube(uv);
  vec4 was = getFirst(uv), line = getColor(uv);
  // three rings of light, each wider and fainter
  vec3 near = vec3(0.0), wide = vec3(0.0), far = vec3(0.0);
  float all = 0.0;
  for (int i = 0; i < 12; i++) {
    float k = sqrt((float(i) + 0.5) / 12.0), turn = float(i) * 2.399963;
    vec2 way = vec2(cos(turn) / ratio, sin(turn)) * k;
    float w = exp(-2.2 * k * k);
    near += w * getSoft(uv + way * 0.010, 0.004 * dots.y).rgb;
    wide += w * getSoft(uv + way * 0.045, 0.020 * dots.y).rgb;
    far += w * getSoft(uv + way * 0.18, 0.08 * dots.y).rgb;
    all += w;
  }
  near /= all; wide /= all; far /= all;
  vec3 air = near * 1.6 + (wide * 2.6 + far * 3.0) * (0.3 + glow);
  // the picture stays there in the dark, and the tubes light it
  float grey = dot(was.rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 room = mix(was.rgb, vec3(grey), 0.35 * dark) * (1.0 - 0.93 * dark);
  room += (0.25 * was.a + 1.4 * was.rgb) * (wide + 1.5 * far) * 2.6 * glow;
  vec3 light = air * (0.25 + 0.9 * glow) + line.rgb * 1.6 + vec3(1.0, 0.97, 0.94) * pow(line.a, 1.5) * 0.95;
  vec3 c = room + was.a * (1.0 - exp(-1.25 * light));
  float on = strength * strength * (3.0 - 2.0 * strength) * 0.5 + strength * 0.5;
  return vec4(mix(was.rgb, min(c, vec3(was.a)), on), was.a);
}
