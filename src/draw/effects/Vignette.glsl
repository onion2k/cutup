// Name: Vignette
// Author: Cutup
// Group: Colour
// Alpha: straight
// @range(0, 1) How much of the colour there is in the corners
uniform float amount; // = 0.65
// @range(0, 1) How large the middle is that is left as it was
uniform float size; // = 0.35
// @range(0, 1) How slowly it comes on from there
uniform float softness; // = 0.7
// @color What the edges go towards
uniform vec3 color; // = vec3(0.0, 0.0, 0.0)

vec4 effect(vec2 uv) {
  vec4 c = getColor(uv);
  // round in a square picture and an oval in any other, with the corners at 1
  float far = length(uv - 0.5) * 1.41421356;
  float much = smoothstep(size, size + 0.05 + 0.95 * softness * (1.0 - 0.5 * size), far);
  return vec4(mix(c.rgb, color, much * amount * strength), c.a);
}
