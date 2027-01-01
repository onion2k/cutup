// Name: Dust
// Author: Cutup
// Group: Water, fire and air

// @direction Which way the wind blows
uniform vec2 wind; // = vec2(1.0, 0.25)
// @range(0.3, 2) How far the grains are carried
uniform float reach; // = 1.0
// @range(0, 1) How much the streams of dust curl
uniform float curl; // = 0.6
// @range(2, 12) How large each grain is, in thousandths of the height
uniform float grain; // = 5.0
// @range(0, 1) How much the grains catch the light
uniform float sparkle; // = 0.5

const float SWEEP = 0.66; // the part of the time that the front takes to cross
const int LAYERS = 9;

// Whole numbers, so that every graphics card has the same.
vec4 chance(ivec2 at, int layer) {
  uvec4 v = uvec4(uvec2(at), uint(layer), 77u) * 1664525u + 1013904223u;
  v += v.yzxw * v.wxyz; v ^= v >> 16u; v += v.yzxw * v.wxyz; v ^= v >> 15u;
  return vec4(v >> 8u) / 16777215.0;
}
// Smooth noise in x, and how it slopes in yz.
vec3 slope(vec2 p) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  float a = chance(i, 90).x, b = chance(i + ivec2(1, 0), 90).x, c = chance(i + ivec2(0, 1), 90).x, d = chance(i + ivec2(1), 90).x;
  float k = a - b - c + d;
  return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, du * (vec2(b - a, c - a) + k * u.yx));
}
// A flow that neither gathers nor thins, which is what makes smoke curl.
vec2 swirl(vec2 p) {
  vec2 a = slope(p).yz, b = slope(p * 2.3 + 11.0).yz;
  return vec2(a.y, -a.x) + 0.6 * vec2(b.y, -b.x);
}

vec4 transition(vec2 uv) {
  vec2 across = vec2(ratio, 1.0), q = (uv - 0.5) * across;
  vec2 d = wind / max(length(wind), 1e-4), n = vec2(-d.y, d.x);
  float span = abs(d.x) * ratio + abs(d.y);
  float wave = 0.1 * (slope(q * 2.6 + 3.0).x + 0.4 * slope(q * 9.0).x - 0.7);
  float time = mix(-0.09, 1.09, progress);

  // What still stands crumbles at its edge, a grain at a time.
  float g0 = grain * 0.0007;
  float age = time + wave - SWEEP * (0.5 - dot(q, d) / span);
  float gone = smoothstep(0.0, 0.012, age - 0.05 * chance(ivec2(floor(q / g0)) , 40).x);
  vec4 old = getFromColor(uv);
  old.rgb *= 1.0 + 0.5 * sparkle * smoothstep(-0.05, 0.03, age);
  old.rgb = min(old.rgb, old.a);
  // The dust throws a faint shade on what comes to light under it.
  vec4 new = getToColor(uv);
  new.rgb *= 1.0 - 0.35 * smoothstep(0.3, 0.0, age) * step(0.0, age);
  vec4 c = mix(old, new, gone);

  float life = 1.0 - SWEEP, dot_ = max(fwidth(uv.y), 1e-5);
  for (int i = 0; i < LAYERS; i++) {
    float k = float(i) / float(LAYERS - 1);
    float speed = reach * mix(1.2, 12.0, k * k); // of the span, by the age squared
    float late = 0.04 * fract(float(i) * 0.618);
    // Where this came from: first back along the curls, and then back along the wind, which can be solved outright.
    vec2 at = q;
    float u = 0.0;
    for (int j = 0; j < 4; j++) {
      float front = dot(at, d) / span - 0.5 + (time + wave - late) / SWEEP;
      u = front <= 0.0 ? 0.0 : (sqrt(1.0 / (SWEEP * SWEEP) + 4.0 * speed * front) - 1.0 / SWEEP) / (2.0 * speed);
      if (u <= 0.0 || j == 3) break;
      at -= curl * 1.3 * u * swirl(at * (2.0 + k) - d * u * 1.5 + float(i) * 5.3);
    }
    float old_ = u / life;
    vec2 from = at - d * speed * u * u * span;
    float g = grain * 0.001 * mix(1.25, 0.8, k);
    vec2 e = vec2(dot(from, d), dot(from, n));
    // How the flow has pulled the picture about here, by which a grain can be round in it all the same.
    mat2 pulled = mat2(dFdx(e), dFdy(e)) / dot_;
    float grown = determinant(pulled);
    if (u <= 0.0 || u >= life || abs(grown) < 1e-3) continue;
    ivec2 id = ivec2(floor(e / g));
    vec4 h = chance(id, i), h2 = chance(id, i + 20);
    vec2 middle = (vec2(id) + 0.25 + 0.5 * h.xy) * g;
    vec2 place = (d * middle.x + n * middle.y) / across + 0.5;
    if (any(lessThan(place, vec2(0.0))) || any(greaterThan(place, vec2(1.0)))) continue;
    // They go in streams, with clear air between, and fewer are left all the time.
    float stream = smoothstep(0.3, 0.7, slope(vec2(e.x * 1.2, e.y * 8.0) + float(i) * 9.0).x);
    float there = 1.0 - smoothstep(0.0, 0.3, old_ * 1.25 + (1.0 - stream) * min(old_ * 5.0, 1.0) * 0.6 + h.z * min(old_ * 4.0, 1.0) * 0.8 - 0.62);
    float r = g * mix(0.25, 0.6, h.w * h.w) * there * (1.0 - 0.5 * old_);
    if (r < 1e-5) continue;
    vec2 off = inverse(pulled) * (e - middle);
    // The faster they fly, the longer they look.
    off -= d * dot(off, d) * (1.0 - 1.0 / (1.0 + 3.0 * speed * u * span * 0.4));
    float far = length(off) / r, soft = min(0.8 * dot_ / r, 1.0);
    float cover = (1.0 - smoothstep(1.0 - soft, 1.0 + soft, far)) * min(1.0, r / dot_);
    if (cover <= 0.0) continue;
    vec4 tint = getFromColor(place);
    float lit = 1.0 + 0.4 * dot(off / r, vec2(-0.5, 0.8));
    float glint = pow(0.5 + 0.5 * sin(6.2832 * h2.x + u * (20.0 + 50.0 * h2.y)), 12.0);
    tint.rgb = tint.rgb * (lit + sparkle * 0.4) + tint.a * sparkle * glint * vec3(0.8, 0.72, 0.58);
    tint.rgb = min(tint.rgb, tint.a);
    cover *= smoothstep(0.0, 0.015, u);
    c = c * (1.0 - cover * tint.a) + tint * cover;
  }
  return c;
}
