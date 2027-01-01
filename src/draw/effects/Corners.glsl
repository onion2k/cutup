// Name: Rounded corners
// Author: Cutup
// Group: Show, hide and sharpen
// @range(0, 1) How round they are: with a square, a circle at the most
uniform float rounding; // = 0.35
// @switch Whether it is cut to a square, as for a face in a circle
uniform bool square; // = false
// @spot Where the middle of the square is
uniform vec2 center; // = vec2(0.5, 0.5)
// @range(0, 0.05) How wide the line round it is, as a part of the height
uniform float line; // = 0.008
// @color What colour the line is
uniform vec3 color; // = vec3(1.0, 1.0, 1.0)

vec4 effect(vec2 uv) {
  vec4 c = getColor(uv);
  vec2 whole = 0.5 * vec2(ratio, 1.0);
  float least = min(whole.x, whole.y);
  vec2 half_ = square ? mix(whole, vec2(least), strength) : whole;
  // it stays within the picture, wherever it is put
  vec2 middle = clamp((center - 0.5) * vec2(ratio, 1.0), half_ - whole, whole - half_);
  float corner = rounding * strength * least;
  vec2 q = abs((uv - 0.5) * vec2(ratio, 1.0) - middle) - half_ + corner;
  float off = (length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner) * dots.y;
  // a side that is not cut has its last dot whole, or a thin dark line would be seen along it
  float inside = clamp(0.5 - off, 0.0, 1.0);
  float wide = line * strength * dots.y;
  float ring = min(wide, 1.0) * clamp(off + wide + 0.5, 0.0, 1.0);
  return vec4(mix(c.rgb, color * c.a, ring), c.a) * inside;
}
