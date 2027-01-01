// Name: Light rays
// Author: Cutup
// Group: Light
// Passes: 4
// Levels: on
// @spot Where the light comes from
uniform vec2 spot; // = vec2(0.68, 0.86)
// @color The colour of the light
uniform vec3 light; // = vec3(1.0, 0.76, 0.42)
// @range(0, 1) How bright the rays are
uniform float amount; // = 0.65
// @range(0.1, 1) How far they reach
uniform float reach; // = 0.7
// @range(0, 2) How fast the dust in them drifts
uniform float shimmer; // = 1.0

float mixed(uvec2 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u;
  return float(v.x >> 8u) / 16777216.0;
}
float at_(ivec3 v) { return mixed(uvec2(v.x + v.z * 7919, v.y - v.z * 104729)); }
float noise(vec3 p) {
  vec3 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  ivec3 v = ivec3(i);
  vec4 a = vec4(at_(v), at_(v + ivec3(1, 0, 0)), at_(v + ivec3(0, 1, 0)), at_(v + ivec3(1, 1, 0)));
  vec4 b = vec4(at_(v + ivec3(0, 0, 1)), at_(v + ivec3(1, 0, 1)), at_(v + ivec3(0, 1, 1)), at_(v + ivec3(1, 1, 1)));
  vec4 c = mix(a, b, f.z);
  return mix(mix(c.x, c.y, f.x), mix(c.z, c.w, f.x), f.y);
}

const float TAPS = 18.0;
// what is bright, drawn out from the light in short steps, then in long ones over those, so that no step shows
vec4 effect(vec2 uv) {
  vec2 wide = vec2(ratio, 1.0), from = (uv - spot) * wide;
  float far = length(from);
  if (pass == 0) {
    vec4 c = getSoft(uv, 0.006 * dots.y);
    float a = max(c.a, 0.001), bright = max(c.r, max(c.g, c.b)) / a * 0.5 + dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)) / a * 0.5;
    float hot = smoothstep(0.35, 0.95, bright);
    // and the light itself, which what is dark stands in the way of
    float sun = exp(-far * far * 30.0) * (0.25 + 0.75 * smoothstep(0.02, 0.35, bright));
    return vec4(mix(c.rgb, light * bright * a, 0.5) * hot + light * sun * a, c.a);
  }
  if (pass < 3) {
    float whole = pass == 1 ? reach * 0.95 / TAPS : reach * 0.95;
    vec4 sum = vec4(0.0);
    float weights = 0.0;
    for (float i = 0.0; i < TAPS; i++) {
      float k = i / TAPS, w = exp(-1.6 * k * (pass == 1 ? 1.0 / TAPS : 1.0));
      sum += w * getColor(spot + (uv - spot) * exp(-1.9 * whole * k));
      weights += w;
    }
    return sum / weights;
  }
  vec4 c = getFirst(uv);
  // dust, in long threads that lead away from the light, and drifts out along them
  float t = seconds * shimmer;
  vec2 way = from / max(far, 1e-4);
  float threads = noise(vec3(way * 7.0, t * 0.22)) * 0.6 + noise(vec3(way * 19.0 + 9.0, t * 0.35)) * 0.4;
  float dust = noise(vec3(from * 5.0 - way * t * 0.12, t * 0.15 + 5.0));
  float beam = mix(1.0, 0.45 + 1.1 * smoothstep(0.2, 0.8, threads), smoothstep(0.02, 0.4, far)) * (0.65 + 0.7 * dust);
  vec3 rays = getColor(uv).rgb;
  // the middle of it is the source itself, too bright for any colour
  rays += light * exp(-far * 9.0) * 0.25 + exp(-far * far * 220.0) * 0.8;
  rays = 1.0 - exp(-3.0 * amount * beam * rays);
  rays += (mixed(uvec2(uv * dots)) - 0.5) / 255.0 * min(vec3(1.0), 40.0 * rays);
  // laid on as light is, over a scene that is a little darker for it
  vec3 scene = c.rgb * (1.0 - 0.18 * amount * strength) * (1.0 - (1.0 - light) * clamp(rays, 0.0, 1.0) * strength);
  return vec4(scene + max(rays, 0.0) * strength * max(c.a - scene, 0.0), c.a);
}
