// Name: Bend
// Author: Cutup
// Group: Camera and screen
// @range(-1, 1) Out towards you, or in
uniform float bulge; // = 0.3
// @range(0, 0.1) How far waves bend it, as a part of its size
uniform float wave; // = 0.015
// @range(0.5, 10) How many waves there are from top to bottom
uniform float waves; // = 2.0
// @range(0, 4) How many of them go by in a second
uniform float speed; // = 0.5

const float TAU = 6.283185307179586;

vec4 effect(vec2 uv) {
  float far = wave * strength;
  float turn = TAU * fract(seconds * speed);
  vec2 way = vec2(sin(TAU * uv.y * waves + turn), sin(TAU * uv.x * waves * ratio + turn));
  // closer by as much as it is bent, so that nothing from outside is ever wanted
  vec2 q = (uv - 0.5) * (1.0 - 2.0 * far) + way * far;
  vec2 shape = vec2(ratio, 1.0);
  float corner = 0.25 * dot(shape, shape);
  float k = 0.9 * bulge * strength;
  float side = 0.25 * min(ratio * ratio, 1.0);
  float out_ = dot(q * shape, q * shape) / corner;
  // a corner stays where it is, or for the other way the middle of the nearest side
  q *= (1.0 + k * (out_ - 1.0)) / (k < 0.0 ? 1.0 + k * (side / corner - 1.0) : 1.0);
  return getColor(q + 0.5);
}
