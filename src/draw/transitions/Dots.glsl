// Name: Dots
// Author: Cutup
// Group: Shapes

// @direction(8) Which way the dots spread
uniform vec2 direction; // = vec2(1.0, 0.0)
// @range(0.02, 0.25) How far apart the dots are, as a part of the shorter side
uniform float size; // = 0.07
// @range(0, 1) How long the last dots wait for the first
uniform float spread; // = 0.6

vec4 transition(vec2 uv) {
  float order = dot(uv - 0.5, direction) / (abs(direction.x) + abs(direction.y)) + 0.5;
  float wait = 2.0 * spread;
  float t = clamp(progress * (1.0 + wait) - wait * order, 0.0, 1.0);
  t = t * t * (3.0 - 2.0 * t);
  // On rows that go aslant, as in print.
  vec2 at = (uv - 0.5) * vec2(ratio, 1.0) / (size * min(ratio, 1.0));
  float dot_ = fwidth(at.y);
  at = mat2(0.70710678, 0.70710678, -0.70710678, 0.70710678) * at;
  // How large a dot is goes by the place and not by the dot, so that two that meet are as large where they do.
  float reach = mix(-dot_, 0.70710678 + dot_, t);
  return mix(getFromColor(uv), getToColor(uv), clamp((reach - length(fract(at) - 0.5)) / dot_ + 0.5, 0.0, 1.0));
}
