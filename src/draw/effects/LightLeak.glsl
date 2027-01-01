// Name: Light leak
// Author: Cutup
// Group: Light
// Alpha: straight
// @range(0, 1) How bright it is
uniform float amount; // = 0.7
// @color The light nearest to the edge
uniform vec3 inner; // = vec3(1.0, 0.72, 0.3)
// @color The light farther in
uniform vec3 outer; // = vec3(1.0, 0.25, 0.12)
// @range(0, 1) How far in it reaches
uniform float reach; // = 0.5
// @range(0, 3) How fast it drifts
uniform float speed; // = 1.0

// a soft light with its middle on or past the edge
float glow(vec2 p, vec2 middle, vec2 size) {
  vec2 q = (p - middle) / size;
  return exp(-dot(q, q));
}

vec4 effect(vec2 uv) {
  vec4 c = getColor(uv);
  float t = seconds * speed;
  float far = 0.25 + 0.6 * reach;
  // each goes by sums of slow waves, which come round so seldom that nobody sees it
  float right = 0.5 + 0.35 * sin(0.53 * t + 1.0) + 0.1 * sin(1.31 * t);
  float left = 0.5 + 0.4 * sin(0.37 * t + 3.6);
  float beat = 0.8 + 0.2 * sin(0.9 * t + 0.5 * sin(1.7 * t));
  vec2 p = vec2((uv.x - 0.5) * 2.0, uv.y);
  float near = glow(p, vec2(1.15, right), vec2(far * 0.8, 0.45)) * beat + 0.6 * glow(p, vec2(-1.2, left), vec2(far * 0.6, 0.35));
  float wide = glow(p, vec2(1.2, right - 0.1), vec2(far * 1.7, 0.75)) * beat + 0.7 * glow(p, vec2(-1.2, left + 0.1), vec2(far * 1.2, 0.6));
  vec3 light = clamp(inner * near + 0.7 * outer * wide, 0.0, 1.0) * amount * strength;
  // laid on as light is, which nothing gets darker by
  return vec4(1.0 - (1.0 - c.rgb) * (1.0 - light), c.a);
}
