// Name: Oil paint
// Author: Cutup
// Group: Drawn and made
// Passes: 4
// Levels: on
// @range(0.006, 0.04) How wide the brush is, as a part of the height
uniform float brush; // = 0.016
// @range(0, 1) How finely faces and edges are painted
uniform float detail; // = 0.6
// @range(0, 1) How thick the paint lies
uniform float thickness; // = 0.55
// @range(0, 1) How rich the colours are
uniform float richness; // = 0.4
// @direction Where the light on the paint comes from
uniform vec2 light; // = vec2(-0.6, 0.8)

const float TAU = 6.283185307179586;

float chance(ivec2 at, uint which) {
  uvec3 v = uvec3(at, which) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return float(v.z >> 8u) / 16777215.0;
}
float noise(vec2 p, uint which) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(chance(i, which), chance(i + ivec2(1, 0), which), f.x), mix(chance(i + ivec2(0, 1), which), chance(i + 1, which), f.x), f.y);
}

// How strongly the picture changes here, and along what: an angle taken twice, as a line has no front and no back, and so
// that many of them can be averaged.
vec4 structure(vec2 uv) {
  float step_ = 0.3 * brush, gap = step_ * dots.y;
  vec2 e = vec2(step_ / ratio, step_);
  vec3 x = vec3(0.0), y = vec3(0.0);
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
    if (i == 0 && j == 0) continue;
    vec3 c = getSoft(uv + vec2(i, j) * e, gap).rgb;
    x += c * float(i) * (j == 0 ? 2.0 : 1.0);
    y += c * float(j) * (i == 0 ? 2.0 : 1.0);
  }
  vec2 twice = vec2(dot(x, x) - dot(y, y), 2.0 * dot(x, y));
  float much = length(twice);
  if (much < 1e-7) return vec4(0.5, 0.5, 0.0, 1.0);
  // what is weak is lifted, or eight bits would lose which way it goes
  float kept = min(1.0, 0.8 * pow(much, 0.3));
  return vec4(0.5 + 0.5 * twice / much * kept, kept, 1.0);
}
// The same, calmed: it goes by what is near, and in an even part by the edges that are far.
vec4 calmed(vec2 uv) {
  vec2 near = vec2(0.0), far = vec2(0.0);
  float much = 0.0, all = 0.0;
  for (int i = 0; i < 16; i++) {
    float k = sqrt((float(i) + 0.5) / 16.0), turn = float(i) * 2.399963;
    vec2 way = vec2(cos(turn) / ratio, sin(turn)) * k;
    float w = exp(-2.0 * k * k);
    vec4 c = getSoft(uv + way * brush * 1.8, brush * dots.y * 0.7);
    near += w * (c.rg - 0.502) * 2.0;
    much += w * c.b;
    all += w;
    far += w * (getSoft(uv + way * brush * 9.0, brush * dots.y * 3.0).rg - 0.502) * 2.0;
  }
  near /= all; far /= all; much /= all;
  // and where there is nothing to follow, the hand wanders
  vec2 p = uv * vec2(ratio, 1.0) * 2.2;
  float hand = TAU * (noise(p, 1u) + 0.5 * noise(p * 2.1, 2u));
  vec2 to = near + 0.35 * far + 0.012 * vec2(cos(hand), sin(hand));
  // across the change is along the edge
  to = -to / max(length(to), 1e-5);
  return vec4(0.5 + 0.5 * to, clamp(much * 1.6, 0.0, 1.0), clamp(length(near) / max(much, 0.02), 0.0, 1.0));
}

struct Stroke { float order, height, body; vec2 from; vec2 way; };
// The strokes of one size about a place. The one that was laid last is what is seen.
void strokes(vec2 p, float cell, uint seed, float finest, inout Stroke top) {
  ivec2 at = ivec2(floor(p / cell));
  for (int i = 0; i < 9; i++) {
    ivec2 id = at + ivec2(i % 3, i / 3) - 1;
    float order = chance(id, seed) + (finest > 0.0 ? 1.0 : 0.0);
    if (order < top.order) continue;
    vec2 c = (vec2(id) + 0.5 + 0.7 * (vec2(chance(id, seed + 1u), chance(id, seed + 2u)) - 0.5)) * cell;
    vec4 s = getColor(clamp(c / vec2(ratio, 1.0), 0.0, 1.0));
    // small ones are only where there is something small to paint
    if (finest > 0.0 && s.b < finest + 0.15 * chance(id, seed + 3u)) continue;
    float turn = 0.5 * atan(s.g - 0.502, s.r - 0.502) + 0.35 * (chance(id, seed + 4u) - 0.5) * (1.3 - s.a);
    vec2 way = vec2(cos(turn), sin(turn)), q = vec2(dot(p - c, way), dot(p - c, vec2(-way.y, way.x))) / cell;
    // its edges and ends are as ragged as the bristles
    float own = 40.0 * order;
    float hair = noise(vec2(q.y * 17.0 + own, q.x * 1.3 + own), 5u);
    float fine = noise(vec2(q.y * 41.0 + own, q.x * 2.5 + own), 6u);
    vec2 size = vec2(1.0 + 0.55 * (hair - 0.5) + 0.25 * (fine - 0.5), 0.40 + 0.1 * noise(vec2(q.x * 3.0, own), 7u));
    vec2 in_ = abs(q) / size;
    // thin where the brush came down, and torn into hairs where it left
    in_.y *= 1.0 + 0.35 * smoothstep(0.3, 1.0, in_.x);
    float body = 1.0 - pow(pow(in_.x, 5.0) + pow(in_.y, 5.0), 0.2);
    if (body <= 0.0) continue;
    // paint is pushed out to the sides, and piles up where the brush was lifted
    float ridge = smoothstep(0.5, 0.9, in_.y) * smoothstep(0.0, 0.14, body);
    float pile = smoothstep(0.2, 0.95, q.x / size.x) * 0.25;
    top.height = 0.38 + smoothstep(0.0, 0.3, body) * (0.42 * (hair - 0.5) + 0.2 * (fine - 0.5) + pile * hair) + 0.16 * ridge + 0.1 * smoothstep(0.0, 0.1, body);
    top.order = order;
    top.body = body;
    top.from = c;
    top.way = way;
  }
}
// The colour, as of eight slices about a place, long along its edges: those that are most even count, so that what is
// flat is flattened and an edge stays one. With it, how high the paint lies.
vec4 painted(vec2 uv) {
  vec2 p = uv * vec2(ratio, 1.0);
  vec4 here = getColor(uv);
  Stroke top = Stroke(-1.0, 0.25, 0.0, p, vec2(1.0, 0.0));
  float cell = brush * 2.4;
  // under all of them is one thin coat, brushed on as well
  vec2 grain = vec2(cos(0.5 * atan(here.g - 0.502, here.r - 0.502)), sin(0.5 * atan(here.g - 0.502, here.r - 0.502)));
  top.height = 0.2 + 0.25 * noise(vec2(dot(p, vec2(-grain.y, grain.x)) / cell * 17.0, dot(p, grain) / cell * 1.3), 8u);
  strokes(p, cell, 11u, 0.0, top);
  strokes(p, cell * mix(0.7, 0.42, detail), 31u, mix(0.55, 0.3, detail), top);
  // one stroke has nearly one colour, that of its middle
  float loose = mix(0.75, 0.2, detail * smoothstep(0.2, 0.75, here.b)) * (top.order < 0.0 ? 0.0 : 1.0);
  vec2 off = top.from - p;
  p += loose * off;
  float turn = 0.5 * atan(here.g - 0.502, here.r - 0.502);
  float reach = brush * mix(0.75, 0.4, detail * here.b);
  vec2 along = vec2(cos(turn), sin(turn)) * reach * (1.0 + here.a), over = vec2(-sin(turn), cos(turn)) * reach / (1.0 + here.a);
  vec4 middle = getFirst(clamp(p / vec2(ratio, 1.0), 0.0, 1.0)), sum = vec4(0.0);
  float weights = 0.0;
  for (int k = 0; k < 8; k++) {
    vec4 mean = middle * 0.5;
    vec3 square = middle.rgb * middle.rgb * 0.5;
    for (int i = 0; i < 4; i++) {
      float angle = (float(k) + (i == 1 ? -0.28 : i == 2 ? 0.28 : 0.0)) * TAU / 8.0;
      float far = i == 0 ? 0.38 : i == 3 ? 1.0 : 0.72;
      vec2 q = p + (along * cos(angle) + over * sin(angle)) * far;
      vec4 c = getFirst(clamp(q / vec2(ratio, 1.0), 0.0, 1.0));
      mean += c;
      square += c.rgb * c.rgb;
    }
    mean /= 4.5;
    float uneven = dot(max(square / 4.5 - mean.rgb * mean.rgb, 0.0), vec3(1.0));
    float w = 1.0 / (1e-3 + pow(uneven * 60.0, 2.0) * 60.0 + uneven);
    sum += mean * w;
    weights += w;
  }
  sum /= weights;
  vec3 c = sum.a > 0.001 ? sum.rgb / sum.a : vec3(0.0);
  // no two loads of the brush are quite the same
  vec3 load = fract(top.order * vec3(97.0, 211.0, 53.0)) - 0.5;
  c *= 1.0 + 0.16 * load.x + 0.05 * load;
  float grey = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = clamp(mix(vec3(grey), c, 1.0 + 0.8 * richness), 0.0, 1.0);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.6 * richness);
  return vec4(c, clamp(top.height, 0.0, 1.0));
}

vec4 effect(vec2 uv) {
  if (pass == 0) return structure(uv);
  if (pass == 1) return calmed(uv);
  if (pass == 2) return painted(uv);
  vec4 c = getColor(uv), was = getFirst(uv);
  // the light comes in low over the paint, as in a gallery
  float d = max(0.0011, 0.75 / dots.y), gap = d * dots.y;
  vec2 e = vec2(d / ratio, d);
  float l = getSoft(uv - vec2(e.x, 0.0), gap).a, r = getSoft(uv + vec2(e.x, 0.0), gap).a;
  float b = getSoft(uv - vec2(0.0, e.y), gap).a, t = getSoft(uv + vec2(0.0, e.y), gap).a;
  float steep = 0.0028 * thickness / d;
  vec3 n = normalize(vec3((l - r) * steep, (b - t) * steep, 1.0));
  vec3 to = normalize(vec3(light / max(length(light), 1e-3), 1.1));
  float lit = dot(n, to) / to.z;
  float shine = pow(max(dot(n, normalize(to + vec3(0.0, 0.0, 1.0))), 0.0), 60.0) - pow(to.z / length(to + vec3(0, 0, 1)) + 1.0 / length(to + vec3(0, 0, 1)), 60.0);
  // the hollows between the strokes are a little darker
  float hollow = clamp((getSoft(uv, brush * dots.y).a - c.a) * 1.2, 0.0, 0.5) * thickness;
  vec3 paint = c.rgb * clamp(lit, 0.35, 1.6) * (1.0 - hollow);
  paint += (1.0 - paint) * clamp(shine, 0.0, 1.0) * 0.45 * thickness;
  float on = strength * (2.0 - strength);
  return vec4(mix(was.rgb, clamp(paint, 0.0, 1.0) * was.a, on), was.a);
}
