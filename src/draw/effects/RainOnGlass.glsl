// Name: Rain on glass
// Author: Cutup
// Group: Glass and water
// Levels: on
// @range(0, 1) How much it rains
uniform float rain; // = 0.6
// @range(0.5, 2) How large the drops are
uniform float dropSize; // = 1.0
// @range(0, 1) How misted the glass is, which the drops wipe clear as they run
uniform float mist; // = 0.55
// @range(0, 2) How fast the drops run
uniform float speed; // = 1.0

// in whole numbers, so that every graphics card has the same
vec3 chance(vec2 at, float more) {
  uvec3 v = uvec3(ivec3(floor(vec3(at, more)))) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) / 16777216.0;
}
vec2 inside(vec2 at) { return 1.0 - abs(1.0 - mod(at, 2.0)); }

// what the nearest drop does here: where in it this is, how large it is, how much of the dot it covers, and its shadow
vec2 within = vec2(0.0);
float radius = 1.0, cover = 0.0, shade = 0.0, wiped = 0.0;

void drop(vec2 off, float r) {
  if (r * dots.y < 0.4) return;
  vec2 d = off / r;
  float far = length(d), edge = min(0.5, 1.0 / (r * dots.y));
  shade = max(shade, smoothstep(1.35, 0.85, length(d + vec2(-0.06, 0.18))));
  float its = smoothstep(1.0 + edge, 1.0 - edge, far);
  if (its <= cover) return;
  cover = its; within = d / max(1.0, far); radius = r;
}

// small ones that stand still, and dry up as others come
void standing(vec2 p, float cell, float layer, float much) {
  vec2 at = p / cell + layer * 17.3;
  vec2 id = floor(at);
  vec3 own = chance(id, layer);
  float age = own.x + seconds * (0.02 + 0.03 * own.y);
  vec3 now = chance(id, layer + 10.0 + 7.0 * floor(age));
  if (now.z > much) return;
  float life = fract(age), full = smoothstep(0.0, 0.06, life) * smoothstep(1.0, 0.7, life);
  float r = mix(0.13, 0.36, now.x * now.x) * full;
  vec2 d = fract(at) - 0.5 - (now.yx - 0.5) * (0.9 - 2.0 * r) * 0.8;
  // none is quite round
  d += r * 0.1 * sin(d.yx / max(r, 0.01) * 2.3 + own.xy * 6.3);
  drop(d * cell, r * cell);
}

// how far one has run: it waits, creeps, and is off again, each time by another way
float run(float t, float own) {
  float i = floor(t), f = t - i;
  float a = chance(vec2(i, own), 3.0).x, b = chance(vec2(i + 1.0, own), 3.0).x;
  float ease = 0.18 * f + 0.82 * smoothstep(0.25 + 0.3 * a, 0.98, f);
  return mix(i + 0.7 * a, i + 1.0 + 0.7 * b, ease);
}

void running(vec2 p, float wide, float layer, float much) {
  float column = floor(p.x / wide);
  vec3 own = chance(vec2(column, layer), 5.0);
  float tall = 0.9 + 0.5 * own.y;
  float t = seconds * speed * (0.22 + 0.2 * own.x) + own.z * 40.0;
  float down = run(t, column + layer * 61.0) * 0.42;
  float tape = (p.y + down) / tall + own.x * 9.0, id = floor(tape);
  vec3 its = chance(vec2(column, id), layer + 20.0);
  if (its.x > much) return;
  float r = wide * mix(0.13, 0.21, its.y);
  // how far this is above the drop, and the crooked way it came, which stays where it is on the glass
  float up = (fract(tape) - 0.12) * tall, head = p.y - up;
  vec4 way = vec4(p.y, head, 0.0, 0.0) * 9.0 + its.z * 40.0;
  vec2 bent = 0.6 * sin(way.xy) + 0.4 * sin(way.xy * 2.7 + 2.0);
  vec2 path = (column + 0.5 + (its.z - 0.5) * 0.25 + bent * 0.13) * wide;
  float length_ = tall * 0.8, gone = clamp(up / length_, 0.0, 1.0);
  if (up > 0.0) {
    float side = abs(p.x - path.x), half_ = r * mix(0.8, 0.45, gone) * smoothstep(1.0, 0.7, gone) + 1e-4;
    wiped = max(wiped, smoothstep(half_, half_ * 0.6, side) * smoothstep(1.0, 0.45, gone) * smoothstep(0.0, r, up));
    // the beads it leaves behind, each where it was left
    float gap = r * 1.5, bead = floor(p.y / gap);
    vec3 some = chance(vec2(bead, id), layer + column + 40.0);
    float middle = (bead + 0.3 + 0.4 * some.x) * gap, since = middle - head;
    float size = r * mix(0.12, 0.42, some.y * some.y) * step(0.35, some.z) * smoothstep(r * 1.4, r * 2.6, since) * smoothstep(length_, length_ * 0.4, since);
    float w = middle * 9.0 + its.z * 40.0;
    float x = (column + 0.5 + (its.z - 0.5) * 0.25 + (0.6 * sin(w) + 0.4 * sin(w * 2.7 + 2.0)) * 0.13) * wide;
    drop(vec2(p.x - x, p.y - middle) * vec2(1.0, 0.85), size);
  }
  // round below and drawn out above
  vec2 d = vec2(p.x - path.y, up);
  float tail = max(d.y / r, 0.0);
  d.x *= 1.0 + 0.45 * min(tail, 2.0) * min(tail, 2.0);
  d.y *= d.y > 0.0 ? 0.55 : 1.0;
  drop(d, r);
}

vec4 effect(vec2 uv) {
  vec2 p = uv * vec2(ratio, 1.0), one = vec2(1.0 / ratio, 1.0);
  running(p, 0.2 * dropSize, 1.0, 0.15 + 0.75 * rain);
  running(p + 0.37, 0.12 * dropSize, 2.0, 0.1 + 0.6 * rain);
  float cleared = wiped, much = (0.1 + 0.8 * rain) * (1.0 - smoothstep(0.2, 0.5, cleared));
  standing(p, 0.075 * dropSize, 1.0, much * 0.5);
  standing(p, 0.034 * dropSize, 2.0, much * 0.8);
  standing(p, 0.017 * dropSize, 3.0, much);

  // the glass: misted, but where a drop ran
  float fog = mist * (1.0 - cleared) * strength, spread = 0.045 * fog;
  vec4 c = getColor(uv);
  if (spread * dots.y > 0.3) {
    const int TAPS = 18;
    vec4 sum = vec4(0.0);
    for (int i = 0; i < TAPS; i++) {
      float k = (float(i) + 0.5) / float(TAPS), turn = float(i) * 2.399963;
      sum += getSoft(inside(uv + vec2(cos(turn), sin(turn)) * sqrt(k) * spread * one), spread * dots.y * 0.6);
    }
    c = sum / float(TAPS);
    c.rgb = mix(c.rgb, vec3(0.62, 0.66, 0.7) * c.a, 0.16 * fog);
  }
  c.rgb *= 1.0 - 0.3 * shade * (1.0 - cover) * strength;
  if (cover <= 0.0) return c;

  // a drop is a lens so strong that all of the scene is in it, small and upside down
  float far = length(within), reach = 0.16 + 3.0 * radius;
  vec2 to = -within * (radius + reach * (0.55 + 0.45 * far * far)) * strength;
  vec4 lens = getSoft(inside(uv + to * one), 1.0 + (0.6 * reach / radius) * strength);
  float rim = smoothstep(0.55, 1.0, far);
  float lit = 1.0 + strength * (0.25 - rim * (0.55 + 0.3 * within.y) + 0.5 * smoothstep(0.3, 0.95, dot(within, vec2(0.25, -0.97))) * (1.0 - smoothstep(0.85, 1.0, far)));
  lens.rgb = min(lens.rgb * lit, lens.a);
  float glint = smoothstep(0.24, 0.1, length((within - vec2(-0.32, 0.42)) * vec2(1.0, 1.35)));
  glint += 0.35 * smoothstep(0.16, 0.0, length(within - vec2(0.38, -0.58)));
  lens.rgb += (lens.a - lens.rgb) * min(glint * 0.85 * strength, 1.0);
  return mix(c, lens, cover);
}
