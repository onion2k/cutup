// Name: Colour panels
// Author: Cutup
// Group: Shapes

// @direction(8) Which way the panels sweep
uniform vec2 direction; // = vec2(1.0, 0.0)
// @color Colour of the panel that comes first
uniform vec3 firstColour; // = vec3(0.07, 0.12, 0.25)
// @color Colour of the panel that comes second
uniform vec3 secondColour; // = vec3(0.96, 0.45, 0.36)
// @range(0.05, 0.3) How far behind the one before it each comes
uniform float gap; // = 0.14

// Quick to go, and slow to settle.
float ease(float t) {
  t = 1.0 - pow(1.0 - clamp(t, 0.0, 1.0), 1.3);
  return t * t * (3.0 - 2.0 * t);
}
// How much of this place is behind an edge that has come so far. It is clear of the frame at both ends.
float swept(float at, float edge, float dot_) {
  return clamp((mix(-dot_, 1.0 + dot_, edge) - at) / dot_ + 0.5, 0.0, 1.0);
}

vec4 transition(vec2 uv) {
  float at = dot(uv - 0.5, direction) / (abs(direction.x) + abs(direction.y)) + 0.5;
  float dot_ = fwidth(at);
  float lasts = 1.0 - 2.0 * gap;
  float last = ease((progress - 2.0 * gap) / lasts);
  // The new shot settles as it is uncovered, so that it does not lie there still.
  vec4 c = mix(getFromColor(uv), vec4(firstColour, 1.0), swept(at, ease(progress / lasts), dot_));
  c = mix(c, vec4(secondColour, 1.0), swept(at, ease((progress - gap) / lasts), dot_));
  return mix(c, getToColor(0.5 + (uv - 0.5) / (1.0 + 0.12 * (1.0 - last))), swept(at, last, dot_));
}
