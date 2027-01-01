// Name: Lightning
// Author: Cutup
// Group: Light
// Three bolts come down with branches of their own, each a line that is bent by ever finer steps. They light what stands up in the picture,
// and the next shot spreads from them. There is one swell of light in all of it, and never a flicker, for those whom flashes harm.
// @range(0, 1) How crooked the bolts are
uniform float crooked; // = 0.5
// @range(0, 1) How dark the storm is before them
uniform float storm; // = 0.6
// @range(0.3, 1) How bright the bolts are
uniform float power; // = 0.7
// @color The light of the bolts
uniform vec3 tint; // = vec3(0.5, 0.66, 1.0)

float chance(vec2 at) {
  uvec2 v = uvec2(ivec2(at) + 4096) * uvec2(1597334677u, 3812015801u);
  uint n = (v.x ^ v.y) * 1597334677u;
  return float((n ^ (n >> 15u)) >> 8u) / 16777215.0;
}
// how far to one side a bolt is at a height, in straight pieces, and how far it would be with no small ones, which its light goes by
vec2 bent(float y, float which) {
  vec2 sum = vec2(0.0);
  float high = 0.5, many = 3.0;
  for (float i = 0.0; i < 5.0; i++) {
    float k = y * many + 17.0 * i, at = floor(k), f = k - at;
    sum += high * (mix(chance(vec2(at, which)), chance(vec2(at + 1.0, which)), f) - 0.5) * vec2(1.0, step(i, 2.5));
    high *= 0.56;
    many *= 2.17;
  }
  return sum * (0.25 + 0.75 * crooked);
}
float light(vec4 c) { return dot(c.rgb, vec3(0.3, 0.59, 0.11)); }

vec4 transition(vec2 uv) {
  float t = clamp(progress, 0.0, 1.0);
  if (t <= 0.0) return getFromColor(uv);
  if (t >= 1.0) return getToColor(uv);
  vec2 p = vec2((uv.x - 0.5) * ratio, 1.0 - uv.y), nearest = vec2(9.0);
  float least = 9.0, lit = 0.0, core = 0.0, dot_ = fwidth(uv.y);
  for (float i = 0.0; i < 3.0; i++) {
    // there is no room for three in a tall frame
    if (ratio < 0.8 && i == 1.0) continue;
    float from = (i - 1.0) * 0.34 * ratio + 0.12 * (chance(vec2(i, 90.0)) - 0.5), lean = 0.5 * (chance(vec2(i, 91.0)) - 0.5);
    // it comes down in no time, and fades slowly, one a little after another
    float began = 0.06 + 0.07 * mod(i * 2.0 + 1.0, 3.0), tip = smoothstep(began, began + 0.13, t) * 1.25;
    float on = smoothstep(began, began + 0.16, t) * smoothstep(0.75, 0.3, t);
    for (float j = 0.0; j < 6.0; j++) {
      // the first is the bolt, and the rest leave it on the one side or the other
      float start = j < 0.5 ? -0.1 : 0.03 + 0.15 * j + 0.1 * chance(vec2(i, j + 30.0)), which = i * 9.0 + j;
      float end = j < 0.5 ? 1.2 : start + 0.18 + 0.35 * chance(vec2(j, i + 50.0));
      float y = clamp(p.y, start, max(start, min(end, tip)));
      vec2 x = from + lean * y + bent(y, i * 9.0);
      if (j > 0.5) {
        float side = mod(i + j, 2.0) * 2.0 - 1.0;
        x = from + lean * start + bent(start, i * 9.0) + side * (y - start) * (0.5 + 0.9 * chance(vec2(which, 3.0))) + bent(y, which) - bent(start, which);
      }
      if (tip <= start) continue;
      vec2 by = p - vec2(x.y, y);
      float d = length(vec2((p.x - x.x) * 0.75, by.y)), broad = length(vec2(by.x * 0.8, by.y)), thin = j < 0.5 ? 1.0 : 0.55 * (1.0 - 0.75 * (y - start) / (end - start));
      float wide = 0.0035 * thin * (0.3 + 0.7 * on) + 0.5 * dot_;
      core = max(core, on * exp(-d * d / (wide * wide)) * min(1.0, 0.4 + thin));
      lit += on * thin * (0.0016 / (d + 0.008) + 0.0005 / (broad * broad + 0.005));
      if (broad < least) { least = broad; nearest = by; }
    }
  }
  // the next shot spreads from the bolts, with an edge that is frayed as they are
  float fray = (bent(p.x * 1.3 + p.y * 2.1, 70.0).x + bent(p.y * 1.7 - p.x * 2.3, 71.0).x) * 0.22;
  float front = 0.75 * max(1.0, ratio) * pow(smoothstep(0.2, 0.95, t), 2.5) - 0.01, by = front - least - fray * smoothstep(0.0, 0.08, least) * smoothstep(1.0, 0.7, t);
  float m = smoothstep(0.0, 0.008 + 0.03 * t, by);
  vec2 way = nearest / max(length(nearest), 1e-4) / vec2(ratio, 1.0) * vec2(-1.0, 1.0);
  vec4 a = getFromColor(uv), b = getToColor(uv), c = mix(a, b, m);
  float stands = light(mix(getFromColor(uv + way * 0.006), getToColor(uv + way * 0.006), m)) - light(c);
  float dark = storm * smoothstep(0.0, 0.16, t) * smoothstep(0.95, 0.4, t);
  c.rgb *= 1.0 - 0.8 * dark;
  float glow = lit * power * min(1.0, 0.5 + 0.28 * ratio);
  c.rgb += (mix(a.rgb, b.rgb, m) + 0.05 * c.a) * mix(tint, vec3(1.0), 0.3) * min(glow * 3.0, 1.6) * max(0.0, 1.0 - 6.0 * stands);
  // threads of light run along the edge of it
  float edge = exp(-abs(by) * 70.0) * smoothstep(0.2, 0.3, t) * smoothstep(0.9, 0.5, t);
  c.rgb += c.a * (tint * (glow * 0.55 + edge * 0.8 * power) + mix(tint, vec3(1.0), 0.8) * core * (0.5 + power));
  return vec4(min(c.rgb, c.a), c.a);
}
