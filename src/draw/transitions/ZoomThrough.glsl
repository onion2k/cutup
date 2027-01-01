// Name: Zoom through
// Author: Cutup
// Group: Simple

// @range(0.2, 1) How far in it goes
uniform float amount; // = 0.6
// @range(0, 1) How blurred it is at its fastest
uniform float blur; // = 0.4

const int SAMPLES = 8;

// The picture goes on as in a mirror past its edges, so that there is never a border.
vec2 mirror(vec2 v) {
  return 1.0 - abs(1.0 - mod(v, 2.0));
}

vec4 transition(vec2 uv) {
  float p = progress;
  float k = p * p * p * (p * (p * 6.0 - 15.0) + 10.0);
  float pace = 16.0 * p * p * (1.0 - p) * (1.0 - p);
  vec2 off = uv - 0.5;
  // The one is gone before it is too large to be made out.
  float gone = smoothstep(0.34, 0.56, p);
  float uneven = fract(52.9829189 * fract(dot(uv * vec2(ratio, 1.0) * 720.0, vec2(0.06711056, 0.00583715)))) - 0.5;
  vec4 old = vec4(0.0), new = vec4(0.0);
  for (int i = 0; i < SAMPLES; i++) {
    float smear = exp(((float(i) + 0.5 + uneven) / float(SAMPLES) - 0.5) * 0.25 * blur * pace);
    if (gone < 1.0) old += getFromColor(0.5 + off * exp(-2.0 * amount * k) * min(smear, 1.0 / max(exp(-2.0 * amount * k), 1e-3)));
    if (gone > 0.0) new += getToColor(mirror(0.5 + off * exp(0.4 * amount * (1.0 - k)) * smear));
  }
  return mix(old, new, gone) / float(SAMPLES);
}
