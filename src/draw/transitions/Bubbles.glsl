// Name: Soap bubbles
// Author: Cutup
// Group: In 3D
// Bubbles with the next shot in them rise, grow and press together. Each dot belongs to the one that stands nearest to the eye
// there. They go on growing until they are as good as flat, so that nothing of them is left at the end.
// @range(0.3, 1) How strong the colours of the film are
uniform float colours; // = 0.7
// @range(0, 1) How far the picture bends in a bubble
uniform float bend; // = 0.6
// @range(3, 6, 1) How many bubbles along the shorter side
uniform float bubbles; // = 4.0

vec4 chance(float at) {
  uvec4 v = uvec4(ivec4(at, at * 7.0, at + 31.0, 9.0)) * 1664525u + 1013904223u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  v ^= v >> 16u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  return vec4(v >> 8u) / 16777215.0;
}

vec4 transition(vec2 uv) {
  if (progress <= 0.0) return getFromColor(uv);
  if (progress >= 1.0) return getToColor(uv);
  vec2 side = vec2(ratio, 1.0), p = (uv - 0.5) * side;
  float cell = min(ratio, 1.0) / bubbles, dot_ = fwidth(uv.y), best = -1.0, next = -1.0, edge = -9.0, own = 0.0;
  vec2 count = ceil(side / cell);
  vec3 n = vec3(0.0);
  for (int i = 0; i < 120; i++) {
    vec2 at = vec2(i % int(count.x), i / int(count.x));
    if (at.y >= count.y) break;
    vec4 any = chance(float(i) + 3.0);
    float t = clamp((progress - 0.25 * any.w) / (1.0 - 0.25 * any.w), 0.0, 1.0);
    if (t <= 0.0) continue;
    vec2 home = (at + 0.5 + (any.xy - 0.5) * 0.7 - 0.5 * count) * cell;
    float up = pow(1.0 - min(t / 0.62, 1.0), 2.0);
    vec2 c = home - vec2(0.05 * sin(t * 9.0 + 6.28 * any.z) * up, (home.y + 0.75) * up);
    float r = cell * (0.25 + 0.3 * any.z) * (0.7 + 0.5 * t * t) / pow(1.0 - t, 0.8);
    vec2 v = p - c;
    float z = r * r - dot(v, v);
    edge = max(edge, r - length(v));
    if (z <= 0.0) continue;
    z = sqrt(z) + 0.1 * any.x * cell;
    if (z > best) { next = best; best = z; n = vec3(v, z) / r; own = any.y; } else next = max(next, z);
  }
  vec4 out_ = getFromColor(uv);
  if (best < 0.0) return out_;
  n = normalize(n);
  float rim = 1.0 - n.z, glance = pow(rim, 2.5);
  // it sees farther round than the eye does, and the more bent the nearer to the edge of the picture
  vec2 bent = n.xy * bend * smoothstep(1.0, 0.72, progress) * (0.45 + 0.35 * rim) / side, room = mix(uv, 1.0 - uv, step(0.0, bent));
  bent *= room / (room + abs(bent) + 1e-5);
  vec4 c = getToColor(uv + bent);
  c.r = min(getToColor(uv + bent * 1.05).r, c.a);
  c.b = min(getToColor(uv + bent * 0.95).b, c.a);
  // the film is thin at the top and runs down in bands, and its colours are those light waves of its depth leave
  float film = 1.2 + 2.4 * own + 1.5 * rim - 1.1 * n.y + 0.35 * sin(5.0 * n.x + 3.0 * sin(3.0 * n.y + 6.0 * own + progress * 4.0));
  vec3 hue = 0.5 + 0.5 * cos(6.2831853 * film * vec3(0.83, 1.0, 1.24));
  float lamp = smoothstep(0.1, 0.0, abs(length(n.xy - vec2(0.08, -0.08)) - 0.78)) * smoothstep(0.75, 0.95, dot(normalize(n.xy + 1e-5), vec2(-0.707, 0.707)));
  lamp += 0.5 * smoothstep(0.05, 0.0, abs(length(n.xy) - 0.8)) * smoothstep(0.85, 0.98, dot(normalize(n.xy + 1e-5), vec2(0.6, -0.8)));
  // where two press together there is a wall, seen from its edge
  float wall = smoothstep(0.022 * cell, 0.0, best - next) * smoothstep(0.05, 0.7, length(n.xy)) * smoothstep(1.0, 0.7, progress);
  vec3 lit = c.rgb * (1.0 - 0.45 * glance) + c.a * (hue * colours * (1.1 * glance + 0.25 * length(n.xy) * rim) + lamp * 0.85 + wall * (0.25 + 0.5 * hue * colours));
  c = vec4(clamp(lit, 0.0, c.a), c.a);
  return mix(out_, c, smoothstep(0.0, 1.5 * dot_, edge));
}
