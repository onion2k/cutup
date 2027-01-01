// Name: Kaleidoscope
// Author: Cutup
// Group: Glass and water
// @spot Where the mirrors meet
uniform vec2 spot; // = vec2(0.5, 0.5)
// @range(3, 12, 1) How many times the picture goes round
uniform float mirrors; // = 6.0
// @range(0.15, 1) How large the pieces are, as a part of the height
uniform float size; // = 0.46
// @range(0, 1) How much the glass bends and sparkles where the mirrors meet
uniform float glass; // = 0.6
// @range(0, 2) How fast it turns
uniform float speed; // = 1.0

const float PI = 3.141592653589793;

vec2 turned(vec2 p, float a) { return vec2(cos(a) * p.x - sin(a) * p.y, sin(a) * p.x + cos(a) * p.y); }

// A place, and which way across and up are there, as every mirror turns them round.
struct Seen { vec2 q, across, up; float off; vec2 line; };
void mirror(inout Seen s, vec2 n, float at) {
  float d = dot(s.q, n) - at;
  // the nearest seam is remembered, and which way is away from it
  bool nearest = abs(d) < s.off - 1e-5;
  if (nearest) { s.off = abs(d); s.line = -n; }
  if (d <= 0.0) return;
  s.q -= 2.0 * d * n;
  s.across -= 2.0 * dot(s.across, n) * n;
  s.up -= 2.0 * dot(s.up, n) * n;
  if (!nearest) s.line -= 2.0 * dot(s.line, n) * n;
}
// Past its edges the picture is seen in one more mirror.
vec4 mirrored(vec2 uv) { return getColor(1.0 - abs(1.0 - mod(uv, 2.0))); }

vec4 effect(vec2 uv) {
  vec4 was = getColor(uv);
  vec2 shape = vec2(ratio, 1.0), p = (uv - spot) * shape;
  float t = seconds * speed;
  float wedge = PI / mirrors;
  float far = size * (1.0 + 0.07 * sin(0.41 * t) + 0.03 * sin(0.67 * t + 1.0));
  float spin = 0.10 * t + 0.10 * sin(0.23 * t);
  Seen s = Seen(turned(p, spin), turned(vec2(1.0, 0.0), spin), turned(vec2(0.0, 1.0), spin), 9.0, vec2(1.0, 0.0));
  // First round the middle, into one slice, by halves: that takes four mirrors where one for each slice would take twelve.
  float a = atan(s.q.y, s.q.x), slice = 2.0 * wedge;
  float back = -slice * floor(a / slice + 0.5);
  if (dot(s.q, s.q) > 1e-10) { s.q = turned(s.q, back); s.across = turned(s.across, back); s.up = turned(s.up, back); }
  vec2 side = vec2(-sin(wedge), cos(wedge));
  mirror(s, vec2(0.0, -1.0), 0.0);
  s.off = min(s.off, abs(dot(s.q, side)));
  if (abs(dot(s.q, side)) <= s.off) s.line = -side;
  // then outwards, from facet to facet
  for (int i = 0; i < 3; i++) {
    mirror(s, vec2(1.0, 0.0), far);
    mirror(s, side, 0.0);
    mirror(s, vec2(0.0, -1.0), 0.0);
  }
  // and a smaller ring of them within, cut aslant
  vec2 cut = normalize(vec2(-1.0, -0.62));
  mirror(s, cut, dot(vec2(far * 0.50, 0.0), cut));
  mirror(s, vec2(0.0, -1.0), 0.0);

  // each edge is ground, as that of a mirror is, and bends what is seen through it
  float wide = 0.030 * (0.35 + 0.65 * glass) * min(1.0, far / 0.35);
  wide = min(wide, 0.004 + 0.4 * length(p) * wedge);
  float ground = 1.0 - smoothstep(0.0, wide, s.off);
  vec2 bend = s.line * ground * 0.075 * glass;
  // the slice of the picture that is seen drifts, so that it is never still
  float look = 0.55 * sin(0.17 * t + 0.4) + 0.5;
  vec2 to = 0.06 * vec2(sin(0.31 * t), cos(0.27 * t));
  vec3 c = vec3(0.0);
  float solid = 0.0;
  for (int i = 0; i < 3; i++) {
    // red is bent least and blue most
    float k = float(i) - 1.0;
    vec2 q = turned(s.q * (1.8 + 0.012 * k * glass) + bend * (1.0 + 0.24 * k), look) + to;
    vec4 one = mirrored(spot + mix(p, q, strength) / shape);
    c[i] = one[i];
    solid = i == 1 ? one.a : solid;
  }
  // each facet leans its own way, and has light of its own
  vec2 lamp = vec2(cos(0.37 * t + 0.9), sin(0.37 * t + 0.9));
  vec2 lean = vec2(dot(s.across, vec2(0.8, 0.6)), dot(s.up, vec2(0.8, 0.6)));
  float on = strength * glass;
  c *= 1.0 + 0.22 * on * dot(lean, lamp);
  vec2 edge = vec2(dot(s.across, s.line), dot(s.up, s.line));
  float glint = dot(edge, lamp);
  c *= 1.0 + on * ground * 0.42 * glint;
  float fine = max(0.0016, 1.0 / dots.y);
  float seam = 1.0 - smoothstep(fine * 0.5, fine * 1.8, s.off);
  float shine = seam * (0.16 + 0.6 * max(glint, 0.0)) + 0.45 * ground * ground * pow(max(glint, 0.0), 6.0);
  c = min(c, vec3(solid));
  c += (solid - c) * clamp(shine * on, 0.0, 1.0);
  return vec4(c, solid);
}
