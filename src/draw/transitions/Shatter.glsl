// Name: Shatter
// Author: Cutup
// Group: In 3D
// The shot is a sheet of glass. Each of its pieces is all that lies nearest to one of a scatter of points, and flies as a plane of
// its own, which a ray from the eye meets and turns back into a place on the sheet.
// @spot Where it is hit
uniform vec2 hit; // = vec2(0.5, 0.55)
// @range(3, 8, 1) How many pieces there are from the bottom to the top
uniform float pieces; // = 6.0
// @range(0, 1) How wildly the pieces tumble
uniform float tumble; // = 0.5
// @range(0, 1) How far they fall as they fly
uniform float fall; // = 0.3
// @range(0, 1) How brightly the glass and its edges catch the light
uniform float shine; // = 0.6

const float FAR = 1.6;
const vec3 LIGHT = vec3(-0.451, 0.601, 0.660);
vec2 half_, struck, count;
float cell, reach, crack;

vec4 chance(vec2 at) {
  uvec4 v = uvec4(ivec4(at, at.x + 7.0 * at.y, 9.0)) * 1664525u + 1013904223u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  v ^= v >> 16u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  return vec4(v >> 8u) / 16777215.0;
}
// the middle of a piece: they are smaller about where it was hit
vec2 siteOf(vec2 at, vec4 any) {
  vec2 d = (at + 0.5 + (any.xy - 0.5) * 0.84) * cell - 0.5 * count * cell - struck;
  return struck + d * mix(0.35, 1.0, smoothstep(0.0, 0.6, length(d)));
}
vec2 mirror(vec2 v) { return 1.0 - abs(1.0 - mod(v, 2.0)); }
vec4 sheet(vec2 q) { return getFromColor(mirror(q / (2.0 * half_) + 0.5)); }
// a studio: one long lamp above, one at the side, and a pale floor
float studio(vec3 d) {
  float lamp = smoothstep(0.32, 0.5, d.y) * smoothstep(0.86, 0.66, d.y) * smoothstep(0.75, 0.35, abs(d.x + 0.15));
  return lamp + 0.7 * smoothstep(0.45, 0.6, d.x) * smoothstep(0.9, 0.75, d.x) + 0.12 * smoothstep(0.2, -0.8, d.y);
}

struct Piece { float t; vec2 q; float edge; vec2 out_; vec3 n, across, up; float cover; float loose; };

// how far a place is inside its piece, and which way its nearest edge lies, or less than nothing where it is in another
vec3 inside(vec2 at, vec2 site, vec2 q) {
  vec3 best = vec3(0.0, 0.0, 9.0);
  for (int i = 0; i < 25; i++) {
    // from the middle outwards, as most are found to be outside by those next to it
    vec2 by = vec2((i + 2) % 5, ((i + 10) / 5) % 5) - 2.0;
    by = mix(by, -by, float(i & 1));
    vec2 other = at + by;
    if (by == vec2(0.0) || any(lessThan(other, vec2(0.0))) || any(greaterThanEqual(other, count))) continue;
    vec2 to = siteOf(other, chance(other)) - site;
    float far = max(length(to), 1e-4), e = 0.5 * far - dot(q - site, to) / far;
    if (e < best.z) best = vec3(to / far, e);
    if (e < 0.0) return best;
  }
  // the sheet itself ends a little outside of the frame
  vec2 left = half_ + 0.03 - abs(q);
  if (min(left.x, left.y) < best.z) best = left.x < left.y ? vec3(sign(q.x), 0.0, left.x) : vec3(0.0, sign(q.y), left.y);
  return best;
}

vec4 glass(Piece one, vec3 ray) {
  float cracked = smoothstep(0.0, 0.08, crack - length(one.q - struck));
  float bevel = (1.0 - smoothstep(0.0, 0.016, one.edge)) * cracked;
  vec3 n = normalize(one.n + 0.9 * bevel * (one.across * one.out_.x + one.up * one.out_.y));
  vec2 bent = -one.out_ * bevel * 0.05;
  vec4 c = sheet(one.q + bent);
  // the colours part in the worn edge, as in a prism
  if (bevel > 0.0) { c.r = min(sheet(one.q + bent * 0.4).r, c.a); c.b = min(sheet(one.q + bent * 1.7).b, c.a); }
  float faced = abs(dot(n, ray)), loose = max(one.loose, bevel);
  if (n.z < 0.0) n = -n;
  float light = mix(1.0, 0.42 + 0.88 * max(dot(n, LIGHT), 0.0), loose);
  float back = pow(1.0 - faced, 5.0), mirrored = studio(reflect(ray, n));
  vec3 lit = c.rgb * light + c.a * loose * shine * vec3(0.93, 0.98, 1.0) * mirrored * (0.35 + back + 0.9 * bevel);
  lit += c.a * bevel * shine * vec3(0.10, 0.16, 0.18);
  return vec4(clamp(lit, 0.0, c.a), c.a) * one.cover;
}

vec4 transition(vec2 uv) {
  half_ = 0.5 * vec2(ratio, 1.0);
  struck = (hit - 0.5) * 2.0 * half_;
  // smaller in a narrow frame, where there would be few of them
  cell = min(1.0, 0.5 + 0.5 * ratio) / pieces;
  count = ceil(2.0 * half_ / cell - 0.01);
  reach = length(half_ + abs(struck));
  crack = reach * 1.2 * (1.0 - pow(1.0 - clamp(progress / 0.3, 0.0, 1.0), 2.0)) * step(1e-6, progress);
  vec2 p = (uv - 0.5) * 2.0 * half_;
  float dot_ = fwidth(uv.y);
  vec3 eye = vec3(0.0, 0.0, FAR), d = vec3(p, -FAR), ray = normalize(d);
  Piece near, next;
  near.t = next.t = 9.0;
  near.cover = next.cover = 0.0;
  float shadow = 1.0;
  for (int i = 0; i < 144; i++) {
    vec2 at = vec2(i % int(count.x), i / int(count.x));
    if (at.y >= count.y) break;
    vec4 any = chance(at);
    vec2 site = siteOf(at, any), from = site - struck;
    float far = length(from), begins = 0.13 + 0.24 * far / reach + 0.05 * any.z;
    float t = max(progress - begins, 0.0) / (0.86 + 0.13 * any.y - begins);
    float z = FAR * t * (0.12 + 0.84 * t * t);
    if (z > 0.94 * FAR) continue;
    // out from where it was hit, and a little anyhow
    vec2 go = from / max(far, 0.05) * (0.2 + 0.2 * any.w) + (any.xw - 0.5) * 0.24;
    vec3 c = vec3(site + go * t - vec2(0.0, fall * t * t), z);
    float wide = 1.45 * cell, grown = FAR / (FAR - z), most = FAR / max(FAR - z - (t > 0.0 ? wide : 0.0), 0.02);
    if (t > 0.0) {
      float lies = length(p - c.xy - vec2(0.10, -0.16) * z) / (0.9 * cell * (1.0 + z));
      shadow *= 1.0 - 0.5 * smoothstep(1.0, 0.0, lies) * smoothstep(0.0, 0.15, t) * smoothstep(0.9, 0.3, t);
    }
    vec2 off = p - c.xy * grown;
    if (dot(off, off) > wide * wide * most * most) continue;
    // turned about an axis of its own that lies in the sheet, and in it
    float loose = smoothstep(0.0, 0.25, crack - far - 0.1);
    float spin = (loose * 0.05 + t * (1.0 + 6.0 * tumble)) * (any.y < 0.5 ? -1.0 : 1.0) * (0.5 + any.z);
    float way = 6.2831853 * any.w, roll = t * tumble * 2.5 * (any.x - 0.5);
    vec3 axis = vec3(cos(way), sin(way), 0.0), k = vec3(-axis.y, axis.x, 0.0);
    float co = cos(spin), si = sin(spin);
    vec3 n = vec3(axis.y * si, -axis.x * si, co), kk = vec3(k.xy * co, si);
    vec3 across = axis * axis.x + kk * k.x, up = axis * axis.y + kk * k.y;
    vec2 r = vec2(cos(roll), sin(roll));
    vec3 a2 = across * r.x + up * r.y, u2 = up * r.x - across * r.y;
    float faced = dot(d, n);
    if (abs(faced) < 0.02) continue;
    float s = dot(c - eye, n) / faced;
    if (s <= 0.0 || s >= next.t) continue;
    vec3 x = eye + d * s - c;
    // one that still lies in its place is not moved by so much as a rounding
    vec2 q = loose > 0.0 ? site + vec2(dot(x, a2), dot(x, u2)) : p;
    vec3 in_ = inside(at, site, q);
    if (in_.z < 0.0) continue;
    float soft = 1.2 * dot_ * s / max(abs(faced) / length(d), 0.15);
    Piece one = Piece(s, q, in_.z, in_.xy, n, a2, u2, mix(1.0, smoothstep(0.0, soft, in_.z), loose) * smoothstep(0.94, 0.86, z / FAR), loose);
    if (s < near.t) { next = near; near = one; } else next = one;
  }
  vec4 c = getToColor(uv);
  c.rgb *= mix(1.0, shadow, smoothstep(1.0, 0.85, progress));
  if (next.cover > 0.0) { vec4 g = glass(next, ray); c = g + c * (1.0 - next.cover); }
  if (near.cover > 0.0) { vec4 g = glass(near, ray); c = g + c * (1.0 - near.cover); }
  return c;
}
