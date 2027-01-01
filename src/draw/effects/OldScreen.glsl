// Name: Old screen
// Author: Cutup
// Group: Camera and screen
// Levels: on
// @range(0, 1) How far the glass bulges
uniform float curve; // = 0.5
// @range(100, 400, 1) Lines from top to bottom: fewer are coarser
uniform float lines; // = 160.0
// @range(0, 1) How far its light spreads in the glass
uniform float glow; // = 0.5
// @range(0, 1) How bad the signal is
uniform float wear; // = 0.4

const float TAU = 6.283185307179586;

float chance(float n) { n = fract(n * 0.1031); n *= n + 33.33; n *= n + n; return fract(n); }
vec2 inside(vec2 at) { return 1.0 - abs(1.0 - mod(at, 2.0)); }
float box(vec2 p, vec2 half_, float r) { vec2 d = abs(p) - half_ + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }

vec4 effect(vec2 uv) {
  vec2 shape = vec2(ratio, 1.0), p = (uv - 0.5) * 2.0;
  float k = curve * strength;
  // a sphere's bulge, drawn in so that the middle of each side stays in the frame
  vec2 q = p * (1.0 + k * vec2(0.13, 0.17) * p.yx * p.yx + 0.05 * k * dot(p, p)) * (1.0 + 0.045 * strength);
  float soft = 2.0 / dots.y, least = min(ratio, 1.0);
  float out_ = box(q * shape, shape, (0.04 + 0.22 * curve) * least * strength);
  float glass = 1.0 - smoothstep(-soft, soft, out_) * min(strength * 6.0, 1.0);

  // a band rolls down slowly, and the lines in it are pulled aside
  float t = mod(seconds * 0.13, 1.0), band = fract(q.y * 0.4 + 0.5 + t);
  band = smoothstep(0.0, 0.1, band) * smoothstep(0.34, 0.12, band);
  float row = (q.y * 0.5 + 0.5) * lines, tick = floor(seconds * 30.0 + 0.5);
  float shake = (chance(floor(row) + tick * 7.0) - 0.5) * (0.0012 + 0.008 * band * band) + 0.006 * band * sin(row * 0.3 + seconds * 5.0);
  q.x += shake * wear * strength * 2.0 / ratio;
  vec2 at = q * 0.5 + 0.5;

  // each line is a beam, and the brighter it is the thicker; red and blue miss a little towards the sides
  float gap = dots.y / lines, fine = smoothstep(1.8, 3.6, gap) * strength, near = floor(row - 0.5) + 0.5;
  vec2 miss = vec2((0.0006 + 0.0022 * abs(q.x)) * sign(q.x) * strength / ratio, 0.0);
  vec4 c = vec4(0.0);
  for (int i = 0; i < 2; i++) {
    float line = near + float(i);
    vec2 to = vec2(at.x, mix(at.y, line / lines, fine));
    vec4 m = getSoft(inside(to), 1.0 + (gap - 1.0) * 0.6 * fine);
    m.r = getSoft(inside(to + miss), 1.0 + gap * 0.5 * fine).r;
    m.b = getSoft(inside(to - miss), 1.0 + gap * 0.5 * fine).b;
    vec3 wide = mix(vec3(0.26), vec3(0.46), sqrt(m.rgb));
    vec3 beam = exp(-0.5 * pow((row - line) / wide, vec3(2.0))) / (wide * 2.5066);
    c += vec4(m.rgb * mix(vec3(0.5), beam, fine), m.a * 0.5);
  }
  // three phosphors side by side in a slot, and the next slots half a line lower
  float slot = at.x * ratio * lines * 0.9, step_ = mod(floor(slot), 2.0) * 0.5;
  vec3 dot_ = 1.0 + 0.75 * cos(TAU * (slot - vec3(1.0, 3.0, 5.0) / 6.0));
  dot_ *= 1.0 + 0.22 * cos(TAU * (row + step_));
  c.rgb *= mix(vec3(1.0), dot_, fine);

  // light that goes astray in the thickness of the glass
  vec4 stray = vec4(0.0);
  for (int i = 0; i < 14; i++) {
    float far = (float(i) + 0.5) / 14.0, turn = float(i) * 2.399963;
    stray += getSoft(inside(at + vec2(cos(turn), sin(turn)) * far * far * 0.16 / shape), (0.01 + 0.06 * far) * dots.y) * (1.2 - far) / 9.8;
  }
  c.rgb += stray.rgb * stray.rgb * glow * strength * 0.8;
  c.rgb *= 1.0 + strength * (0.1 + wear * (0.28 * band - 0.1 + 0.05 * sin(tick * 2.4)));
  c.rgb += c.a * wear * strength * 0.1 * band * (chance(floor(slot) + floor(row) * 311.0 + tick * 17.0) - 0.3);
  c.rgb *= 1.0 - strength * 0.55 * smoothstep(-0.3 * least, 0.05, out_);

  // one tall window across the room, its curtains half drawn, bent as it lies on the glass
  vec2 w = (p * shape - vec2(-0.62 * ratio, 0.28)) / least;
  w.x += 0.3 * w.y * w.y - 0.06 * w.y;
  float open_ = 0.045 + 0.05 * smoothstep(0.25, -0.4, w.y), folds = 0.75 + 0.25 * sin(w.x * 130.0);
  float pane = smoothstep(0.05, -0.05, box(w, vec2(0.15, 0.42), 0.04));
  float sheen = pane * mix(0.06 * folds, 0.17, smoothstep(0.025, -0.025, abs(w.x) - open_)) + 0.05 * smoothstep(-0.2, 1.5, p.y - 0.4 * p.x);
  c.rgb += (c.a - c.rgb) * sheen * strength * smoothstep(0.0, 0.5, curve + 0.3);

  // round it black plastic, in which the picture shines a little
  vec2 back = at - 2.2 * max(out_, 0.0) * normalize(q + 1e-4) / shape;
  vec3 frame = getSoft(inside(back), 0.05 * dots.y).rgb * 0.35 * exp(-max(out_, 0.0) * 14.0);
  c.rgb = mix(frame, c.rgb, glass);
  c.a = mix(getColor(uv).a, c.a, glass);
  return vec4(clamp(c.rgb, 0.0, c.a), c.a);
}
