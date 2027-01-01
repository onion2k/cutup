// Name: Melt
// Author: Cutup
// Group: Glass and water
// Levels: on
// @range(0, 1) How much of it runs
uniform float amount; // = 0.6
// @range(0.5, 2) How thick the drips are
uniform float thickness; // = 1.0
// @range(0, 1) How wet and shiny it is
uniform float gloss; // = 0.6
// @range(0, 2) How fast it runs
uniform float speed; // = 1.0

vec3 chance(vec2 at, float more) {
  uvec3 v = uvec3(ivec3(vec3(at, more))) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) / 16777216.0;
}
vec2 inside(vec2 at) { return 1.0 - abs(1.0 - mod(at, 2.0)); }
float wave(float x, float own) { return 0.6 * sin(x * 3.1 + own * 9.0) + 0.4 * sin(x * 7.7 + own * 23.0); }

// how far all of it has sunk here, in heavy folds
vec2 sunk(vec2 at, float full) { return inside(at + vec2(0.0, full * 0.045 * (1.0 + wave(at.x * ratio * 2.3 + 0.4 * sin(at.y * 4.0), 0.2)))); }

vec4 effect(vec2 uv) {
  vec2 p = uv * vec2(ratio, 1.0);
  float on = strength, cell = 0.085 * thickness, full = on * (0.25 + 0.75 * amount);
  float t = seconds * speed * 0.1, edge = 1.2 / dots.y;
  vec4 c = getColor(sunk(uv, full));
  // this place, one beside it, one above it, and one towards the lamp, from where its shadow falls
  vec4 xs = p.x + vec4(0.0, 0.003, 0.0, -0.012), ys = p.y + vec4(0.0, 0.0, 0.003, 0.02);
  // coats of paint, which slide down one after another, the upper over the lower
  for (int i = 3; i >= 0; i--) {
    float own = float(i) - floor(t), from = 1.65 - 0.43 * (float(i) + fract(t));
    float top = from + 0.13 * wave(p.x, own * 0.37);
    if (p.y > top) continue;
    vec4 d = top - (0.045 + 0.02 * wave(p.x * 1.7, own * 0.61)) * full - ys;
    float deep = 0.03;
    // streams run out of its lower edge, and melt into it and each other at the top
    for (int j = -1; j <= 1; j++) {
      float column = floor(p.x / cell) + float(j);
      vec3 its = chance(vec2(column, own), 1.0), more = chance(vec2(column, own), 2.0);
      float middle = (column + 0.5 + (its.x - 0.5) * 0.5) * cell;
      // the lighter the paint, the farther it runs
      float start = from + 0.13 * wave(middle, own * 0.37), much = dot(getSoft(inside(vec2(middle / ratio, start)), 0.06 * dots.y).rgb, vec3(0.33));
      float long_ = (0.08 + 0.75 * its.y * its.y * (0.4 + much) * (1.0 + 0.8 * wave(middle * 1.9, own * 0.83)) + 0.06 * (float(i) + fract(t))) * full;
      float r = min(cell * (0.14 + 0.3 * more.x * more.x + 0.06 * its.z), long_ * 0.5) + 1e-4;
      vec4 up = ys - (start - long_ + r), wide = r * (0.62 + 0.38 * smoothstep(5.0 * r, 0.0, up));
      vec4 x = xs - middle, low = min(up, 0.0), one = sqrt(x * x + low * low) - wide;
      float k = 0.06 * thickness * full + 1e-4;
      vec4 h = clamp(0.5 + 0.5 * (d - one) / k, 0.0, 1.0);
      d = mix(d, one, h) - k * h * (1.0 - h);
      deep = mix(deep, wide.x, h.x);
    }
    float shade = smoothstep(0.014, -0.012, d.w) * smoothstep(0.0, 0.05, top - p.y);
    c.rgb *= 1.0 - 0.5 * shade * on;
    float cover = smoothstep(edge, -edge, d.x);
    if (cover <= 0.0) continue;
    // the colours are drawn out long on their way down
    vec2 at = vec2(uv.x, top - (top - p.y) * (1.0 - 0.72 * on));
    vec4 paint = getSoft(sunk(at, full), 1.0 + 0.004 * on * dots.y);
    // round towards its edges, and flat where it is thick
    float round_ = clamp(1.0 + d.x / deep, 0.0, 1.0);
    vec2 lean = (d.yz - d.x) / 0.003 * round_ * round_ * smoothstep(0.0, 0.06, top - p.y);
    lean /= max(1.0, length(lean));
    float lit = dot(lean, vec2(-0.45, 0.6));
    // the lamp is drawn out into a line down the side of each
    vec2 line = (lean - vec2(-0.45, 0.15)) / vec2(0.16, 0.5);
    float shine = exp(-dot(line, line)) + 0.35 * exp(-50.0 * dot(lean - vec2(0.6, -0.35), lean - vec2(0.6, -0.35)));
    vec3 room = getSoft(inside(uv + lean * 0.3), 0.15 * dots.y).rgb;
    paint.rgb *= 1.0 + on * 0.6 * lit;
    paint.rgb += paint.a * on * gloss * (0.75 * shine * (0.4 + room) + 0.35 * dot(lean, lean) * room);
    c = mix(c, vec4(clamp(paint.rgb, 0.0, paint.a), paint.a), cover);
  }
  return c;
}
