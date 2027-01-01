// Name: Engraving
// Author: Cutup
// Group: Drawn and made
// Levels: on
// @color The ink
uniform vec3 ink; // = vec3(0.05, 0.17, 0.15)
// @color The paper
uniform vec3 paper; // = vec3(0.95, 0.93, 0.85)
// @range(0.005, 0.02) How far apart the lines are
uniform float spacing; // = 0.0085
// @range(0, 1) How far the lines bend with the shapes
uniform float bend; // = 0.6

float light(vec2 uv, float wide) {
  vec4 c = getSoft(uv, wide * dots.y);
  return dot(c.rgb, vec3(0.3, 0.55, 0.15)) / max(c.a, 0.01);
}
// How much ink a cut leaves here that is so wide. Finer than a dot it is only its share of it.
float cut(float at, float wide) {
  float soft = max(fwidth(at), 0.001), off = abs(fract(at) - 0.5);
  float ink = clamp((0.5 * wide - off) / soft + 0.5, 0.0, 1.0) * smoothstep(0.0, 0.1, wide);
  return mix(ink, clamp(wide, 0.0, 1.0), smoothstep(0.35, 0.8, soft));
}

vec4 effect(vec2 uv) {
  vec4 was = getColor(uv);
  vec2 p = (uv - 0.5) * vec2(ratio, 1.0);
  // The form is the picture with nothing small in it, and its light is how high it stands.
  float form = 0.0, wide = 0.0, all = 0.0;
  for (int i = 0; i < 16; i++) {
    float k = sqrt((float(i) + 0.5) / 16.0), turn = float(i) * 2.399963, w = exp(-2.0 * k * k);
    form += w * light(uv + vec2(cos(turn) / ratio, sin(turn)) * k * 0.075, 0.03);
    all += w;
  }
  form /= all;
  for (int i = 0; i < 6; i++) wide += light(uv + vec2(cos(float(i) * 1.0472) / ratio, sin(float(i) * 1.0472)) * 0.02, 0.02) / 6.0;
  float here = light(uv, 0.3 * spacing);
  // A night is cut with lines as well, so it goes by how light the whole picture is.
  float even_ = clamp(log(0.55) / log(clamp(light(vec2(0.5), 99.0), 0.02, 0.9)), 0.4, 1.2);
  // What stands out from what is round it is cut harder.
  float dark = clamp(1.0 - pow(max(here + 0.9 * (here - wide) + 0.25 * (here - form), 0.001), even_), 0.0, 1.0);
  dark = smoothstep(0.02, 1.0, dark);
  float rise = form * bend * 0.16;
  vec2 q = p + 0.004 * bend * vec2(sin(p.y * 23.0), sin(p.x * 19.0));
  float one = (dot(q, vec2(-0.34, 0.94)) + rise) / spacing;
  float two = (dot(q, vec2(0.62, 0.78)) - 0.7 * rise) / spacing;
  float three = (dot(q, vec2(0.96, -0.28)) + 0.5 * rise) / spacing;
  float much = cut(one, 0.9 * dark);
  much = 1.0 - (1.0 - much) * (1.0 - cut(two, 1.1 * (dark - 0.42))) * (1.0 - cut(three, 1.3 * (dark - 0.68)));
  // and the light places have the pale net under them that money has
  float net = cut((p.y + 0.03 * sin(p.x * 26.0) * cos(p.y * 9.0)) * 70.0, 0.2) + cut((p.y - 0.03 * sin(p.x * 26.0) * cos(p.y * 9.0)) * 70.0, 0.2);
  vec3 sheet = mix(paper, ink, 0.1 * min(net, 1.0));
  return vec4(mix(was.rgb, mix(sheet, ink, much) * was.a, strength), was.a);
}
