// Name: Cards
// Author: Cutup
// Group: Shapes

// @direction(4) Which way the cards slide
uniform vec2 direction; // = vec2(-1.0, 0.0)
// @range(0.4, 0.95) How large a card is
uniform float size; // = 0.78
// @range(0, 0.2) How round its corners are
uniform float corners; // = 0.05
// @color Colour behind the cards
uniform vec3 backdrop; // = vec3(0.1, 0.12, 0.17)

float ease(float t) {
  t = clamp(t, 0.0, 1.0);
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

vec4 transition(vec2 uv) {
  float small = ease(progress / 0.4) * ease((1.0 - progress) / 0.4);
  float slid = ease((progress - 0.18) / 0.64);
  float scale = mix(1.0, size, small);
  vec2 frame = vec2(ratio, 1.0);
  float dot_ = fwidth(uv.y), round_ = corners * small * min(ratio, 1.0);
  vec3 behind = backdrop;
  vec4 card = vec4(0.0);
  float inside = 0.0;
  for (int i = 0; i < 2; i++) {
    // The two are a whole frame apart, so that they never touch.
    vec2 off = uv - 0.5 - direction * (slid - float(i));
    vec2 past = abs(off * frame) - 0.5 * scale * frame + round_;
    float away = length(max(past, 0.0)) + min(max(past.x, past.y), 0.0) - round_;
    float on = clamp(0.5 - away / dot_, 0.0, 1.0);
    behind *= 1.0 - 0.4 * small * exp(-max(away, 0.0) / 0.05);
    if (on <= 0.0) continue;
    vec2 from = clamp(off / scale + 0.5, 0.0, 1.0);
    card += (i == 0 ? getFromColor(from) : getToColor(from)) * on;
    inside += on;
  }
  // Behind a shot that is clear in places the colour comes on evenly, and beside a card it is there at once.
  float shown = max(1.0 - min(inside, 1.0), smoothstep(0.0, 0.3, small));
  return card + vec4(behind, 1.0) * shown * (1.0 - card.a);
}
