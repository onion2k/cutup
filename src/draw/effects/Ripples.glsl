// Name: Water surface
// Author: Cutup
// Group: Glass and water
// Levels: on
// @range(0.1, 0.8) How high the water stands
uniform float level; // = 0.38
// @range(0, 1) How rough it is
uniform float waves; // = 0.45
// @range(0, 2) How fast it moves
uniform float speed; // = 1.0
// @color The colour of the deep
uniform vec3 water; // = vec3(0.02, 0.2, 0.26)

vec2 inside(vec2 at) { return 1.0 - abs(1.0 - mod(at, 2.0)); }

// Which way the water slopes: nine waves, each pushed along by those before it, and left out where it is too fine to see.
vec2 slope(vec2 p, float t, float dot_) {
  vec2 sum = vec2(0.0), push = vec2(0.0);
  float many = 2.1, high = 1.0;
  for (int i = 0; i < 9; i++) {
    float turn = float(i) * 2.4 + 0.6;
    vec2 way = vec2(cos(turn), sin(turn));
    float at = dot(p + push, way) * many + t * sqrt(many) * 1.25 + float(i) * 1.7, crest = exp(sin(at) - 1.0);
    vec2 its = way * crest * cos(at) * high * smoothstep(1.6, 0.3, many * dot_);
    sum += its;
    push -= its * 0.35 / many;
    many *= 1.52; high *= 0.86;
  }
  return sum;
}
// Light that the waves gather into a net on what lies below.
float net(vec2 p, float t) {
  vec2 q = p;
  float sum = 0.0;
  for (int i = 0; i < 4; i++) {
    float k = float(i) + 1.0;
    q = p + vec2(cos(t * 0.7 * k / 2.0 - q.x) + sin(t * 0.5 + q.y), sin(t * 0.6 - q.y) + cos(t * 0.8 + q.x * 1.1));
    sum += 1.0 / (0.12 + abs(sin(q.x + t * 0.3) * cos(q.y * 1.1)) * 2.5);
  }
  return sum / 4.0;
}

vec4 effect(vec2 uv) {
  vec4 c = getColor(uv);
  float on = strength, t = seconds * speed;
  vec2 p = uv * vec2(ratio, 1.0);
  // it rises as it comes on, and laps at what stands in it
  float top = level * on + 0.004 * on * waves * (sin(p.x * 7.0 + t * 1.3) + sin(p.x * 17.0 - t * 2.1));
  float down = top - uv.y, edge = 1.0 / dots.y;
  if (c.a <= 0.0 || down < -edge) return c;
  float under = max(down, 0.0), far = 0.3 / (under + 0.035);
  // the surface lies flat, and runs away from whoever looks to where the picture stands
  vec2 flat_ = vec2((p.x - 0.5 * ratio) * far, far * 1.3) * 2.2;
  vec2 g = slope(flat_, t, far * far * 6.0 * edge) * waves * 0.55;
  vec2 bend = g * under * smoothstep(0.0, 0.06, under);

  vec2 back = vec2(uv.x + bend.x * 0.45 / ratio, top + under * 1.05 + bend.y * 0.9);
  vec4 above = getSoft(inside(back), 1.0 + under * 0.03 * dots.y);
  vec3 sky = getSoft(vec2(uv.x, 0.85), 0.5 * dots.y).rgb;
  above.rgb += sky * (1.0 - above.a);
  // more is seen through it the steeper one looks down
  float steep = clamp(0.1 + under * 1.3 + g.y * 0.35, 0.0, 1.0);
  float shines = 0.04 + 0.96 * pow(1.0 - steep, 2.6);

  vec2 to = uv + vec2(bend.x / ratio, bend.y) * 0.3;
  vec3 below = getSoft(inside(to), 1.0 + under * 0.008 * dots.y).rgb;
  below = mix(below * (0.45 + 1.3 * water), water * (0.35 + dot(sky, vec3(0.33))), 0.35);
  below += below * net(flat_ * 3.2 + g, t) * 0.4 * smoothstep(0.08, 0.3, under);
  vec3 wet = mix(below, above.rgb * 0.94, shines);
  // the light it throws back, where a slope is right for it
  vec2 off = (g - vec2(0.12, 0.42) * waves - vec2(0.9 * (uv.x - 0.5), 0.0) * waves) / (0.05 + 0.08 * waves);
  float glint = exp(-dot(off, off)) * smoothstep(0.02, 0.12, under) * waves;
  wet += (0.35 + 0.9 * sky) * glint * 1.1;
  wet += (0.15 + sky) * 0.35 * smoothstep(0.006, 0.0, under);
  return vec4(mix(c.rgb, min(wet, 1.0) * c.a, smoothstep(-edge, edge, down) * min(1.0, on * 20.0)), c.a);
}
