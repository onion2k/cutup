// Name: Push
// Author: Gaëtan Renaudeau
// Group: Simple
// License: MIT
// Description: The incoming image pushes the outgoing one out in a given direction
// Tags: slide, push, directional

// @direction(4) Direction of the movement
uniform vec2 direction; // = vec2(0.0, 1.0)

vec4 transition (vec2 uv) {
  vec2 p = uv + progress * sign(direction);
  vec2 f = fract(p);
  return mix(
    getToColor(f),
    getFromColor(f),
    // at 1 exactly it is the other already, or there would be a line of the wrong edge between them
    step(0.0, p.y) * (1.0 - step(1.0, p.y)) * step(0.0, p.x) * (1.0 - step(1.0, p.x))
  );
}
