// Name: Slide over
// Author: Cutup
// Group: Simple

// @direction(4) Which way the new shot slides
uniform vec2 direction; // = vec2(-1.0, 0.0)
// @range(0, 1) How dark the old shot gets, and the shadow on it
uniform float shadow; // = 0.5
// @range(0, 1) How far the old shot moves along
uniform float follow; // = 0.3

// Quick to go, and slow to settle.
float ease(float t) {
  t = 1.0 - pow(1.0 - clamp(t, 0.0, 1.0), 1.3);
  return t * t * (3.0 - 2.0 * t);
}
vec4 transition(vec2 uv) {
  float k = ease(progress);
  float at = dot(uv - 0.5, direction) + 0.5;
  float dot_ = fwidth(at);
  // The edge of the new one is clear of the frame at both ends.
  float edge = mix(-dot_, 1.0 + dot_, k);
  float over = clamp((edge - at) / dot_ + 0.5, 0.0, 1.0);
  // The shadow is as wide in every shape, so it goes by the height.
  float away = max(at - edge, 0.0) * mix(1.0, ratio, abs(direction.x));
  float dark = shadow * (0.5 * k + 0.6 * exp(-away / 0.07) * min(1.0, k * 10.0));
  vec4 old = getFromColor(uv - direction * k * follow);
  old.rgb *= 1.0 - min(dark, 1.0);
  return mix(old, getToColor(uv + direction * (1.0 - k)), over);
}
