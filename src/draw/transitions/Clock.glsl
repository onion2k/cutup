// Name: Clock
// Author: Cutup
// Group: Shapes

// @spot Where the hand turns
uniform vec2 centre; // = vec2(0.5, 0.5)
// @range(0, 1) How soft the edge is
uniform float softness; // = 0.02
// @switch Whether it goes round as a clock does
uniform bool clockwise; // = true

const float ROUND = 6.2831853;

vec4 transition(vec2 uv) {
  vec2 off = (uv - centre) * vec2(ratio, 1.0);
  float far = max(length(off), 1e-4);
  float dot_ = fwidth(uv.y) / (ROUND * far);
  // How far round this place is from the top, of 1.
  float at = fract(atan(clockwise ? off.x : -off.x, off.y + 1e-7) / ROUND);
  float wide = max(0.5 * softness, min(dot_, 0.5));
  float hand = smoothstep(0.0, 1.0, progress) * (1.0 + wide);
  // A shadow goes before the hand, as wide near the middle as far from it.
  float dark = 0.4 * exp(-max(at - hand, 0.0) * ROUND * far / 0.05);
  dark *= smoothstep(0.0, 0.08, progress) * (1.0 - smoothstep(0.92, 1.0, progress));
  vec4 old = getFromColor(uv);
  old.rgb *= 1.0 - dark;
  return mix(old, getToColor(uv), clamp((hand - at) / wide, 0.0, 1.0));
}
