// Name: Origami
// Author: Cutup
// Group: In 3D
// The shot is a sheet of paper that folds itself to a plane and flies away. All creases run through the nose, so that every part of
// the sheet is a wedge that only turns about that one point: a ray is turned back the same way, and then meets flat paper.
// @range(-1, 1) How far it rolls as it flies, and which way
uniform float roll; // = 0.6
// @range(0, 1) How dark the shadows are
uniform float shadow; // = 0.55
// @color The back of the paper
uniform vec3 paper; // = vec3(0.97, 0.95, 0.91)

const float EYE = 2.2, PI = 3.14159265, Q = 0.3927, W = 0.16;
const vec3 LIGHT = vec3(-0.40, 0.58, 0.71);
float done, near, edge;
mat3 corner, flap, keel, wing, pose;
vec3 away;
// of the nearest paper: where on the sheet that is, and which part of it
vec2 at, laid;
vec3 part;

// a turn about a line through the nose
mat3 crease(float line, float a) {
  vec3 u = vec3(cos(line), sin(line), 0.0), v = vec3(-u.y, u.x, 0.0), w = vec3(0.0, 0.0, 1.0);
  return mat3(u, cos(a) * v + sin(a) * w, cos(a) * w - sin(a) * v) * transpose(mat3(u, v, w));
}
float above(vec2 s, float line) { return s.y * cos(line) - s.x * sin(line); }
vec3 unfold(vec3 v, vec3 which) {
  v = v * pose * vec3(1.0, which.x, 1.0) * keel;
  if (which.y > 0.5) v = v * wing;
  if (which.z == 1.0 || which.z == 2.0) v = v * flap;
  return which.z > 1.0 ? v * corner : v;
}

// how much paper there is on the way of a ray, whose edges are as soft as is asked
float meets(vec3 o, vec3 d, float soft, float least) {
  float most = 0.0;
  near = edge = 1e3;
  o = (o - away) * pose;
  d = d * pose;
  for (float h = 1.0; h > -2.0; h -= 2.0)
    for (float w = 0.0; w < 2.0; w++) {
      vec3 side = vec3(1.0, h, 1.0), o1 = o * side * keel, d1 = d * side * keel;
      if (w > 0.5) { o1 = o1 * wing; d1 = d1 * wing; }
      for (float k = 0.0; k < 4.0; k++) {
        vec3 a = o1, b = d1;
        // what is folded over lies a little higher
        if (k > 0.5) a.z -= 0.003 * (k > 2.5 ? laid.x : k > 1.5 ? laid.x + laid.y : 3.0 * laid.y);
        if (k == 1.0 || k == 2.0) { a = a * flap; b = b * flap; }
        if (k > 1.5) { a = a * corner; b = b * corner; }
        float t = -a.z / (abs(b.z) < 1e-5 ? 1e-5 : b.z);
        if (t < least) continue;
        vec2 s = a.xy + b.xy * t;
        // this part is the wedge between two lines
        float from = k == 0.0 ? 0.0 : k == 2.0 ? 2.0 * Q : 2.0 * (k > 1.5 ? 2.0 : 1.0) * Q - W, to = from + W;
        if (w > 0.5) { from = k == 0.0 ? W : k == 1.0 ? Q : k == 2.0 ? 2.0 * Q + W : 3.0 * Q; to = from + Q - W; }
        float in_ = min(min(above(s, from), -above(s, to)), min(max(ratio, 1.0) - s.x, 0.5 * min(ratio, 1.0) - s.y));
        most = max(most, smoothstep(-soft * t, 0.0, in_));
        // the parts go a hair into each other, so that nothing is seen through a crease
        if (in_ > -5e-4 && t < near) { near = t; at = vec2(s.x, s.y * h); part = vec3(h, w, k); }
        edge = min(edge, abs(in_ / t));
      }
    }
  return most;
}
// what is seen of it, over what is behind
vec4 look(vec3 o, vec3 d, vec4 behind) {
  meets(o, d, 1e-3, 0.0);
  if (near > 1e2) return behind;
  float keep = edge, dark = near;
  vec2 s = at;
  vec3 which = part;
  dark = 1.0 - shadow * done * meets(o + d * dark, LIGHT, 0.01, 0.012);
  edge = keep;
  vec2 uv = ratio > 1.0 ? vec2(1.0 - s.x / ratio, s.y + 0.5) : vec2(s.y / ratio + 0.5, 1.0 - s.x);
  vec4 c = getFromColor(clamp(uv, 0.0, 1.0));
  float faces = -sign(unfold(d, which).z), lit = unfold(LIGHT, which).z * faces;
  if (faces < 0.0) c.rgb = mix(paper * c.a, c.rgb, 0.07);
  float light = 0.42 + 0.82 * max(lit, 0.0) * dark + 0.16 * max(-lit, 0.0);
  c.rgb = min(c.rgb * mix(1.0, light, done), c.a);
  return c;
}

vec4 transition(vec2 uv) {
  float t = clamp(progress, 0.0, 1.0);
  if (t <= 0.0) return getFromColor(uv);
  vec4 c = getToColor(uv);
  if (t >= 1.0) return c;
  done = smoothstep(0.0, 0.16, t);
  float shut = smoothstep(0.34, 0.52, t), fly = smoothstep(0.42, 0.95, t), go = max(t - 0.5, 0.0) * 2.0;
  laid = vec2(smoothstep(0.03, 0.22, t), smoothstep(0.2, 0.4, t));
  corner = crease(2.0 * Q, PI * laid.x);
  flap = crease(Q, PI * laid.y);
  keel = crease(0.0, 1.45 * shut);
  wing = crease(W, -1.35 * shut);
  // from the sheet to the frame, its nose to the right, or up where the frame is tall
  mat3 base = ratio > 1.0 ? mat3(-1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0) : mat3(0.0, -1.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0);
  float long_ = max(ratio, 1.0);
  vec3 middle = vec3(0.5 * long_ + 0.1 * done, 0.0, 0.0), nose = -base[0];
  pose = crease(1.5708, 0.3 * done - 0.75 * fly) * crease(0.0, -0.4 * done - 0.5 * fly) * base * crease(0.0, -roll * 2.8 * fly);
  away = nose * (long_ * 0.5 + 3.3 * go * go - 0.14 * shut) + base * middle + vec3(0.0, 0.0, -0.45 * done) - pose * middle;
  away.y += 0.6 * go * go;

  vec2 p = (uv - 0.5) * vec2(ratio, 1.0);
  vec3 o = vec3(0.0, 0.0, EYE), d = vec3(p, -EYE);
  // its shadow on the next shot, softer the farther off it is
  float back = 1.0 + 0.45 * done;
  c.rgb *= 1.0 - 0.8 * shadow * done * meets(o + d * back, LIGHT, 0.11, 0.0);
  vec3 x = (dFdx(d) + dFdy(d) * 0.5) * 0.35;
  float dot_ = fwidth(uv.y);
  vec4 sum = look(o, d, c);
  // twice more where there is an edge, for that to be smooth
  if (edge < dot_) {
    sum = (sum + look(o, d + x, c) + look(o, d - x, c)) / 3.0;
  }
  return sum;
}
