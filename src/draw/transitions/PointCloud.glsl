// Name: Point cloud
// Author: Cutup
// Group: In 3D
// Every square of the picture gives up one dot, which floats at a height of its own, higher where it is light. A ray is walked
// from square to square, and meets in each only the dot that hangs over it.
// @range(24, 72, 1) How many dots from bottom to top
uniform float dots; // = 60.0
// @range(0, 1) How far the dots scatter in depth
uniform float scatter; // = 0.5
// @range(-1, 1) How far the camera swings, and which way
uniform float swing; // = 0.8
// @range(0.4, 1) How large the dots are
uniform float size; // = 0.85

float loose, wide;

float chance(vec2 at) {
  uvec2 v = uvec2(ivec2(at) + 4096) * uvec2(1597334677u, 3812015801u);
  uint n = (v.x ^ v.y) * 1597334677u;
  return float((n ^ (n >> 15u)) >> 8u) / 16777215.0;
}
float ease(float x) { x = clamp(x, 0.0, 1.0); return x * x * x * (x * (x * 6.0 - 15.0) + 10.0); }
vec2 placed(vec2 p) { return 1.0 - abs(1.0 - mod(p / vec2(ratio, 1.0) + 0.5, 2.0)); }
vec4 colourOf(vec2 p, float k) {
  p = placed(p);
  return k <= 0.0 ? getFromColor(p) : k >= 1.0 ? getToColor(p) : mix(getFromColor(p), getToColor(p), k);
}

vec4 transition(vec2 uv) {
  loose = ease(progress / 0.42) * ease((1.0 - progress) / 0.42);
  if (loose <= 0.0) return progress < 0.5 ? getFromColor(uv) : getToColor(uv);
  float lean = -0.55 * loose, yaw = swing * 0.8 * loose * cos(3.14159265 * ease(progress));
  vec2 a = vec2(cos(lean), sin(lean)), b = vec2(cos(yaw), sin(yaw));
  mat3 turn = mat3(b.x, 0.0, -b.y, 0.0, 1.0, 0.0, b.y, 0.0, b.x) * mat3(1.0, 0.0, 0.0, 0.0, a.x, a.y, 0.0, -a.y, a.x);
  vec3 o = turn * vec3(0.0, 0.0, 1.6 - 0.6 * loose), d = normalize(turn * vec3((uv - 0.5) * vec2(ratio, 1.0), -1.6));
  float dot_ = fwidth(uv.y) / 1.6, tall = loose * (0.2 + 0.26 * scatter) * min(1.0, 54.0 / dots);
  wide = mix(0.75, 0.46 * size, smoothstep(0.0, 0.4, loose)) / dots;
  d.z = min(d.z, -0.05);
  d.xy = mix(vec2(1e-6), d.xy, step(1e-6, abs(d.xy)));
  float t = max((o.z - tall - wide) / -d.z, 0.0), last = (o.z + tall + wide) / -d.z;
  vec2 at = (o + d * t).xy * dots, cell = floor(at);
  vec2 each = 1.0 / abs(d.xy * dots), next = t + (cell + step(0.0, d.xy) - at) / (d.xy * dots);
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 80; i++) {
    vec3 c = vec3((cell + 0.5) / dots, 0.0);
    // whether it goes by near enough to the middle of the square at all
    float by = abs(dot(c.xy - o.xy, vec2(-d.y, d.x))), r = wide * (0.78 + 0.22 * chance(cell + 77.0));
    r = mix(wide, r, loose);
    if (by < (r + dot_) * length(d.xy) || loose < 0.1) {
      float any = chance(cell), k = smoothstep(0.38, 0.62, progress + 0.16 * (any - 0.5));
      vec4 own = colourOf(c.xy, k);
      c.z = tall * (1.1 * (dot(own.rgb, vec3(0.21, 0.72, 0.07)) - 0.5) + (any - 0.5) * (0.25 + 0.9 * scatter) * loose);
      vec3 to = c - o;
      float s = dot(to, d), off = length(to - d * s), soft = dot_ * max(s, 0.1);
      float cover = smoothstep(r + soft, r - soft, off) * mix(1.0, smoothstep(0.08, 0.3, s), loose);
      if (cover > 0.0) {
        float deep = sqrt(max(r * r - off * off, 0.0));
        vec3 x = o + d * (s - deep), n = (x - c) / r;
        vec4 one = mix(colourOf(o.xy + d.xy * ((o.z - c.z) / -d.z), k), own, smoothstep(0.0, 0.3, loose));
        float sun = max(dot(n, vec3(-0.45, 0.56, 0.696)), 0.0);
        float light = 0.55 + 1.35 * sun;
        light *= exp(-max(s - 0.9, 0.0) * 1.1);
        one.rgb = one.rgb * mix(1.0, light, loose) + one.a * loose * 0.5 * pow(sun, 24.0);
        sum += vec4(min(one.rgb, one.a), one.a) * cover * (1.0 - sum.a);
      }
    }
    t = min(next.x, next.y);
    if (t > last || sum.a > 0.98) break;
    if (next.x < next.y) { cell.x += sign(d.x); next.x += each.x; } else { cell.y += sign(d.y); next.y += each.y; }
  }
  // space is dark, and only where there was a picture
  float solid = mix(getFromColor(uv).a, getToColor(uv).a, progress);
  return vec4(sum.rgb, max(sum.a, solid));
}
