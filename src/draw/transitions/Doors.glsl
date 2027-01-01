// Name: Doors
// Author: Cutup
// Group: Shapes

// @switch Whether the halves go left and right, and not up and down
uniform bool sideways; // = true
// @range(0, 1) How dark the shadow is that the halves throw
uniform float shadow; // = 0.5
// @range(0, 0.5) How much larger the new shot is at first
uniform float zoom; // = 0.18

// Quick to go, and slow to settle.
float ease(float t) {
  t = 1.0 - pow(1.0 - clamp(t, 0.0, 1.0), 1.3);
  return t * t * (3.0 - 2.0 * t);
}
vec4 transition(vec2 uv) {
  float k = ease(progress);
  vec2 way = sideways ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  float at = dot(uv - 0.5, way);
  float dot_ = fwidth(at);
  // How far the gap reaches from the middle: not at all at the start, and out of the frame at the end.
  float reach = mix(-dot_, 0.5 + dot_, k);
  float open = clamp((reach - abs(at)) / dot_ + 0.5, 0.0, 1.0);
  vec4 new = getToColor(0.5 + (uv - 0.5) / (1.0 + zoom * (1.0 - k)));
  float away = max(reach - abs(at), 0.0) * (sideways ? ratio : 1.0);
  new.rgb *= 1.0 - shadow * min(1.0, 5.0 * (1.0 - k)) * (0.25 + 0.6 * exp(-away / 0.06));
  return mix(getFromColor(uv - way * (at < 0.0 ? -0.5 : 0.5) * k), new, open);
}
