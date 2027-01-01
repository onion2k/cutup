// Name: Flames
// Author: Cutup
// Group: Light
// Passes: 3
// Levels: on
// @range(0, 1) How high the fire burns
uniform float height; // = 0.42
// @range(0, 1) How much of it runs along the edges in the picture
uniform float edges; // = 0.6
// @range(0, 1) How dark the picture is beside it
uniform float dark; // = 0.45
// @color The colour of the fire
uniform vec3 fire; // = vec3(1.0, 0.36, 0.06)

float chance(ivec2 at) {
  uvec3 v = uvec3(at, 7) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return float(v.z >> 8u) / 16777215.0;
}
float noise(vec2 p) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(chance(i), chance(i + ivec2(1, 0)), f.x), mix(chance(i + ivec2(0, 1)), chance(i + 1), f.x), f.y);
}

// what can burn: wherever the picture changes much
vec4 fuel(vec2 uv) {
  float e = 0.008, gap = 0.01 * dots.y;
  vec4 x = getSoft(uv + vec2(e / ratio, 0.0), gap) - getSoft(uv - vec2(e / ratio, 0.0), gap);
  vec4 y = getSoft(uv + vec2(0.0, e), gap) - getSoft(uv - vec2(0.0, e), gap);
  return vec4(smoothstep(0.12, 0.5, sqrt(dot(x, x) + dot(y, y))), 0.0, 0.0, 1.0);
}

vec4 burn(vec2 uv) {
  vec2 p = uv * vec2(ratio, 1.0);
  float t = seconds, tall = 0.08 + 0.2 * height, near = 0.0;
  // hot air goes up in curls, and what burns below is carried along in them
  vec2 curl = vec2(noise(p * 7.0 - vec2(0.0, 2.6 * t)), noise(p * 15.0 - vec2(5.0, 4.5 * t))) - 0.5;
  for (int i = 0; i < 16; i++) {
    float k = (float(i) + 0.5) / 16.0;
    float r = getSoft(uv - vec2((curl.x * 0.07 + curl.y * 0.04) * k / ratio, k * tall), (0.03 + 0.03 * k) * dots.y).r * (1.0 - k);
    near += r * r;
  }
  near = sqrt(near * 0.34) * edges * 1.5;
  // sheets of fire, one behind another, each of bright threads in a fainter body
  float heat = 0.0;
  for (int i = 0; i < 5; i++) {
    float z = float(i), size = 3.0 + 1.1 * z, rise = t * (1.3 + 0.3 * z);
    float tip = height * (0.3 + 1.2 * noise(vec2(p.x * 2.1 + z * 5.3, t * 0.7 + z))) + 0.01;
    float much = max(0.95 * exp(-pow(uv.y / tip, 2.0) * 1.3), near * 0.85);
    if (much < 0.15) continue;
    vec2 q = vec2(p.x * size, p.y * size * 0.42 - rise) + z * 13.7;
    q += (vec2(noise(q * 1.4 + 9.0), noise(q * 1.4 - vec2(0.0, 0.6 * t))) - 0.5) * vec2(1.5, 0.9);
    float n = noise(q) * 0.55 + noise(q * 2.2 + 3.0) * 0.3 + noise(q * 4.7 - vec2(0.0, t)) * 0.15;
    float body = clamp(much - smoothstep(0.22, 0.72, n), 0.0, 1.0), thread = max(1.0 - abs(n - 0.37) * 9.0, 0.0);
    heat += body * smoothstep(0.15, 0.4, much) * (0.28 + 1.1 * thread * thread) * (1.0 - 0.1 * z);
  }
  return vec4(vec3(1.0 - exp(-heat)), 1.0);
}

vec4 effect(vec2 uv) {
  if (pass == 0) return fuel(uv);
  if (pass == 1) return burn(uv);
  vec2 p = uv * vec2(ratio, 1.0);
  // the air shakes above what burns
  float below = getSoft(uv - vec2(0.0, 0.09), 0.12 * dots.y).r, t = seconds;
  vec2 shake = vec2(noise(p * vec2(18.0, 9.0) - vec2(0.0, 3.0 * t)), noise(p * vec2(18.0, 9.0) - vec2(7.0, 3.4 * t))) - 0.5;
  vec4 c = getFirst(uv + shake * 0.022 * min(below * 3.0, 1.0) * strength / vec2(ratio, 1.0));
  float glow = 0.0;
  for (int i = 0; i < 10; i++) {
    float k = (float(i) + 0.5) / 10.0, turn = float(i) * 2.399963;
    glow += getSoft(uv + vec2(cos(turn) / ratio, sin(turn) - 0.35) * k * 0.3, (0.03 + 0.1 * k) * dots.y).r * (1.3 - k) / 6.0;
  }
  float x = getColor(uv).r;
  x = x / (1.02 - x);
  vec3 light = 1.0 - exp(-(fire + 0.012) * x * (1.4 + 1.8 * x));
  vec3 lit = c.rgb * (1.0 - dark * 0.85) + (c.rgb * 3.0 + 0.08 * c.a) * fire * glow;
  lit *= 1.0 - 0.5 * min(x, 1.0);
  lit += light * (c.a - min(lit, c.a) * 0.6);
  return vec4(mix(c.rgb, clamp(lit, 0.0, c.a), strength), c.a);
}
