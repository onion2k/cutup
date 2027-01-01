// Name: Mosaic
// Author: Cutup
// Group: Drawn and made
// Passes: 10
// Levels: on
// @range(28, 70, 1) How many rows of stones there are
uniform float stones; // = 50.0
// @range(0, 1) How many of them are of gold glass
uniform float gold; // = 0.3
// @range(0, 1) How unevenly they are set, and so how they glitter
uniform float glitter; // = 0.5
// @color The colour of the mortar
uniform vec3 mortar; // = vec3(0.4, 0.35, 0.3)

const vec3 GREY = vec3(0.3, 0.55, 0.15);
vec3 chance(vec2 at) {
  uvec3 v = uvec3(ivec2(at), 7) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) / 16777215.0;
}
vec2 turned(vec2 p, float a) { return vec2(cos(a) * p.x - sin(a) * p.y, sin(a) * p.x + cos(a) * p.y); }
vec3 own(vec4 c) { return c.rgb / max(c.a, 0.01); }

// Each stone is known by one dot in a corner of the picture between the passes: how far it was moved, and which way it is turned.
vec3 stone(vec2 id) {
  vec4 c = getSoft((id + 3.5) / dots, 1.0);
  return vec3(c.xy * 2.0 - 1.0, c.z * 3.141593);
}

vec4 effect(vec2 uv) {
  vec2 shape = vec2(ratio, 1.0);
  if (pass < 9) {
    vec2 id = floor(uv * dots) - 3.0;
    if (id.x > stones * ratio + 3.0 || id.y > stones + 3.0) return vec4(0.0);
    vec2 move = (chance(id).xy - 0.5) * 0.5;
    float a;
    if (pass == 0) {
      // Rows run along the edges of the picture, and where there are none in slow waves.
      vec2 at = (id + 0.5) / stones, way = 0.004 * vec2(cos(2.2 * at.x + 3.0 * at.y), sin(2.6 * at.x - 1.3 * at.y));
      for (int i = 0; i < 9; i++) {
        vec2 to = at + (vec2(i % 3, i / 3) - 1.0) * 1.1 / stones, e = vec2(0.7 / stones, 0.0);
        float soft = 0.9 / stones * dots.y;
        float x = dot(own(getSoft((to + e.xy) / shape, soft)) - own(getSoft((to - e.xy) / shape, soft)), GREY);
        float y = dot(own(getSoft((to + e.yx) / shape, soft)) - own(getSoft((to - e.yx) / shape, soft)), GREY);
        way -= vec2(x * x - y * y, 2.0 * x * y);
      }
      a = mod(0.5 * atan(way.y, way.x), 3.141593);
    } else {
      // Every stone is pushed to where it would lie in line with each of its neighbours.
      vec3 its = stone(id);
      a = its.z;
      move = its.xy;
      vec3 sum = vec3(0.0);
      for (int i = 0; i < 25; i++) if (i != 12) {
        vec2 by = vec2(i % 5, i / 5) - 2.0, d = turned(by + stone(id + by).xy - its.xy, -a), n = round(d);
        if (n == vec2(0.0)) n = abs(d.x) > abs(d.y) ? vec2(sign(d.x), 0.0) : vec2(0.0, sign(d.y));
        sum += vec3(d - n, 1.0) * exp(-0.9 * dot(d, d));
      }
      move = clamp(move + 0.95 * turned(sum.xy / max(sum.z, 0.01), a), -0.95, 0.95);
    }
    return vec4(move * 0.5 + 0.5, a / 3.141593, 1.0);
  }
  vec4 was = getFirst(uv);
  vec2 p = uv * shape * stones, at = floor(p), its, q;
  float near = 9.0, next = 9.0, turn;
  for (int i = 0; i < 25; i++) {
    vec2 id = at + vec2(i % 5, i / 5) - 2.0;
    vec3 s = stone(id);
    vec2 d = turned(p - id - 0.5 - s.xy, -s.z), e = d * d;
    float far = sqrt(sqrt(dot(e * e, vec2(1.0))));
    far = mix(far, max(abs(d.x), abs(d.y)), 0.6);
    if (far < near) { next = near; near = far; its = id; q = d; turn = s.z; }
    else next = min(next, far);
  }
  vec3 k = chance(its + 40.0);
  vec2 mid = (p - turned(q, turn)) / stones;
  vec3 c = vec3(0.0);
  for (int i = 0; i < 4; i++) c += own(getFirst(clamp((mid + (vec2(i & 1, i >> 1) - 0.5) * 0.4 / stones) / shape, 0.0, 1.0))) / 4.0;
  // stones come in so many colours and no more
  float l = dot(c, GREY);
  c = clamp(l + (c - l) * 1.35, 0.0, 1.0) * (0.82 + 0.34 * k.x) + 0.03 * (k.yzx - 0.5);
  // how far it is to the edge, and how the stone is rounded towards it
  float in_ = min(0.5 * (next - near), 0.64 - near) - 0.045 - 0.025 * k.y, w = 0.7 * stones / dots.y;
  vec2 lean = (chance(its + 90.0).xy - 0.5) * 0.75 * glitter;
  vec2 round_ = q * smoothstep(0.16, 0.0, in_) * 1.5;
  vec3 up = normalize(vec3(lean + turned(round_, turn), 1.0));
  // the lamp goes slowly by, and each stone answers it at a moment of its own
  vec2 spot = vec2(0.5 + 0.42 * sin(0.45 * seconds + 2.6), 0.75 + 0.2 * cos(0.33 * seconds)) * shape;
  vec3 lamp = normalize(vec3(spot - uv * shape, 0.75)), half_ = normalize(lamp + vec3(0.0, 0.0, 1.0));
  float lit = max(dot(up, lamp), 0.0), gleam = max(dot(up, half_), 0.0);
  float warm = smoothstep(0.0, 0.3, c.r - c.b) * smoothstep(0.2, 0.5, l) + 0.25;
  bool rich = k.z < gold * warm * 0.8;
  vec3 made = c * (0.35 + 0.95 * lit) + (1.0 - c) * 0.35 * pow(gleam, 60.0);
  if (rich) {
    made = vec3(1.0, 0.66, 0.24) * (0.12 + 1.05 * l) * (0.35 + 0.8 * lit * lit) + vec3(1.0, 0.85, 0.5) * pow(gleam, 45.0);
  }
  // the grain of the stone
  made *= 0.94 + 0.12 * chance(floor(p * 9.0)).x;
  float shade = 0.55 + 0.45 * smoothstep(-0.12, 0.02, in_ + 0.1 * dot(turned(q, turn), lamp.xy));
  made = mix(mortar * (0.45 + 0.5 * lamp.z) * shade, made, smoothstep(-w, w, in_));
  return vec4(mix(was.rgb, clamp(made, 0.0, 1.0) * was.a, strength), was.a);
}
