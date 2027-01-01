// Name: Prism
// Author: Cutup
// Group: Light
// The shot runs out into a beam, goes through a prism and comes out as all the colours it is made of, each of them the next shot by
// itself and a little to one side. The eye goes along with the light until they lie on each other again.
// @range(0, 1) How far the colours fan out
uniform float spread; // = 0.6
// @range(0, 1) How brightly the glass and the beam glow
uniform float glow; // = 0.5
// @color The room behind it
uniform vec3 room; // = vec3(0.05, 0.06, 0.11)

vec2 mirror(vec2 v) { return 1.0 - abs(1.0 - mod(v, 2.0)); }
// how far outside of a triangle with round corners
float outside(vec2 p, float size) {
  p.x = abs(p.x);
  vec2 a = vec2(0.8660254, 0.5);
  float side = max(dot(p, a), -p.y) - size;
  vec2 corner = p - vec2(clamp(p.x, 0.0, size * 1.7320508), -size);
  return side > 0.0 && p.y < -size ? length(corner) : side;
}

vec4 transition(vec2 uv) {
  float t = clamp(progress, 0.0, 1.0);
  if (t <= 0.0) return getFromColor(uv);
  if (t >= 1.0) return getToColor(uv);
  float off = smoothstep(0.0, 0.45, t) * smoothstep(1.0, 0.55, t), half_ = 0.5 * ratio, gap = half_ + 0.6;
  vec2 p = (uv - 0.5) * vec2(ratio, 1.0) * (1.0 + (0.25 + 0.6 * max(1.0 - ratio, 0.0)) * off) + vec2(2.0 * gap * smoothstep(0.02, 0.98, t), 0.0);
  float dot_ = fwidth(p.y), solid = mix(getFromColor(uv).a, getToColor(uv).a, smoothstep(0.4, 0.6, t));

  // the glass is thick in its middle, and bends what is behind it the more the nearer its edge is
  vec2 g = p - vec2(gap, -0.05);
  float a = 0.25 * (t - 0.5), size = 0.25;
  g = vec2(g.x * cos(a) - g.y * sin(a), g.x * sin(a) + g.y * cos(a));
  float d = outside(g, size) - 0.03, in_ = smoothstep(dot_, -dot_, d);
  vec2 slope = vec2(outside(g + vec2(0.004, 0.0), size), outside(g + vec2(0.0, 0.004), size)) - d - 0.03;
  slope = slope / 0.004 * smoothstep(-0.07, 0.0, d) * in_;
  vec2 q = p - slope * 0.10;

  // the light is as high as the shot where that is, with more to either side of it, and narrow at the prism
  float x = q.x - gap, far = abs(x), open = mix(0.13, 1.0 + 0.6 * off, smoothstep(x < 0.0 ? -0.1 : 0.0, mix(0.58, x < 0.0 ? 0.75 : 0.9, off), far)), fine = min(open, 1.0);
  float over = max(0.6 - far, 0.0), soft = dot_ + 0.5 * over * open;
  float lamp = glow * 1.1 * over, edge = 0.5 * open, calm = 1.0 - 2.2 * over * over;
  vec3 look;
  if (x < 0.0) {
    vec4 c = getFromColor(mirror(vec2((q.x - over * over * 0.75) / ratio, q.y / fine * calm) + 0.5));
    look = (c.rgb * (1.0 + 2.0 * lamp) + lamp * c.a) * smoothstep(edge, edge - soft, abs(q.y));
  } else {
    look = vec3(0.0);
    vec3 whole = look;
    // the colours go apart behind the prism, and then lean towards each other again
    float last = smoothstep(0.98, 0.72, t), fan = spread * 0.6 * (smoothstep(0.0, 0.5, far) - 0.75 * smoothstep(0.4, 1.2, far)) * last;
    for (int i = 0; i < 24; i++) {
      float k = (float(i) + 0.5) / 24.0, y = q.y - (0.5 - k) * 2.0 * fan;
      vec3 part = clamp(1.5 - abs(4.0 * k - vec3(0.9, 2.0, 3.1)), 0.0, 1.0);
      part.r += 0.3 * smoothstep(0.85, 1.0, k);
      whole += part;
      if (abs(y) > edge) continue;
      // from a place of its own in the beam, or what is fine in the shot would make stripes
      float away = (fract(float(i) * 0.618) - 0.5) * 0.4 * smoothstep(0.85, 0.35, far) * last;
      vec4 c = getToColor(mirror(vec2((q.x - 2.0 * gap + over * over * 0.75 + away) / ratio, y / fine * calm) + 0.5));
      look += part * (c.rgb * (1.0 + 2.0 * lamp) + lamp * 2.0 * c.a) * smoothstep(edge, edge - soft, abs(y));
    }
    look /= whole;
  }
  // where it is split it is white
  look += glow * 2.5 * exp(-dot(q - vec2(gap, 0.0), q - vec2(gap, 0.0)) * 420.0) * solid;
  float all_ = max(look.r, max(look.g, look.b));
  vec3 behind = room * (1.3 - 0.7 * length(uv - 0.5)) + room * glow * 1.5 * exp(-4.0 * length(p - vec2(gap, 0.0)));
  look += behind * solid * (1.0 - smoothstep(0.0, 0.25, all_)) * off;

  // light caught in the bevel of the glass
  vec3 n = normalize(vec3(slope * 1.3, 1.0));
  float shine = pow(max(dot(n, normalize(vec3(-0.5, 0.7, 0.6))), 0.0), 18.0);
  look += solid * in_ * (0.05 + glow * (1.1 * shine * length(slope) + 0.35 * smoothstep(-0.012, 0.0, d) + 0.2 * smoothstep(0.006, 0.0, abs(outside(g * 1.25 + vec2(0.03, -0.02), size) - 0.02))));
  return vec4(min(look, solid), solid);
}
