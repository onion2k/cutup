// Name: Blinds
// Author: Cutup
// Group: Shapes

// @direction(4) Which way the strips open, one after another
uniform vec2 direction; // = vec2(1.0, 0.0)
// @range(2, 24) How many strips there are
uniform int count; // = 8
// @range(0, 1) How long each waits for the one before it
uniform float stagger; // = 0.5

// Quick to go, and slow to settle.
float ease(float t) {
  t = 1.0 - pow(1.0 - clamp(t, 0.0, 1.0), 1.3);
  return t * t * (3.0 - 2.0 * t);
}
vec4 transition(vec2 uv) {
  float n = float(count);
  float at = (dot(uv - 0.5, direction) + 0.5) * n;
  float strip = clamp(floor(at), 0.0, n - 1.0);
  float dot_ = fwidth(at);
  float wait = 1.5 * stagger;
  float k = ease(progress * (1.0 + wait) - wait * strip / (n - 1.0));
  float ahead = at - strip - mix(-dot_, 1.0 + dot_, k);
  // A thin shadow ahead of each edge lifts it off the shot below.
  vec4 old = getFromColor(uv);
  float high = mix(1.0, ratio, abs(direction.x)) / n;
  old.rgb *= 1.0 - 0.45 * exp(-max(ahead, 0.0) * high / 0.02) * min(1.0, 8.0 * min(k, 1.0 - k));
  return mix(old, getToColor(uv), clamp(0.5 - ahead / dot_, 0.0, 1.0));
}
