// Name: Ferrofluid
// Author: Cutup
// Group: In 3D
// A liquid that a magnet draws up into spikes. It is a landscape a ray is walked down to, rises where its front has come by, and
// has next to no colour of its own: what is seen in it are lamps and the picture.
// @color The liquid
uniform vec3 color; // = vec3(0.02, 0.022, 0.03)
// @range(5, 14) How many spikes from bottom to top
uniform float spikes; // = 8.0
// @range(0.2, 1) How high they stand
uniform float height; // = 0.7
// @spot Where it wells up
uniform vec2 center; // = vec2(0.5, 0.45)

float risen, many, first, second, in_;
vec2 spot;

float ease(float x) { x = clamp(x, 0.0, 1.0); return x * x * x * (x * (x * 6.0 - 15.0) + 10.0); }
float chance(vec2 at) {
  uvec2 v = uvec2(ivec2(at) + 4096) * uvec2(1597334677u, 3812015801u);
  uint n = (v.x ^ v.y) * 1597334677u;
  return float((n ^ (n >> 15u)) >> 8u) / 16777215.0;
}
vec2 placed(vec2 p) { return 1.0 - abs(1.0 - mod(p / vec2(ratio, 1.0) + 0.5, 2.0)); }

// how high the liquid stands, and under nothing where there is none
float level(vec2 p) {
  vec2 v = p - spot;
  float far = length(v) + 0.05 * sin(v.x * 9.0 + 2.0 * sin(v.y * 7.0)) + 0.03 * sin(v.y * 17.0 + v.x * 11.0);
  in_ = min(first - far, far - second);
  if (in_ < 0.0) return -0.02;
  float pool = 0.05 * sqrt(1.0 - pow(1.0 - min(in_ / 0.09, 1.0), 2.0)), pull = smoothstep(0.02, 0.4, in_);
  vec2 q = p * many, at = vec2(q.x - q.y * 0.57735, q.y * 1.1547), cell = floor(at);
  float sum = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 id = cell + vec2(i & 1, i >> 1), c = vec2(id.x + 0.5 * id.y, id.y * 0.8660254);
    float d = length(vec2(q - c));
    sum += exp(-4.6 * (sqrt(d * d + 0.012) - 0.11)) * smoothstep(0.86, 0.35, d) * (0.7 + 0.3 * sin(6.28 * chance(id) + progress * 9.0));
  }
  return pool + sum * pull * height * 1.9 / many * risen;
}
vec4 picture(vec2 p) { return mix(getFromColor(placed(p)), getToColor(placed(p)), smoothstep(0.45, 0.55, progress)); }

vec4 transition(vec2 uv) {
  risen = ease(progress / 0.35) * ease((1.0 - progress) / 0.35);
  if (risen <= 0.0) return progress < 0.5 ? getFromColor(uv) : getToColor(uv);
  // finer in a narrow frame
  many = spikes / min(1.0, 0.5 + 0.5 * ratio);
  spot = (center - 0.5) * vec2(ratio, 1.0);
  float reach = length(0.5 * vec2(ratio, 1.0) + abs(spot)) + 0.5;
  first = reach * 1.1 * pow(min(progress / 0.5, 1.0), 0.8) - 0.09;
  second = (reach - 0.25) * 1.1 * pow(max(progress - 0.45, 0.0) / 0.55, 1.5) - 0.1;
  float lean = 0.75 * risen, co = cos(lean), si = sin(lean);
  vec3 d = vec3((uv - 0.5) * vec2(ratio, 1.0), -1.6), o = vec3(0.0, -si, co) * (1.6 - 0.35 * risen);
  d = normalize(vec3(d.x, d.y * co - d.z * si, d.y * si + d.z * co));
  float tall = 0.05 + height * 2.0 / many, t = max((o.z - tall) / -d.z, 0.0), flat_ = o.z / -d.z, before = t, gap = 0.0;
  for (int i = 0; i < 48; i++) {
    vec3 p = o + d * t;
    gap = p.z - level(p.xy);
    if (gap < 0.0 || t >= flat_) break;
    before = t;
    t += max(gap * 0.4, 0.002);
  }
  t = min(t, flat_);
  // it has gone in, and the place where is between the last two steps
  for (int i = 0; i < 5; i++) {
    vec3 p = o + d * 0.5 * (before + t);
    if (p.z < level(p.xy)) t = 0.5 * (before + t); else before = 0.5 * (before + t);
  }
  vec2 p = o.xy + d.xy * t, e = vec2(0.002, 0.0), on = o.xy + d.xy * flat_;
  float h = level(p);
  vec2 past = max(abs(on) - 0.5 * vec2(ratio, 1.0), 0.0);
  float dim = mix(1.0, 0.05, risen * smoothstep(0.0, 0.5, length(past)));
  vec4 ground = progress < 0.5 ? getFromColor(placed(on)) : getToColor(placed(on));
  if (h < 0.0) {
    // dark beside the liquid, which stands in the light
    level(on + vec2(-0.04, 0.05));
    return vec4(ground.rgb * (1.0 - 0.55 * risen * smoothstep(-0.07, 0.04, in_)) * dim, ground.a);
  }
  vec3 n = normalize(vec3(h - level(p + e.xy), h - level(p + e.yx), e.x));
  vec3 r = reflect(d, n);
  float glance = 0.06 + 0.94 * pow(1.0 - max(-dot(n, d), 0.22), 5.0);
  vec4 seen = picture(p + r.xy * 0.45);
  float lamp = smoothstep(0.45, 0.7, r.y) * smoothstep(0.98, 0.8, r.y) * smoothstep(0.6, 0.3, abs(r.x));
  lamp += 0.6 * smoothstep(0.5, 0.75, -r.x) * smoothstep(1.0, 0.85, -r.x) * smoothstep(-0.3, 0.1, r.z);
  vec3 lit = color * (0.3 + 0.9 * max(dot(n, vec3(-0.45, 0.56, 0.696)), 0.0));
  lit += seen.rgb * (0.13 + 0.87 * glance) * smoothstep(-0.2, 0.5, r.z) + lamp * (0.6 + glance);
  return vec4(clamp(lit * dim, 0.0, 1.0) * ground.a, ground.a);
}
