// Name: Laser show
// Author: Cutup
// Group: Light
// Levels: on
// @color The colour of the sheets
uniform vec3 first; // = vec3(0.05, 1.0, 0.45)
// @color The colour of the beams
uniform vec3 second; // = vec3(0.35, 0.2, 1.0)
// @range(0, 1) How bright the lasers are
uniform float amount; // = 0.6
// @range(0, 1) How much haze there is
uniform float haze; // = 0.6

float chance(ivec3 at) {
  uvec3 v = uvec3(at) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z;
  return float(v.x >> 8u) / 16777216.0;
}
float noise(vec3 p) {
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 c;
  for (int k = 0; k < 4; k++) {
    ivec3 o = i + ivec3(k & 1, k >> 1, 0);
    c[k] = mix(chance(o), chance(o + ivec3(0, 0, 1)), f.z);
  }
  return mix(mix(c.x, c.y, f.x), mix(c.z, c.w, f.x), f.y);
}

vec4 effect(vec2 uv) {
  vec4 c = getColor(uv);
  vec2 p = (uv - 0.5) * vec2(ratio, 1.0);
  float t = seconds, half_ = 0.5 * ratio;
  float high = dot(getSoft(uv, 0.016 * dots.y).rgb, vec3(0.3, 0.6, 0.1));
  // the picture is a wall, and what is light in it stands out, so that a sheet of light bends over it
  vec3 eye = vec3(0, 0, 1.5), wall = vec3(p, 0.0), way = normalize(wall - eye);
  float end = length(wall - eye);
  wall -= way * high * 0.16;
  end -= high * 0.16;
  vec3 air = vec3(0.0), struck = vec3(0.0);

  // sheets, in which the smoke is seen: two over and under whoever looks, and two that are swept over the wall
  for (int i = 0; i < 4; i++) {
    float k = float(i), side = float(i & 1) * 2.0 - 1.0;
    bool out_ = i < 2;
    vec3 from = out_ ? vec3(-side * 0.35 * half_, side * 0.54, 0.0) : vec3(side * half_ * 1.5, 0.5, 1.1);
    vec3 aim = out_ ? vec3(0.5 * sin(t * 0.21 + k), side * (0.15 + 0.07 * sin(t * 0.26 + k * 2.0)), 1.5) : vec3(-side * 0.3 * half_, 0.55 * sin(t * 0.33 + k * 2.6), 0.0);
    float roll = (out_ ? 0.5 : 0.8) * sin(t * (0.19 + 0.04 * k) + k * 2.1);
    vec3 main = normalize(aim - from), n = normalize(cross(main, out_ ? vec3(cos(roll), sin(roll), 0) : vec3(sin(roll), 0.2, 1.0)));
    float down = dot(way, n), s = dot(from - eye, n) / (abs(down) < 1e-3 ? 1e-3 : down);
    vec3 to = eye + way * s - from;
    float far = length(to), fan = smoothstep(0.35, 0.8, dot(to, main) / max(far, 1e-3));
    vec3 at = (eye + way * s) * 3.2 + vec3(t * 0.13, -t * 0.05, t * 0.09);
    float smoke = noise(at) * 0.65 + noise(at * 2.7 + 5.0) * 0.35;
    smoke = mix(0.55, smoothstep(0.25, 0.8, smoke) * 1.5, haze);
    if (s > 0.0) air += first * smoothstep(0.0, 0.01, end - s) * smoke * fan * smoothstep(0.1, 0.5, s) * 0.24 / ((0.12 + abs(down)) * (0.35 + far));
    if (out_) continue;
    float line = dot(wall - from, n);
    struck += first * 1.6 * exp(-line * line * 30000.0) + first * 0.25 * exp(-abs(line) * 22.0);
  }
  // beams, in fans that open and close
  for (int i = 0; i < 20; i++) {
    float lamp = float(i / 5) - 1.5, k = float(i % 5) - 2.0;
    vec3 from = vec3(lamp * half_ * 0.62, 0.56, 0.0);
    float swing = k * (0.2 + 0.13 * sin(t * 0.37 + lamp)) + 0.5 * sin(t * 0.31 + lamp * 1.3);
    float pitch = 0.45 + 0.4 * sin(t * 0.27 + lamp * 0.9);
    vec3 to = normalize(vec3(sin(swing), -cos(swing), pitch)), across = cross(way, to);
    float wide = max(length(across), 1e-3);
    vec3 between = eye - from;
    // where the two lines are nearest to each other
    float b = dot(way, to), s = (b * dot(to, between) - dot(way, between)) / (wide * wide), along = dot(to, between) + s * b;
    if (along < 0.0 || s < 0.05) continue;
    float off = abs(dot(between, across)) / wide / s;
    float fine = 0.0022, glow = fine / (off + fine);
    air += (second * (glow * glow * 1.4 + 0.14 * exp(-off * 24.0)) + glow * glow * glow * 0.6) * exp(-along * 0.9) * smoothstep(0.0, 0.1, along);
  }
  float drift = noise(vec3(p * 3.0 - vec2(t * 0.1, 0), t * 0.12));
  air *= mix(1.0, 0.55 + 0.9 * drift, haze);
  air = 1.0 - exp(-air * amount * 2.2);
  vec3 scene = c.rgb * (1.0 - 0.5 * strength);
  scene += c.rgb * struck * amount * 1.3 * strength;
  scene = min(scene, c.a);
  return vec4(scene + air * strength * (c.a - scene), c.a);
}
