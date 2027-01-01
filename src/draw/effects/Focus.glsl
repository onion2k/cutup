// Name: Focus
// Author: Cutup
// Group: Show, hide and sharpen
// Passes: 2
// Levels: on
// @spot Where the middle of the clear part is
uniform vec2 spot; // = vec2(0.5, 0.5)
// @range(0, 1) How large the clear part is, from its middle, as a part of the height
uniform float size; // = 0.25
// @range(0, 1) How slowly the clear part becomes the blurred one
uniform float softness; // = 0.3
// @range(0, 0.1) How blurred the rest is
uniform float blur; // = 0.025

const int TAPS = 12;
const float FAR = 2.5;

// across, and then down what that left
vec4 effect(vec2 uv) {
  // an oval that is wide in a wide picture and tall in a tall one
  float off = length((uv - spot) * vec2(sqrt(ratio), 1.0));
  // each place has a blur of its own, as two pictures over each other would be seen as two
  float spread = blur * strength * smoothstep(size, size + softness + 0.01, off);
  if (spread * dots.y < 0.01) return getColor(uv);
  vec2 way = pass == 0 ? vec2(spread / ratio, 0.0) : vec2(0.0, spread);
  float gap = spread * dots.y * FAR / float(TAPS);
  vec4 sum = vec4(0.0);
  float weights = 0.0;
  for (int i = -TAPS; i <= TAPS; i++) {
    float k = float(i) / float(TAPS) * FAR;
    float w = exp(-0.5 * k * k);
    sum += w * getSoft(uv + way * k, gap);
    weights += w;
  }
  return sum / weights;
}
