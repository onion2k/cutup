// Name: Gemstone
// Author: Cutup
// Group: In 3D
// A cut diamond is where forty half spaces meet, so a ray needs no steps, only the nearest of its planes. It is thrown about inside
// until it comes out, and each colour comes out its own way. At both ends its flat top is the frame, with the shot lying on it.
// @range(0, 1) How much fire it has
uniform float fire; // = 0.6
// @range(0, 1) How far it tilts
uniform float tilt; // = 0.6
// @range(0, 1) How bright the lamps are
uniform float sparkle; // = 0.6
// @color The room it lies in
uniform vec3 room; // = vec3(0.07, 0.08, 0.13)

vec2 mirror(vec2 v) { return 1.0 - abs(1.0 - mod(v, 2.0)); }
mat2 turned(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
// where a ray goes into the stone and where it leaves it, and which way the plane faces at each
vec2 stone(vec3 x, vec3 v, out vec3 into, out vec3 from) {
  vec2 hit = vec2(-1e3, 1e3);
  into = from = vec3(0.0, 0.0, 1.0);
  float top = (0.297 - x.z) / (abs(v.z) < 1e-4 ? 1e-4 : v.z);
  if (v.z < 0.0) hit.x = top; else hit.y = top;
  for (int i = 0; i < 16; i++) {
    float a = float(i) * 0.39269908;
    vec2 e = vec2(cos(a), sin(a));
    // how steep each is and how far out: the large ones above and below, and the small ones between them
    bool large = (i & 1) == 0;
    vec3 flat_ = large ? vec3(0.559, 0.656, 0.656) : vec3(0.342, 0.682, 0.695), up = large ? vec3(0.829, -0.755, -0.755) : vec3(0.940, 0.731, -0.719);
    vec3 out_ = large ? vec3(0.559, 0.656, 0.656) : vec3(0.477, 0.682, 0.695);
    vec3 slant = flat_ * dot(v.xy, e) + up * v.z, d = (out_ - flat_ * dot(x.xy, e) - up * x.z) / mix(slant, vec3(1e-4), lessThan(abs(slant), vec3(1e-4)));
    for (int j = large ? 1 : 0; j < 3; j++) {
      if (slant[j] < 0.0 && d[j] > hit.x) { hit.x = d[j]; into = vec3(e * flat_[j], up[j]); }
      if (slant[j] > 0.0 && d[j] < hit.y) { hit.y = d[j]; from = vec3(e * flat_[j], up[j]); }
    }
  }
  return hit;
}

vec4 transition(vec2 uv) {
  float t = clamp(progress, 0.0, 1.0);
  if (t <= 0.0) return getFromColor(uv);
  if (t >= 1.0) return getToColor(uv);
  vec2 frame = vec2(ratio, 1.0), p = (uv - 0.5) * frame;
  float off = smoothstep(0.0, 0.42, t) * smoothstep(1.0, 0.58, t), whole = length(frame) * 0.96;
  float zoom = whole * pow(0.48 * min(ratio, 1.0) / whole, off), dot_ = fwidth(p.y) / zoom;
  p /= zoom;
  float spin = 1.5707963 * smoothstep(0.0, 1.0, t), lean = tilt * 0.75 * off;
  mat2 a = turned(-spin), b = turned(lean * sin(t * 6.2831853 + 0.9)), c = turned(lean * cos(t * 6.2831853 + 0.9));
  vec3 x = vec3(p, 3.0), v = vec3(0.0, 0.0, -1.0), into, from;
  x.yz = b * x.yz; v.yz = b * v.yz;
  x.xz = c * x.xz; v.xz = c * v.xz;
  x.xy = a * x.xy; v.xy = a * v.xy;
  vec2 hit = dot(p, p) < 1.1 ? stone(x, v, into, from) : vec2(0.0);
  float solid = mix(getFromColor(uv).a, getToColor(uv).a, smoothstep(0.4, 0.6, t)), edge = smoothstep(0.0, 6.0 * dot_, hit.y - hit.x);
  vec3 behind = room * (1.5 * exp(-1.3 * dot(p, p) * 0.5) + 0.25) * solid, look = behind;
  if (edge > 0.0) {
    x += v * hit.x;
    vec3 way = reflect(v, into), n, unused, sum = vec3(0.0);
    vec2 flat_ = turned(t < 0.5 ? 0.0 : 1.5707963) * x.xy * whole / frame;
    vec4 shot = t < 0.5 ? getFromColor(mirror(flat_ + 0.5)) : getToColor(mirror(flat_ + 0.5));
    float sent = 0.04 + 0.96 * pow(1.0 - abs(dot(v, into)), 5.0), lying = into.z > 0.99 ? smoothstep(0.45, 0.0, off) : 0.0;
    vec3 q = refract(v, into, 1.0 / 2.42), mark = into;
    for (int i = 0; i < 4; i++) {
      hit = stone(x + q * 1e-3, q, unused, n);
      x += q * (hit.y + 1e-3);
      mark += n * float(i + 2);
      if (dot(q, n) < 0.41) break;
      q = reflect(q, n);
    }
    // each way through the stone has a side of its own of the two shots, and goes over to the other in its own time
    float any = fract(dot(floor(mark * 40.0 + 0.5), vec3(0.137, 0.317, 0.219))), other = smoothstep(-0.06, 0.06, t - 0.3 - 0.4 * any);
    for (int i = 0; i < 3; i++) {
      vec3 o = refract(q, -n, 2.42 + (float(i) - 1.0) * 0.24 * fire);
      if (dot(o, o) < 0.5) o = q;
      vec2 at = mirror(0.5 + 0.3 * o.xy + 0.4 * x.xy);
      float lamp = smoothstep(0.90, 0.97, dot(o, normalize(vec3(-0.5, 0.6, 0.65)))) + smoothstep(0.93, 0.98, dot(o, normalize(vec3(0.7, 0.1, 0.7)))) + smoothstep(0.95, 0.99, dot(o, normalize(vec3(-0.1, -0.8, 0.6))));
      sum[i] = mix(getFromColor(at)[i], getToColor(at)[i], other) * (0.7 + 0.8 * smoothstep(-0.2, 0.8, o.z)) + sparkle * 1.4 * lamp * solid;
    }
    sum += sent * (0.25 + sparkle * 2.0 * smoothstep(0.85, 0.95, dot(way, normalize(vec3(-0.4, 0.5, 0.75))))) * solid;
    look = mix(behind, mix(sum, shot.rgb, lying), edge);
  }
  return vec4(min(look, solid), solid);
}
