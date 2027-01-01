// Name: Duotone
// Author: Cutup
// Group: Colour
// Alpha: straight
// @color What is dark
uniform vec3 shadows; // = vec3(0.11, 0.07, 0.36)
// @color What is light
uniform vec3 highlights; // = vec3(1.0, 0.86, 0.56)
// @range(0, 1) How soon the one becomes the other
uniform float contrast; // = 0.3

vec4 effect(vec2 uv) {
  vec4 c = getColor(uv);
  float light = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
  light = clamp((light - 0.5) * (1.0 + 2.0 * contrast) + 0.5, 0.0, 1.0);
  return vec4(mix(c.rgb, mix(shadows, highlights, light), strength), c.a);
}
