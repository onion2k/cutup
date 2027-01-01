// Name: Grain
// Author: Cutup
// Group: Camera and screen
// Alpha: straight
// @range(0, 1) How much of it there is
uniform float amount; // = 0.4
// @range(1, 8) How large each grain is, in thousandths of the height
uniform float size; // = 2.0
// @switch Whether it has colours of its own
uniform bool coloured; // = false
// @switch Whether it is another with each frame
uniform bool moving; // = true

// in whole numbers, so that every graphics card has the same
uvec3 mixed(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 speck(ivec2 at, int frame) {
  uvec3 one = mixed(uvec3(at, frame * 2));
  uvec3 two = mixed(uvec3(at, frame * 2 + 1));
  return (vec3(one >> 8u) + vec3(two >> 8u)) / 16777215.0 - 1.0;
}

vec4 effect(vec2 uv) {
  vec4 c = getColor(uv);
  float grain = size / 1000.0;
  vec3 n = speck(ivec2(uv * vec2(ratio, 1.0) / grain), moving ? int(seconds * 30.0 + 0.5) : 0);
  if (!coloured) n = n.xxx;
  // most in the greys, as in film, and less of it where a grain is smaller than what it is drawn in
  float light = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
  float much = amount * (1.0 - 0.7 * abs(2.0 * light - 1.0)) * min(1.0, grain * dots.y);
  return vec4(clamp(c.rgb + 0.5 * n * much * strength, 0.0, 1.0), c.a);
}
