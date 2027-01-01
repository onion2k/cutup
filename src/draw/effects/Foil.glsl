// Name: Holographic foil
// Author: Cutup
// Group: Light
// Levels: on
// @range(0, 1) How strongly its colours show
uniform float sheen; // = 0.48
// @range(0, 1) How deeply the picture is pressed into it
uniform float relief; // = 0.5
// @range(0.006, 0.06) How large its facets are, as a part of the height
uniform float facets; // = 0.018
// @range(0, 1) How much it sparkles
uniform float sparkle; // = 0.5
// @range(0, 2) How fast it is tilted
uniform float speed; // = 1.0

vec3 chance(ivec2 at) {
  uvec3 v = uvec3(at, 77) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) / 16777216.0;
}
float lum(vec4 c) { return dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)); }

// what a film so thick, in thousandths of a millimetre, sends back of each colour, of light that goes through it so steeply
vec3 film(float thick, float steep) {
  vec3 sum = vec3(0.0), all = vec3(0.0);
  float path = 4.0 * 3.141593 * 1.42 * thick * sqrt(1.0 - (1.0 - steep * steep) / (1.42 * 1.42));
  for (int i = 0; i < 10; i++) {
    float wave = 0.41 + 0.028 * float(i);
    vec3 off = (wave - vec3(0.605, 0.54, 0.45)) / vec3(0.042, 0.04, 0.03);
    vec3 w = exp(-0.5 * off * off);
    sum += w * (0.5 - 0.5 * cos(path / wave));
    all += w;
  }
  return sum / all;
}

vec4 effect(vec2 uv) {
  vec4 c = getColor(uv);
  vec2 one = vec2(1.0 / ratio, 1.0), p = (uv - 0.5) * vec2(ratio, 1.0);
  float t = seconds * speed;
  // the picture is pressed into it, by how bright it is, finely and broadly
  vec2 slope = vec2(0.0);
  for (int i = 0; i < 2; i++) {
    float e = i == 0 ? 0.007 : 0.03, s = e * dots.y;
    vec2 d = vec2(lum(getSoft(uv + vec2(e, 0.0) * one, s)) - lum(getSoft(uv - vec2(e, 0.0) * one, s)), lum(getSoft(uv + vec2(0.0, e), s)) - lum(getSoft(uv - vec2(0.0, e), s)));
    slope += d * (i == 0 ? 0.7 : 1.0);
  }
  slope /= 1.0 + 1.5 * length(slope);
  // and a pattern of small round bumps all over, with a facet in each here and there
  float fine = clamp(facets * dots.y * 0.25 - 0.8, 0.0, 1.0);
  vec2 bump = vec2(0.0);
  for (int i = 0; i < 3; i++) {
    float turn = float(i) * 1.047198 + 0.26;
    vec2 way = vec2(cos(turn), sin(turn));
    bump -= way * sin(dot(p, way) / facets * 7.2552);
  }
  vec2 at = p / facets / 2.2, id = floor(at);
  float near = 9.0;
  vec2 off = vec2(0.0);
  ivec2 its = ivec2(0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 cell = ivec2(id) + ivec2(x, y);
    vec2 d = vec2(cell) + 0.15 + 0.7 * chance(cell).xy - at;
    float far = dot(d, d);
    if (far < near) { near = far; its = cell; off = d; }
  }
  vec3 own = chance(its + 911);

  // it is held in the hand and tilted slowly, and is never quite flat
  vec2 tilt = vec2(sin(t * 0.6) + 0.35 * sin(t * 1.07 + 1.0), 0.7 * cos(t * 0.47) + 0.3 * sin(t * 0.83));
  vec2 wave = vec2(sin(p.y * 2.7 + 1.3 * sin(p.x * 1.9 + 0.4)), sin(p.x * 2.3 + 1.1 * sin(p.y * 2.9 + 2.0)));
  vec3 n = normalize(vec3(-slope * relief * 1.1 + bump * 0.007 * fine + tilt * 0.14 + wave * 0.09, 1.0));
  vec3 eye = normalize(vec3(-p * 0.6, 1.6)), sun = normalize(vec3(-0.35, 0.7, 1.2)), half_ = normalize(eye + sun);
  float steep = clamp(dot(n, eye), 0.0, 1.0);
  float thick = 0.48 + 0.85 * dot(n.xy, vec2(0.75, 0.66)) + 0.2 * dot(p, vec2(0.55, 0.83));
  vec3 rainbow = film(0.2 + abs(thick - 0.2), steep);
  // brightest in a broad band, where it mirrors the light, that goes across as it is tilted
  float shine = pow(clamp(dot(n, half_), 0.0, 1.0), 22.0), light = lum(c) / max(c.a, 0.001);
  // ink on foil: what is light takes the colours of the film, and what is dark lets a little of them shine through
  float much = sheen * strength;
  vec3 ink = c.rgb * mix(vec3(1.0), 0.3 + 1.4 * rainbow, much * (0.75 + 0.45 * shine));
  vec3 over = rainbow * rainbow * (0.16 + 0.75 * shine) * (0.35 + 0.65 * smoothstep(0.0, 0.7, light)) * much;
  // a facet flashes for the moment in which it faces the light
  vec3 glancing = normalize(vec3(n.xy + (own.yz - 0.5) * 1.1, 1.0));
  float flash = pow(clamp(dot(glancing, half_), 0.0, 1.0), 700.0) * step(0.45, own.x);
  vec2 arm = abs(off);
  float core = exp(-near * 70.0) + 0.15 * exp(-near * 9.0) + 0.6 * exp(-min(arm.x, arm.y) * 45.0 - max(arm.x, arm.y) * 6.5);
  over += mix(rainbow, vec3(1.0), 0.6) * flash * core * fine * sparkle * 1.6 * strength * (0.35 + 0.65 * light);
  return vec4(ink + clamp(over, 0.0, 1.0) * max(c.a - ink, 0.0), c.a);
}
