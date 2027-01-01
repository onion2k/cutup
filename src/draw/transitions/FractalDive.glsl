// Name: Fractal dive
// Author: Cutup
// Group: Space and illusions
// Each place is squared and moved, over and over, until it lands on the picture that lies in the middle. So there is one of it there, two
// about that, four about those, and no end. It sinks towards one that is five such steps away, and that one is the next shot.
// @range(0, 1) How far it spins on its way down
uniform float spin; // = 0.35
// @range(0, 1) How brightly the edge of the fractal glows
uniform float glow; // = 0.6
// @color The glow
uniform vec3 light; // = vec3(0.25, 0.6, 1.0)

const vec2 C = vec2(-0.122561, 0.744862), GOAL = vec2(-1.2777795, 0.4914814);
vec2 half_;

vec2 root(vec2 z) {
  float r = length(z);
  return vec2(sqrt(max(0.5 * (r + z.x), 0.0)), sign(z.y) * sqrt(max(0.5 * (r - z.x), 0.0)));
}

vec4 dive(vec2 z, float scale, float solid, float on) {
  vec2 dz = vec2(1.0, 0.0);
  for (int i = 0; i < 48; i++) {
    vec2 q = z / half_, left = 1.0 - abs(q);
    float edge = min(left.x, left.y);
    if (edge > 0.0) {
      q = q * 0.5 + 0.5;
      vec4 c = i < 3 ? getFromColor(q) : getToColor(q);
      // those farther in lie deeper, and each has a worn and shining edge
      float rim = smoothstep(0.05, 0.0, edge) * on;
      c.rgb = c.rgb * (1.0 - 0.35 * on * smoothstep(0.35, 0.0, edge)) + c.a * rim * (0.25 + 0.5 * light);
      return vec4(min(c.rgb, c.a), c.a);
    }
    float r2 = dot(z, z);
    if (r2 > 900.0) {
      // it got away: what lies out there is paved with the picture too, each once round the place it goes to and as high as one step is.
      // How far off the edge of it all is comes of how fast places part here
      float l = 0.5 * log(r2), far = exp(l) * l / max(length(dz), 1e-6) / scale, round_ = ratio > 1.3 ? 1.0 : ratio > 0.7 ? 2.0 : 3.0;
      vec2 q = vec2(fract((atan(-z.y, z.x) / 6.2831853 + 0.5) * round_), l / 3.4012 - 1.0), left = 0.5 - abs(q - 0.5);
      vec4 c = i < 4 ? getFromColor(q) : getToColor(q);
      float clear_ = smoothstep(0.03, 0.12, far);
      vec3 sum = c.rgb * mix(light, vec3(1.0), 0.5) * 0.75 * clear_ * smoothstep(0.0, 0.12, min(left.x * 1.8, left.y));
      sum += solid * (light * glow * (0.9 * exp(-far * 12.0) + 0.16 * exp(-far * 1.8)) + glow * 0.8 * exp(-far * 60.0));
      return vec4(min(sum, solid), solid);
    }
    dz = 2.0 * vec2(z.x * dz.x - z.y * dz.y, z.x * dz.y + z.y * dz.x);
    z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + C;
  }
  return vec4(light * glow * 0.5, 1.0) * solid;
}

vec4 transition(vec2 uv) {
  float t = clamp(progress, 0.0, 1.0);
  if (t <= 0.0) return getFromColor(uv);
  if (t >= 1.0) return getToColor(uv);
  half_ = 0.4 * vec2(ratio, 1.0) / sqrt(max(1.0, ratio));
  float down = smoothstep(0.22, 1.0, t), on = smoothstep(0.0, 0.2, t) * smoothstep(1.0, 0.85, t);
  float scale = exp(1.35 * smoothstep(0.0, 0.34, t) * (1.0 - down) - 4.459 * down);
  float a = -0.7493 * down + spin * 4.0 * sin(3.14159265 * smoothstep(0.0, 1.0, t)) * (1.0 - t);
  vec2 middle = GOAL * smoothstep(0.08, 0.66, t), x = dFdx(uv), y = dFdy(uv);
  float solid = mix(getFromColor(uv).a, getToColor(uv).a, smoothstep(0.4, 0.6, t)), last = smoothstep(0.7, 1.0, t);
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 p = ((uv + on * (x * (float(i) * 0.25 - 0.375) + y * (fract(float(i) * 0.5 + 0.125) - 0.5 + 0.25 * float(i / 2)))) * 2.0 - 1.0) * half_;
    vec2 z = middle + scale * vec2(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a));
    // the picture it comes to is bent as all are, so the way in is bent to match, by the same steps backwards
    if (last > 0.0) {
      vec2 w = p;
      for (int j = 0; j < 5; j++) w = root(w - C);
      z = mix(z, -w, last);
    }
    sum += dive(z, scale, solid, on);
  }
  return sum / 4.0;
}
