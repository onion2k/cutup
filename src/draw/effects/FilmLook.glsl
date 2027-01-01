// Name: Film look
// Author: Cutup
// Group: Colour
// Alpha: straight
// @range(0, 1) How far black is lifted and white held back, as in an old print
uniform float fade; // = 0.35
// @range(0, 1) How much of the two colours there is
uniform float tint; // = 0.6
// @color What the shadows lean towards
uniform vec3 shadows; // = vec3(0.05, 0.42, 0.5)
// @color What the lights lean towards
uniform vec3 highlights; // = vec3(1.0, 0.66, 0.36)
// @range(0, 1) How far light and dark lie apart
uniform float contrast; // = 0.4

const vec3 LIGHT = vec3(0.2126, 0.7152, 0.0722);

vec4 effect(vec2 uv) {
  vec4 c = getColor(uv);
  vec3 to = mix(c.rgb, c.rgb * c.rgb * (3.0 - 2.0 * c.rgb), contrast);
  float light = dot(to, LIGHT);
  // only the colour of each is added, and not how light it is
  vec3 cool = (shadows - dot(shadows, LIGHT)) * (1.0 - light) * (1.0 - light);
  vec3 warm = (highlights - dot(highlights, LIGHT)) * light * (2.0 - light);
  to += 0.6 * tint * (cool + warm);
  to = mix(vec3(0.16, 0.15, 0.17) * fade, vec3(1.0 - 0.1 * fade), clamp(to, 0.0, 1.0));
  return vec4(mix(c.rgb, to, strength), c.a);
}
