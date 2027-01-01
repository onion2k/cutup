// Name: Colour
// Author: Cutup
// Group: Colour
// Alpha: straight
// @range(-1, 1) Lighter or darker, with black and white left as they are
uniform float brightness; // = 0.0
// @range(-1, 1) How far light and dark lie apart
uniform float contrast; // = 0.15
// @range(-1, 1) How strong the colours are: none are left at the least
uniform float saturation; // = 0.2
// @range(-1, 1) Towards orange, or towards blue
uniform float warmth; // = 0.2

vec4 effect(vec2 uv) {
  vec4 c = getColor(uv);
  vec3 to = pow(c.rgb, vec3(exp2(-1.5 * brightness)));
  to *= vec3(1.0 + 0.25 * warmth, 1.0 + 0.03 * warmth, 1.0 - 0.25 * warmth);
  to = mix(vec3(dot(to, vec3(0.2126, 0.7152, 0.0722))), to, 1.0 + saturation);
  to = mix(vec3(0.5), to, contrast > 0.0 ? 1.0 + 1.5 * contrast : 1.0 + contrast);
  return vec4(mix(c.rgb, clamp(to, 0.0, 1.0), strength), c.a);
}
