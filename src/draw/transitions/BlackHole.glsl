// Name: Black hole
// Author: Cutup
// Group: Space and illusions
// Light is bent on its way past a great weight. Near the hole each ray is followed in small steps, by which the disc behind it is
// seen over the top and under it; the picture farther off is moved by the plain rule of a lens.
// @spot Where the hole opens
uniform vec2 center; // = vec2(0.5, 0.5)
// @range(0.5, 1.6) How large it grows
uniform float size; // = 1.0
// @range(0, 1) How far the picture is spun as it is drawn in
uniform float spin; // = 0.6
// @range(0.2, 1) How brightly the ring glows
uniform float glow; // = 0.7
// @color The glowing ring
uniform vec3 ring; // = vec3(1.0, 0.56, 0.22)

float chance(vec2 at) {
  uvec2 v = uvec2(ivec2(at) + 4096) * uvec2(1597334677u, 3812015801u);
  uint n = (v.x ^ v.y) * 1597334677u;
  return float((n ^ (n >> 15u)) >> 8u) / 16777215.0;
}
// slow noise that comes round again every `round_` along x
float noise(vec2 p, float round_) {
  vec2 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  vec2 x = mod(vec2(i.x, i.x + 1.0), round_);
  return mix(mix(chance(vec2(x.x, i.y)), chance(vec2(x.y, i.y)), f.x), mix(chance(vec2(x.x, i.y + 1.0)), chance(vec2(x.y, i.y + 1.0)), f.x), f.y);
}
vec2 mirror(vec2 v) { return 1.0 - abs(1.0 - mod(v, 2.0)); }

vec2 spun(vec2 p, float a) {
  return mirror(vec2(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a)) / vec2(ratio, 1.0) + center);
}

// the light of the disc where a ray goes through it, and how much of what lies behind it holds back; `fine` is how much of its
// finest bands can be drawn at this size
vec4 disc(vec3 at, vec3 ray, float fine) {
  float r = length(at);
  if (r < 2.4 || r > 8.0) return vec4(0.0);
  float a = atan(at.z, at.x) / 6.2831853 + 0.5, turn = progress * 9.0 / pow(r, 1.5) * 3.0;
  float bands = noise(vec2((a + turn) * 6.0, r * 2.6), 6.0) * 0.6 + noise(vec2((a + turn) * 18.0, r * 7.0), 18.0) * 0.4 * fine + 0.2 * (1.0 - fine);
  float thick = smoothstep(2.4, 3.1, r) * pow(1.0 - smoothstep(2.6, 8.0, r), 1.5) * (0.12 + 1.9 * bands * bands);
  // the side that comes towards the eye is the brighter one
  float towards = 1.0 + 0.38 * dot(normalize(vec3(-at.z, 0.0, at.x)), -ray);
  float heat = thick * towards * towards;
  vec3 light = mix(ring * ring, mix(ring, vec3(1.0), 0.72), smoothstep(0.15, 1.1, heat));
  return vec4(light * heat * 2.0, clamp(thick * 1.3, 0.0, 0.9));
}

vec4 transition(vec2 uv) {
  vec2 frame = vec2(ratio, 1.0), p = (uv - center) * frame;
  float t = clamp(progress, 0.0, 1.0);
  float open = smoothstep(0.0, 0.5, t) * smoothstep(1.0, 0.5, t);
  if (open <= 0.0) return t < 0.5 ? getFromColor(uv) : getToColor(uv);
  float r = max(length(p), 1e-4);
  // the edge of the dark, as wide as rays are caught that would have gone 2.6 of its own sizes past it
  float dark = 0.2 * size * open * min(1.0, 1.2 * ratio), unit = dark / 2.6;

  // the picture, bent as by a lens, then spun and drawn in, most where it is nearest
  float lens = dark * dark * 2.2;
  float to_ = r - lens / max(r, dark * 0.6);
  float near = open * exp(-r * 3.0 / (0.6 + 0.4 * size));
  // the one is wound up all through, and the other comes already wound and is let go
  float turned = t + 0.5 * (t < 0.5 ? open : 2.0 - open), wound = spin * 13.0 * near;
  float pulled = abs(to_) * (1.0 + 1.4 * near) + 0.25 * open * near;
  vec2 way = p / r * sign(to_);
  // the next shot comes out from behind the hole
  float far = length(max(center, 1.0 - center) * frame);
  float front = dark * 0.9 + (far + 0.2) * smoothstep(0.44, 0.8, t), soft = 0.05 + 0.25 * open;
  float m = smoothstep(front + 0.001, front - soft, r) * smoothstep(0.42, 0.5, t);
  vec4 c = mix(getFromColor(spun(way * pulled, wound * turned)), getToColor(spun(way * pulled, wound * (turned - 2.0))), m);
  c.rgb *= 1.0 - 0.75 * open * smoothstep(dark * 3.2, dark, r);

  // the ray, in sizes of the hole, with the disc nearly on edge
  if (r < unit * 9.6) {
    float lean = 0.17, turn = -0.32;
    vec2 q = vec2(p.x * cos(turn) - p.y * sin(turn), p.x * sin(turn) + p.y * cos(turn)) / unit;
    vec3 x = vec3(q, 9.5), v = vec3(0.0, 0.0, -1.0);
    vec2 s = vec2(cos(lean), sin(lean));
    x.yz = vec2(x.y * s.x + x.z * s.y, x.z * s.x - x.y * s.y);
    v.yz = vec2(v.y * s.x + v.z * s.y, v.z * s.x - v.y * s.y);
    vec3 whirl = cross(x, v);
    float h2 = dot(whirl, whirl), held = 1.0;
    vec3 light = vec3(0.0);
    int times = 0;
    float fine = smoothstep(0.12, 0.03, fwidth(uv.y) / unit);
    for (int i = 0; i < 56; i++) {
      float d2 = dot(x, x), d = sqrt(d2), step_ = clamp(0.16 * d, 0.08, 1.6);
      if (d < 1.0) break;
      if (d > 10.0 && dot(x, v) > 0.0 || held < 0.03) break;
      v -= 1.5 * h2 * x / (d2 * d2 * d) * step_;
      vec3 next = x + v * step_;
      // a third time through it is a line too thin to draw, so that one is drawn below
      if (next.y * x.y < 0.0 && times++ < 2) {
        vec4 one = disc(mix(x, next, x.y / (x.y - next.y)), normalize(v), fine) * (times < 2 ? 1.0 : smoothstep(1.02, 1.09, r / dark));
        light += held * one.rgb;
        held *= 1.0 - one.a;
      }
      x = next;
    }
    float fade = smoothstep(9.6, 8.0, r / unit) * smoothstep(0.0, 0.12, open);
    float dot_ = fwidth(uv.y), edge = abs(r / dark - 1.015) / max(0.014, 0.8 * dot_ / dark);
    // the hole is as solid as the shot was where it opened, whatever of it is bent to here
    float whole = mix(getFromColor(center).a, getToColor(center).a, smoothstep(0.42, 0.5, t)), beyond = smoothstep(dark - dot_, dark + dot_, r);
    c.rgb *= beyond;
    c.a = mix(whole, c.a, beyond);
    light += held * mix(ring, vec3(1.0), 0.6) * 0.9 * exp(-edge * edge);
    c.rgb = c.rgb * mix(1.0, held, fade) + (1.0 - exp(-light * glow * 1.7)) * fade * whole;
    c.a = max(c.a, whole * (1.0 - held) * fade);
    c.a = max(c.a, max(c.r, max(c.g, c.b)));
  }
  // the glow about it all
  float halo = dark * dark / (r * r + dark * dark * 0.4);
  c.rgb += ring * glow * 0.35 * halo * open * c.a * smoothstep(dark * 0.9, dark * 1.3, r);
  c.rgb = min(c.rgb, vec3(c.a));
  return c;
}
