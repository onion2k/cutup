// Name: Hexagons
// Author: Cutup
// Group: In 3D
// The picture is laid with solid tiles, each of which a ray from the eye meets where it has passed into all four pairs of its
// sides. A wave lifts and turns them over, and the next shot is on their backs.
// @range(5, 20, 1) How many tiles from bottom to top
uniform float tiles; // = 9.0
// @direction(12) Where the wave runs to
uniform vec2 direction; // = vec2(0.866, -0.5)
// @range(0, 1) How far the camera leans over
uniform float tilt; // = 0.6
// @range(0, 1) How brightly the tiles catch the light
uniform float shine; // = 0.6

const vec3 LIGHT = vec3(-0.45, 0.56, 0.696);
float risen, front, cell;

float chance(vec2 at) {
  uvec2 v = uvec2(ivec2(at) + 4096) * uvec2(1597334677u, 3812015801u);
  uint n = (v.x ^ v.y) * 1597334677u;
  return float((n ^ (n >> 15u)) >> 8u) / 16777215.0;
}
float ease(float x) { x = clamp(x, 0.0, 1.0); return x * x * x * (x * (x * 6.0 - 15.0) + 10.0); }
vec2 placed(vec2 p) { return 1.0 - abs(1.0 - mod(p / vec2(ratio, 1.0) + 0.5, 2.0)); }

vec4 seen(vec3 o, vec3 d) {
  vec2 on = (o.xy - d.xy * (o.z / d.z)) / cell;
  float row = round(on.y / 0.8660254);
  vec2 mid = vec2(round(on.x - 0.5 * row), row);
  float best = 99.0, turn = 0.0;
  vec3 in_ = vec3(0.0), n = in_, face = in_;
  vec2 at = vec2(0.0);
  for (int i = 0; i < 25; i++) {
    vec2 by = vec2(i % 5, i / 5) - 2.0;
    if (abs(by.x + by.y) > 2.0) continue;
    vec2 id = mid + by, c = vec2(id.x + 0.5 * id.y, id.y * 0.8660254) * cell;
    float along = dot(c, direction) / (abs(direction.x) * ratio + abs(direction.y)) + 0.5;
    float a = 3.14159265 * ease((front - along - 0.07 * chance(id)) / 0.55), si = sin(a), co = cos(a);
    vec3 from = o - vec3(c, (0.85 * si - 0.05) * cell);
    vec3 off = from - d * dot(from, d);
    if (dot(off, off) > 0.36 * cell * cell) continue;
    // the ray as the tile has it: along its axle, across it, and through it
    vec2 axle = vec2(-direction.y, direction.x);
    vec3 b = vec3(direction * co, si), up = vec3(-direction * si, co);
    vec3 lo = vec3(dot(from.xy, axle), dot(from, b), dot(from, up)), ld = vec3(dot(d.xy, axle), dot(d, b), dot(d, up));
    lo.xy = axle * lo.x + direction * lo.y; ld.xy = axle * ld.x + direction * ld.y;
    float in2 = -99.0, out2 = 99.0;
    vec3 hit = vec3(0.0);
    for (int j = 0; j < 4; j++) {
      vec3 side = j == 0 ? vec3(0.0, 0.0, 1.0) : j == 1 ? vec3(1.0, 0.0, 0.0) : vec3(j == 2 ? 0.5 : -0.5, 0.8660254, 0.0);
      float s = dot(ld, side), w = (j == 0 ? 0.05 : 0.5 - 0.02 * risen) * cell;
      if (abs(s) < 1e-5) s = 1e-5;
      float m = -dot(lo, side) / s, r = w / abs(s);
      if (m - r > in2) { in2 = m - r; hit = -sign(s) * side; }
      out2 = min(out2, m + r);
    }
    if (in2 > out2 || in2 > best || in2 < 0.0) continue;
    best = in2; in_ = lo + ld * in2; face = hit; at = c; turn = a;
    n = axle.xyx * vec3(1.0, 1.0, 0.0) * dot(hit.xy, axle) + b * dot(hit.xy, direction) + up * hit.z;
  }
  vec2 past = max(abs(on * cell) - 0.5 * vec2(ratio, 1.0), 0.0);
  float dim = mix(1.0, 0.06, smoothstep(0.0, 0.45, length(past)));
  // far down between them the next shot is already there, in the dark
  if (best > 98.0) {
    vec4 c = getToColor(placed((o.xy - d.xy * ((o.z + 0.5) / d.z))));
    return vec4(c.rgb * 0.1 * dim, c.a);
  }
  bool back = face.z == 0.0 ? turn > 1.5708 : face.z < 0.0;
  // turned right over, what was ahead on it is behind
  vec2 q = at + (back ? in_.xy - 2.0 * direction * dot(in_.xy, direction) : in_.xy);
  vec4 c = back ? getToColor(placed(q)) : getFromColor(placed(q));
  float loose = risen * max(sin(turn), 0.25);
  vec3 a = abs(vec3(in_.x, dot(in_.xy, vec2(0.5, 0.8660254)), dot(in_.xy, vec2(-0.5, 0.8660254)))) / cell;
  float worn = smoothstep(0.445, 0.48, max(a.x, max(a.y, a.z)));
  float sun = max(dot(n, LIGHT), 0.0);
  vec3 r = reflect(d, n);
  float lamp = smoothstep(0.25, 0.6, r.y + 0.35 * r.x) * smoothstep(1.0, 0.7, r.y + 0.35 * r.x);
  float glint = shine * (lamp * 0.55 * sin(turn) + worn * (0.15 + 0.6 * sun) + (face.z == 0.0 ? 0.25 * sun : 0.0));
  vec3 lit = c.rgb * mix(1.0, 0.25 + 1.1 * sun, loose) + c.a * glint * risen * vec3(1.0, 0.97, 0.92);
  return vec4(clamp(lit * mix(1.0, dim, risen), 0.0, c.a), c.a);
}

vec4 transition(vec2 uv) {
  risen = ease(progress / 0.3) * ease((1.0 - progress) / 0.3);
  if (risen <= 0.0) return progress < 0.5 ? getFromColor(uv) : getToColor(uv);
  cell = 1.1547 / tiles;
  front = mix(-0.05, 1.65, progress);
  float lean = -0.65 * tilt * risen;
  vec3 axle = vec3(-direction.y, direction.x, 0.0), ahead = vec3(direction, 0.0);
  vec2 p = (uv - 0.5) * vec2(ratio, 1.0);
  vec4 c = vec4(0.0);
  for (int i = 0; i < 3; i++) {
    vec2 e = p + (vec2(i, (i * 2) % 3) - 1.0) * 0.36 * fwidth(uv.y) * min(risen * 9.0, 1.0);
    vec3 d = vec3(e, -1.6);
    float s = dot(d, ahead), co = cos(lean), si = sin(lean);
    d = axle * dot(d, axle) + ahead * (s * co - d.z * si) + vec3(0.0, 0.0, d.z * co + s * si);
    c += seen((ahead * -si + vec3(0.0, 0.0, co)) * (1.6 - 0.25 * risen), normalize(d)) / 3.0;
  }
  return c;
}
