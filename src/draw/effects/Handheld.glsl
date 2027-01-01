// Name: Handheld
// Author: Cutup
// Group: Camera and screen
// @range(0, 0.05) How far it drifts, as a part of the height
uniform float amount; // = 0.012
// @range(0.1, 3) How fast it moves
uniform float speed; // = 1.0
// @range(0, 4) How far it turns, in degrees
uniform float turning; // = 0.5

const float TAU = 6.283185307179586;

// a slow drift, breathing over it and a little of the hand's own shaking, which never come round together; within -1 and 1
float sway(float slow, float mid, float quick, float from) {
  float t = seconds * speed;
  vec3 turns = vec3(slow, mid, quick) * t + from * vec3(1.0, 2.3, 4.1);
  return dot(sin(TAU * fract(turns)), vec3(0.6, 0.3, 0.1));
}

vec4 effect(vec2 uv) {
  vec2 half_ = vec2(ratio, 1.0) * 0.5;
  // never more than a part of the shorter side, or a very narrow picture would have nowhere to go
  float far = min(amount, 0.3 * min(half_.x, half_.y)) * strength;
  float most = radians(turning) * strength;
  vec2 by = far * vec2(sway(0.13, 0.31, 1.07, 0.1), sway(0.17, 0.37, 1.23, 0.6));
  float turn = most * sway(0.11, 0.29, 0.83, 0.35);
  // closer by as much as the farthest it ever goes, so that no edge is seen and it does not swell and shrink
  vec2 fits = (half_ - far) / (half_ + half_.yx * sin(most));
  vec2 p = (uv - 0.5) * 2.0 * half_ * min(fits.x, fits.y);
  p = vec2(cos(turn) * p.x - sin(turn) * p.y, sin(turn) * p.x + cos(turn) * p.y) + by;
  return getColor(p / (2.0 * half_) + 0.5);
}
