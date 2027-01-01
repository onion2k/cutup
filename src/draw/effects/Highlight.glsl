// Name: Highlight
// Author: Cutup
// Group: Show, hide and sharpen
// Alpha: straight
// @spot Where the middle of it is
uniform vec2 spot; // = vec2(0.5, 0.5)
// @range(0.02, 1) How wide it is, as a part of the width
uniform float width; // = 0.45
// @range(0.02, 1) How high it is, as a part of the height
uniform float height; // = 0.4
// @range(0, 1) How round its corners are
uniform float rounding; // = 0.25
// @range(0, 0.3) How soft its edge is, as a part of the height
uniform float softness; // = 0.01
// @range(0, 1) How dark all the rest goes
uniform float dark; // = 0.6

vec4 effect(vec2 uv) {
  vec4 c = getColor(uv);
  vec2 half_ = 0.5 * vec2(width * ratio, height);
  float corner = rounding * min(half_.x, half_.y);
  vec2 q = abs((uv - spot) * vec2(ratio, 1.0)) - half_ + corner;
  float off = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;
  // the edge is never finer than a dot, and spreads outwards, so that nothing inside is dark
  float rest = smoothstep(0.0, max(softness, 1.5 / dots.y), off);
  return vec4(c.rgb * (1.0 - rest * dark * strength), c.a);
}
