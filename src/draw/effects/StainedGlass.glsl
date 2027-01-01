// Name: Stained glass
// Author: Cutup
// Group: Glass and water
// Passes: 2
// Levels: on
// @range(0.04, 0.2) How large the panes are
uniform float panes; // = 0.092
// @range(0.002, 0.014) How wide the lead between them is
uniform float lead; // = 0.007
// @range(0, 1) How uneven the glass is
uniform float ripples; // = 0.5
// @range(0, 1) How brightly the sun stands behind it
uniform float sun; // = 0.5

vec3 chance(vec2 at, uint k) {
  uvec3 v = uvec3(ivec2(at), k) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) / 16777215.0;
}
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(chance(i, 9u).x, chance(i + vec2(1, 0), 9u).x, f.x), mix(chance(i + vec2(0, 1), 9u).x, chance(i + 1.0, 9u).x, f.x), f.y);
}
vec3 own(vec4 c) { return c.rgb / max(c.a, 0.01); }

// A place belongs to the pane that is near and of its colour, so the glass is cut along the edges of the picture. With the
// colour of the pane goes how far it is to the next one.
vec4 cutting(vec2 uv) {
  vec2 shape = vec2(ratio, 1.0), p = uv * shape / panes, at = floor(p), a = p;
  vec2 e = vec2(0.15 * panes, 0.0);
  float soft = 0.25 * panes * dots.y;
  vec3 r = own(getSoft(uv + e.xy / shape, soft)), l = own(getSoft(uv - e.xy / shape, soft));
  vec3 u = own(getSoft(uv + e.yx / shape, soft)), d = own(getSoft(uv - e.yx / shape, soft));
  vec3 here = (r + l + u + d) / 4.0, across = (r - l) / 0.3, up = (u - d) / 0.3, first = here, its[25];
  vec2 to[25];
  float near = 99.0, tone = 0.5, out_ = 0.4, far[25];
  for (int i = 0; i < 25; i++) {
    vec2 id = at + vec2(i % 5, i / 5) - 2.0;
    vec3 k = chance(id, 1u);
    to[i] = id + 0.1 + 0.8 * k.xy;
    its[i] = here;
    far[i] = dot(p - to[i], p - to[i]);
    if (far[i] > near + 1.0) continue;
    its[i] = own(getSoft(clamp(to[i] * panes / shape, 0.0, 1.0), 0.3 * panes * dots.y));
    far[i] += 3.0 * dot(its[i] - here, its[i] - here);
    if (far[i] < near) { near = far[i]; a = to[i]; first = its[i]; tone = k.z; }
  }
  // How far it is to where another is as near: by how much nearer this one is, and how fast that changes.
  for (int i = 0; i < 25; i++) if (to[i] != a) {
    vec3 other = 3.0 * (first - its[i]);
    out_ = min(out_, (far[i] - near) / max(2.0 * length(a - to[i] + vec2(dot(other, across), dot(other, up))), 0.3));
  }
  // no two sheets of glass are quite of one colour
  first *= 0.85 + 0.3 * tone + 0.1 * (fract(tone * vec3(7.0, 13.0, 29.0)) - 0.5);
  return vec4(clamp(first, 0.0, 1.0), out_ * 2.5);
}

vec4 effect(vec2 uv) {
  if (pass == 0) return cutting(uv);
  vec4 was = getFirst(uv);
  vec2 shape = vec2(ratio, 1.0), p = uv * shape, e = vec2(0.003, 0.0);
  float gap = 0.004 * dots.y;
  vec2 slope = vec2(getSoft(uv + e.xy / shape, gap).a - getSoft(uv - e.xy / shape, gap).a, getSoft(uv + e.yx / shape, gap).a - getSoft(uv - e.yx / shape, gap).a) / (2.0 * e.x);
  float far = getSoft(uv, 1.0).a * panes / 2.5;
  // The glass was blown, and is thicker here than there.
  vec2 q = p * vec2(9.0, 5.0) + 1.5 * noise(p * 6.0);
  float n = noise(q * 2.0), nx = noise(q * 2.0 + vec2(0.1, 0)) - n, ny = noise(q * 2.0 + vec2(0, 0.1)) - n;
  vec3 glass = getSoft(clamp(uv + vec2(nx, ny) * 0.15 * ripples / shape, 0.0, 1.0), 1.0).rgb;
  float l = dot(glass, vec3(0.3, 0.55, 0.15)), here = 0.0, round_ = 0.0;
  // What the picture is of is painted on the glass: its lines, and whatever is darker than its pane.
  for (int i = 0; i < 8; i++) {
    vec2 way = vec2(cos(float(i) * 0.785398) / ratio, sin(float(i) * 0.785398));
    here += dot(own(getFirst(uv + way * 0.003)), vec3(0.3, 0.55, 0.15)) / 8.0;
    round_ += dot(own(getFirst(uv + way * 0.022)), vec3(0.3, 0.55, 0.15)) / 8.0;
  }
  float paint = smoothstep(0.1, 0.95, 1.0 - here / max(l, 0.05)) + 0.85 * smoothstep(0.08, 0.7, 1.0 - here / max(round_, 0.05));
  glass = max(l + (glass - l) * 2.1, 0.0);
  // the sun goes slowly by behind it
  vec2 spot = vec2(0.5 + 0.35 * sin(seconds * 0.35 + 0.8), 0.62 + 0.2 * cos(seconds * 0.27)) * shape;
  float beam = exp(-2.2 * dot(p - spot, p - spot));
  glass *= 0.85 + 1.2 * sun * beam + 3.4 * ripples * (nx - ny);
  float side = smoothstep(0.5 * lead, 0.5 * lead + 0.012, far);
  // and each pane is ground off along its edges
  float ground = smoothstep(0.5 * lead + 0.014, 0.5 * lead + 0.009, far);
  vec2 to = slope / max(length(slope), 0.001);
  glass *= (0.7 + 0.3 * side) * (1.0 + 0.35 * ground * dot(to, vec2(0.58, -0.81)));
  glass = 1.1 - 1.1 * exp(-1.6 * max(glass, 0.0));
  glass *= mix(vec3(1.0), vec3(0.13, 0.08, 0.05), min(paint, 1.0) * 0.95);
  // The lead is round, and lit from the room.
  float w = max(1.0 / dots.y, 0.0006), on = 1.0 - smoothstep(0.5 * lead - w, 0.5 * lead + w, far);
  float v = clamp(far / (0.5 * lead), 0.0, 1.0);
  vec3 up = normalize(vec3(to * v * v * v * 1.6, 1.0)), lamp = normalize(vec3(-0.5, 0.7, 0.6));
  float lit = max(dot(up, lamp), 0.0);
  vec3 metal = vec3(0.16, 0.165, 0.18) * (0.15 + 1.3 * lit) + 0.6 * v * pow(max(dot(up, normalize(lamp + vec3(0, 0, 1))), 0.0), 16.0);
  vec3 made = mix(glass, metal, on) + getSoft(uv, 0.06 * dots.y).rgb * 0.25 * sun * beam;
  return vec4(mix(was.rgb, clamp(made, 0.0, 1.0) * was.a, strength), was.a);
}
