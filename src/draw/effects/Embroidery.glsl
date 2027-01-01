// Name: Embroidery
// Author: Cutup
// Group: Drawn and made
// Passes: 2
// Levels: on
// @range(0.003, 0.012) How thick the thread is
uniform float thread; // = 0.0045
// @range(0, 1) How much the thread shines
uniform float sheen; // = 0.6
// @range(0, 1) How much of what is light is left as cloth
uniform float bare; // = 0.3
// @color The cloth
uniform vec3 cloth; // = vec3(0.95, 0.91, 0.82)

vec3 chance(vec2 at, uint k) {
  uvec3 v = uvec3(ivec2(at), k) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) / 16777215.0;
}
float light(vec3 c) { return dot(c, vec3(0.3, 0.55, 0.15)); }
// Which way the edges go, as an angle taken twice, so that many can be averaged.
vec4 ways(vec2 uv) {
  vec2 e = vec2(0.008 / ratio, 0.008), g = vec2(0.0);
  for (int i = 0; i < 8; i++) {
    vec2 way = vec2(cos(float(i) * 0.785398), sin(float(i) * 0.785398));
    g += way * light(getSoft(uv + way * e, 0.006 * dots.y).rgb);
  }
  float much = length(g);
  return vec4(much < 1e-4 ? vec2(0.5) : 0.5 + 0.5 * vec2(g.x * g.x - g.y * g.y, 2.0 * g.x * g.y) / (much * much) * min(1.0, 1.5 * much), 0.0, 1.0);
}

vec4 effect(vec2 uv) {
  if (pass == 0) return ways(uv);
  vec4 was = getFirst(uv);
  vec2 shape = vec2(ratio, 1.0), p = uv * shape;
  // It is sewn in small fields, each with its stitches one way, which is that of the picture there.
  float cell = thread * 17.0;
  vec2 at = floor(p / cell), c = vec2(0.0), id = at, next = vec2(9.0);
  float near = 9.0;
  for (int i = 0; i < 9; i++) {
    vec2 one = at + vec2(i % 3, i / 3) - 1.0, its = one + 0.15 + 0.7 * chance(one, 1u).xy;
    float far = length(p / cell - its);
    if (far < near) { next = c; near = far; c = its; id = one; }
  }
  c *= cell;
  vec2 t = getSoft(clamp(c / shape, 0.0, 1.0), 0.05 * dots.y).rg - 0.502 + vec2(-0.03, 0.05);
  float turn = 0.5 * atan(t.y, t.x);
  vec2 over = vec2(cos(turn), sin(turn)), way = vec2(-over.y, over.x), q = vec2(dot(p - c, way), dot(p - c, over)) / thread;
  // Each thread goes in and out of the cloth, no two beside each other at the same place.
  float row = floor(q.y), v = (q.y - row - 0.5) * 2.0, long_ = 10.0;
  vec3 own = chance(vec2(row, id.x * 57.0 + id.y), 3u);
  float u = q.x / long_ + 0.7 * own.x, n = floor(u);
  u = (u - n - 0.5) * 2.0;
  vec2 from = c + (way * (n + 0.5 - 0.7 * own.x) * long_ + over * (row + 0.5)) * thread;
  from = mix(from, p - over * (v * 0.5) * thread, 0.5);
  vec4 s = vec4(0.0);
  for (int i = -1; i <= 1; i++) s += getFirst(clamp((from + way * float(i) * thread * 1.5) / shape, 0.0, 1.0)) / 3.0;
  vec3 dye = s.rgb / max(s.a, 0.01);
  float l = light(dye);
  dye = clamp(l + (dye - l) * 1.45, 0.0, 1.0) * (0.94 + 0.12 * own.y);
  // Lit as a round thread that dips at both ends, and is twisted of finer ones.
  float twist = sin((q.x * 1.1 + v * 1.1) * 6.2832);
  float fine = smoothstep(1.5, 4.0, thread * dots.y);
  vec3 up = normalize(vec3(way * (0.38 * u + 0.16 * twist * fine) + over * v * 0.9, 1.0));
  vec3 lamp = normalize(vec3(-0.5, 0.65, 0.75)), half_ = normalize(lamp + vec3(0, 0, 1));
  float lit = max(dot(up, lamp), 0.0);
  // light runs along a thread, so it shines by how it lies to the lamp
  float along = dot(vec3(way, -0.38 * u), half_);
  float shine = pow(max(1.0 - along * along, 0.0), 14.0) * pow(max(dot(up, half_), 0.0), 6.0);
  vec3 sewn = dye * (0.4 + 1.0 * lit) * (0.6 + 0.4 * smoothstep(1.0, 0.75, abs(v))) * (0.6 + 0.4 * smoothstep(1.0, 0.93, abs(u)));
  sewn += (dye * 0.6 + 0.4) * shine * sheen * 0.75;
  // The cloth is woven over and under.
  vec2 w = p / 0.0042, f = fract(w) - 0.5;
  float under = mod(floor(w.x) + floor(w.y), 2.0) * 2.0 - 1.0;
  vec3 woven = cloth * (1.0 + 0.09 * cos(6.2832 * (under > 0.0 ? f.x : f.y)) + 0.03 * under);
  float there = smoothstep(1.0, 0.86, l + 0.5 * bare - 0.1 * own.z);
  vec3 made = mix(woven, sewn, there);
  return vec4(mix(was.rgb, clamp(made, 0.0, 1.0) * was.a, strength), was.a);
}
