// Name: Portal
// Author: Cutup
// Group: Space and illusions
// Sparks leave a spinning ring along lines that only just touch it. So each place outside of it is known by where the line through it
// touches the ring and by how far along that it is, and all the sparks there are can be drawn without going through them.
// @spot Where it opens
uniform vec2 center; // = vec2(0.5, 0.5)
// @range(0, 1) How many sparks fly
uniform float sparks; // = 0.6
// @range(0, 1) How much the rim bends what is seen through it
uniform float bend; // = 0.6
// @color The sparks and their light
uniform vec3 fire; // = vec3(1.0, 0.48, 0.12)

float chance(vec2 at) {
  uvec2 v = uvec2(ivec2(at) + 4096) * uvec2(1597334677u, 3812015801u);
  uint n = (v.x ^ v.y) * 1597334677u;
  return float((n ^ (n >> 15u)) >> 8u) / 16777215.0;
}
vec2 mirror(vec2 v) { return 1.0 - abs(1.0 - mod(v, 2.0)); }
float light(vec4 c) { return dot(c.rgb, vec3(0.3, 0.59, 0.11)); }

vec4 transition(vec2 uv) {
  float t = clamp(progress, 0.0, 1.0);
  if (t <= 0.0) return getFromColor(uv);
  if (t >= 1.0) return getToColor(uv);
  vec2 frame = vec2(ratio, 1.0), p = (uv - center) * frame;
  float far = length(max(center, 1.0 - center) * frame), r = max(length(p), 1e-4), a = atan(p.y, p.x);
  float through = smoothstep(0.36, 1.06, t), size = mix(min(1.0, ratio) * (0.3 * smoothstep(0.0, 0.34, t) + 0.05 * t), far * 1.4, through * through);
  float born = smoothstep(0.0, 0.07, t), gone = smoothstep(1.0, 0.8, t), dot_ = fwidth(uv.y);
  size *= 1.0 + 0.012 * sin(a * 5.0 + t * 40.0) + 0.008 * sin(a * 11.0 - t * 63.0);
  float off = r - size;
  vec2 way = p / r;

  // the first shot is drawn towards the rim, and lit by it, more so what in it faces the ring
  float near = born * exp(-max(off, 0.0) * 7.0);
  vec2 q = mirror((p + way * 0.10 * bend * near * near) / frame + center);
  vec4 c = getFromColor(q);
  float stands = clamp((light(c) - light(getFromColor(mirror(q - way * 0.006 / frame)))) * 5.0, -0.8, 1.2);
  c.rgb = c.rgb * (1.0 - 0.5 * born * gone) + (c.rgb + 0.06 * c.a) * fire * 2.6 * near * near * (1.0 + stands);

  // the next one lies some way behind it, and the rim is as thick glass
  float in_ = clamp(r / max(size, 1e-4), 0.0, 1.0), rim = pow(in_, 9.0) * gone;
  float deep = 1.0 + 0.55 * smoothstep(1.0, 0.3, t);
  vec4 to = vec4(0.0);
  for (int i = 0; i < 3; i++) {
    vec4 one = getToColor(mirror(p * (deep - bend * rim * (0.55 + 0.05 * float(i - 1))) / frame + center));
    if (i == 0) to.r = one.r;
    if (i == 1) to.ga = one.ga;
    if (i == 2) to.b = one.b;
  }
  to.rgb = min(to.rgb, to.a) * (1.0 - 0.55 * smoothstep(0.55, 1.0, in_) * gone);
  to.rgb += (to.rgb + 0.12 * to.a) * fire * 1.6 * pow(in_, 14.0) * gone;
  float inside = smoothstep(dot_, -dot_, off) * step(1e-6, size);
  c = mix(c, to, inside);

  vec3 hot = vec3(0.0);
  float flame = exp(-abs(off) * 190.0) + 0.45 * exp(-abs(off + 0.004) * 60.0) + 0.2 * exp(-abs(off) * 16.0);
  hot += fire * flame * (0.9 + 0.4 * sin(a * 3.0 - t * 50.0)) + vec3(1.0, 0.9, 0.7) * exp(-abs(off) * 420.0);
  for (float i = 0.0; i < 5.0; i++) {
    // each lot has a ring and a reach of its own, and falls a little as it flies
    float ring = size * (1.0 - 0.012 * i), long_ = (0.28 + 0.13 * i) * min(1.0, 0.35 + size * 1.6);
    vec2 s = p;
    s.y += 0.5 * max(dot(s, s) - ring * ring, 0.0);
    float l = length(s);
    if (l <= ring) continue;
    float along = sqrt(l * l - ring * ring), many = 46.0 + 22.0 * i;
    float u = ((atan(s.y, s.x) + acos(ring / l)) / 6.2831853 + t * (1.1 + 0.23 * i)) * many, cell = floor(u);
    float id = mod(cell, many), any = chance(vec2(id, i)), life = fract(any * 7.0 + t * (3.0 + 2.0 * any) + 0.2 * i);
    if (chance(vec2(id, i + 20.0)) > 0.25 + 0.75 * sparks) continue;
    float head = long_ * (0.25 + 0.75 * any) * (0.1 + life), tail = head * 0.55;
    float side = (u - cell - 0.3 - 0.4 * fract(any * 31.0)) / many * 6.2831853 * along, wide = 0.0011 + 0.4 * dot_ + 0.002 * (1.0 - life);
    float lit = smoothstep(head - tail, head, along) * smoothstep(head + 0.008, head, along) * (1.0 - life) * smoothstep(0.0, 0.1, life);
    float core = exp(-side * side / (wide * wide));
    hot += lit * (core * mix(fire, vec3(1.0, 0.95, 0.8), 0.25 + 0.5 * core) * 2.6 + fire * 0.35 * exp(-abs(side) * 110.0)) * sparks;
  }
  c.rgb += c.a * (1.0 - exp(-hot * 1.5)) * born * min(1.0, gone * 3.0);
  return vec4(min(c.rgb, c.a), c.a);
}
