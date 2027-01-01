// Name: Blocks
// Author: Cutup
// Group: Shapes

// @range(0.04, 0.4) How large the blocks get, as a part of the height
uniform float size; // = 0.16
// @switch Whether each block changes over in its own time, and not all together
uniform bool scattered; // = true

const float STEPS = 5.0;

float chance(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

vec4 seen(vec2 uv, float new) {
  if (new <= 0.0) return getFromColor(uv);
  if (new >= 1.0) return getToColor(uv);
  return mix(getFromColor(uv), getToColor(uv), new);
}

// The picture in blocks, each twice as large as at the step before, and so made of four of those.
vec4 blocks(vec2 uv, float at, float new) {
  if (at < 0.5) return seen(uv, new);
  vec2 block = size * exp2(at - STEPS) / vec2(ratio, 1.0);
  vec2 middle = (floor((uv - 0.5) / block) + 0.5) * block + 0.5;
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 4; i++) sum += seen(clamp(middle + block * (vec2(i & 1, i >> 1) - 0.5) * 0.5, 0.0, 1.0), new);
  return sum / 4.0;
}

vec4 transition(vec2 uv) {
  float when = scattered ? 0.32 + 0.3 * chance(floor((uv - 0.5) * vec2(ratio, 1.0) / size) + 57.0) : 0.45;
  float new = smoothstep(when, when + (scattered ? 0.06 : 0.1), progress);
  // They are at their largest for a while, for the change to be in.
  float at = min(STEPS, (1.0 - abs(2.0 * progress - 1.0)) * STEPS * 1.5);
  float into = smoothstep(0.0, 0.6, fract(at));
  vec4 c = blocks(uv, floor(at), new);
  return into > 0.0 ? mix(c, blocks(uv, floor(at) + 1.0, new), into) : c;
}
