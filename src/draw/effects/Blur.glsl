// Name: Blur
// Author: Cutup
// Group: Show, hide and sharpen
// Passes: 2
// Levels: on
// @range(0.002, 0.15) How far it is spread, as a part of the height
uniform float size; // = 0.03

const int TAPS = 12;
const float FAR = 2.5;

// across, and then down what that left
vec4 effect(vec2 uv) {
  float spread = size * strength;
  vec2 way = pass == 0 ? vec2(spread / ratio, 0.0) : vec2(0.0, spread);
  // each is averaged over what lies between it and the next, or fine lines would be seen many times over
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
