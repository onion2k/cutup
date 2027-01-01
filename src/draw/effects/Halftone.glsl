// Name: Halftone
// Author: Cutup
// Group: Drawn and made
// Alpha: straight
// Levels: on
// @range(0.006, 0.06) How far apart the dots are, as a part of the height
uniform float size; // = 0.018
// @range(0, 90) How far the rows of dots are turned, in degrees
uniform float angle; // = 45.0
// @switch Whether it is printed in one colour alone, and not in those of the picture
uniform bool oneInk; // = false
// @color What it is printed in where that is one colour
uniform vec3 ink; // = vec3(0.08, 0.1, 0.32)

vec4 effect(vec2 uv) {
  vec4 c = getColor(uv);
  float turn = radians(angle);
  mat2 way = mat2(cos(turn), -sin(turn), sin(turn), cos(turn));
  vec2 shape = vec2(ratio, 1.0);
  vec2 at = way * ((uv - 0.5) * shape) / size;
  // how large a dot of the screen is beside a printed one, for an edge as soft as that and no softer
  float soft = 1.0 / (size * dots.y);
  vec3 paper = vec3(1.0);
  vec3 to = paper;
  // a large dot reaches into the squares beside its own, so the four that are nearest are looked at
  vec2 corner = floor(at - 0.5);
  for (int i = 0; i < 4; i++) {
    vec2 middle = corner + vec2(i & 1, i >> 1) + 0.5;
    vec2 place = (middle * size * way) / shape + 0.5;
    vec4 sum = vec4(0.0);
    for (int j = 0; j < 4; j++) {
      vec2 part = (vec2(j & 1, j >> 1) - 0.5) * 0.5 * size / shape;
      vec4 one = getSoft(place + part, 0.5 / soft);
      sum += vec4(one.rgb * one.a, one.a);
    }
    if (sum.a < 0.01) continue;
    vec3 its = sum.rgb / sum.a;
    float dark = 1.0 - dot(its, vec3(0.2126, 0.7152, 0.0722));
    if (!oneInk) {
      // a strong colour is no light one: it has larger dots than its light alone would give, and all are larger than with
      // one ink, for less white between them and an ink that is nearer to the colour that was there
      dark = mix(dark, 1.0 - min(its.r, min(its.g, its.b)), 0.5);
      dark *= 1.4 - 0.4 * dark;
    }
    // an ink that comes near to the colour of the square together with the paper that is left
    vec3 print = oneInk ? ink : mix(clamp(1.0 - (1.0 - its) / max(dark, 0.001), 0.0, 1.0), its, 0.35);
    // as much of the square as it is dark, and all of it at the darkest
    float reach = mix(sqrt(dark / 3.14159265), 0.75, smoothstep(0.65, 1.0, dark));
    float cover = clamp((reach - length(at - middle)) / soft + 0.5, 0.0, 1.0) * min(1.0, reach / soft);
    to = min(to, mix(paper, print, cover));
  }
  return vec4(mix(c.rgb, to, strength), c.a);
}
