// Name: Under water
// Author: Cutup
// Group: Water, fire and air

// @color The colour of the water
uniform vec3 water; // = vec3(0.02, 0.42, 0.55)
// @range(0, 1) How high the waves are
uniform float waves; // = 0.6
// @range(0.4, 2.5) How large they are
uniform float size; // = 1.0
// @range(0, 1) How bright the net of light on the pictures is
uniform float light; // = 0.6
// @range(0, 1) How far it sinks, and takes on the colour
uniform float depth; // = 0.6

// Waves from many sides. Height in h, slope in s.
void sea(vec2 p, float t, out float h, out vec2 s) {
  h = 0.0; s = vec2(0.0);
  float a = 0.4, k = 9.0, high = 1.0, all = 0.0;
  vec2 drag = vec2(0.0);
  for (int i = 0; i < 9; i++) {
    vec2 d = vec2(cos(a), sin(a));
    float w = k * dot(p + drag, d) + t * sqrt(k) * 2.2 + float(i) * 2.4;
    float x = sin(w), y = cos(w), m = high / k;
    h += m * x; s += m * k * y * d;
    // Each is pushed along by the larger ones, which draws the crests together.
    drag += 0.22 * m * y * d;
    a += 2.39996; all += high; k *= 1.16; high *= 0.97;
  }
  h /= all * 0.1; s /= all;
}
vec4 chance(ivec2 at) {
  uvec4 v = uvec4(uvec2(at), 5u, 31u) * 1664525u + 1013904223u;
  v += v.yzxw * v.wxyz; v ^= v >> 16u; v += v.yzxw * v.wxyz; v ^= v >> 15u;
  return vec4(v >> 8u) / 16777215.0;
}
// The net of light on the floor of a pool: bright along the borders between moving cells, and brighter where three meet.
float net(vec2 p, float t) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  float one = 9.0, two = 9.0, three = 9.0;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    vec4 h = chance(i + ivec2(x, y));
    float d = length(vec2(x, y) + 0.5 + 0.38 * sin(t * (0.7 + h.zw) + 6.2832 * h.xy) - f);
    if (d < one) { three = two; two = one; one = d; }
    else if (d < two) { three = two; two = d; }
    else three = min(three, d);
  }
  float edge = two - one;
  return exp(-edge * 13.0) + 0.35 * exp(-edge * 3.5) + 0.8 * exp(-(three - one) * 7.0);
}
vec2 fold(vec2 p) { return 1.0 - abs(1.0 - mod(p, 2.0)); }

vec4 transition(vec2 uv) {
  float p = clamp(progress, 0.0, 1.0);
  float under = smoothstep(0.0, 0.42, p) * (1.0 - smoothstep(0.5, 1.0, p));
  if (under <= 0.0) return p < 0.5 ? getFromColor(uv) : getToColor(uv);
  vec2 across = vec2(ratio, 1.0), q = (uv - 0.5) * across / size;
  float h; vec2 s;
  sea(q, p * 2.4, h, s);
  float deep = under * (0.35 + 0.65 * depth);
  float high = waves * under;

  // Seen through the slope of the surface, red bent less than blue.
  vec2 bend = s * high * 0.16 * size / across;
  vec2 low = 0.5 + (uv - 0.5) * (1.0 - 0.07 * deep);
  // The new shot comes up through the troughs first.
  float swap = smoothstep(-0.12, 0.12, mix(-0.45, 0.45, smoothstep(0.3, 0.7, p)) - 0.25 * h);
  vec4 a = vec4(0.0), b = vec4(0.0);
  vec2 r = fold(low + bend * 0.86), g = fold(low + bend), v = fold(low + bend * 1.16);
  if (swap < 1.0) { a = getFromColor(g); a.r = getFromColor(r).r; a.b = getFromColor(v).b; }
  if (swap > 0.0) { b = getToColor(g); b.r = getToColor(r).r; b.b = getToColor(v).b; }
  vec4 col = mix(a, b, swap);

  // The waves gather the light into nets, a large one and a fine one, whose colours part a little.
  vec3 lit;
  vec2 floor_ = q * 4.2 - s * 0.95, part = 0.04 * s / (length(s) + 0.15);
  float fine = 0.4 * net(floor_ * 1.9 + 7.0, p * 6.0);
  for (int i = 0; i < 3; i++) lit[i] = net(floor_ + part * float(i - 1), p * 4.5) + fine;
  lit *= light * under * (0.75 + 0.5 * h);
  col.rgb = mix(col.rgb, col.rgb * water * 1.6 + water * 0.25 * col.a, deep * 0.75);
  col.rgb *= 1.0 - 0.35 * under * light + lit * 1.1;
  col.rgb += lit * lit * 0.22 * mix(water, vec3(1.0), 0.7) * col.a;
  // The sky and the sun on the surface itself.
  vec3 n = normalize(vec3(-s * high * 1.3, 1.0));
  float glint = pow(max(dot(n, normalize(vec3(-0.35, 0.5, 1.2))), 0.0), 90.0);
  col.rgb += col.a * under * (0.9 * glint * light + 0.25 * pow(1.0 - n.z, 1.5));
  return vec4(clamp(col.rgb, 0.0, col.a), col.a);
}
