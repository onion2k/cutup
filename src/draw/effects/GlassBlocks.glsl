// Name: Glass blocks
// Author: Cutup
// Group: Glass and water
// Levels: on
// @range(3, 16, 1) How many blocks go in the height
uniform int rows; // = 10
// @range(0, 1) How uneven the glass is
uniform float waves; // = 0.5
// @range(0, 1) How bright the window on it is
uniform float shine; // = 0.6
// @color The colour of the mortar
uniform vec3 mortar; // = vec3(0.8, 0.79, 0.76)

vec2 inside(vec2 at) { return 1.0 - abs(1.0 - mod(at, 2.0)); }
vec3 chance(vec2 at) {
  uvec3 v = uvec3(ivec3(floor(at), 7)) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) / 16777216.0;
}

vec4 effect(vec2 uv) {
  float many = float(rows), dot_ = many / dots.y;
  vec2 wide = vec2(ratio, 1.0), p = (uv - 0.5) * wide, at = p * many + 0.5 * many, id = floor(at), f = at - id - 0.5;
  vec3 own = chance(id);
  // how far inside the block this is, and which way its nearest edge lies
  vec2 q = abs(f) - 0.485 + 0.1, o = max(q, 0.0);
  float in_ = 0.1 - length(o) - min(max(q.x, q.y), 0.0);
  vec2 way = sign(f) * (q.x > 0.0 && q.y > 0.0 ? normalize(o + 1e-5) : vec2(step(q.y, q.x), step(q.x, q.y)));
  float glass = smoothstep(-dot_, dot_, in_);

  // whoever looks sways a little, so all that is seen in the glass goes by
  vec2 sway = vec2(sin(seconds * 0.43), cos(seconds * 0.31)) * 0.09, g = f + sway, slope = vec2(0.0);
  for (int i = 0; i < 4; i++) {
    float k = float(i), turn = own.x * 6.3 + k * 2.1 + own.y * k;
    vec2 to = vec2(cos(turn), sin(turn));
    slope += to * cos(dot(g, to) * (5.0 + 3.3 * k) + own.z * 40.0 * (k + 1.0)) / (1.0 + 0.5 * k);
  }
  float round_ = smoothstep(0.15, 0.0, in_);
  vec2 tilt = slope * 0.2 * waves + f * 0.4 + (own.xy - 0.5) * 0.16;
  vec2 up = tilt * 0.35 + way * round_ * round_ * 1.3;

  vec4 sum = vec4(0.0), weights = vec4(0.0);
  vec2 to = (-tilt * 0.5 - way * round_ * round_ * 1.5) / many * strength;
  for (int i = 0; i < 10; i++) {
    float s = (float(i) + 0.5) / 10.0;
    vec4 w = vec4(smoothstep(0.6, 0.0, s), max(0.0, 1.0 - abs(s - 0.5) * 2.6), smoothstep(0.4, 1.0, s), 1.0);
    sum += w * getSoft(inside(uv + to * (0.86 + 0.28 * s) / wide), 1.0 + 0.01 * dots.y * strength * (0.1 + round_));
    weights += w;
  }
  vec4 c = sum / weights;

  // the far side of the hollow inside, a little smaller, as it is farther off
  vec2 r = abs(f * 1.05 + p * 0.07 + sway * 0.1) - 0.3;
  float hollow = length(max(r, 0.0)) + min(max(r.x, r.y), 0.0) - 0.05;
  float ring = exp(-pow(hollow / 0.02, 2.0)), lit = dot(way, vec2(-0.55, 0.83));
  c.rgb *= 1.0 - strength * (0.28 * smoothstep(-0.03, 0.06, hollow) + 0.25 * ring * (0.5 - 0.5 * lit) + 0.35 * smoothstep(0.05, 0.0, in_));
  float light = 0.3 * ring * max(-lit, 0.0) + 0.75 * smoothstep(0.012, 0.03, in_) * smoothstep(0.065, 0.035, in_) * (0.15 + max(lit, 0.0));
  // the window shines back from each swell of the glass that is turned to it
  vec2 n = slope * (0.12 + 0.4 * waves) + f * 1.1 + way * round_ * 0.6 - vec2(-0.5, 0.62) - sway;
  float near = dot(n, n), wash = 0.6 + 0.4 * sin(dot(p, vec2(2.1, -2.9)) + 0.6);
  light += (0.85 * smoothstep(0.03, 0.006, near) + 0.3 * exp(-near * 7.0)) * wash * smoothstep(0.0, 0.05, in_);
  c.rgb += max(c.a - c.rgb, 0.0) * min(light * shine * strength, 1.0);

  // mortar, rough, and lit from above as the blocks are
  vec4 was = getColor(uv);
  float rough = chance(p * 260.0).x * 0.5 + chance(p * 130.0).y * 0.5;
  vec3 wall = mortar * (0.72 + 0.2 * rough) * (0.75 + 0.25 * smoothstep(0.0, -0.03, in_)) * (1.0 - 0.18 * lit);
  return mix(vec4(mix(was.rgb, wall * was.a, strength), was.a), c, glass);
}
