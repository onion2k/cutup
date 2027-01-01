// Name: Endless zoom
// Author: Cutup
// Group: Space and illusions

// @range(0, 3, 1) How many more times it falls through both shots
uniform float falls; // = 1.0
// @range(0.25, 0.65) How large each picture is in the one that holds it
uniform float inner; // = 0.42
// @range(0, 1) How far it winds itself into a spiral
uniform float twist; // = 1.0
// @range(0, 1) How bright the frames are
uniform float shine; // = 0.6
// @color The colour of the frames
uniform vec3 frame; // = vec3(1.0, 0.86, 0.62)

const float PI = 3.14159265;

vec4 look(vec2 z, float deep, float fall, float wind, vec2 pole, float open, float dot_) {
  // Both shots lie in each other by turns, so a way round the middle that comes out two pictures deeper meets with no seam. The
  // winding ends in a pole: with it at the middle there is none, and as it goes off all of the picture is one spiral.
  vec2 w = z - pole;
  float zz = max(dot(z, z), 1e-9), ww = max(dot(w, w), 1e-9);
  vec2 q = vec2(dot(z, w), z.y * w.x - z.x * w.y);
  float turn = pole == vec2(0.0) ? 0.0 : atan(q.y, q.x), far = pole == vec2(0.0) ? 0.0 : 0.5 * log(zz / ww);
  float a = wind * far;
  vec2 f = mat2(cos(a), sin(a), -sin(a), cos(a)) * z;
  float grown = -wind * turn;
  // How much finer it is here than on the screen, which says how wide to read.
  vec2 bent = vec2(1.0, 0.0) + (pole == vec2(0.0) ? vec2(0.0) : wind * vec2(q.y, ww - q.x) / ww);
  vec2 half_ = 0.5 * vec2(ratio, 1.0);
  vec2 m = abs(f) / half_;
  float size = log(max(max(m.x, m.y), 1e-7)) + grown - fall * deep;
  float level = floor(-size / deep);
  float scale = exp(grown + (level - fall) * deep);
  vec2 p = f * scale;
  vec2 at = p / (2.0 * half_) + 0.5;
  float blur = dot_ * scale * length(bent);
  bool new = mod(level, 2.0) > 0.5;
  vec4 c = vec4(0.0);
  vec2 g = 0.25 * blur / vec2(ratio, 1.0);
  for (int i = 0; i < 4; i++) {
    vec2 o = at + g * (vec2(i & 1, i >> 1) * 2.0 - 1.0);
    c += 0.25 * (new ? getToColor(o) : getFromColor(o));
  }
  // The frame about each: a bevel, lit from above and to the left, and the shade it throws into the picture it holds.
  vec2 edge = half_ - abs(p);
  float in_ = min(edge.x, edge.y);
  float wide = 0.014 * open;
  bool side = edge.x < edge.y;
  vec2 n = side ? vec2(sign(p.x), 0.0) : vec2(0.0, sign(p.y));
  float light = 0.5 + 0.5 * dot(n, vec2(0.6, -0.8));
  float round_ = in_ / max(wide, 1e-5);
  float bar = 1.0 - smoothstep(wide - blur, wide + blur, in_);
  c.rgb *= 1.0 - 0.6 * open * exp(-max(in_ - wide, 0.0) / 0.035);
  float gleam = pow(max(1.0 - abs(round_ - 0.45) * 1.6, 0.0), 2.0);
  vec3 metal = frame * (0.25 + 0.75 * light * shine) + shine * gleam * (0.3 + 0.9 * light);
  c.rgb = mix(c.rgb, min(metal, 1.0) * c.a, bar * min(open * 4.0, 1.0));
  // And its light upon the picture that holds it.
  float hole = max(m.x, m.y) * exp(grown + (level - fall + 1.0) * deep) - 1.0;
  c.rgb += c.rgb * frame * shine * 0.8 * open * exp(-max(hole, 0.0) / 0.05);
  // Far down it grows light, or it would be a crowd of dots.
  float down = exp(-dot(z, z) / 0.0009) * open;
  c.rgb = mix(c.rgb, frame * c.a, down * 0.8);
  return vec4(min(c.rgb, c.a), c.a);
}

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  vec2 z = (uv - 0.5) * vec2(ratio, 1.0);
  // Before and after there is no picture in the picture: its place opens from nothing, and closes again.
  float open = smoothstep(0.0, 0.28, p) * (1.0 - smoothstep(0.72, 1.0, p));
  float deep = -log(max(inner * open, 1e-5));
  float s = p * p * p * (p * (p * 6.0 - 15.0) + 10.0);
  float fall = mix(p * p * (3.0 - 2.0 * p), s, 0.4) * (2.0 * floor(falls + 0.5) + 1.0);
  float out_ = smoothstep(0.04, 0.5, p) * (1.0 - smoothstep(0.5, 0.96, p)) * pow(clamp(twist, 0.0, 1.0), 0.4) * 0.985;
  float way = 0.9 - 2.0 * PI * smoothstep(0.1, 0.9, p);
  vec2 pole = out_ * out_ / (1.0 - out_) * vec2(cos(way), sin(way));
  float wind = deep / PI;
  float dot_ = fwidth(uv.y);
  vec4 c = vec4(0.0);
  if (open <= 0.0) return look(z, deep, fall, 0.0, vec2(0.0), 0.0, 0.0);
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(float(i) - 1.5, float((i * 2) % 4 + i / 2) - 1.5) * 0.25;
    c += 0.25 * look(z + o * dot_, deep, fall, wind, pole, open, dot_ * 0.6);
  }
  return c;
}
