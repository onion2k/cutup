// Name: Crystal
// Author: Cutup
// Group: Glass and water
// Levels: on
// @range(0.5, 1.5) How large the crystal is
uniform float size; // = 1.0
// @range(0, 1) How strongly it bends what is behind it
uniform float bend; // = 0.5
// @range(0, 1) How much it sparkles and parts the colours
uniform float fire; // = 0.6
// @range(0, 2) How fast it turns
uniform float speed; // = 1.0

vec2 inside(vec2 at) { return 1.0 - abs(1.0 - mod(at, 2.0)); }
// each face is which way it looks, and how far from the middle it lies: the first half are in front
const int HALF = 17;
const float TABLE = 0.4, HIGH = 0.32, EYE = 2.6;
vec4 faces[34];

vec4 effect(vec2 uv) {
  vec2 wide = vec2(ratio, 1.0), p = (uv - 0.5) * wide / (0.52 * length(wide) * size);
  float dot_ = 1.0 / (0.52 * length(wide) * size * dots.y), t = seconds * speed;
  float a = 0.3 + t * 0.07, b = 0.14 * sin(t * 0.23 + 1.0), d = 0.14 * cos(t * 0.19);
  mat3 turn = mat3(cos(a), sin(a), 0, -sin(a), cos(a), 0, 0, 0, 1) * mat3(1, 0, b, 0, 1, d, -b, -d, 1);
  for (int i = 0; i < 2 * HALF; i++) {
    int k = i % HALF, ring = k == 0 ? 0 : k < 9 ? 1 : 2;
    bool back = i >= HALF;
    // the back is cut otherwise than the front, or the two would lie on each other
    float way = (float(k) + (ring == 2 ? 0.5 : 0.0) + (back ? 0.28 : 0.0)) * 0.7853982;
    float tilt = (back ? 0.7 : 1.0) * (ring == 0 ? 0.0 : ring == 1 ? 0.36 : 0.8 + 0.07 * sin(float(k) * 2.4)), from = ring == 1 ? TABLE : 0.74;
    vec3 n = vec3(sin(tilt) * vec2(cos(way), sin(way)), cos(tilt));
    float far = n.x * n.x + n.y * n.y > 0.0 ? sin(tilt) * from + n.z * (ring == 1 ? HIGH : 0.17) : HIGH;
    if (back) n.z = -n.z;
    faces[i] = vec4(normalize(turn * n), far);
  }
  vec3 eye = vec3(0, 0, EYE), way = normalize(vec3(p, 0) - eye);
  float near = -1e3, leaves = 1e3;
  int face = 0;
  for (int i = 0; i < 2 * HALF; i++) {
    float down = dot(faces[i].xyz, way), to = (faces[i].w - dot(faces[i].xyz, eye)) / (abs(down) < 1e-4 ? 1e-4 : down);
    if (down < 0.0) { if (to > near) { near = to; face = i; } } else leaves = min(leaves, to);
  }
  vec4 c = getColor(uv);
  float cover = smoothstep(0.0, 4.0 * dot_, leaves - near);
  if (cover <= 0.0) return c;

  vec3 at = eye + way * near, up = faces[face].xyz, lamp = normalize(vec3(-0.45, 0.6, 0.66));
  // how near the closest edge of this face is, and which face lies beyond it
  float edge = 1.0;
  vec3 beyond = up;
  for (int i = 0; i < 2 * HALF; i++) {
    if (i == face) continue;
    float e = (faces[i].w - dot(faces[i].xyz, at)) / max(length(cross(faces[i].xyz, up)), 0.05);
    if (e < edge) { edge = e; beyond = faces[i].xyz; }
  }
  vec4 sum = vec4(0.0);
  vec3 flash = vec3(0.0), weights = vec3(0.0);
  float seam = 0.0;
  for (int j = 0; j < 5; j++) {
    float s = float(j) / 4.0, index = 1.0 + strength * (0.12 + 0.5 * bend) * (1.0 + (s - 0.5) * 0.34 * fire);
    vec3 in_ = refract(way, up, 1.0 / index), n = up;
    float far = 1e3, next = 1e3;
    // it leaves by the back, as hardly any light gets to a face in front
    for (int i = HALF; i < 2 * HALF; i++) {
      float down = dot(faces[i].xyz, in_);
      if (down < 1e-3) continue;
      float to = max((faces[i].w - dot(faces[i].xyz, at)) / down, 0.0);
      if (to < far) { next = far; far = to; n = faces[i].xyz; } else next = min(next, to);
    }
    vec3 out_ = refract(in_, -n, index), x = at + in_ * far;
    // what cannot leave is thrown back, and sees the picture from another side
    if (dot(out_, out_) < 0.5) out_ = reflect(in_, n) * vec3(1, 1, -1);
    vec2 to = x.xy + out_.xy * (0.9 + x.z) / max(-out_.z, 0.3) - eye.xy - way.xy * (EYE + 0.9) / -way.z;
    vec4 seen = getSoft(inside(uv + to * 0.52 * length(wide) * size / wide), 1.5 + 0.03 * fire * length(to) * dots.y);
    vec3 w = max(vec3(1.0 - s * 2.2, 1.0 - abs(s - 0.5) * 2.6, s * 2.2 - 1.2), 0.0);
    sum += vec4(seen.rgb * w, seen.a / 5.0);
    weights += w;
    // what is thrown back inside it meets many small lamps, each colour a little further on
    flash += w * pow(0.5 + 0.5 * sin(dot(reflect(in_, n), vec3(8.0, 11.0, 3.0)) + s * 1.3), 14.0);
    seam += smoothstep(0.03, 0.0, next - far) / 5.0;
  }
  vec3 seen = sum.rgb / weights;
  vec3 back = reflect(way, up), rim = reflect(way, normalize(up + beyond));
  float shine = 0.4 * smoothstep(0.8, 1.0, dot(back, lamp)) + 0.1 * smoothstep(0.1, 0.9, back.y);
  float line = smoothstep(0.006 + dot_, 0.003, edge);
  shine += line * (0.12 + 0.88 * pow(max(dot(rim, lamp), 0.0), 3.0)) + 0.16 * seam;
  seen *= 1.0 - strength * 0.3 * (1.0 - up.z) * (1.2 - dot(up, lamp));
  // a star at each corner of the table that catches the lamp
  float star = 0.0;
  for (int i = 1; i < 9; i++) {
    float round_ = (float(i) + 0.5) * 0.7853982;
    vec3 corner = turn * vec3(TABLE / cos(0.3926991) * vec2(cos(round_), sin(round_)), HIGH);
    vec2 off = p - corner.xy * EYE / (EYE - corner.z);
    float glint = pow(0.5 + 0.5 * sin(t * 0.9 + float(i) * 2.4), 8.0);
    star += glint * (0.0012 / (abs(off.x * off.y) * 60.0 + dot(off, off) + 0.0006)) * smoothstep(0.22, 0.0, length(off));
  }
  vec3 light = strength * (shine + fire * (flash / weights * (0.2 + 0.8 * smoothstep(0.1, 0.6, length(at.xy))) + star));
  seen = min(seen, sum.a) + min(light, 1.0) * max(sum.a - seen, 0.0);
  return mix(c, vec4(seen, sum.a), cover);
}
