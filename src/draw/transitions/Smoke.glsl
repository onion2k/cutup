// Name: Smoke
// Author: Cutup
// Group: Water, fire and air
// A bank of smoke with the light in it. A ray is walked through it from the front, and at each step what is thinner towards the
// lamp is lighter. The shots change behind it where nothing can be seen through.
// @color The smoke
uniform vec3 color; // = vec3(0.82, 0.84, 0.88)
// @color The light that falls on it
uniform vec3 light; // = vec3(1.0, 0.84, 0.66)
// @direction Where it rolls to
uniform vec2 direction; // = vec2(0.94, 0.342)
// @range(0.5, 2) How large its billows are
uniform float size; // = 1.0

float head, tail, in_;

// smooth folds without end, each layer finer and turned against the last
float billow(vec3 p) {
  float sum = 0.0, w = 0.45;
  for (int i = 0; i < 5; i++) {
    p += 0.55 * sin(p.zxy * 1.2 + 1.3);
    sum += w * abs(dot(sin(p), cos(p.yzx * 1.1)));
    p = mat3(0.0, 1.5, 1.2, -1.5, 0.69, -0.92, -1.2, -0.92, 1.23) * p + 1.7;
    w *= 0.58;
  }
  return sum;
}
float thick(vec3 p) {
  float at = dot(p.xy, direction);
  in_ = min(head - at, at - tail);
  if (in_ < -0.35) return -1.0;
  vec3 q = vec3(p.xy - direction * progress * 1.3, p.z - progress * 0.7) * 4.3 / size;
  q += 0.5 * sin(q.yzx * 0.7 + vec3(0.0, 2.0, 4.0));
  return billow(q) - 0.75 + min(1.6 * in_, 0.55) - 0.65 * p.z;
}

vec4 transition(vec2 uv) {
  float reach = 0.62 * (abs(direction.x) * ratio + abs(direction.y));
  head = mix(-reach - 0.45, reach + 1.2, progress * (1.9 - 0.9 * progress));
  tail = mix(-reach - 1.2, reach + 0.45, progress * (0.1 + 0.9 * progress));
  vec2 p = (uv - 0.5) * vec2(ratio, 1.0);
  vec4 c = mix(getToColor(uv), getFromColor(uv), smoothstep(-0.1, 0.1, dot(p, direction) - 0.5 * (head + tail)));
  vec3 d = normalize(vec3(p, -1.8)), sum = vec3(0.0);
  float clear = 1.0;
  for (int i = 0; i < 28; i++) {
    float z = 0.45 - 0.9 * (float(i) + 0.5) / 28.0;
    vec3 x = vec3(p * (1.0 - z / 1.8), z);
    float much = thick(x);
    if (much <= 0.0) continue;
    // thin towards its edges
    float a = 1.0 - exp(-min(much * mix(1.0, 7.0, smoothstep(-0.25, 0.3, in_)), 1.0) * 0.5);
    float lit = smoothstep(-0.2, 0.26, much - thick(x + vec3(-0.045, 0.06, 0.035))), deep = smoothstep(-0.45, 0.3, z);
    sum += clear * a * color * (vec3(0.44, 0.45, 0.48) * (0.6 + 0.4 * deep) + light * 0.75 * lit * (0.55 + 0.45 * deep));
    clear *= 1.0 - a;
    if (clear < 0.02) break;
  }
  clear = smoothstep(0.02, 1.0, clear);
  return vec4(min(c.rgb * clear + sum * c.a, c.a), c.a);
}
