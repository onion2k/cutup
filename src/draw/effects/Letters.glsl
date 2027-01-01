// Name: Made of letters
// Author: Cutup
// Group: Drawn and made
// Levels: on
// @range(0.012, 0.08) How high a letter is, as a part of the height
uniform float size; // = 0.022
// @color What the letters are lit in, where that is one colour
uniform vec3 ink; // = vec3(0.25, 1.0, 0.55)
// @range(0, 1) How much they keep of the picture's own colours
uniform float ownColours; // = 1.0
// @range(0, 1) How much they glow
uniform float glow; // = 0.6
// @range(0, 1) How often they change into others
uniform float change; // = 0.4

// Each of five by seven dots, from the bottom left. Ten steps from dark to light with three signs for each, and then what
// an edge is drawn with: across, rising, upright and falling.
const uvec2 SIGNS[34] = uvec2[34](
  uvec2(0x0u, 0x0u), uvec2(0x0u, 0x0u), uvec2(0x4u, 0x0u), uvec2(0x4u, 0x0u), uvec2(0x1000u, 0x4u), uvec2(0x70000u, 0x0u),
  uvec2(0xf9080u, 0x84u), uvec2(0x3800u, 0xeu), uvec2(0x11100u, 0x104u), uvec2(0x8a880u, 0x11u), uvec2(0x85c0u, 0xeu), uvec2(0x75480u, 0x95u),
  uvec2(0x21084u, 0x7e08u), uvec2(0x843fu, 0x421u), uvec2(0x21084u, 0x462au), uvec2(0x8422eu, 0x7c2fu), uvec2(0x6422eu, 0x3a30u), uvec2(0x22a31u, 0x462au),
  uvec2(0xfc631u, 0x3a31u), uvec2(0x19531u, 0x4525u), uvec2(0x7420fu, 0x7821u), uvec2(0x79531u, 0x3e31u), uvec2(0x7462eu, 0x3a31u), uvec2(0x7843fu, 0x7c21u),
  uvec2(0x7c62fu, 0x3e31u), uvec2(0xace2eu, 0x3a39u), uvec2(0xac631u, 0x4775u), uvec2(0x57d4au, 0x295fu), uvec2(0xaf43eu, 0x3a3du), uvec2(0xad771u, 0x4631u),
  uvec2(0xf8000u, 0x0u), uvec2(0x20821u, 0x4208u), uvec2(0x21084u, 0x1084u), uvec2(0x22210u, 0x422u));

float chance(ivec2 at, int which) {
  uvec3 v = uvec3(at, which) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return float(v.z >> 8u) / 16777215.0;
}
float light(vec4 c) { return dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)); }

bool inked(uvec2 sign_, ivec2 at) {
  if (at.x < 0 || at.y < 0 || at.x > 4 || at.y > 6) return false;
  int i = at.y * 5 + at.x;
  return ((i < 20 ? sign_.x >> uint(i) : sign_.y >> uint(i - 20)) & 1u) == 1u;
}
float toLine(vec2 p, vec2 a, vec2 b) {
  vec2 way = b - a;
  return length(p - a - way * clamp(dot(p - a, way) / dot(way, way), 0.0, 1.0));
}
// How far it is to a sign, in its dots. Those beside each other are joined by a line, so that it is a drawn letter, with
// true slopes and round ends, however large it is seen.
float toSign(vec2 p, uvec2 sign_) {
  ivec2 at = ivec2(floor(p));
  float far = 2.0;
  bool own[16];
  for (int i = 0; i < 16; i++) own[i] = inked(sign_, at + ivec2(i & 3, i >> 2) - 1);
  for (int i = 0; i < 16; i++) {
    if (!own[i]) continue;
    int x = i & 3, y = i >> 2;
    vec2 a = vec2(at + ivec2(x, y) - 1);
    far = min(far, length(p - a));
    bool right = x < 3 && own[i + 1], up = y < 3 && own[i + 4];
    if (right) far = min(far, toLine(p, a, a + vec2(1.0, 0.0)));
    if (up) far = min(far, toLine(p, a, a + vec2(0.0, 1.0)));
    if (x < 3 && y < 3 && own[i + 5] && !right && !up) far = min(far, toLine(p, a, a + 1.0));
    if (x > 0 && y < 3 && own[i + 3] && !own[i - 1] && !up) far = min(far, toLine(p, a, a + vec2(-1.0, 1.0)));
  }
  return far;
}

vec4 effect(vec2 uv) {
  vec4 was = getColor(uv);
  vec2 shape = vec2(ratio, 1.0), cell = vec2(0.66, 1.0) * size;
  // whole letters from the middle, and at the edges what there is room for
  vec2 grid = (uv - 0.5) * shape / cell + 0.5;
  ivec2 id = ivec2(floor(grid));
  vec2 step_ = cell / shape, middle = clamp((vec2(id) + 0.0) * step_ + 0.5, 0.0, 1.0);
  float wide = size * 0.4 * dots.y;
  // what is seen in this cell, and which way its brightness goes
  vec4 mean = vec4(0.0);
  float around[9];
  for (int i = 0; i < 9; i++) {
    vec4 c = getSoft(middle + (vec2(i % 3, i / 3) - 1.0) * step_ * 0.42, wide);
    around[i] = light(c);
    mean += c * (i == 4 ? 0.2 : 0.1);
  }
  vec2 slope = vec2(around[2] + 2.0 * around[5] + around[8] - around[0] - 2.0 * around[3] - around[6], around[6] + 2.0 * around[7] + around[8] - around[0] - 2.0 * around[1] - around[2]) * 0.25;
  vec3 own = mean.a > 0.001 ? mean.rgb / mean.a : vec3(0.0);
  float bright = pow(clamp(light(vec4(own, 1.0)), 0.0, 1.0), 0.65);
  // more apart than they were, as a page of letters has fewer greys than a picture
  bright = clamp(mix(bright, smoothstep(0.08, 0.92, bright), 0.8), 0.0, 1.0);

  // Each cell has a clock of its own. As it comes round the letter thins away and the next one grows in its place.
  float beat = change * (0.10 + 0.45 * chance(id, 1)) * seconds + 7.0 * chance(id, 2);
  int turn = int(floor(beat));
  float part = fract(beat), young = change > 0.0 ? smoothstep(0.0, 0.02, part) * smoothstep(1.0, 0.985, part) : 1.0;
  int step10 = int(clamp(bright * 10.0, 0.0, 9.0));
  uvec2 sign_ = SIGNS[step10 * 3 + int(chance(id, 3 + turn) * 2.999)];
  float steep = length(slope);
  // along an edge it is drawn by a stroke that lies as the edge does
  if (steep > 0.09 + 0.10 * bright) {
    float along = atan(slope.x, -slope.y) / 0.785398;
    sign_ = SIGNS[30 + (int(floor(along + 0.5)) + 8) % 4];
    young = 1.0;
    bright = min(1.0, bright + 0.15);
  }

  // six dots by nine, of which the letter has five by seven
  vec2 p = fract(grid) * vec2(6.0, 9.0) - vec2(1.0, 1.5);
  // its colour is the picture's, at its fullest, and how bright it shines says the rest
  float most = max(own.r, max(own.g, own.b));
  vec3 full = mix(vec3(1.0), own / max(most, 0.02), smoothstep(0.01, 0.06, most));
  vec3 lamp = mix(ink, mix(vec3(light(vec4(full, 1.0))), full, 1.25), ownColours);
  float power = 0.16 + 1.15 * pow(bright, 1.5);
  // now and then one of them sparks as it has just changed
  float spark = change > 0.0 ? smoothstep(0.8, 1.0, chance(id, 900 + turn)) * exp(-5.0 * part) * young : 0.0;

  float dot_ = 9.0 / (size * dots.y), thick = mix(0.20, 0.46, bright) * young;
  // Where a letter is only a few dots high, each of them is the mean of nine places in it, or it would be as bright as the
  // one place that it happened to hit.
  int side = dot_ > 0.6 ? 3 : 1;
  float core = 0.0, lit = 0.0, soft = 0.75 * dot_ / float(side);
  for (int i = 0; i < side * side; i++) {
    vec2 off = (vec2(i % side, i / side) + 0.5) / float(side) - 0.5;
    float far = toSign(p + off * dot_, sign_), one = smoothstep(thick + soft, thick - soft, far) * young;
    float halo = young * exp(-1.7 * max(far - thick, 0.0)) * smoothstep(1.9, 0.6, far);
    core += one;
    lit += min(1.0, power * (one * 1.05 + halo * 0.55 * glow));
  }
  core /= float(side * side);
  lit /= float(side * side);

  vec3 near = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float a = 1.0472 * float(i);
    near += getSoft(uv + vec2(cos(a), sin(a)) / shape * size * 1.1, size * 1.6 * dots.y).rgb / 6.0;
  }
  vec3 air = mix(ink * light(vec4(near, 1.0)), near, ownColours);
  vec3 c = air * (0.13 + 0.26 * glow);
  c += (1.0 - c) * clamp(lamp, 0.0, 1.0) * lit;
  c += (1.0 - c) * core * (0.20 * glow * bright * bright + 0.8 * spark);
  c = clamp(c, 0.0, 1.0) * was.a;
  float on = strength * (1.5 - 0.5 * strength);
  return vec4(mix(was.rgb, c, on), was.a);
}
