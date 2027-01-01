// Name: Pencil sketch
// Author: Cutup
// Group: Drawn and made
// Passes: 2
// Levels: on
// @range(0, 1) How hard the pencil is pressed
uniform float pressure; // = 0.6
// @range(0, 1) How much is shaded with hatching
uniform float hatching; // = 0.6
// @range(0, 1) From graphite to coloured pencils
uniform float colour; // = 0.0
// @range(0, 1) How much the lines live, as if drawn again
uniform float movement; // = 0.4

float chance(vec2 at, uint k) {
  uvec3 v = uvec3(ivec2(at), k) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return float(v.z >> 8u) / 16777215.0;
}
float noise(vec2 p, uint k) {
  vec2 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(chance(i, k), chance(i + vec2(1, 0), k), f.x), mix(chance(i + vec2(0, 1), k), chance(i + 1.0, k), f.x), f.y);
}
float light(vec2 uv) {
  vec4 c = getSoft(uv, 0.002 * dots.y);
  return dot(c.rgb, vec3(0.3, 0.55, 0.15)) / max(c.a, 0.01);
}
// Which way the edges go, as an angle taken twice, so that many can be averaged, and how light it is.
vec4 ways(vec2 uv) {
  vec2 e = vec2(0.005 / ratio, 0.005), g = vec2(0.0);
  for (int i = 0; i < 8; i++) {
    vec2 way = vec2(cos(float(i) * 0.785398), sin(float(i) * 0.785398));
    g += way * light(uv + way * e);
  }
  float much = length(g);
  vec2 twice = much < 1e-4 ? vec2(0.0) : vec2(g.x * g.x - g.y * g.y, 2.0 * g.x * g.y) / (much * much) * min(1.0, 1.5 * much);
  return vec4(0.5 + 0.5 * twice, light(uv), 1.0);
}
vec2 wayAt(vec2 p, float wide) {
  vec2 t = getSoft(p / vec2(ratio, 1.0), wide * dots.y).rg - 0.502 + vec2(-0.02, 0.05);
  float turn = 0.5 * atan(t.y, t.x);
  return vec2(-sin(turn), cos(turn));
}
// Short strokes side by side, in patches as a hand lays them, each along what it is on.
float hatch(vec2 p, float cell, float turn, uint k) {
  float sum = 0.0;
  vec2 at = floor(p / cell - 0.5);
  for (int i = 0; i < 4; i++) {
    vec2 id = at + vec2(i & 1, i >> 1), c = (id + 0.5 + 0.5 * (vec2(chance(id, k), chance(id, k + 1u)) - 0.5)) * cell;
    vec2 way = wayAt(clamp(c, vec2(0.0), vec2(ratio, 1.0)), 0.05);
    way = vec2(way.x * cos(turn) - way.y * sin(turn), way.x * sin(turn) + way.y * cos(turn));
    vec2 q = vec2(dot(p - c, way), dot(p - c, vec2(-way.y, way.x)));
    q.y += 0.8 * q.x * q.x;
    float row = q.y / 0.0075 + 1.6 * noise(vec2(q.x * 9.0, q.y * 60.0 + chance(id, k + 2u) * 99.0), k), n = floor(row);
    float own = chance(vec2(n, id.x * 31.0 + id.y), k + 3u), soft = max(0.0022 * 0.5, 0.7 / dots.y) / 0.0075;
    float line = 1.0 - smoothstep(0.16 - soft, 0.16 + 2.0 * soft, abs(row - n - 0.5));
    sum = max(sum, line * (0.55 + 0.45 * own) * smoothstep(0.78, 0.5, abs(q.x / cell + 0.5 * (own - 0.5))) * smoothstep(0.75, 0.6, abs(q.y / cell)));
  }
  return sum;
}

vec4 effect(vec2 uv) {
  if (pass == 0) return ways(uv);
  vec4 was = getFirst(uv);
  vec2 shape = vec2(ratio, 1.0), p = uv * shape;
  // It is drawn again some times a second, each time a little otherwise, and glides from one to the next.
  float t = seconds * 5.0, n = floor(t), on = smoothstep(0.5, 1.0, t - n);
  vec2 off = vec2(0.0);
  for (int i = 0; i < 2; i++) {
    uint k = uint(n) * 2u + uint(i) * 2u + 90u;
    off += (vec2(noise(p * 14.0, k), noise(p * 14.0, k + 1u)) - 0.5) * (i == 0 ? 1.0 - on : on);
  }
  p += off * 0.008 * movement;
  float grain = noise(p * 420.0, 1u) * 0.5 + noise(p * 210.0, 2u) * 0.5;
  // The outlines: where it is darker than on both sides, all along the edge.
  vec2 way = wayAt(p, 0.012), over = vec2(-way.y, way.x);
  float mid = 0.0, sides = 0.0;
  for (int i = -3; i <= 3; i++) {
    vec2 q = p + way * float(i) * 0.0035;
    mid += getSoft(q / shape, 0.002 * dots.y).b / 7.0;
    sides += (getSoft((q + over * 0.0055) / shape, 0.004 * dots.y).b + getSoft((q - over * 0.0055) / shape, 0.004 * dots.y).b) / 14.0;
  }
  float line = smoothstep(0.008, 0.07, sides - mid) * (0.75 + 0.5 * noise(p * 30.0, 3u));
  // A night is drawn on white paper too: it goes by how light the whole picture is.
  float even_ = clamp(log(0.6) / log(clamp(getSoft(vec2(0.5), 9999.0).b, 0.02, 0.9)), 0.35, 1.2);
  float dark = 1.0 - pow(max(getSoft(p / shape, 0.006 * dots.y).b, 0.001), even_);
  dark = smoothstep(0.08, 0.95, dark + 1.2 * (sides - mid));
  float much = smoothstep(0.1, 0.5, dark) * hatch(p, 0.11, 0.35, 5u) * (0.35 + 0.65 * dark);
  much += smoothstep(0.42, 0.8, dark) * hatch(p + 7.0, 0.09, -0.6, 15u) * 0.8;
  much = much * 1.5 * hatching + dark * dark * 0.35;
  // The pencil goes over the tops of the paper, and into it only where it is pressed.
  much = (much + 1.3 * line) * mix(0.55, 1.35, pressure);
  much = 1.0 - exp(-1.1 * much * (0.2 + 1.6 * grain));
  vec3 own = was.rgb / max(was.a, 0.01);
  vec3 lead = mix(vec3(0.17, 0.17, 0.19), clamp(own * 1.15 - 0.1, 0.0, 1.0), colour);
  vec3 sheet = vec3(0.965, 0.955, 0.93) * (0.97 + 0.05 * grain);
  return vec4(mix(was.rgb, mix(sheet, lead, much * 0.93) * was.a, strength), was.a);
}
