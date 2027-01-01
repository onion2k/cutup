// Name: Lava
// Author: Cutup
// Group: Water, fire and air
// The shot cools to a crust that lies on molten rock. It breaks into plates, those nearest to one of a scatter of points, which shrink and
// go under, and what flows between them clears to the next shot. Each place has a time of its own, later farther out.
// @spot Where it breaks first
uniform vec2 center; // = vec2(0.5, 0.4)
// @range(3, 9) How many plates there are from the bottom to the top
uniform float plates; // = 5.0
// @range(0, 1) How brightly it glows
uniform float glow; // = 0.7
// @color The molten rock
uniform vec3 molten; // = vec3(1.0, 0.34, 0.04)

vec2 chance(vec2 at) {
  uvec2 v = uvec2(ivec2(at) + 4096) * uvec2(1597334677u, 3812015801u);
  uint n = (v.x ^ v.y) * 1597334677u;
  n ^= n >> 15u;
  return vec2(n >> 16u, (n * 2798796415u) >> 16u) / 65535.0;
}
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i, e = vec2(1.0, 0.0);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(chance(i).x, chance(i + e).x, f.x), mix(chance(i + e.yx).x, chance(i + 1.0).x, f.x), f.y);
}
float rough(vec2 p) { return noise(p) * 0.5 + noise(p * 2.03 + 7.0) * 0.26 + noise(p * 4.1 + 3.0) * 0.15 + noise(p * 8.3) * 0.09; }
vec2 mirror(vec2 v) { return 1.0 - abs(1.0 - mod(v, 2.0)); }
float light(vec4 c) { return dot(c.rgb, vec3(0.3, 0.59, 0.11)); }

vec4 transition(vec2 uv) {
  vec2 frame = vec2(ratio, 1.0), p = (uv - 0.5) * frame;
  float far = length(max(center, 1.0 - center) * frame), t = clamp(progress, 0.0, 1.0);
  float local = t * 1.45 - 0.45 * length((uv - center) * frame) / far;
  if (local <= 0.0) return getFromColor(uv);
  if (local >= 1.0) return getToColor(uv);

  // the plates, with how far it is to the edge of the one that this lies in
  vec2 q = p * plates + 0.34 * (vec2(rough(p * plates * 1.3), rough(p * plates * 1.3 + 40.0)) * 2.0 - 1.0), at = floor(q), mine = vec2(0.0), id = at;
  float least = 9.0, edge = 9.0;
  for (int i = 0; i < 9; i++) {
    vec2 g = at + vec2(i % 3, i / 3) - 1.0, to = g + chance(g) - q;
    float d = dot(to, to);
    if (d < least) { least = d; mine = to; id = g; }
  }
  for (int i = 0; i < 25; i++) {
    vec2 g = id + vec2(i % 5, i / 5) - 2.0, by = g + chance(g) - q - mine;
    if (dot(by, by) > 1e-4) edge = min(edge, dot(mine + 0.5 * by, normalize(by)));
  }
  float any = chance(id + 60.0).x, grain = rough(p * 22.0);
  // how wide the cracks are, in parts of a plate: hairs at first, and then all there is
  float open = 0.05 * smoothstep(0.04, 0.3, local) + 0.75 * pow(smoothstep(0.24, 0.84, local + 0.12 * (any - 0.5)), 1.7);
  float depth = edge - open * (0.75 + 0.5 * grain) - 0.004, crust = smoothstep(-0.012, 0.012, depth);
  crust = mix(1.0, crust, smoothstep(0.0, 0.08, local));
  float cool = smoothstep(0.02, 0.32, local);

  // what flows: noise carried along by noise
  vec2 flow = p * 3.2 + vec2(0.3, -1.1) * t;
  vec2 curl = vec2(rough(flow + 11.0), rough(flow * 1.1 + 31.0 + t)) * 2.4;
  float veins = rough(flow * 1.7 + curl), skin = rough(p * 9.0 + curl * 1.6 - t);
  vec4 to = getToColor(mirror(uv + (curl - 1.2) * 0.05 * smoothstep(1.0, 0.7, local) / frame));
  float heat = clamp(0.38 + 1.7 * veins - 1.45 * skin + 0.45 * light(to), 0.0, 1.5) * (0.6 + 0.6 * glow);
  heat += 0.35 * exp(-abs(depth) * 14.0) * crust;
  vec3 rock = molten * (0.1 + 1.1 * smoothstep(0.1, 0.9, heat)) + vec3(1.0, 0.75, 0.35) * pow(max(heat - 0.55, 0.0), 1.5) * 1.3 + molten * molten * 0.12;
  float clears = smoothstep(0.0, 0.1, local - 0.64 - 0.24 * veins);
  vec4 c = to;
  vec3 hot = mix(rock, to.rgb * (1.0 + 2.0 * molten * (1.0 - clears)), clears);
  c.rgb = mix(hot * to.a, to.rgb, smoothstep(0.86, 1.0, local));

  if (crust > 0.0) {
    // it stands up by its own grain and by what was light in the shot, and is worn round at its edges
    vec2 e = vec2(0.005, 0.0), s = uv + (chance(id + 9.0) - 0.5) * 0.10 * open / frame;
    s = mirror(s);
    vec4 from = getFromColor(s);
    float l = light(from), round_ = smoothstep(0.16, 0.0, depth);
    vec2 slope = vec2(rough((p + e.xy) * 22.0), rough((p + e.yx) * 22.0)) - grain;
    slope = slope * 6.0 + 2.5 * (vec2(light(getFromColor(mirror(s + e.xy))), light(getFromColor(mirror(s + e.yx)))) - l);
    vec3 n = normalize(vec3(-slope + mine * round_ * -1.5, 1.0));
    float lamp = max(dot(n, vec3(-0.48, 0.6, 0.64)), 0.0);
    vec3 stone = mix(vec3(l), from.rgb, 0.75) * 0.5 * (0.25 + 1.5 * lamp) + from.a * 0.10 * pow(lamp, 12.0);
    vec3 look = mix(from.rgb, stone, cool);
    // the cracks light it from below
    look += from.a * molten * (0.4 + 0.6 * glow) * cool * (0.95 * exp(-max(depth, 0.0) * 26.0) + 0.22 * exp(-max(depth, 0.0) * 6.0)) * (0.4 + grain);
    // and the thinnest of it glows through before it goes
    look = mix(look, from.a * rock, smoothstep(0.62, 0.9, local + 0.5 * (grain - 0.5)) * 0.85);
    c = mix(c, vec4(look, from.a), crust);
  }
  return vec4(min(c.rgb, c.a), c.a);
}
