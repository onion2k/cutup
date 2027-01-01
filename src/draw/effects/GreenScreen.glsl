// Name: Green screen
// Author: Cutup
// Group: Show, hide and sharpen
// Alpha: straight
// @color The colour that is taken away
uniform vec3 color; // = vec3(0.0, 0.7, 0.25)
// @range(0, 1) How far from it a colour can be and still go
uniform float tolerance; // = 0.72
// @range(0, 1) How soft the edge is
uniform float softness; // = 0.25
// @range(0, 1) How much of its light is taken off what stays
uniform float spill; // = 0.7

const vec3 LIGHT = vec3(0.2126, 0.7152, 0.0722);

// blue and red apart from how light it is
vec2 tintOf(vec3 c) { return (c.br - dot(c, LIGHT)) * vec2(0.5389, 0.635); }

// as if it were as light as it can be, so that a shadow on the screen goes as the rest does, but for what is all but black
vec2 fullTint(vec3 c) { return tintOf(c) / max(max(c.r, max(c.g, c.b)), 0.12); }

vec4 effect(vec2 uv) {
  vec4 c = getColor(uv);
  vec2 key = fullTint(color);
  float full = length(key);
  // a grey is no colour to go by
  if (full < 0.02) return c;
  key /= full;
  vec2 its = fullTint(c.rgb);
  float like = dot(its, key) - 1.5 * abs(its.x * key.y - its.y * key.x);
  // never as low as a grey is, which every picture has
  float from = full * (1.0 - 0.95 * tolerance);
  float gone = smoothstep(from, from + (0.02 + 0.6 * softness) * full, like);
  vec2 tint = tintOf(c.rgb);
  tint -= key * max(dot(tint, key), 0.0) * spill;
  float light = dot(c.rgb, LIGHT);
  vec3 to = vec3(tint.y / 0.635, 0.0, tint.x / 0.5389);
  to.g = -(LIGHT.r * to.r + LIGHT.b * to.b) / LIGHT.g;
  return vec4(mix(c.rgb, clamp(light + to, 0.0, 1.0), strength), c.a * (1.0 - gone * strength));
}
