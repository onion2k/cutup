// Name: Infinite tiles
// Author: Cutup
// Group: Space and illusions
// The shot is one tile of a plane that is curved the other way from a ball, where six squares meet at each corner and there is room
// for no end of them. All of that plane is seen in a disc. Each place is mirrored back over the sides until it is in the first tile.
// @range(-1, 1) How far the disc turns as it slides
uniform float turn; // = 0.5
// @range(0, 1) How thick the lines between tiles are
uniform float lines; // = 0.4
// @color The lines and the rim
uniform vec3 metal; // = vec3(1.0, 0.78, 0.42)
// @color Behind the disc
uniform vec3 backdrop; // = vec3(0.03, 0.045, 0.09)

// how far off the side of a tile is, as a part of the disc, and as a hyperbolic sine and cosine
const float SIDE = 0.57735, SI = 0.70711, CO = 1.22474, AWAY = 1.31696;
float whole, slide, angle, disc;
bool early;

// what is seen at a place, with how near it is to the edge of its tile in the last
vec4 tile(vec2 uv) {
  vec2 p = (uv - 0.5) * vec2(ratio, 1.0) / disc;
  p = vec2(p.x * cos(angle) - p.y * sin(angle), p.x * sin(angle) + p.y * cos(angle));
  float r = length(p);
  vec2 k = mix((uv * 2.0 - 1.0) * SIDE, p * (r < 1.0 ? 2.0 / (1.0 + r * r) : 1.0), whole);
  float solid = mix(getFromColor(uv).a, getToColor(uv).a, smoothstep(0.4, 0.6, progress)), far = length(k);
  if (far >= 0.99999) return vec4(backdrop * (0.6 + 0.9 * exp(-4.0 * max(far - 1.0, 0.0))) + metal * 0.5 * exp(-30.0 * max(far - 1.0, 0.0)), 1.0) * solid;
  // the slide, which keeps all sizes as somebody who lives there has them
  vec3 v = vec3(k, 1.0);
  if (slide != 0.0) v = vec3(k.x + slide, k.y * sqrt(1.0 - slide * slide), 1.0 + slide * k.x);
  float odd = 0.0;
  for (int i = 0; i < 40; i++) {
    bool across = abs(v.x) > abs(v.y);
    vec2 n = across ? vec2(sign(v.x), 0.0) : vec2(0.0, sign(v.y));
    float over = dot(v.xy, n) * CO - v.z * SI;
    if (over <= 0.0) break;
    v -= 2.0 * over * vec3(n * CO, SI);
    odd = 1.0 - odd;
  }
  vec2 q = v.xy / v.z / SIDE;
  float edge = 1.0 - max(abs(q.x), abs(q.y));
  // a picture that came by an odd number of mirrors is turned about, so that none is the wrong way round
  if (odd > 0.5) q.x = -q.x;
  q = q * mix(vec2(1.0), min(vec2(1.0), vec2(1.0 / ratio, ratio)), whole) * 0.5 + 0.5;
  vec4 c = early == (odd < 0.5) ? getFromColor(q) : getToColor(q);
  float lit = smoothstep(0.0, 0.6, whole), wide = 0.16 * lines * lit;
  // it lies as a dome of enamel, with the lamp above on the left
  float deep = sqrt(1.0 - far * far);
  k /= 1.0 + deep;
  r = length(k);
  vec3 dome = vec3(k.x * cos(angle) + k.y * sin(angle), k.y * cos(angle) - k.x * sin(angle), sqrt(1.0 - r * r));
  float lamp = max(dot(dome, vec3(-0.45, 0.55, 0.70)), 0.0);
  c.rgb *= mix(1.0, (0.45 + 0.7 * lamp) * (0.72 + 0.28 * smoothstep(wide, wide + 0.3, edge)), lit);
  if (edge < wide) {
    float round_ = edge / wide, shine = 0.35 + 0.55 * pow(lamp, 3.0) + 0.45 * round_;
    c.rgb = mix(c.rgb, c.a * metal * shine, smoothstep(0.0, 0.3, wide * 8.0));
  }
  c.rgb += c.a * lit * 0.3 * pow(lamp, 40.0);
  c.rgb = mix(c.rgb, c.a * metal, lit * smoothstep(0.965, 0.985, r));
  return vec4(min(c.rgb, c.a), c.a);
}

vec4 transition(vec2 uv) {
  float t = clamp(progress, 0.0, 1.0);
  early = t < 0.5;
  whole = smoothstep(0.0, 0.36, t) * smoothstep(1.0, 0.64, t);
  // so that it lets go of the frame, and comes to it again, gently
  whole *= sqrt(whole);
  if (whole <= 0.0) return early ? getFromColor(uv) : getToColor(uv);
  disc = 0.49 * min(1.0, ratio);
  float gone = smoothstep(0.16, 0.84, t);
  slide = tanh(AWAY * (early ? gone : gone - 1.0));
  angle = turn * 1.6 * sin(6.2831853 * gone) * whole;
  // the tiles get as small as one likes towards the rim, so each dot is the mean of several
  vec2 x = dFdx(uv), y = dFdy(uv);
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 5; i++) sum += tile(uv + whole * (x * (float(i) * 0.2 - 0.4) + y * (fract(float(i) * 0.4 + 0.1) - 0.5)));
  return sum / 5.0;
}
