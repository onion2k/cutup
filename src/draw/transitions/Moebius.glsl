// Name: Moebius strip
// Author: Cutup
// Group: Space and illusions
// The shot is part of a band with no end, which at first is flat. It curls to a ring that has half a turn in it, so that it has one side
// alone. The pictures run along it, and once round, on what was its back, is the next shot. Then it is flat again.
// @range(0, 1) How far we swing about it
uniform float swing; // = 0.5
// @range(0, 1) How glossy it is
uniform float gloss; // = 0.6
// @color What is behind it
uniform vec3 backdrop; // = vec3(0.10, 0.13, 0.22)

const float PI = 3.14159265, THICK = 0.022;
float curl, wide, far;
vec3 found;

// the band in its own measure: how far off it a place is, and in `found` how far round, how far across, and on which side
float band(vec3 p) {
  float x = curl * p.x, z = 1.0 + curl * p.z;
  far = length(vec2(x, z));
  float out_ = (curl * dot(p.xz, p.xz) + 2.0 * p.z) / (far + 1.0), a = atan(x, z + 1e-6);
  vec2 turn = vec2(cos(0.5 * a), sin(0.5 * a));
  float off = out_ * turn.x - p.y * turn.y;
  found = vec3(a, out_ * turn.y + p.y * turn.x, off);
  vec2 d = vec2(abs(off) - THICK, abs(found.y) - wide);
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}
vec2 mirror(vec2 v) { return 1.0 - abs(1.0 - mod(v, 2.0)); }
// a studio: a soft light above, a long one at the side
float studio(vec3 r) {
  vec2 q = r.xy / max(r.z + 0.35, 0.05);
  return 0.9 * smoothstep(0.75, 0.2, abs(q.y - 1.0)) * smoothstep(1.6, 0.5, abs(q.x + 0.3)) * smoothstep(-0.3, 0.2, r.z) + 0.5 * smoothstep(0.35, 0.0, abs(r.x - 0.75));
}

vec4 transition(vec2 uv) {
  float t = clamp(progress, 0.0, 1.0);
  if (t <= 0.0) return getFromColor(uv);
  if (t >= 1.0) return getToColor(uv);
  float on = smoothstep(0.0, 0.34, t) * smoothstep(1.0, 0.66, t), run = smoothstep(0.12, 0.88, t), solid = mix(getFromColor(uv).a, getToColor(uv).a, smoothstep(0.4, 0.6, t));
  curl = on / 0.85;
  wide = 0.5 + 0.02 * (1.0 - smoothstep(0.0, 0.1, on));
  vec2 frame = vec2(ratio, 1.0), p = (uv - 0.5) * frame - vec2(0.0, 0.07 * on);
  float eye = 1.6, back = eye + on * 1.6 / min(1.0, 0.75 * ratio);
  // about the middle of the ring, once there is one
  vec2 a = on * vec2(0.45 + 0.35 * sin(5.0 * t), (1.3 * t - 0.65) * 2.0 * swing);
  mat3 turn = mat3(cos(a.y), 0.0, -sin(a.y), 0.0, 1.0, 0.0, sin(a.y), 0.0, cos(a.y)) * mat3(1.0, 0.0, 0.0, 0.0, cos(a.x), -sin(a.x), 0.0, sin(a.x), cos(a.x));
  vec3 hub = vec3(0.0, 0.0, -0.85 * on), o = turn * (vec3(0.0, 0.0, back) - hub * (1.0 - on)) + hub, d = turn * normalize(vec3(p, -eye));

  float z = 0.0, dot_ = fwidth(uv.y) / eye, by = 0.0, near = 1e3, best = z, end = back + 2.6;
  z = max(back - 2.2, 0.0) * step(0.5, on);
  for (int i = 0; i < 50; i++) {
    by = band(o + d * z);
    if (by < near * max(z, 0.1)) { near = by / max(z, 0.1); best = z; }
    if (by < 0.5 * dot_ * z || z > end) break;
    // near the axis the band turns the faster
    z += by * clamp(0.25 + 0.6 * far, 0.3, 0.75);
  }
  float glow = exp(-2.2 * length(p + vec2(0.1, -0.1)));
  vec3 behind = backdrop * (0.35 + 1.5 * glow) * solid;
  float cover = smoothstep(1.6 * dot_, 0.6 * dot_, near);
  vec3 q = o + d * best;
  by = band(q);
  vec3 f = found;
  if (cover <= 0.0) return vec4(min(behind, solid), solid);
  vec2 e = vec2(0.002, 0.0);
  vec3 n = vec3(band(q + e.xyy), band(q + e.yxy), band(q + e.yyx)) - by;
  n /= max(length(n), 1e-6);

  // the back is a lap farther on, and the other way up there
  float lap = f.x + 2.0 * PI * run + (f.z < 0.0 ? 2.0 * PI : 0.0), across = f.z < 0.0 ? -f.y : f.y;
  lap = mod(lap + PI, 4.0 * PI) - PI;
  float long_ = 1.0 / max(curl, 1e-3), second = smoothstep(0.8, 1.2, lap / PI) * (1.0 - smoothstep(2.8, 3.0, lap / PI));
  vec4 c = mix(getFromColor(mirror(vec2(lap * long_, across) / frame + 0.5)), getToColor(mirror(vec2((lap - 2.0 * PI) * long_, across) / frame + 0.5)), second);
  // the cut edge is white
  c.rgb = mix(c.rgb, vec3(0.92) * c.a, on * smoothstep(0.96, 0.9, abs(f.z) / THICK) * smoothstep(0.02, 0.0, wide - abs(f.y) - 0.01));
  vec3 r = reflect(d, n);
  float fresnel = 0.05 + 0.95 * pow(1.0 - clamp(dot(n, -d), 0.0, 1.0), 5.0);
  float day = 0.42 + 0.75 * max(dot(n, vec3(-0.3, 0.55, 0.78)), 0.0);
  vec3 look = c.rgb * day + c.a * gloss * (studio(r) * (0.6 + fresnel) + backdrop * fresnel);
  look = mix(c.rgb, look, on);
  return mix(vec4(min(behind, solid), solid), vec4(min(look, c.a), c.a), cover);
}
