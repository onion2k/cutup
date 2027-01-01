// Name: Ridge lines
// Author: Cutup
// Group: Drawn and made
// Passes: 2
// Levels: on
// @range(40, 120, 1) How many lines there are
uniform float lines; // = 100.0
// @range(0, 1) How high the light parts rise
uniform float height; // = 0.5
// @color The colour of the lines
uniform vec3 colour; // = vec3(0.35, 0.85, 1.0)
// @range(0, 1) How much of its own colours the picture keeps
uniform float keep; // = 1.0

vec3 own(vec4 c) { return c.rgb / max(c.a, 0.01); }

// Drawn small there are lines finer than a dot, and then each dot is looked at in several places.
int looks() { return lines > 0.17 * dots.y ? 3 : 1; }

vec3 seen(vec2 uv) {
  vec2 shape = vec2(ratio, 1.0);
  // The land lies flat and is seen from before it and above, by an eye that tips and sways.
  float tip = 0.85 + 0.07 * sin(0.43 * seconds), sway = 0.1 * sin(0.31 * seconds + 0.5), top = 0.27 * height;
  vec3 ahead = vec3(sin(sway) * cos(tip), -sin(tip), cos(sway) * cos(tip)), right = vec3(cos(sway), 0.0, -sin(sway));
  vec3 eye = vec3(0.0, 0.3 * top, 0.5) - 1.75 * ahead;
  vec2 p = (uv - 0.5) * shape;
  vec3 way = normalize(ahead * 1.95 + right * p.x + cross(ahead, right) * p.y);
  // Only the lines between where the ray comes under the highest top and where it meets the ground can be in its way.
  float down = max(-way.y, 0.05), gap = 1.0 / lines;
  float first = floor((eye.z + way.z * (eye.y - top) / down) * lines - 1.5), last = (eye.z + way.z * eye.y / down) * lines + 2.5;
  vec3 made = vec3(0.0);
  float fine = 0.8 / float(looks()) / dots.y, wide = max(0.13 * gap, 0.7 * fine), thin = 0.13 * gap / wide;
  for (int i = 0; i < 48; i++) {
    float z = (first + float(i)) * gap, k = (z - eye.z) / max(way.z, 0.05);
    if (first + float(i) > last) break;
    vec3 at = eye + way * k;
    // the land goes on past the picture, as in a mirror, and into the dark
    vec2 to = vec2(at.x / ratio + 0.5, z), past = max(abs(to - 0.5) - 0.5, 0.0) * shape;
    float there = exp(-7.0 * dot(past, vec2(1.0)));
    to = 1.0 - abs(1.0 - mod(to, 2.0));
    vec2 e = vec2(0.004 / ratio, 0.0);
    vec4 c = getSoft(to, 0.007 * dots.y);
    float off = at.y - c.a * top * there;
    // how steep it is matters only near the line, which would be thin there
    if (off > -0.05) off /= sqrt(1.0 + pow(abs(getSoft(to + e, 0.005 * dots.y).a - getSoft(to - e, 0.005 * dots.y).a) / 0.008 * top * there, 2.0));
    // as full a colour as the picture has there, and as bright as it is high
    float most = max(c.r, max(c.g, c.b)) + 0.04;
    vec3 tint = mix(colour, pow((c.rgb + 0.04) / most, vec3(1.7)), keep) * (0.2 + 1.5 * c.a) * (0.15 + 0.85 * there);
    float line = smoothstep(wide + fine, wide - fine, abs(off));
    made += tint * (line * 1.25 * thin + 0.3 * exp(-abs(off) / (0.45 * gap)));
    // below its line each ridge is solid, and hides those behind it
    if (off < 0.0) { made += tint * 0.16 * exp(off * 14.0); break; }
  }
  return 1.0 - exp(-1.4 * made);
}

vec4 effect(vec2 uv) {
  vec2 shape = vec2(ratio, 1.0);
  if (pass == 0) {
    vec4 sum = vec4(0.0);
    for (int i = 0; i < 9; i++) sum += getSoft(uv + (vec2(i % 3, i / 3) - 1.0) * 0.006 / shape, 0.007 * dots.y);
    vec3 c = own(sum);
    return vec4(c, dot(c, vec3(0.3, 0.55, 0.15)));
  }
  vec4 was = getFirst(uv);
  vec3 made = vec3(0.0);
  int all = looks();
  for (int i = 0; i < all; i++) made += seen(uv + vec2(0.0, (float(i) + 0.5) / float(all) - 0.5) / dots) / float(all);
  return vec4(mix(was.rgb, made * was.a, strength), was.a);
}
