// Name: Before and after
// Author: Cutup
// Group: Show, hide and sharpen
// @range(0, 1) How much of it is shown, and the rest is clear for what is behind it
uniform float edge; // = 0.5
// @direction Which way the edge goes as more of it is shown
uniform vec2 direction; // = vec2(-1.0, 0.0)
// @range(0, 0.05) How wide the line along the edge is, as a part of the height
uniform float line; // = 0.008
// @color What colour the line is
uniform vec3 color; // = vec3(1.0, 1.0, 1.0)

vec4 effect(vec2 uv) {
  vec4 c = getColor(uv);
  vec2 whole = 0.5 * vec2(ratio, 1.0);
  float far = length(direction);
  vec2 way = far > 0.001 ? direction / far : vec2(-1.0, 0.0);
  // as far as the corner that is farthest that way, and then by the line too, so that none of it is left at either end
  float most = dot(abs(way), whole) + 0.5 * line;
  float off = (mix(-most, most, edge) - dot((uv - 0.5) * vec2(ratio, 1.0), way)) * dots.y;
  float wide = line * dots.y;
  float shown = clamp(off + 0.5 * wide + 0.5, 0.0, 1.0);
  float ring = min(wide, 1.0) * (1.0 - clamp(off - 0.5 * wide + 0.5, 0.0, 1.0));
  return vec4(mix(c.rgb, color * c.a, ring * strength), c.a) * mix(1.0, shown, strength);
}
