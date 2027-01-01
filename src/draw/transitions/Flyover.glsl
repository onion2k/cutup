// Name: Flyover
// Author: Cutup
// Group: In 3D
// The shot is a map, seen from straight above. It rises to hills as high as it is light, the camera sinks until it flies low over them,
// towards the sun, and climbs again over the next shot, which lies farther on. Where the one meets the other is a matter of place alone.
// @range(0.2, 1) How high the hills are
uniform float height; // = 0.6
// @range(0, 1) How low the camera flies
uniform float low; // = 0.6
// @range(0, 1) How thick the mist is
uniform float mist; // = 0.5
// @color The light of the sun
uniform vec3 sun; // = vec3(1.0, 0.68, 0.38)

const vec3 SUN = vec3(0.413, 0.826, 0.383);
const float NET = 0.1;
float top;

vec2 mirror(vec2 v) { return 1.0 - abs(1.0 - mod(v, 2.0)); }
vec4 land(vec2 p) {
  vec2 q = mirror(p / vec2(ratio, 1.0) + 0.5);
  float k = smoothstep(0.7, 1.3, p.y);
  return k <= 0.0 ? getFromColor(q) : k >= 1.0 ? getToColor(q) : mix(getFromColor(q), getToColor(q), k);
}
// how light the land is at the corners of a wide net, and smoothly between them, so that what is fine in it makes no spikes
vec2 held = vec2(1e5);
vec4 corner;
vec2 slope;
float at(vec2 i) { float l = dot(land(i * NET).rgb, vec3(0.3, 0.57, 0.13)); return l * l * (3.0 - 2.0 * l); }
float high(vec2 p) {
  vec2 i = floor(p / NET), f = p / NET - i;
  if (i != held) { held = i; corner = vec4(at(i), at(i + vec2(1.0, 0.0)), at(i + vec2(0.0, 1.0)), at(i + 1.0)); }
  slope = 6.0 * f * (1.0 - f) * top / NET;
  f = f * f * (3.0 - 2.0 * f);
  slope *= vec2(mix(corner.y - corner.x, corner.w - corner.z, f.y), mix(corner.z - corner.x, corner.w - corner.y, f.x));
  return top * mix(mix(corner.x, corner.y, f.x), mix(corner.z, corner.w, f.x), f.y);
}

vec4 transition(vec2 uv) {
  float t = clamp(progress, 0.0, 1.0);
  if (t <= 0.0) return getFromColor(uv);
  if (t >= 1.0) return getToColor(uv);
  float on = smoothstep(0.0, 0.3, t) * smoothstep(1.0, 0.7, t), solid = mix(getFromColor(uv).a, getToColor(uv).a, smoothstep(0.4, 0.6, t));
  top = 0.34 * height * on;
  vec2 p = (uv - 0.5) * vec2(ratio, 1.0);
  float lean = (1.0 + 0.32 * low) * on, far = mix(1.3, 1.0, on), bank = 0.12 * on * sin(6.2831853 * t);
  vec2 a = vec2(cos(lean), sin(lean));
  p = mat2(cos(bank), sin(bank), -sin(bank), cos(bank)) * p;
  vec3 d = normalize(vec3(p.x, p.y * a.x + 1.3 * a.y, p.y * a.y - 1.3 * a.x));
  vec3 o = vec3(0.0, 2.0 * smoothstep(0.02, 0.98, t) - far * a.y, far * a.x + 0.12 * on);

  // the sky, and the glow about the sun in it
  float near = max(dot(d, SUN), 0.0);
  vec3 haze = mix(vec3(0.50, 0.55, 0.68), sun, 0.35 + 0.6 * near * near);
  vec3 sky = mix(haze, vec3(0.20, 0.32, 0.55), smoothstep(0.0, 0.7, d.z)) + sun * (0.5 * pow(near, 30.0) + 2.0 * pow(near, 900.0));
  vec3 look = sky;
  float z = max((o.z - top) / max(-d.z, 1e-4), 0.0), end = min(o.z / max(-d.z, 1e-4), 5.5);
  if (z < end) {
    float before = z, over = 0.0, last = 1.0;
    for (int i = 0; i < 24; i++) {
      vec3 q = o + d * z;
      over = q.z - high(q.xy);
      if (over < 0.0 || z >= end) break;
      last = over;
      before = z;
      z = min(z + max(0.55 * over, 0.012 + 0.02 * z), end);
    }
    // between the last step and this, the place where the ray goes in
    if (over < 0.0) for (int i = 0; i < 3; i++) {
      float mid = mix(before, z, clamp(last / (last - over), 0.15, 0.85)), by = (o + d * mid).z - high((o + d * mid).xy);
      if (by < 0.0) { z = mid; over = by; } else { before = mid; last = by; }
    }
    vec3 q = o + d * z;
    float h = high(q.xy);
    vec3 n = normalize(vec3(-slope, 1.0));
    // low light throws long shades
    float lit = 1.0;
    for (float i = 1.0; i < 5.0; i++) {
      float s = 0.028 * i * i;
      lit = min(lit, 1.0 - smoothstep(0.0, 0.035 + 0.1 * s, high(q.xy + SUN.xy * s) - h - SUN.z * s * 0.8 - 0.004));
    }
    vec4 c = land(q.xy);
    float day = max(dot(n, SUN), 0.0) * lit;
    vec3 light = vec3(0.34, 0.40, 0.54) * (0.6 + 0.4 * n.z) + sun * 2.3 * day;
    look = mix(c.rgb, c.rgb * light + sun * c.a * 0.25 * pow(max(dot(reflect(d, n), SUN), 0.0), 12.0) * lit, on);
    float fog = 1.0 - exp(-mist * (0.55 * max(z - 0.6, 0.0) + 0.25 * z * z * exp(-q.z * 14.0)));
    look = mix(look, haze * solid, max(fog, smoothstep(3.0, 5.5, z)) * on);
  } else look *= solid;
  return vec4(clamp(look, 0.0, solid), solid);
}
