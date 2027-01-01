// Name: Frost
// Author: Cutup
// Group: Water, fire and air

// @range(3, 14) How many crystals begin to grow
uniform float crystals; // = 9.0
// @range(0, 1) How thick the ice is, and how much it bends what is behind
uniform float ice; // = 0.6
// @range(0, 1) How much it glitters
uniform float glitter; // = 0.6
// @color The colour of the ice
uniform vec3 tint; // = vec3(0.78, 0.9, 1.0)
// @range(0, 100, 1) Another number gives other crystals
uniform float seed; // = 4.0

vec4 chance(ivec2 at, int more) {
  uvec4 v = uvec4(uvec2(at), uint(more), 31u) * 1664525u + 1013904223u;
  v += v.yzxw * v.wxyz; v ^= v >> 16u; v += v.yzxw * v.wxyz; v ^= v >> 15u;
  return vec4(v >> 8u) / 16777215.0;
}
float noise(vec2 p) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(chance(i, 0).x, chance(i + ivec2(1, 0), 0).x, f.x), mix(chance(i + ivec2(0, 1), 0).x, chance(i + ivec2(1), 0).x, f.x), f.y);
}
vec2 fold(vec2 p) { return 1.0 - abs(1.0 - mod(p, 2.0)); }

// How high a six-sided crystal stands at a place, once its arms are so long: a rib, branches at sixty degrees to it, and
// theirs, each begun as the tip of the one before went by.
vec2 fern(vec2 p, float arm) {
  float a = mod(atan(p.y, p.x) + 0.5236, 1.0472) - 0.5236, r = length(p);
  vec2 q = r * vec2(cos(a), abs(sin(a)));
  int arms = int(floor((atan(p.y, p.x) + 0.5236) / 1.0472)) * 2 + int(a > 0.0);
  vec2 high = vec2(0.0);
  float apart = 0.03, much = 1.0, wide = 0.009, room = 0.0;
  for (int i = 0; i < 4 && wide > 0.0015; i++) {
    float left = arm - q.x;
    if (left <= 0.0) break;
    float w = wide * min(1.0, left / (wide * 8.0)), near = max(1.0 - q.y / max(w, 1e-5), 0.0);
    // In x the ridge itself, and in y the rime that sits about it.
    high = max(high, much * vec2(near * near * (3.0 - 2.0 * near), min(1.0, left / 0.04) * exp(-q.y / (wide * 1.6))));
    float u = q.x - 0.57735 * q.y, row = floor(u / apart);
    float h = chance(ivec2(int(row), arms), i).x;
    float foot = (row + 0.3 + 0.4 * h) * apart;
    if (foot < 0.0) break;
    vec2 o = q - vec2(foot, 0.0);
    // None goes as far as the next one's own, or it would end in a cut.
    arm = min((arm - foot) * 0.8, i == 0 ? foot * 0.8 : room * 0.75) * mix(0.6, 1.0, fract(h * 7.3));
    room = apart;
    q = vec2(dot(o, vec2(0.5, 0.86603)), abs(dot(o, vec2(-0.86603, 0.5))));
    apart *= 0.45; wide *= 0.5; much *= 0.7; arms = arms * 5 + int(row);
  }
  return high;
}

struct Seed { vec2 at; float turn, arm; };
vec2 height(vec2 q, Seed s) {
  vec2 o = q - s.at;
  o = mat2(cos(s.turn), sin(s.turn), -sin(s.turn), cos(s.turn)) * o;
  return fern(o, s.arm);
}

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  vec2 across = vec2(ratio, 1.0), q = uv * across;
  // Frost on a window bends as it grows.
  vec2 bent = q + 0.16 * (vec2(noise(q * 2.6 + seed), noise(q * 2.6 + 40.0 - seed)) - 0.5) + 0.016 * (vec2(noise(q * 14.0), noise(q * 14.0 + 20.0)) - 0.5);
  float time = min(p / 0.6, 1.0);
  time *= 1.25 - 0.25 * time;

  Seed s = Seed(vec2(0.0), 0.0, 0.0);
  float first = 1e3, next = 1e3;
  for (int i = 0; i < 14; i++) {
    if (float(i) >= crystals) break;
    vec4 h = chance(ivec2(i, int(seed)), 5);
    // Every fourth begins somewhere inside, and the others go round the edges.
    float go = (float(i) + 0.6 * h.x) / floor(crystals + 0.99) * 2.0 * (ratio + 1.0);
    vec2 at = go < ratio ? vec2(go, 0.0) : go < ratio + 1.0 ? vec2(ratio, go - ratio) : go < 2.0 * ratio + 1.0 ? vec2(2.0 * ratio + 1.0 - go, 1.0) : vec2(0.0, 2.0 * ratio + 2.0 - go);
    if (i % 4 == 3) at = across * (0.25 + 0.5 * h.xy);
    float late = i % 4 == 3 ? 0.15 + 0.2 * h.z : 0.12 * h.z;
    float when = late + length(bent - at) / (0.62 * max(ratio, 1.0));
    if (when < first) { next = first; first = when; s = Seed(at, h.w * 1.0472, (time * 1.05 - late) * 0.62 * max(ratio, 1.0)); }
    else next = min(next, when);
  }
  float since = time * 1.05 - first;

  // It melts from the middle, along a line that is never quite round.
  float far = length((uv - 0.5) * across) / (0.5 * length(across));
  float melt = mix(-0.2, 1.2, smoothstep(0.48, 1.0, p) * 0.5 + 0.5 * clamp((p - 0.5) / 0.5, 0.0, 1.0)) - far + 0.22 * (noise(q * 4.0 + 9.0) - 0.5) + 0.03 * (noise(q * 10.0) - 0.5);
  vec2 out_ = vec2(dFdx(melt), dFdy(melt)) / max(fwidth(uv.y), 1e-5);
  vec4 old = getFromColor(uv), new = getToColor(uv);

  float frozen = smoothstep(0.05, 0.35, since);
  float thaw = smoothstep(-0.16, 0.0, melt);
  vec4 c = old;
  if (since > -0.02 && melt < 0.03) {
    float e = 0.0015;
    vec2 stood = height(bent, s);
    // Where two crystals meet, both thin out.
    float meet = smoothstep(0.0, 0.07, next - first), h = stood.x;
    vec2 slope = vec2(height(bent + vec2(e, 0.0), s).x - h, height(bent + vec2(0.0, e), s).x - h) / e * 0.0035 * meet;
    float rime = stood.y * meet;
    h *= meet;
    // Between the ferns the ice is of small flat grains, which come a little later.
    vec2 cell = bent * 34.0;
    ivec2 ci = ivec2(floor(cell));
    float best = 9.0; vec4 facet = vec4(0.5);
    for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
      ivec2 n = ci + ivec2(x, y);
      vec4 k = chance(n, 8);
      vec2 o = vec2(n) + k.xy - cell;
      float d = dot(o, o);
      if (d < best) { best = d; facet = k; }
    }
    vec3 normal = normalize(vec3(-slope * (1.0 - 0.8 * thaw) - (facet.zw - 0.5) * 0.28 * frozen * (1.0 - thaw), 1.0));
    float there = max(max(min(h * 3.0, 1.0), rime), frozen);
    vec2 lens = normal.xy * ice * 0.05 * there;
    vec4 under = vec4(0.0);
    for (int i = 0; i < 6; i++) {
      float a = float(i) * 1.0472 + facet.x * 6.2832;
      under += getFromColor(fold(uv + (lens + frozen * ice * 0.012 * vec2(cos(a), sin(a))) / across)) / 6.0;
    }
    vec3 light = normalize(vec3(-0.45, 0.65, 0.6));
    float diffuse = max(dot(normal, light), 0.0), shine = pow(max(dot(normal, normalize(light + vec3(0.0, 0.0, 1.0))), 0.0), 40.0);
    float mist = noise(bent * 7.0) * 0.55 + noise(bent * 24.0) * 0.3 + noise(bent * 90.0) * 0.15;
    float white = clamp(frozen * (0.2 + 0.62 * mist * mist + 0.1 * mist) + rime * (0.25 + 0.45 * mist) + 0.4 * h, 0.0, 1.0) * (0.35 + 0.65 * ice) * (1.0 - 0.75 * thaw);
    vec3 cold = tint * (0.45 + 0.8 * diffuse);
    c = under;
    c.rgb = mix(c.rgb, cold * c.a, white);
    // Here and there a grain has its face to the light, and which one does changes: a point, with four thin rays.
    vec2 room = q * 22.0, spot = fract(room) - 0.5;
    vec4 its = chance(ivec2(floor(room)), 12);
    spot -= (its.xy - 0.5) * 0.5;
    vec2 ray = abs(spot);
    float star = exp(-dot(spot, spot) * 900.0) + 0.6 * (exp(-ray.x * 90.0 - ray.y * 14.0) + exp(-ray.y * 90.0 - ray.x * 14.0));
    star *= smoothstep(0.25, 0.1, max(ray.x, ray.y)) * step(0.72, its.z) * pow(max(sin(its.w * 6.2832 + p * (8.0 + 14.0 * its.x)), 0.0), 6.0);
    c.rgb += c.a * there * (1.0 - thaw) * (shine * 0.6 * (0.3 + glitter) + star * glitter * 1.5);
    c.rgb = min(c.rgb, c.a);
    c = mix(old, c, there);
  }
  // Water stands along the line: a round lip that bends the new shot, with light on it.
  float wet = smoothstep(0.0, 0.006, melt);
  if (wet > 0.0) {
    float lip = clamp(melt / max(length(out_), 0.3) / 0.05, 0.0, 1.0), dome = sqrt(max(1.0 - lip * lip, 0.0));
    out_ /= max(length(out_), 0.3);
    vec4 w = getToColor(fold(uv - out_ * dome * dome * 0.05 * (0.4 + ice) / across));
    float spec = pow(max(dot(normalize(vec3(-out_ * (1.0 - lip) * 1.6, 0.8)), normalize(vec3(-0.45, 0.65, 0.9))), 0.0), 30.0) * dome;
    w.rgb = min(w.rgb * (1.0 - 0.35 * dome * dome) + spec * w.a * 0.9, w.a);
    c = mix(c, w, wet);
  }
  return p >= 1.0 ? new : c;
}
