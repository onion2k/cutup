// Name: Fireflies
// Author: Cutup
// Group: Light
// Levels: on
// @range(5, 60, 1) How many there are
uniform int many; // = 32
// @color The colour of their light
uniform vec3 glow; // = vec3(1.0, 0.72, 0.2)
// @range(0, 1) How dark the evening is
uniform float dusk; // = 0.75
// @range(0, 2) How fast they wander
uniform float speed; // = 1.0

vec3 chance(int at, int more) {
  uvec3 v = uvec3(at, more, 7) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) / 16777216.0;
}
float light(vec2 at) { return dot(getSoft(at, 0.008 * dots.y).rgb, vec3(0.3, 0.6, 0.1)); }

vec4 effect(vec2 uv) {
  vec4 c = getColor(uv);
  vec2 wide = vec2(ratio, 1.0), p = (uv - 0.5) * wide, e = vec2(0.006, 0.0);
  // what is light in the picture stands out of it, and so has a lit side
  vec2 slope = vec2(light(uv + e / wide) - light(uv - e / wide), light(uv + e.yx) - light(uv - e.yx));
  vec3 up = normalize(vec3(-slope * 5.0, 1.0)), thrown = vec3(0.0), air = vec3(0.0);
  for (int i = 0; i < many; i++) {
    vec3 a = chance(i, 1), b = chance(i, 2);
    float t = seconds * speed * (0.6 + 0.6 * b.x) + a.z * 90.0;
    // loops in loops, no two at one pace
    vec2 at = (a.xy - 0.5) * wide * 1.05;
    at += 0.13 * vec2(sin(t * 0.31 + b.y * 6.3), cos(t * 0.27 + b.z * 6.3)) + 0.05 * vec2(cos(t * 0.83 + a.x * 9.0), sin(t * 0.71 + a.y * 9.0)) + 0.012 * vec2(sin(t * 2.3), cos(t * 1.9 + 1.0));
    float deep = a.z * a.z * 0.8 + 0.06 * sin(t * 0.4);
    float pulse = 0.12 + 0.88 * smoothstep(-0.35, 1.0, sin(t * (0.9 + 0.5 * b.y) + b.z * 6.3));
    vec2 off = p - at;
    float far = length(off);
    // those near the picture light it
    vec3 to = vec3(-off, 0.05 + 0.22 * deep);
    float there = dot(to, to);
    thrown += pulse * max(dot(up, to) / sqrt(there), 0.0) * mix(0.0025, 0.006, dusk) / (there + 0.002);
    // and those nearer the eye are out of focus: a disc, brighter at its rim
    float blur = abs(deep - 0.16), disc = 0.0028 + 0.075 * blur * blur * 1.6 + 0.012 * blur, edge = 0.0012 + disc * 0.12;
    float body = smoothstep(disc + edge, disc - edge, far) * (0.7 + 0.5 * smoothstep(0.5, 1.0, far / disc));
    float much = pulse * min(1.0, 0.018 / disc);
    air += much * (body * mix(glow, vec3(1.0), 0.55 * smoothstep(0.02, 0.004, disc)) + glow * (0.0009 / (far * far + 0.0016)) * smoothstep(0.35, 0.0, far));
  }
  // in the dusk the colours go, all but the blues
  float grey = dot(c.rgb, vec3(0.3, 0.6, 0.1));
  vec3 night = mix(c.rgb, mix(vec3(grey), c.rgb, 0.45) * mix(vec3(1.0), vec3(0.2, 0.3, 0.52), dusk), min(1.0, dusk * 1.6));
  vec3 lit = min(night + (c.rgb * 1.5 + 0.02 * c.a) * thrown * glow, c.a);
  lit += (1.0 - exp(-air * 1.5)) * (c.a - lit);
  return vec4(mix(c.rgb, lit, strength), c.a);
}
