// Name: Glow
// Author: Cutup
// Group: Light
// Passes: 4
// Levels: on
// @range(0, 1) How strongly it glows
uniform float amount; // = 0.6
// @range(0.005, 0.15) How far the light spreads, as a part of the height
uniform float size; // = 0.04
// @range(0, 1) How light something has to be before it glows
uniform float threshold; // = 0.65

const int TAPS = 12;
const float FAR = 2.5;

// what is bright alone, spread across, spread down, and laid over the picture as light
vec4 effect(vec2 uv) {
  if (pass == 0) {
    vec4 c = getColor(uv);
    float light = c.a > 0.0 ? max(c.r, max(c.g, c.b)) * 0.4 + dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)) * 0.6 : 0.0;
    // it comes in slowly about the threshold, or what is near it would flicker
    return c * smoothstep(threshold - 0.2, threshold + 0.2, light / max(c.a, 0.001));
  }
  if (pass == 3) {
    vec4 c = getFirst(uv);
    // never past white, however much there is of it, and nothing at all where the picture is clear
    vec3 light = 1.0 - exp(-2.5 * amount * getColor(uv).rgb);
    return vec4(c.rgb + light * strength * (c.a - c.rgb), c.a);
  }
  vec2 way = pass == 1 ? vec2(size / ratio, 0.0) : vec2(0.0, size);
  float gap = size * dots.y * FAR / float(TAPS);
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
