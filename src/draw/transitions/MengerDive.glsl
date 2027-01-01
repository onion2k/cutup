// Name: Fractal cube
// Author: Cutup
// Group: Space and illusions
// The shot is a face of a cube that square holes are cut through, and through what they leave, with no end. They open from nothing, the
// camera falls through the largest, and beyond is another such cube, whose holes close as it comes near and leave the next shot.
// @range(0, 1) How far the camera rolls as it falls
uniform float roll; // = 0.5
// @range(0, 1) How thick the mist is
uniform float mist; // = 0.45
// @color The light in there
uniform vec3 lamp; // = vec3(1.0, 0.72, 0.42)

const float BACK = 3.0, NEXT = 5.0, EYE = 1.1;
float opened, closing;

// how far off the nearest wall is: two slabs, less a cross of bars at each of three sizes
float walls(vec3 p) {
  bool last = p.z > 4.0;
  float d = last ? NEXT - p.z : max(-p.z, p.z - BACK), s = 1.0;
  for (float i = 0.0; i < 3.0; i++) {
    vec3 a = vec3(p.xy, p.z + 0.5) * s;
    a = abs(a - floor(a + 0.5));
    float cross_ = min(max(a.x, a.y), min(max(a.y, a.z), max(a.z, a.x)));
    float wide = last ? 1.0 - smoothstep(0.1 * (2.0 - i), 0.8 + 0.1 * (2.0 - i), closing) : smoothstep(0.1 * i, 0.8 + 0.1 * i, opened);
    d = max(d, (wide / 6.0 - cross_) / s);
    s *= 3.0;
  }
  return last ? d : min(d, NEXT - p.z + 0.001);
}
vec2 mirror(vec2 v) { return 1.0 - abs(1.0 - mod(v, 2.0)); }

vec4 transition(vec2 uv) {
  float t = clamp(progress, 0.0, 1.0);
  if (t <= 0.0) return getFromColor(uv);
  if (t >= 1.0) return getToColor(uv);
  opened = smoothstep(0.0, 0.36, t);
  closing = smoothstep(0.66, 1.0, t);
  float on = smoothstep(0.0, 0.3, t) * smoothstep(1.0, 0.72, t), fall = smoothstep(0.04, 0.96, t);
  vec2 frame = vec2(ratio, 1.0), p = (uv - 0.5) * frame;
  float a = roll * 1.5708 * sin(6.2831853 * smoothstep(0.1, 0.9, t)), dot_ = fwidth(uv.y) / EYE;
  vec3 o = vec3(0.05 * on * sin(9.0 * t), 0.05 * on * cos(7.0 * t), mix(-EYE, NEXT - EYE, fall));
  vec3 d = normalize(vec3(p, EYE));
  d.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * d.xy;

  float z = 0.0, by = 0.0;
  for (int i = 0; i < 48; i++) {
    by = walls(o + d * z);
    if (by < 0.4 * dot_ * z || z > 9.0) break;
    z += by;
  }
  vec3 q = o + d * z;
  vec2 e = vec2(max(0.7 * dot_ * z, 2e-4), 0.0);
  vec3 n = vec3(walls(q + e.xyy) - walls(q - e.xyy), walls(q + e.yxy) - walls(q - e.yxy), walls(q + e.yyx) - walls(q - e.yyx));
  n /= max(length(n), 1e-6);

  // each wall has the shot on it, in its own two directions
  vec3 side = abs(n);
  vec2 at = side.z > max(side.x, side.y) ? q.xy : side.x > side.y ? q.zy : q.xz;
  // smaller in there than on the two faces, so that more of them is seen
  at *= 1.0 + step(0.02, min(q.z, NEXT - q.z));
  at = mirror(at / frame + 0.5);
  float second = smoothstep(1.6, 2.4, q.z);
  vec4 c = mix(getFromColor(at), getToColor(at), second);

  // the nearer the walls about a place, the darker it is
  float shut = 1.0;
  for (float i = 1.0; i < 4.0; i++) shut *= clamp(0.3 + 0.7 * walls(q + n * 0.035 * i * i) / (0.035 * i * i), 0.0, 1.0);
  vec3 to = vec3(0.1, 0.16, o.z + 0.5) - q;
  float off = length(to);
  float lit = max(dot(n, to / max(off, 1e-4)), 0.0) / (0.5 + 0.5 * off * off);
  vec3 light = (0.25 + 0.75 * shut) * (vec3(0.50, 0.50, 0.58) + lamp * (1.5 * lit + 0.3 * max(0.0, -n.z)));
  vec3 look = c.rgb * mix(vec3(1.0), light, on);
  float far = 1.0 - exp(-max(z - 1.1, 0.0) * mist * 0.8);
  look = mix(look, lamp * c.a * (0.5 + 0.8 * exp(-3.0 * length(p))), far * on);
  return vec4(min(look, c.a), c.a);
}
