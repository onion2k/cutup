// Name: Relief
// Author: Cutup
// Group: Drawn and made
// Passes: 2
// Levels: on
// @range(0, 1) How far what is light stands out
uniform float depth; // = 0.6
// @range(0, 1) How rounded the shapes are
uniform float softness; // = 0.35
// @range(0, 1) From matte clay to polished glass
uniform float gloss; // = 0.35
// @range(0, 1) How dark the shadows are
uniform float shadows; // = 0.7
// @range(0, 2) How fast the light and the eye go round
uniform float speed; // = 1.0

const float AWAY = 1.5;
const int STEPS = 20, SHADE = 12;

float light_(vec4 c) { return dot(c.rgb, vec3(0.3, 0.55, 0.15)); }
// Eight bits would lie in terraces, so each of the four is written a quarter of a step above the last, and their mean has ten.
float mean(vec4 c) { return dot(c, vec4(0.25)) - 0.375 / 255.0; }
float highAt(vec2 p) { return mean(getSoft(p / vec2(ratio, 1.0), 1.0)); }

// How high each place is: mostly its large shapes, with something of the small ones on them.
vec4 heights(vec2 uv) {
  float size = mix(0.004, 0.024, softness), wide = 0.0, near = 0.0, all = 0.0;
  for (int i = 0; i < 20; i++) {
    float k = sqrt((float(i) + 0.5) / 20.0) * 2.2, turn = float(i) * 2.399963;
    vec2 way = vec2(cos(turn) / ratio, sin(turn)) * k * size;
    float w = exp(-0.5 * k * k);
    wide += w * light_(getSoft(uv + way * 2.4, size * 2.2 * dots.y));
    near += w * light_(getSoft(uv + way, size * dots.y));
    all += w;
  }
  float h = mix(near, wide, 0.45) / all;
  // the darks are given room too, or a night would be flat
  return pow(clamp(h, 0.0, 1.0), 0.75) * 0.99 + vec4(0.0, 0.25, 0.5, 0.75) / 255.0;
}

vec4 effect(vec2 uv) {
  if (pass == 0) return heights(uv);
  vec4 was = getFirst(uv);
  vec2 shape = vec2(ratio, 1.0), p = uv * shape;
  float t = seconds * speed, top = 0.26 * depth * strength;
  // The eye goes round in front of the picture. What lies at the bottom stays where it is, and what is high leans
  // towards the eye, which is inside the frame, so no ray ever leaves it.
  vec2 eye = shape * 0.5 + 0.42 * vec2(cos(0.55 * t + 0.6) * min(ratio, 1.3), sin(0.55 * t + 0.6) * 0.9) * min(1.0, ratio);
  vec2 lean = (eye - p) / AWAY * top;
  float z = 1.0, before = 1.0, over = 1.0, last = 1.0;
  for (int i = 1; i <= STEPS; i++) {
    z = 1.0 - float(i) / float(STEPS);
    over = z - highAt(p + lean * z);
    if (over <= 0.0) break;
    before = z;
    last = over;
  }
  // where the ray went in lies between the last two steps
  for (int i = 0; i < 3; i++) {
    float mid = mix(before, z, clamp(last / max(last - over, 1e-4), 0.05, 0.95));
    float d = mid - highAt(p + lean * mid);
    if (d <= 0.0) { z = mid; over = d; } else { before = mid; last = d; }
  }
  vec2 q = p + lean * z;
  float high = highAt(q);
  vec4 c = getFirst(q / shape);
  vec3 own = c.a > 0.001 ? c.rgb / c.a : vec3(0.0);

  float s = mix(0.004, 0.012, softness);
  vec2 slope = vec2(0.0);
  for (int i = 0; i < 8; i++) {
    float turn = 0.785398 * float(i);
    vec2 way = vec2(cos(turn), sin(turn));
    slope += way * mean(getSoft((q + way * s) / shape, s * dots.y));
  }
  slope *= 0.25 / s;
  // what is as good as even is even: the steps between the colours of a clear sky are no hills
  float much = dot(slope, slope);
  slope *= much / (much + 0.12);
  vec3 n = normalize(vec3(-slope * top * 1.5, 1.0));

  // the lamp is low, and goes round the other way than the eye
  float round_ = 2.2 - 0.8 * t;
  vec3 lamp = normalize(vec3(cos(round_), sin(round_), 0.85));
  vec3 view = normalize(vec3(eye - q, AWAY));
  // soft shadows: the nearer a ray to the lamp comes to a hill, the less of the lamp is seen
  float open_ = 1.0;
  if (top > 0.0005) {
    vec2 out_ = lamp.xy / lamp.z * top;
    float left = 1.0 - high;
    for (int i = 1; i <= SHADE; i++) {
      float k = float(i) / float(SHADE);
      k *= k;
      float gap = high + left * k - highAt(q + out_ * left * k);
      open_ = min(open_, 0.5 + gap / (0.06 + 0.30 * k));
      if (open_ < 0.0) break;
    }
  }
  open_ = mix(1.0, smoothstep(0.0, 0.5, open_), shadows);
  // a hollow gets less of the room's light
  float hollow = clamp(1.0 - 1.6 * (mean(getSoft(q / shape, 0.05 * dots.y)) - high) * depth * strength, 0.45, 1.15);
  float lit = max(dot(n, lamp), 0.0) / lamp.z;
  float sky = 0.5 + 0.5 * dot(n, normalize(vec3(-lamp.xy * 0.4, 1.0)));
  vec3 warm = vec3(1.06, 1.0, 0.92), cold = vec3(0.86, 0.96, 1.14);
  vec3 body = own * (cold * 0.40 * sky * hollow + warm * 0.68 * lit * open_);
  vec3 half_ = normalize(lamp + view);
  float sharp = mix(10.0, 180.0, gloss * gloss);
  float shine = pow(max(dot(n, half_), 0.0), sharp) * mix(0.05, 1.1, gloss) * open_;
  // polished, it reflects a long window as well
  vec3 r = reflect(-view, n);
  float pane = exp(-pow((r.y - 0.5) / 0.16, 2.0)) * smoothstep(0.8, 0.3, abs(r.x));
  float rim = pow(1.0 - max(dot(n, view), 0.0), 3.0);
  body += (1.0 - min(body, 1.0)) * (shine * warm + (0.16 * pane + 0.3 * rim) * gloss * mix(0.2, 1.0, light_(vec4(own, 1.0))) * cold);
  return vec4(mix(own, clamp(body, 0.0, 1.0), strength) * c.a, c.a);
}
