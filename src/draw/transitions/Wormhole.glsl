// Name: Wormhole
// Author: Cutup
// Group: Space and illusions
// Light in the throat that Ellis worked out, which joins two worlds and has no hole in it. How far round it a ray is swept is an
// elliptic integral, done in five steps whatever its path. `u` is where we are: 0 is far off in the one world, and a half turn in the other.
// @spot Where it opens
uniform vec2 center; // = vec2(0.5, 0.5)
// @range(0, 1) How far we roll on the way through
uniform float roll; // = 0.5
// @range(0, 1) How brightly its rim shines
uniform float glow; // = 0.5
// @color The light at its rim
uniform vec3 rim; // = vec3(0.62, 0.80, 1.0)

const float PI = 3.14159265;
vec2 mirror(vec2 v) { return 1.0 - abs(1.0 - mod(v, 2.0)); }
// how far a ray is swept, by the means of means
float swept(float a, float k) {
  float x = 1.0, g = sqrt(max(1.0 - k * k, 1e-5));
  for (int i = 0; i < 5; i++) {
    a += a - atan((x - g) * sin(a) * cos(a) / (x * cos(a) * cos(a) + g * sin(a) * sin(a)));
    float y = 0.5 * (x + g);
    g = sqrt(x * g);
    x = y;
  }
  return a / (32.0 * x);
}

vec4 transition(vec2 uv) {
  float t = clamp(progress, 0.0, 1.0);
  if (t <= 0.0) return getFromColor(uv);
  if (t >= 1.0) return getToColor(uv);
  vec2 frame = vec2(ratio, 1.0), dot_ = vec2(dFdx(uv.x), dFdy(uv.y));
  float u = PI * (0.12 * smoothstep(0.0, 0.25, t) + 0.88 * smoothstep(0.2, 1.0, t)), near = sin(u);
  float wide = min(1.0, 1.5 / length(max(center, 1.0 - center) * frame));
  float turned = roll * 2.4 * pow(smoothstep(1.0, 0.2, t), 1.3), shown = mix(0.27, 1.0, smoothstep(0.25, 1.0, t));
  mat2 spin = mat2(cos(turned), sin(turned), -sin(turned), cos(turned));
  vec4 sum = vec4(0.0);
  // four to a dot, as both worlds are squeezed without end at the rim
  for (int i = 0; i < 4; i++) {
    vec2 p = (uv + dot_ * (vec2(i & 1, i >> 1) - 0.5) * 0.5 - center) * frame;
    float r = max(length(p), 1e-5), at = r * wide, past = sin(at) / near;
    bool through = past < 1.0 || u > 0.5 * PI;
    float a = past < 1.0 ? past * swept(PI - u, past) : through ? swept(at, 1.0 / past) : PI - swept(PI - at, 1.0 / past);
    p *= a / at;
    vec4 c = through ? getToColor(mirror(spin * p * shown / frame + center)) : getFromColor(mirror(p / frame + center));
    float off = abs(log(past)), open = smoothstep(0.0, 0.1, t) * smoothstep(0.68, 0.45, t);
    c.rgb *= 1.0 - 0.55 * open * exp(-off * 7.0);
    c.rgb += c.a * rim * glow * open * (0.9 * exp(-off * 60.0) + 0.35 * exp(-off * 9.0));
    sum += vec4(min(c.rgb, c.a), c.a);
  }
  return sum / 4.0;
}
