// Name: Snow
// Author: Cutup
// Group: Glass and water
// Passes: 2
// Levels: on
// @range(0, 1) How much it snows
uniform float amount; // = 0.6
// @range(-1, 1) How hard it blows, and which way
uniform float wind; // = 0.3
// @range(0.5, 2) How large the flakes are
uniform float flakeSize; // = 1.0
// @range(0, 1) How much has come to lie
uniform float lying; // = 0.6

vec3 chance(vec2 at, float more) {
  uvec3 v = uvec3(ivec3(vec3(at, more))) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) / 16777216.0;
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(chance(i, 0.0).x, chance(i + vec2(1, 0), 0.0).x, f.x), mix(chance(i + vec2(0, 1), 0.0).x, chance(i + 1.0, 0.0).x, f.x), f.y);
}
float light(vec4 c) { return dot(c.rgb, vec3(0.3, 0.6, 0.1)); }

// where something light has dark above it for long enough, there is a top for snow to lie on; the colours go along
vec4 tops(vec2 uv) {
  float sum = 0.0, least = 1.0;
  for (int i = -3; i <= 3; i++) {
    vec2 at = uv + vec2(float(i) * 0.014 / ratio, 0.0), e = vec2(0.0, 0.013);
    float step_ = light(getSoft(at - e, 0.014 * dots.y)) - light(getSoft(at + e, 0.014 * dots.y));
    sum += step_ / 7.0;
    least = min(least, step_);
  }
  return vec4(getColor(uv).rgb, smoothstep(0.08, 0.28, sum * 0.6 + least * 0.5));
}
// snow is the colour of what shines on it, and blue in its own shade
vec3 snow(float lit, vec3 room) {
  float much = light(vec4(room, 1.0));
  vec3 by = mix(vec3(much), room, 0.35);
  return min(mix(vec3(0.42, 0.55, 0.8), vec3(1.0), clamp(lit, 0.0, 1.0)) * (0.42 + 1.1 * by), 1.0);
}

vec4 effect(vec2 uv) {
  if (pass == 0) return tops(uv);
  vec4 c = getFirst(uv);
  if (c.a <= 0.0) return c;
  vec2 p = uv * vec2(ratio, 1.0);
  float on = strength, t = seconds, edge = 1.5 / dots.y;
  // the cold takes some of the colours
  c.rgb = mix(c.rgb, light(c) * vec3(0.86, 1.0, 1.2), 0.3 * on);

  // how deep this lies under the snow on the next top below it
  float thick = 0.055 * lying * on * (0.5 + noise(p * vec2(22.0, 5.0))), deep = -1.0;
  for (int i = 0; i < 9; i++) {
    float d = float(i) / 8.0;
    deep = max(deep, getSoft(uv - vec2(0.0, d * thick), 0.006 * dots.y).a * 1.2 - 0.15 - d);
  }
  vec3 room = getSoft(uv, 0.25 * dots.y).rgb;
  float grain = noise(p * 190.0) - 0.5;
  if (thick > 1e-4) c.rgb = mix(c.rgb, snow(1.2 - 0.6 * clamp(deep, 0.0, 1.0) + 0.16 * grain, room) * c.a, smoothstep(0.0, 0.3, deep) * min(1.0, on * 3.0));
  // and what has drifted together at the bottom, one drift before another
  for (int i = 0; i < 3; i++) {
    float z = float(i), x = p.x * (1.3 + 0.5 * z) + z * 7.3, high = (0.17 - 0.05 * z) * lying * on;
    float top = high * (0.35 + 0.9 * noise(vec2(x, z)) + 0.13 * noise(vec2(x * 5.0, z))), under = top - p.y;
    if (under < -edge) continue;
    float slope = noise(vec2(x + 0.1, z)) - noise(vec2(x - 0.1, z));
    float lit = 0.3 + 0.75 * exp(-under * 26.0) - slope * 1.2 + 0.25 * (noise(p * vec2(9.0, 40.0) + z * 9.0) - 0.5) + 0.16 * grain;
    c.rgb = mix(c.rgb, snow(lit, room) * c.a, smoothstep(-edge, edge, under));
  }

  // from far off to right before the lens, where each is a large soft disc
  float blow = wind * 0.55;
  for (int i = 0; i < 9; i++) {
    float z = float(i) / 8.0, near = z * z;
    float cell = mix(0.035, 0.5, near) * (0.6 + 0.4 * flakeSize), fall = mix(0.06, 0.55, near);
    vec2 at = p + vec2(-blow * t, t) * fall + 0.03 * (0.4 + z) * sin(p.yx * 3.0 + vec2(0.7, 0.3) * t + z * 20.0);
    at = at / cell + z * vec2(37.3, 51.7);
    vec2 id = floor(at);
    vec3 own = chance(id, float(i) + 1.0), two = chance(id, float(i) + 30.0);
    // it comes in flurries
    if (own.z > amount * mix(1.1, 0.6, z) * (0.35 + 1.1 * noise(id * cell * 2.2 / (0.3 + z) + z * 30.0))) continue;
    float away = abs(z - 0.5) * 2.0, blur = 0.0015 + 0.03 * away * away * away * z;
    float r = mix(0.0016, 0.021, near) * (0.6 + 0.8 * two.x) * flakeSize;
    float whole = min(r + blur, cell * 0.4);
    vec2 d = (fract(at) - 0.5 - (own.xy - 0.5) * (1.0 - 2.0 * whole / cell)) * cell;
    float far = length(d);
    if (far > whole) continue;
    // one that is sharp has six arms, and turns as it falls
    float turn = atan(d.y, d.x + 1e-6) + two.y * 6.0 + t * (two.z - 0.5) * 1.5;
    float arm = abs(mod(turn, 1.0471976) - 0.5235988), side = far * sin(arm), on_ = far * cos(arm) / r;
    float star = min(side, abs(side - 0.5 * r * abs(fract(on_ * 2.6) - 0.5)) + 0.02 * r) / r;
    float shape = mix(smoothstep(whole, whole * 0.35, far), smoothstep(0.16, 0.05, star) + 0.35 * smoothstep(1.0, 0.2, far / r), smoothstep(0.35, 0.0, away) * smoothstep(6.0, 12.0, r * dots.y));
    float solid = shape * min(1.0, 1.3 * r * r / (whole * whole) + 0.12) * 0.95;
    vec3 by = getSoft(uv, 0.06 * dots.y).rgb;
    c.rgb = mix(c.rgb, min(vec3(0.55, 0.62, 0.72) + by * 0.9, 1.0) * c.a, min(solid, 1.0) * on);
  }
  return c;
}
