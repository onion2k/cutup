// Name: Blocks in 3D
// Author: Cutup
// Group: In 3D
// The shot is a field of square columns, each as high as its picture is light there, and every dot of the frame is a ray that
// is walked through them, a column at a time. The camera begins and ends straight above, where the field is flat.
// @range(12, 72) How many blocks there are from the bottom to the top
uniform float blocks; // = 34.0
// @range(0.05, 1) How high the lightest of them stand
uniform float height; // = 0.55
// @range(0, 1) How far the camera leans over
uniform float tilt; // = 0.7
// @range(-1, 1) How far the camera swings round, and which way
uniform float swing; // = 0.5
// @direction Where the change to the next shot runs to
uniform vec2 direction; // = vec2(1.0, 0.0)

const vec3 LIGHT = vec3(-0.549, 0.439, 0.712);
const vec3 EYES = vec3(0.2126, 0.7152, 0.0722);
float risen, tallest, front, near;

vec2 mirror(vec2 v) { return 1.0 - abs(1.0 - mod(v, 2.0)); }
vec2 placed(vec2 p) { return mirror(p / vec2(ratio, 1.0) + 0.5); }
float chance(vec2 cell) {
  uvec2 v = uvec2(ivec2(cell) + 4096) * uvec2(1597334677u, 3812015801u);
  uint n = (v.x ^ v.y) * 1597334677u;
  return float((n ^ (n >> 15u)) >> 8u) / 16777215.0;
}
float ease(float x) { x = clamp(x, 0.0, 1.0); return x * x * x * (x * (x * 6.0 - 15.0) + 10.0); }

// how far a column is on its way to the next shot
float turned(vec2 cell) {
  vec2 c = (cell + 0.5) / blocks;
  float along = dot(c, direction) / (abs(direction.x) * ratio + abs(direction.y)) + 0.5;
  return clamp((front - along - 0.12 * chance(cell)) / 0.3, 0.0, 1.0);
}
// its colour, and how high it is: each leaps as the change comes by
vec4 colourOf(vec2 cell, vec2 at, float k) {
  if (k <= 0.0) return getFromColor(at);
  if (k >= 1.0) return getToColor(at);
  return mix(getFromColor(at), getToColor(at), smoothstep(0.3, 0.6, k));
}
float heightOf(vec2 cell) {
  float k = turned(cell);
  vec4 c = colourOf(cell, placed((cell + 0.5) / blocks), k);
  float leap = sin(3.14159265 * k);
  return tallest * (dot(c.rgb, EYES) * 0.72 + 0.28 * leap * leap * c.a);
}

// how much of the light gets to a place, less the nearer to it something stands in the way
float litAt(vec3 p) {
  vec2 d = LIGHT.xy, cell = floor(p.xy * blocks);
  vec2 next = (cell + step(0.0, d) - p.xy * blocks) / (d * blocks), each = 1.0 / abs(d * blocks);
  float lit = 1.0, t = 0.0;
  for (int i = 0; i < 14; i++) {
    bool x = next.x < next.y;
    t = x ? next.x : next.y;
    if (x) { cell.x += sign(d.x); next.x += each.x; } else { cell.y += sign(d.y); next.y += each.y; }
    float z = p.z + LIGHT.z * t;
    if (z > tallest || lit < 0.02) break;
    lit = min(lit, 1.0 - smoothstep(-0.12, 0.3, (heightOf(cell) - z) / (t + 0.4 / blocks)));
  }
  return lit;
}

vec4 seen(vec3 o, vec3 d) {
  // from where the ray comes down among them
  o += d * ((tallest - o.z) / d.z);
  vec2 flat_ = vec2(abs(d.x) < 1e-5 ? 1e-5 : d.x, abs(d.y) < 1e-5 ? 1e-5 : d.y);
  vec2 cell = floor(o.xy * blocks), next = (cell + step(0.0, flat_) - o.xy * blocks) / (flat_ * blocks), each = 1.0 / abs(flat_ * blocks);
  float t = 0.0, h = 0.0, before = 0.0;
  vec3 n = vec3(0.0, 0.0, 1.0), side = n;
  for (int i = 0; i < 64; i++) {
    h = heightOf(cell);
    if (i > 0 && o.z + d.z * t <= h) { n = side; break; }
    float out_ = min(next.x, next.y);
    if (o.z + d.z * out_ <= h) { t = (h - o.z) / d.z; break; }
    t = out_;
    before = h;
    if (next.x < next.y) { cell.x += sign(flat_.x); next.x += each.x; side = vec3(-sign(flat_.x), 0.0, 0.0); }
    else { cell.y += sign(flat_.y); next.y += each.y; side = vec3(0.0, -sign(flat_.y), 0.0); }
  }
  vec3 p = o + d * t;
  // whether the ray came down by an edge, which has to be looked at again to be smooth
  vec3 off = vec3(0.5 - abs(p.xy * blocks - cell - 0.5), abs(h - p.z) * blocks);
  near = n.z > 0.5 ? min(off.x, off.y) : min(off.z, abs(n.x) > 0.5 ? off.y : off.x);
  float k = turned(cell);
  vec2 in_ = p.xy * blocks - cell - 0.5;
  vec4 own = colourOf(cell, placed((cell + 0.5) / blocks), k), c;
  float shade, shine = 0.0;
  if (n.z > 0.5) {
    c = mix(colourOf(cell, placed(p.xy), k), own, 0.55 * risen);
    // edges worn round, which catch the light
    vec2 worn = sign(in_) * smoothstep(0.38, 0.5, abs(in_));
    n = normalize(vec3(worn * 0.9, 1.0));
    // darker beside whatever stands higher
    vec2 by = sign(in_), close = smoothstep(0.05, 0.5, abs(in_));
    vec2 over = vec2(heightOf(cell + vec2(by.x, 0.0)), heightOf(cell + vec2(0.0, by.y))) - h;
    vec2 dark = close * clamp(over * blocks * 0.6, 0.0, 1.0);
    shade = (1.0 - 0.45 * dark.x) * (1.0 - 0.45 * dark.y);
  } else {
    c = own;
    // the sides go dark towards the foot
    shade = mix(0.3, 1.0, smoothstep(0.0, 1.0, (p.z - before) * blocks / 2.2));
  }
  float sun = max(dot(n, LIGHT), 0.0);
  if (sun > 0.0) sun *= litAt(p + n * 0.02 / blocks);
  shine = pow(max(dot(n, normalize(LIGHT - d)), 0.0), 40.0) * sun;
  float leap = sin(3.14159265 * k);
  vec3 light = shade * (vec3(0.42, 0.46, 0.55) * (0.6 + 0.4 * n.z) + sun * vec3(1.04, 0.97, 0.86)) + 0.5 * leap * leap;
  vec3 lit = c.rgb * light + c.a * shine * 0.35;
  // beyond the frame the field goes on, and is lost in the dark
  vec2 past = max(abs(p.xy) - 0.5 * vec2(ratio, 1.0), 0.0);
  lit *= mix(1.0, 0.12, smoothstep(0.0, 0.9, length(past)));
  return vec4(clamp(mix(c.rgb, lit, risen), 0.0, c.a), c.a);
}

vec4 transition(vec2 uv) {
  risen = ease(progress / 0.36) * ease((1.0 - progress) / 0.36);
  if (risen <= 0.0) return progress < 0.5 ? getFromColor(uv) : getToColor(uv);
  tallest = max(height * 0.42 * min(1.0, 40.0 / blocks) * risen, 1e-5);
  front = mix(-0.02, 1.44, smoothstep(0.1, 0.9, progress));
  vec2 p = (uv - 0.5) * vec2(ratio, 1.0);
  float lean = tilt * 0.9 * risen, round_ = swing * risen * cos(3.14159265 * ease(progress));
  vec3 o = vec3(0.0, 0.0, 1.7 - 0.35 * risen), d = vec3(p, -1.7);
  vec2 a = vec2(cos(lean), sin(lean)), b = vec2(cos(round_), sin(round_));
  mat3 turn = mat3(b.x, b.y, 0.0, -b.y, b.x, 0.0, 0.0, 0.0, 1.0) * mat3(1.0, 0.0, 0.0, 0.0, a.x, a.y, 0.0, -a.y, a.x);
  o = turn * o;
  vec4 c = seen(o, normalize(turn * d));
  float dot_ = fwidth(uv.y);
  if (near < dot_ * blocks * 1.6) {
    vec3 aside = vec3(0.34, 0.2, 0.0) * dot_;
    c = (c + seen(o, normalize(turn * (d + aside))) + seen(o, normalize(turn * (d - aside)))) / 3.0;
  }
  return c;
}
