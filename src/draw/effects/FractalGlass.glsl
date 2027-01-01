// Name: Fractal mirror
// Author: Cutup
// Group: Glass and water
// Levels: on
// @range(4, 10, 1) How many mirrors stand round the middle
uniform float mirrors; // = 7.0
// @range(0.4, 1) How large the middle and its ring are
uniform float size; // = 0.6
// @range(0, 1) How brightly the seams glow
uniform float glow; // = 0.6
// @color The colour of the seams
uniform vec3 light; // = vec3(1.0, 0.72, 0.4)

vec2 times(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
// A slide of the whole curved plane, which keeps its rim where it is. With it goes how much it makes things smaller.
vec2 slid(vec2 z, vec2 by, inout float scale) {
  vec2 under = vec2(1.0, 0.0) + times(vec2(by.x, -by.y), z);
  float d = max(dot(under, under), 1e-5);
  scale *= (1.0 - dot(by, by)) / d;
  return times(z + by, vec2(under.x, -under.y)) / d;
}

vec4 effect(vec2 uv) {
  vec4 was = getColor(uv);
  vec2 shape = vec2(ratio, 1.0), p = (uv - 0.5) * shape;
  float rim = size * sqrt(ratio), scale = 1.0, t = seconds;
  // Six mirrored rooms meet at each corner, which settles where the round mirrors stand.
  float slice = 6.283185 / mirrors, s = sin(0.5 * slice), far = sqrt(0.75 / (0.75 - s * s)), wide = far * far - 1.0;
  vec2 z = p / rim, drift = 0.2 * vec2(sin(0.31 * t + 0.6), cos(0.23 * t)), turn = vec2(cos(0.06 * t + 0.2), sin(0.06 * t + 0.2));
  float out_ = dot(z, z), rooms = 0.0, near, a;
  // what is past the rim is seen in the rim
  if (out_ > 1.0) { z /= out_; scale /= out_; rooms++; }
  z = times(slid(z, drift, scale), turn);
  vec2 to;
  for (int i = 0; i < 14; i++) {
    a = slice * floor(atan(z.y, z.x + 1e-7) / slice + 0.5);
    to = z - far * vec2(cos(a), sin(a));
    near = dot(to, to);
    if (near >= wide) break;
    float k = wide / max(near, 1e-5);
    z += to * (k - 1.0);
    scale *= k;
    rooms++;
  }
  float off = max(sqrt(near) - sqrt(wide), 0.0), fine = off * rim / scale;
  // Each pane is ground along its edge, less towards its corners, and splits the light there.
  float ground = smoothstep(0.075, 0.0, off), round_ = cos(3.141593 / slice * (atan(z.y, z.x + 1e-7) - a));
  vec2 bend = normalize(to) * ground * ground * round_ * 0.09;
  vec3 c = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float less = scale;
    vec2 q = slid(times(z + bend * (1.0 + 0.13 * float(i)), vec2(turn.x, -turn.y)), -drift, less) * rim;
    vec2 at = mix(p, q, strength) / shape + 0.5;
    vec4 one = getSoft(1.0 - abs(1.0 - mod(at, 2.0)), mix(1.0, less, strength));
    c[i] = one.a > 0.01 ? one[i] / one.a : was[i];
  }
  // the deeper in the mirrors, the more of their own colour
  float deep = 1.0 - exp(-0.28 * rooms);
  vec2 lamp = vec2(cos(0.3 * t + 2.0), sin(0.3 * t + 2.0));
  float glint = 0.5 + 0.5 * dot(normalize(z + 1e-5), lamp);
  c *= 1.0 - strength * (0.35 * deep + 0.35 * ground * (1.0 - glint));
  float dot_ = 1.0 / dots.y, line = smoothstep(0.0022 + dot_, 0.0008, fine) * smoothstep(0.0, 6.0 * dot_, rim / scale * 0.3);
  float shine = glow * (exp(-off * 26.0) * (0.25 + 0.75 * glint) + 0.3 * deep * deep) + line * (0.25 + 0.75 * glow);
  c += (1.0 - c) * (1.0 - exp(-1.5 * shine * strength * mix(light * light, vec3(1.0), 0.5 * line)));
  return vec4(clamp(c, 0.0, 1.0) * was.a, was.a);
}
