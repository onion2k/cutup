// Name: Mirror ball
// Author: Cutup
// Group: Light
// The flat shot is a ball so large that it looks flat, which shrinks and turns round once. For a place on the wall the one little mirror is
// found that throws the lamp's light there, halfway between the two, so that every spot goes with its mirror and has its colour.
// @range(10, 30, 1) How many mirrors there are from top to bottom
uniform float mirrors; // = 18.0
// @range(0, 1) How bright the spots and beams are
uniform float party; // = 0.6
// @color The dark of the room
uniform vec3 room; // = vec3(0.07, 0.04, 0.13)

const float PI = 3.14159265;
float chance(vec2 at) {
  uvec2 v = uvec2(ivec2(at) + 4096) * uvec2(1597334677u, 3812015801u);
  uint n = (v.x ^ v.y) * 1597334677u;
  return float((n ^ (n >> 15u)) >> 8u) / 16777215.0;
}
vec2 mirror(vec2 v) { return 1.0 - abs(1.0 - mod(v, 2.0)); }
float curl, k, turned, t, tile;
// the mirror that faces this way: which it is, and where on it
vec4 mirrorAt(vec3 n) {
  float row = floor(asin(clamp(n.y, -1.0, 1.0)) / k / tile + 0.5), tall = cos(row * tile * k);
  // a whole number go round it, once it is a ball
  float round_ = 2.0 * PI * max(tall, 0.05) / (k * tile), wide = 2.0 * PI / mix(round_, max(floor(round_), 1.0), smoothstep(0.8, 1.0, curl));
  float along = (atan(n.x, n.z) + turned) / wide, one = floor(along + 0.5);
  return vec4(one, row, along - one, asin(clamp(n.y, -1.0, 1.0)) / k / tile - row);
}
// what is in one, from the one shot until it has turned over, and then from the other
vec4 seenIn(vec2 one, vec2 in_, float over) {
  vec2 at = (one + in_) * tile;
  if (over >= 0.5) at.x -= 2.0 * PI / k * max(cos(one.y * tile * k), 0.05);
  at = mirror(at * mix(1.0, 1.25, curl) / vec2(ratio, 1.0) + 0.5);
  return over < 0.5 ? getFromColor(at) : getToColor(at);
}
// its light, with more colour than it has itself
vec3 thrown(vec2 one, float over) {
  vec3 c = seenIn(one, vec2(0.0), over).rgb;
  return max(mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 1.8), 0.0);
}
float over(vec2 one) { return smoothstep(0.0, 0.16, t - 0.36 - 0.14 * chance(one)); }

vec4 transition(vec2 uv) {
  t = clamp(progress, 0.0, 1.0);
  curl = smoothstep(0.0, 0.4, t) * smoothstep(1.0, 0.6, t);
  if (t <= 0.0 || curl < 1e-5 && t < 0.5) return getFromColor(uv);
  if (t >= 1.0 || curl < 1e-5) return getToColor(uv);
  vec2 frame = vec2(ratio, 1.0), p = (uv - 0.5) * frame;
  float ball = 0.33 * min(1.0, 1.25 * ratio), far = 2.2, dot_ = fwidth(uv.y);
  k = curl / ball;
  tile = PI * ball / floor(mirrors + 0.5);
  turned = 2.0 * PI * smoothstep(0.1, 0.9, t);
  vec3 d = vec3(p, -far), ray = normalize(d), lamp = normalize(vec3(-0.45, 0.55, 0.7));
  float solid = mix(getFromColor(uv).a, getToColor(uv).a, smoothstep(0.4, 0.6, t));

  float by = ((k * far + 1.0) * length(p) / length(d) - 1.0) / k, cover = smoothstep(dot_, -dot_, by);
  float b = (k * far + 1.0) * far, e = far * (k * far + 2.0), s = e / (b + sqrt(max(b * b - k * dot(d, d) * e, 0.0)));
  vec3 n = normalize(vec3(k * p * s, 1.0 + k * far * (1.0 - s))), look = vec3(0.0);
  if (cover > 0.0) {
    vec4 m = mirrorAt(n);
    float turn = over(m.xy), face = mix(1.0, abs(cos(PI * turn)), curl), any = chance(m.xy + 77.0);
    vec2 in_ = vec2(m.z / max(face, 0.02), m.w), side = abs(in_);
    vec4 c = seenIn(m.xy, in_ * mix(1.0, 1.7, curl), turn);
    float gap = smoothstep(0.5, 0.5 - 0.09 * curl, max(side.x, side.y)), near = step(max(side.x, side.y), 0.5);
    // every mirror lies a little askew, so that one flashes and the next does not
    vec3 own = normalize(n + (vec3(any, fract(any * 17.0), fract(any * 57.0)) - 0.5) * 0.35 * curl);
    float flash = pow(max(dot(reflect(ray, own), lamp), 0.0), 40.0), day = 0.28 + 0.9 * max(dot(n, lamp), 0.0) + 0.5 * any * any;
    look = c.rgb * mix(1.0, day * mix(0.1, 1.0, gap) * near, curl) + solid * curl * gap * near * flash * (0.4 + 1.2 * party);
  }
  if (cover < 1.0) {
    // the wall behind it, and the light of each mirror upon that
    vec3 w = normalize(vec3(p * 1.7, -1.5)), h = normalize(w + vec3(-0.15, 0.24, 0.959));
    vec4 m = mirrorAt(h);
    float any = chance(m.xy + 31.0);
    vec3 spot = thrown(m.xy, over(m.xy)) * smoothstep(0.42, 0.12, length(m.zw)) * (0.3 + 1.2 * any);
    // beams in the haze, by the mirrors along the ball's edge
    float angle = atan(p.y, p.x), r = length(p);
    vec3 wall = room * (0.35 + 0.9 * exp(-2.5 * r)) * solid, shaft = vec3(0.0);
    for (float i = 0.0; i < 2.0; i++) {
      float many = 23.0 + 14.0 * i, at = (angle / (2.0 * PI) + (i - 0.5) * 0.22 * t) * many, one = floor(at), id = mod(one, many);
      float lit = chance(vec2(id, 50.0 + i)), off = at - one - 0.5;
      vec3 c = thrown(vec2(id, i), over(vec2(id, i)));
      shaft += (c + 0.1 * solid) * lit * lit * exp(-off * off * 28.0) * exp(-r * 1.7);
    }
    vec3 back = wall + party * curl * (spot * 1.3 + shaft * 1.5);
    look = mix(back, look, cover);
  }
  return vec4(min(look, solid), solid);
}
