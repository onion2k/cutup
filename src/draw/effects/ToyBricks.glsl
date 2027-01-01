// Name: Toy bricks
// Author: Cutup
// Group: Drawn and made
// Passes: 2
// Levels: on
// @range(0.02, 0.08) How large one stud and its brick are
uniform float size; // = 0.027
// @range(0, 1) How much higher what is light is built
uniform float depth; // = 0.6
// @range(0, 1) How glossy the plastic is
uniform float gloss; // = 0.6

const float STUD = 0.22, ROUND = 0.3;
const vec3 LAMP = vec3(-0.52, 0.62, 0.59);

float chance(vec2 at) {
  uvec2 v = uvec2(ivec2(at)) * 1664525u + 1013904223u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u;
  v ^= v >> 16u;
  v.x += v.y * 1664525u;
  return float((v.x ^ v.x >> 16u) >> 8u) / 16777215.0;
}
// How many go in the height, a whole number of them.
float rows() { return round(1.0 / size); }
vec2 placeOf(vec2 at) { return clamp((at + 0.5) / rows() / vec2(ratio, 1.0) + 0.5, 0.0, 1.0); }
float highOf(vec4 c) { return 2.6 * depth * dot(c.rgb, vec3(0.3, 0.55, 0.15)); }

// Which brick each stud is on, of one to four. They part by chance, and where the picture does.
vec4 bricks(vec2 at) {
  float start = 4.0 * floor((at.x + floor(chance(vec2(at.y, 77.0)) * 4.0)) / 4.0) - floor(chance(vec2(at.y, 77.0)) * 4.0);
  int own = int(at.x - start), first = 0, last = 3;
  vec3 c[4];
  for (int i = 0; i < 4; i++) {
    vec4 s = getSoft(placeOf(vec2(start + float(i), at.y)), 0.7 * dots.y / rows());
    c[i] = s.rgb / max(s.a, 0.01);
  }
  for (int i = 1; i < 4; i++) {
    vec3 d = c[i] - c[i - 1];
    if (chance(vec2(start + float(i), at.y)) < 0.7 && dot(d, d) < 0.02) continue;
    if (i <= own) first = i; else { last = i - 1; break; }
  }
  vec3 sum = vec3(0.0);
  for (int i = first; i <= last; i++) sum += c[i];
  sum /= float(last - first + 1);
  float l = dot(sum, vec3(0.3, 0.55, 0.15));
  return vec4(clamp(l + (sum - l) * 1.6, 0.0, 1.0), float(own - first + 4 * (last - first)) / 15.0);
}

vec3 seen(vec2 p) {
  // The eye is over the middle, so what is high leans away from it.
  vec2 lean = -p / rows() / 1.9, at = floor(p), side = vec2(0.0);
  float top = 2.6 * depth + STUD, z = top;
  vec2 way = vec2(lessThan(lean, vec2(0.0))) * -2.0 + 1.0;
  vec3 up = vec3(0, 0, 1);
  vec4 c;
  float high, round_ = 0.0;
  at = floor(p + lean * z);
  for (int i = 0; i < 5; i++) {
    c = getSoft(placeOf(at), 1.0);
    high = highOf(c);
    if (z <= high) { up = vec3(side, 0.0); break; }
    vec2 edge = (at + 0.5 - 0.5 * way - p) / (abs(lean) + 1e-5) * way;
    float out_ = max(max(edge.x, edge.y), 0.0);
    // the stud: its top, or the side that is turned to the eye
    vec2 q = p + lean * min(z, high + STUD) - at - 0.5;
    if (length(q) < ROUND) { z = min(z, high + STUD); round_ = 1.0; break; }
    float a = dot(lean, lean) + 1e-8, b = dot(q, lean), d = b * b - a * (dot(q, q) - ROUND * ROUND);
    if (d > 0.0) {
      float down = (b - sqrt(d)) / a, hit = min(z, high + STUD) - down;
      if (down > 0.0 && hit > high) { z = hit; up = vec3((q - lean * down) / ROUND, 0.0); round_ = 2.0; break; }
    }
    if (out_ <= high) { z = high; break; }
    z = out_;
    side = edge.x > edge.y ? vec2(way.x, 0.0) : vec2(0.0, way.y);
    at -= side;
  }
  vec2 q = p + lean * z, f = q - at - 0.5;
  int code = int(c.a * 15.0 + 0.5);
  float own = float(code & 3), all = float(code >> 2);
  // Edges are rounded off, and a hair apart.
  vec2 in_ = vec2(f.x < 0.0 ? f.x + 0.5 + own : 0.5 - f.x + all - own, 0.5 - abs(f.y));
  float shade = 1.0;
  if (round_ < 0.5 && up.z > 0.5) {
    vec2 b = smoothstep(0.13, 0.0, in_);
    up = normalize(vec3(sign(f) * b * 0.7, 1.0));
    shade = smoothstep(0.0, 0.06, min(in_.x, in_.y)) * 0.6 + 0.4;
    // the stud's own shadow, and the dark at its foot
    vec2 thrown = -LAMP.xy / LAMP.z * STUD;
    float off = length(f - thrown * clamp(dot(f, thrown) / dot(thrown, thrown), 0.0, 1.0));
    shade *= 1.0 - 0.42 * smoothstep(ROUND + 0.06, ROUND - 0.02, off);
    shade *= 0.75 + 0.25 * smoothstep(ROUND, ROUND + 0.12, length(f));
  } else if (round_ == 1.0) up = normalize(vec3(f / ROUND * smoothstep(ROUND - 0.08, ROUND, length(f)) * 1.1, 1.0));
  // What is higher towards the lamp takes the light away.
  float open_ = 1.0;
  for (int i = 1; i <= 4; i++) {
    float far = float(i) * 0.42;
    vec2 to = floor(q + up.xy * 0.02 + LAMP.xy * far);
    if (to == at) continue;
    open_ = min(open_, 1.0 - smoothstep(-0.05, 0.35, highOf(getSoft(placeOf(to), 1.0)) - z - LAMP.z * far));
  }
  vec3 eye = normalize(vec3(lean, 1.0)), half_ = normalize(LAMP + eye), r = reflect(-eye, up);
  float lit = max(dot(up, LAMP), 0.0) * open_;
  vec3 made = c.rgb * shade * (0.58 + 0.08 * up.y + 0.95 * lit);
  // a window in the gloss, and the lamp
  float pane = smoothstep(0.25, 0.4, r.y) * smoothstep(0.85, 0.7, r.y) * smoothstep(0.5, 0.35, abs(r.x + 0.1));
  float shine = 1.5 * pow(max(dot(up, half_), 0.0), 40.0) * open_ + 0.25 * pane + 0.12 * pow(1.0 - max(dot(up, eye), 0.0), 3.0);
  return made + (1.0 - min(made, 1.0)) * shine * gloss;
}

vec4 effect(vec2 uv) {
  vec2 p = (uv - 0.5) * vec2(ratio, 1.0) * rows();
  if (pass == 0) return bricks(floor(p));
  vec4 was = getFirst(uv);
  vec3 sum = vec3(0.0);
  float dot_ = rows() / dots.y;
  for (int i = 0; i < 4; i++) sum += clamp(seen(p + (vec2(i & 1, i >> 1) * 0.5 - 0.25 + vec2(0.12, -0.12) * float(i % 3 == 0 ? 1 : -1)) * dot_), 0.0, 1.0) / 4.0;
  return vec4(mix(was.rgb, sum * was.a, strength), was.a);
}
