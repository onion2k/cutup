// Name: Little planet
// Author: Cutup
// Group: Space and illusions
// The flat shot is a ball so large that it looks flat. It shrinks until it is seen to be round, turns to the side that has the next
// shot, and grows again. All is worked out by how curved it is, and not by its size, which has no end where it is flat.
// @range(0.6, 1.3) How large the planet is
uniform float size; // = 1.0
// @range(0, 1) How many clouds are over it
uniform float clouds; // = 0.55
// @color The air about the planet
uniform vec3 air; // = vec3(0.32, 0.62, 1.0)

const vec3 SUN = vec3(-0.577, 0.462, 0.674);

float chance(vec3 at) {
  uvec3 v = uvec3(ivec3(at) + 4096) * uvec3(1597334677u, 3812015801u, 2798796415u);
  uint n = (v.x ^ v.y ^ v.z) * 1597334677u;
  return float((n ^ (n >> 15u)) >> 8u) / 16777215.0;
}
float noise(vec3 p) {
  vec3 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  vec2 e = vec2(0.0, 1.0);
  vec4 a = vec4(chance(i), chance(i + e.yxx), chance(i + e.xyx), chance(i + e.yyx));
  vec4 b = vec4(chance(i + e.xxy), chance(i + e.yxy), chance(i + e.xyy), chance(i + 1.0));
  a = mix(a, b, f.z);
  return mix(mix(a.x, a.y, f.x), mix(a.z, a.w, f.x), f.y);
}
float rough(vec3 p) { return noise(p) * 0.5 + noise(p * 2.1 + 9.0) * 0.27 + noise(p * 4.3) * 0.15 + noise(p * 8.9) * 0.08; }
vec2 mirror(vec2 v) { return 1.0 - abs(1.0 - mod(v, 2.0)); }
vec4 land(vec2 q, float first) {
  q = mirror(q / vec2(ratio, 1.0) + 0.5);
  return first > 0.5 ? getFromColor(q) : getToColor(q);
}
float light(vec4 c) { return dot(c.rgb, vec3(0.3, 0.59, 0.11)); }

vec3 stars(vec2 p) {
  vec3 sum = vec3(0.012, 0.016, 0.035) + air * 0.10 * pow(rough(vec3(p * 2.2, 3.0)), 3.0);
  for (float i = 0.0; i < 3.0; i++) {
    vec2 q = p * (16.0 + 13.0 * i) + 31.0 * i, at = floor(q);
    float any = chance(vec3(at, i)), big = pow(chance(vec3(at, i + 5.0)), 6.0);
    vec2 off = q - at - 0.25 - 0.5 * vec2(chance(vec3(at, i + 9.0)), chance(vec3(at, i + 13.0)));
    sum += step(0.45, any) * mix(vec3(1.0, 0.8, 0.6), vec3(0.7, 0.85, 1.0), fract(any * 7.0)) * (0.12 + 1.3 * big) * exp(-dot(off, off) * mix(260.0, 70.0, big));
  }
  return sum;
}

vec4 transition(vec2 uv) {
  float t = clamp(progress, 0.0, 1.0), curl = smoothstep(0.0, 0.46, t) * smoothstep(1.0, 0.54, t);
  vec2 frame = vec2(ratio, 1.0), p = (uv - 0.5) * frame;
  float ball = 0.5 * size * min(1.0, 1.25 * ratio), k = curl / ball, far = 2.2;
  float turned = 3.14159265 * smoothstep(0.2, 0.8, t);
  vec3 d = vec3(p, -far), ray = normalize(d);

  // how far outside of the ball the ray goes by, in sizes of it
  float by = (k * far + 1.0) * length(p) / length(d) - 1.0, dot_ = max(fwidth(by), 1e-5);
  float cover = curl > 0.0 ? smoothstep(dot_, -dot_, by) : 1.0;
  float b = (k * far + 1.0) * far, s = far * (k * far + 2.0) / (b + sqrt(max(b * b - k * dot(d, d) * far * (k * far + 2.0), 0.0)));
  vec2 x = p * s;
  vec3 n = normalize(vec3(k * x, 1.0 + k * far * (1.0 - s)));

  // the same ray in the ball's own measure, which is turned about an axis that leans, from the face that is the nearer in time
  float a = t < 0.5 ? turned : turned - 3.14159265, lean = 0.35 * curl;
  vec2 up = vec2(sin(lean), cos(lean));
  vec3 m = vec3(n.x * up.y - n.y * up.x, n.x * up.x + n.y * up.y, n.z);
  m.xz = vec2(m.x * cos(a) - m.z * sin(a), m.z * cos(a) + m.x * sin(a));
  if (t >= 0.5) m.xz = -m.xz;
  vec3 own = m;
  float coast = m.z + (rough(m * 3.5 + 20.0) - 0.5) * 0.9 * curl, first = float(coast > 0.0);
  if (first < 0.5) m.xz = -m.xz;
  m.xy = vec2(m.x * up.y + m.y * up.x, m.y * up.y - m.x * up.x);
  float flat_ = length(m.xy), bent = flat_ > 1e-3 ? atan(flat_, m.z) / flat_ : 1.0;
  float whole = mix(1.0, 0.33 * length(frame) / ball, curl);
  vec2 q = (a == 0.0 ? x : m.xy / max(k, 1e-4)) * bent * whole;

  vec4 c = land(q, first);
  float lit = smoothstep(0.0, 0.7, curl), sun = dot(n, SUN);
  // what is light in the picture stands up, and throws a shade
  vec2 to = vec2(SUN.x * cos(a) - SUN.z * sin(a), SUN.y) * 0.012;
  float relief = clamp((light(c) - light(land(q + to, first))) * 3.0, -0.45, 0.6);
  float day = smoothstep(-0.25, 0.75, sun);
  vec3 look = c.rgb * mix(1.0, (0.04 + 1.2 * day) * (1.0 + relief), lit);
  // a shore of light where the one shot meets the other
  look += c.a * air * lit * (0.35 * day + 0.5) * exp(-abs(coast) * 45.0);
  float wet = pow(max(dot(reflect(ray, n), SUN), 0.0), 24.0);
  look += c.a * lit * wet * 0.4 * (1.0 - light(c));
  if (clouds * lit > 0.0) {
    vec3 w = own * vec3(4.2, 6.5, 4.2) + vec3(t * 1.2, 0.0, 5.0);
    w += 1.3 * rough(w * 0.7) + 0.35 * noise(w * 3.0);
    float sky = 0.66 - 0.36 * clouds, over = smoothstep(sky, sky + 0.3, rough(w)) * lit;
    float shade = smoothstep(sky, sky + 0.3, rough(w + vec3(-0.18, 0.16, 0.0)));
    look *= 1.0 - 0.45 * shade * lit;
    look = mix(look, c.a * (0.03 + 1.08 * day) * mix(vec3(1.0), vec3(0.6, 0.7, 0.86), shade * 0.9), over * 0.9);
  }
  float rim = pow(1.0 - clamp(dot(n, -ray), 0.0, 1.0), 2.6);
  look = mix(look, c.a * air * (0.05 + 1.5 * day), clamp(rim * lit * 1.1, 0.0, 1.0));
  if (cover >= 1.0) return vec4(min(look, c.a), c.a);

  // space is as solid as the shot is there
  float solid = mix(getFromColor(uv).a, getToColor(uv).a, smoothstep(0.4, 0.6, t));
  float side = smoothstep(-1.0, 0.8, dot(p, SUN.xy) / max(length(p), 1e-4));
  vec3 space = stars(p + vec2(0.16 * t, 0.0)) + air * (0.9 * exp(-by * 16.0) + 0.28 * exp(-by * 3.5)) * (0.06 + side);
  return mix(vec4(min(space, 1.0) * solid, solid), vec4(min(look, c.a), c.a), cover);
}
