// Name: Liquid metal
// Author: Cutup
// Group: In 3D
// Drops of mercury well up, run together until they cover the frame, and part again. They are one field of rounded shapes that melt
// into each other; how far inside of it a place is says how the metal curves there, and so what it mirrors.
// @range(2, 5, 1) How many drops there are from the bottom to the top
uniform float drops; // = 3.0
// @range(0.25, 1) How much the metal ripples where it is wide
uniform float ripples; // = 0.5
// @range(0.3, 1) How bright the lamps are that it mirrors
uniform float shine; // = 0.7
// @range(0, 1) How far the drops run down as they part
uniform float drain; // = 0.5
// @color The metal
uniform vec3 metal; // = vec3(0.93, 0.95, 1.0)

float chance(vec2 at, uint of) {
  uvec2 v = uvec2(ivec2(at) + 4096) * uvec2(1597334677u, 3812015801u);
  uint n = (v.x ^ v.y ^ of * 2654435769u) * 1597334677u;
  n = (n ^ (n >> 15u)) * 2246822519u;
  return float((n ^ (n >> 13u)) >> 8u) / 16777215.0;
}
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i;
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(chance(i, 7u), chance(i + vec2(1.0, 0.0), 7u), f.x), mix(chance(i + vec2(0.0, 1.0), 7u), chance(i + 1.0, 7u), f.x), f.y);
}
vec2 mirror(vec2 v) { return 1.0 - abs(1.0 - mod(v, 2.0)); }

// how far outside of the metal a place is, and which way is out
vec3 field(vec2 p, float cell, bool going) {
  vec2 count = ceil(vec2(ratio, 1.0) / cell - 0.01);
  float sum = 0.0, k = 10.0 / cell;
  vec2 out_ = vec2(0.0);
  for (int i = 0; i < 50; i++) {
    vec2 at = vec2(i % int(count.x), i / int(count.x));
    if (at.y >= count.y) break;
    uint of = going ? 5u : 1u;
    float a = chance(at, of), b = chance(at, of + 1u), late = chance(at, of + 2u);
    vec2 c = (at + 0.5 - 0.5 * count + 0.7 * (vec2(a, b) - 0.5)) * cell;
    float t = going ? clamp((progress - 0.5 - 0.09 * late) / 0.4, 0.0, 1.0) : clamp((progress - 0.01 - 0.15 * late) / 0.34, 0.0, 1.0);
    float r;
    if (going) {
      c.y -= drain * t * t * (0.3 + 0.5 * b);
      r = mix(1.45, -0.35, t * (1.35 - 0.35 * t)) * cell;
    } else {
      c += 0.12 * cell * sin(6.2831853 * vec2(a + progress, b + progress * 1.3));
      r = mix(-0.16, 1.45, 0.45 * t + 0.55 * t * t) * cell;
    }
    // round at its very top, where a plain distance comes to a point
    vec2 d = p - c;
    float far = sqrt(dot(d, d) + 0.02 * cell * cell), one = exp(clamp(k * (r - far + 0.12 * cell), -60.0, 40.0));
    sum += one;
    out_ += one * d / far;
  }
  return vec3(out_ / max(sum, 1e-30), -log(max(sum, 1e-30)) / k);
}

// lamps in the dark: a wide one above with a bar across it, a tall one at the right and a low one at the left
vec3 studio(vec3 d) {
  float above = smoothstep(0.30, 0.36, d.y) * smoothstep(0.93, 0.80, d.y) * smoothstep(0.72, 0.62, abs(d.x + 0.12)) * (1.0 - 0.8 * smoothstep(0.05, 0.02, abs(d.x + 0.2)));
  float right = smoothstep(0.66, 0.70, d.x) * smoothstep(0.90, 0.84, d.x) * smoothstep(0.7, 0.55, abs(d.y - 0.05));
  float left = smoothstep(-0.55, -0.75, d.x) * smoothstep(0.1, -0.5, d.y);
  return above * mix(vec3(0.42, 0.46, 0.52), vec3(1.15), smoothstep(0.3, 0.85, d.y)) + right * vec3(0.85, 0.93, 1.0) + left * vec3(0.42, 0.36, 0.32);
}

vec4 transition(vec2 uv) {
  vec2 frame = vec2(ratio, 1.0), p = (uv - 0.5) * frame;
  float t = clamp(progress, 0.0, 1.0), cell = min(1.0, 0.5 + 0.5 * ratio) / drops, dot_ = fwidth(uv.y);
  bool going = t > 0.5;
  vec4 from = getFromColor(uv), to = getToColor(uv), under = going ? to : from;
  if (t <= 0.0 || t >= 1.0) return under;
  vec3 f = field(p, cell, going);
  float d = f.z, wide = 0.42 * cell;

  // dark close beside the metal and away from the light, with a little light thrown through under it
  float side = dot(f.xy, vec2(0.55, -0.83)),
    close = exp(-max(d, 0.0) / (0.11 * cell)) * smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.92, t);
  under.rgb *= 1.0 - (0.42 + 0.3 * side) * close;
  under.rgb = min(under.rgb * (1.0 + 0.5 * shine * smoothstep(0.2, 1.0, -side) * exp(-pow((d - 0.03 * cell) / (0.03 * cell), 2.0))), under.a);
  if (d > dot_) return under;

  float u = clamp(-d / wide, 0.0, 1.0), rest = 1.0 - u;
  vec2 q = p * 2.4 + vec2(0.0, 1.7 * t), s = vec2(0.03, 0.0);
  q += 0.7 * (vec2(noise(q * 0.8 + 11.0), noise(q * 0.8 + 47.0)) - 0.5) + vec2(1.1, 0.4) * t;
  float n0 = noise(q) + 0.25 * noise(q * 2.1 + 5.0);
  vec2 wave = vec2(noise(q + s.xy) + 0.25 * noise((q + s.xy) * 2.1 + 5.0), noise(q + s.yx) + 0.25 * noise((q + s.yx) * 2.1 + 5.0)) - n0;
  vec3 n = normalize(vec3(f.xy * rest + wave / s.x * ripples * 1.15 * u, sqrt(max(1.0 - rest * rest, 0.0)) + 0.02));
  vec3 r = vec3(2.0 * n.z * n.xy, 2.0 * n.z * n.z - 1.0);

  // it mirrors the shots about it, the next one as it goes, and the lamps over it
  vec2 at = mirror((p + r.xy * (0.34 + 0.1 * rest)) / frame + 0.5);
  float turn = smoothstep(-0.02, 0.02, t - 0.5 + 0.24 * (n0 - 0.62));
  vec4 seen = mix(getFromColor(at), getToColor(at), turn);
  float ahead = smoothstep(-0.35, 0.75, r.z), graze = pow(1.0 - n.z, 4.0);
  // metal is greyer than what it mirrors, dark towards the floor and pale towards the ceiling
  vec3 grey = vec3(dot(seen.rgb, vec3(0.2126, 0.7152, 0.0722))), room = mix(vec3(0.025, 0.03, 0.04), vec3(0.50, 0.53, 0.58), smoothstep(-0.55, 0.75, r.y));
  vec3 c = metal * mix(room, mix(grey, seen.rgb, 0.85) * (0.35 + 0.65 * smoothstep(-0.5, 0.35, r.y)), 0.16 + 0.54 * ahead);
  c += metal * studio(r) * shine * 1.15;
  c += (seen.rgb * 0.5 + 0.35 * shine) * graze * smoothstep(-0.6, 0.9, n.y + 0.4);
  float solid = mix(from.a, to.a, turn);
  vec4 top = vec4(clamp(1.0 - exp(-1.8 * c), 0.0, 1.0), 1.0) * solid;
  return mix(under, top, smoothstep(dot_, -dot_, d));
}
