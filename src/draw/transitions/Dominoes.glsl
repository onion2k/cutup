// Name: Dominoes
// Author: Cutup
// Group: In 3D
// The shot is painted on hundreds of dominoes so that from one place alone it is whole. The light and a step aside give them away, the
// farthest falls, each knocks over the next, and on their backs, from that same place, is the next shot.
// @range(8, 30) How many rows of them there are
uniform float rows; // = 12.0
// @range(-1, 1) Which side falls first
uniform float side; // = -0.6
// @range(0, 1) How far the camera steps aside
uniform float swing; // = 0.5
// @color Their edges
uniform vec3 edges; // = vec3(0.96, 0.92, 0.84)

const vec3 LIGHT = vec3(-0.557, -0.371, 0.743);
const float EYE = 2.4, UP = 0.95, FALLEN = 1.37;
float gap, tall, deep, wide, front, near;
// where the nearest was hit, in its own measure, and how it lies
vec3 own, normal;
vec2 which;
float leant;

// how far one has fallen: slow at first, and then at once
float fallen(vec2 cell) {
  float along = 0.5 - cell.y / rows + side * 0.5 * cell.x * wide / ratio;
  float u = clamp((front - along) / 0.5, 0.0, 1.0);
  return u * u * (2.2 - 1.2 * u);
}
vec3 stood(vec2 cell, vec3 q, float a) {
  return vec3(cell.x * wide + q.x, cell.y * gap + q.y * cos(a) - q.z * sin(a), q.y * sin(a) + q.z * cos(a));
}
// the nearest domino that a ray meets
float meets(vec3 o, vec3 d, float least) {
  float from = d.z < 0.0 ? max((tall - o.z) / d.z, least) : least, to = d.z < 0.0 ? -o.z / d.z : (tall - o.z) / d.z, best = 1e3;
  vec2 x = (o.x + d.x * vec2(from, to)) / wide, y = o.y + d.y * vec2(from, to);
  float first = ceil((min(y.x, y.y) - deep) / gap), last = floor((max(y.x, y.y) + tall) / gap);
  x = floor(vec2(min(x.x, x.y), max(x.x, x.y)) + 0.5);
  for (float j = x.x; j <= min(x.y, x.x + 2.0); j++)
    for (float i = first; i <= min(last, first + 9.0); i++) {
      float k = fallen(vec2(j, i)), a = k * FALLEN, c = cos(a), s = sin(a);
      vec3 p = vec3(o.x - j * wide, o.y - i * gap, o.z), half_ = vec3(0.46 * wide, 0.5 * deep, 0.5 * tall);
      p = vec3(p.x, p.y * c + p.z * s, p.z * c - p.y * s) - vec3(0.0, half_.yz);
      vec3 v = vec3(d.x, d.y * c + d.z * s, d.z * c - d.y * s);
      v = mix(v, vec3(1e-5), lessThan(abs(v), vec3(1e-5)));
      vec3 one = -p / v, by = half_ / abs(v), in_ = one - by, out_ = one + by;
      float t = max(in_.x, max(in_.y, in_.z));
      if (t < min(out_.x, min(out_.y, out_.z)) && t > least && t < best) {
        best = t;
        own = p + v * t;
        normal = -sign(v) * vec3(equal(in_, vec3(t)));
        vec3 left = half_ - abs(own) + abs(normal);
        near = min(left.x, min(left.y, left.z));
        own += vec3(0.0, half_.yz);
        which = vec2(j, i);
        leant = k;
      }
    }
  return best;
}
vec2 mirror(vec2 v) { return 1.0 - abs(1.0 - mod(v, 2.0)); }
// where a place is in the frame, from where the picture is whole
vec2 framed(vec3 q) {
  vec2 a = vec2(cos(UP), sin(UP));
  float far = EYE + q.y * a.x - q.z * a.y;
  return mirror(vec2(q.x, q.y * a.y + q.z * a.x) * EYE / max(far, 0.1) / vec2(ratio, 1.0) + 0.5);
}

vec4 seen(vec3 o, vec3 d, float on, float turned) {
  float t = meets(o, d, 0.0);
  vec4 c;
  vec3 n = vec3(0.0, 0.0, 1.0), q;
  float shade, shine = 0.0;
  if (t < 1e3) {
    q = o + d * t;
    float a = leant * FALLEN, lies = leant, edge = abs(normal.y) < 0.5 ? 1.0 : 0.0;
    vec3 at = own;
    n = vec3(normal.x, normal.y * cos(a) - normal.z * sin(a), normal.y * sin(a) + normal.z * cos(a));
    float second = edge > 0.5 ? lies : step(0.0, normal.y);
    c = mix(getFromColor(framed(stood(which, at, 0.0))), getToColor(framed(stood(which, at, FALLEN))), second);
    c.rgb = mix(c.rgb, edges * c.a, edge * on * 0.6);
    shade = mix(0.35, 1.0, smoothstep(0.0, 0.8 * gap, q.z));
  } else {
    near = 1e3;
    q = o - d * (o.z / d.z);
    vec2 at = framed(q);
    c = mix(getFromColor(at), getToColor(at), turned);
    c.rgb *= 1.0 - 0.75 * on;
    shade = 0.5;
  }
  float keep = near, sun = max(dot(n, LIGHT), 0.0);
  if (sun > 0.0 && meets(q + n * 0.02 * gap, LIGHT, 1e-4) < 1e3) sun = 0.0;
  near = keep;
  float glint = pow(max(dot(n, normalize(LIGHT - d)), 0.0), 50.0) * sun;
  vec3 look = c.rgb * (vec3(0.48, 0.49, 0.54) * shade + sun * vec3(1.05, 0.96, 0.82)) + c.a * glint * 0.4;
  return vec4(clamp(mix(c.rgb, look, on), 0.0, c.a), c.a);
}

vec4 transition(vec2 uv) {
  float t = clamp(progress, 0.0, 1.0), on = smoothstep(0.0, 0.2, t) * smoothstep(1.0, 0.8, t);
  if (t <= 0.0) return getFromColor(uv);
  if (t >= 1.0) return getToColor(uv);
  gap = 1.0 / (sin(UP) * rows);
  tall = 1.95 * gap; deep = 0.2 * gap; wide = 1.05 * gap;
  front = mix(0.06 - 0.5 * abs(side), 1.6 + 0.5 * abs(side), mix(t, smoothstep(0.0, 1.0, t), 0.25));
  vec2 p = (uv - 0.5) * vec2(ratio, 1.0);
  float up = UP - 0.42 * on, about = swing * 0.6 * on * sin(3.14159265 * t);
  vec3 d = vec3(p.x, p.y * sin(up) + EYE * cos(up), p.y * cos(up) - EYE * sin(up)), o = vec3(0.0, -cos(up), sin(up)) * (EYE - 1.0 * on);
  mat2 round_ = mat2(cos(about), sin(about), -sin(about), cos(about));
  d.xy = round_ * d.xy;
  o.xy = round_ * o.xy;
  d = normalize(d);
  float turned = smoothstep(0.45, 0.55, t), dot_ = fwidth(uv.y);
  vec3 x = dFdx(d) * 0.33 + dFdy(d) * 0.2;
  vec4 c = seen(o, d, on, turned);
  // once more to both sides of a dot that has an edge in it, for that to be smooth
  if (near < 1.5 * dot_ && on > 0.0) {
    c = (c + seen(o, d + x, on, turned) + seen(o, d - x, on, turned)) / 3.0;
  }
  return c;
}
