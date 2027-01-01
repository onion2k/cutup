// Name: Ribbed glass
// Author: Cutup
// Group: Glass and water
// Levels: on
// @range(0.015, 0.2) How wide each rib is, as a part of the height
uniform float ribs; // = 0.048
// @range(0, 1) How strongly each rib bends what is behind it
uniform float bend; // = 0.4
// @range(0, 1) How frosted the glass is
uniform float frosting; // = 0.18
// @range(-90, 90) How far the ribs are turned, in degrees
uniform float angle; // = 0.0
// @range(0, 1) How fast the glass drifts across, where none is still
uniform float drift; // = 0.3

vec2 inside(vec2 at) { return 1.0 - abs(1.0 - mod(at, 2.0)); }

vec4 effect(vec2 uv) {
  vec2 one = vec2(1.0 / ratio, 1.0), p = (uv - 0.5) * vec2(ratio, 1.0);
  float turn = radians(angle);
  vec2 across = vec2(cos(turn), sin(turn)), along = vec2(-across.y, across.x);
  float x = dot(p, across) + seconds * drift * 0.05, y = dot(p, along);
  float f = fract(x / ribs) * 2.0 - 1.0, rib = floor(x / ribs);

  // the slope of a round rib, steep at its edges, and how much of the picture is squeezed into a dot there
  float deep = 1.12 - f * f, slope = f / sqrt(deep) * 0.346;
  float far = bend * (0.05 + 1.1 * ribs) * strength;
  float squeezed = far * 0.39 / (deep * sqrt(deep)) * 2.0 / ribs;
  float rough = frosting * 0.022 * strength;

  // each colour is bent by a little more than the one before it, as in a prism
  const int TAPS = 14;
  vec4 sum = vec4(0.0), weights = vec4(0.0);
  float soft = max(rough * dots.y * 0.7, min(squeezed * 0.5, 24.0) + 1.0);
  for (int i = 0; i < TAPS; i++) {
    float s = (float(i) + 0.5) / float(TAPS);
    float way = float(i) * 2.399963, wide = sqrt(fract(float(i) * 0.618034 + 0.3)) * rough;
    vec2 to = across * (-slope * far * (0.6 + 0.8 * s) + cos(way) * wide) + along * sin(way) * wide * 1.5;
    vec4 w = vec4(smoothstep(0.55, 0.05, s), max(0.0, 1.0 - abs(s - 0.5) * 2.6), smoothstep(0.45, 0.95, s), 1.0);
    sum += w * getSoft(inside(uv + to * one), soft);
    weights += w;
  }
  vec4 c = sum / weights;

  // light runs along the ribs, brighter where the scene is bright, and the seams between them are dark
  float dot_ = 2.0 / (ribs * dots.y);
  float seam = smoothstep(1.0 - max(0.16, 1.5 * dot_), 1.0, abs(f));
  c.rgb *= 1.0 - strength * (0.34 * seam + 0.12 * smoothstep(0.1, 1.0, f));
  vec4 room = getSoft(inside(uv + across * -f * 0.2 * one), dots.y * 0.14);
  float wave = 0.65 + 0.35 * sin(y * 3.1 + rib * 1.7 + seconds * 0.35);
  float left = (f + 0.66) / max(0.1, dot_), right = (f - 0.8) / max(0.05, dot_);
  float light = 0.42 * exp(-left * left) * wave + 0.3 * exp(-right * right) * (1.3 - wave) + 0.1 * smoothstep(0.2, -0.9, f);
  vec3 glow = (0.35 * room.a + 0.9 * room.rgb) * light * strength;
  return vec4(c.rgb + min(glow, 1.0) * max(c.a - c.rgb, 0.0), c.a);
}
