// Name: Tunnel
// Author: Cutup
// Group: Space and illusions
// The middle of the shot is pulled away from the eye until the shot is the wall of a tunnel. Every direction keeps its own line of the
// picture, from the middle out and back again, so that nowhere is there a seam. At the far end is the next shot.
// @range(0, 1) How far the tunnel twists
uniform float twist; // = 0.5
// @range(0, 1) How far it winds from side to side
uniform float bends; // = 0.5
// @range(0.5, 2) How fast we fly
uniform float speed; // = 1.0
// @range(0, 1) How bright the light in it is
uniform float glow; // = 0.6
// @color The light at the far end
uniform vec3 light; // = vec3(1.0, 0.82, 0.60)

vec2 mirror(vec2 v) { return 1.0 - abs(1.0 - mod(v, 2.0)); }
float deep, flown;
// where the middle of the tunnel lies, so far off
vec2 middle(float z) {
  float way = z * 0.55 + flown * 0.35;
  return deep * bends * 0.17 * z * z / (1.0 + 0.35 * z) * vec2(sin(way), 0.6 * cos(way * 0.8 + 0.6)) * exp(-0.06 * z);
}
vec4 wallAt(vec2 way, float r, float along) {
  float wall = 0.52 - 0.40 * cos(2.8 * along);
  return getFromColor(mirror(way * mix(r, 0.5 * length(vec2(ratio, 1.0)) * wall, deep) / vec2(ratio, 1.0) + 0.5));
}

vec4 transition(vec2 uv) {
  vec2 frame = vec2(ratio, 1.0), p = (uv - 0.5) * frame;
  float t = clamp(progress, 0.0, 1.0), corner = 0.5 * length(frame);
  if (t <= 0.0) return getFromColor(uv);
  if (t >= 1.0) return getToColor(uv);
  deep = smoothstep(0.0, 0.42, t);
  flown = speed * 5.0 * t * t * (1.0 + 0.6 * t);

  // a wall as far from the middle as the corners are; the ray is walked down the tunnel until it meets it, or comes out at the end
  float off = pow(34.0, 1.0 - t) - 1.0, z = 0.0, wide = length(p), dot_ = fwidth(uv.y), near = 1.0;
  vec2 q = p;
  bool out_ = false;
  float before = 0.0, step_ = 0.0;
  for (int i = 0; i < 44; i++) {
    q = p * (1.0 + z) - middle(z);
    float left = corner - length(q);
    if (i > 0) near = min(near, left / (1.0 + z));
    if (left < 0.0) {
      // it went past, so the wall is within that step, and is closed in on from both sides
      for (int j = 0; j < 7; j++) {
        step_ *= 0.5;
        z -= left < 0.0 ? step_ : -step_;
        q = p * (1.0 + z) - middle(z);
        left = corner - length(q);
      }
      break;
    }
    if (left < 0.0004 * (1.0 + z)) break;
    if (z >= off) { out_ = true; break; }
    // as fast as the wall came nearer in the last step, but never more than twice what is safe
    float safe = wide + 0.45 * bends * deep + 0.02, pace = i > 0 ? clamp(1.05 * (before - left) / max(step_, 1e-5), 0.4 * safe, 2.0 * safe) : safe;
    step_ = min(max(left, 0.001) / pace, off - z);
    before = left;
    z += step_;
  }
  float r = mix(length(p), corner / (1.0 + z), deep);

  // from the flat shot to the wall: the same line of the picture, gone along by depth and not by width
  float along = z * 0.5 + flown;
  float a = twist * deep * (0.5 * min(max(z, 0.0), 14.0) + 1.4 * t);
  vec2 way = q / max(length(q), 1e-4);
  way = vec2(way.x * cos(a) - way.y * sin(a), way.x * sin(a) + way.y * cos(a));
  vec4 c = wallAt(way, r, along);

  // the light comes from the far end, so what is lighter stands out of the wall and catches it on its farther side
  float left = max(off - max(z, 0.0), 0.0);
  float bump = dot(wallAt(way, r, along + 0.025).rgb - wallAt(way, r, along - 0.025).rgb, vec3(0.2126, 0.7152, 0.0722));
  float reached = 1.0 / (1.0 + 0.22 * left * left), nearby = exp(-1.1 * max(z, 0.0));
  float bent = 0.5 + 0.5 * dot(way, normalize(middle(z + 1.0) - middle(z) + vec2(1e-5, 0.0)));
  vec3 lamp = 0.2 + 0.62 * nearby * (1.0 - 0.5 * smoothstep(0.3, 0.8, t)) + light * (0.35 + 1.0 * glow) * reached * (0.55 + 0.7 * bent);
  vec3 lit = c.rgb * lamp * clamp(1.0 - 3.2 * bump * exp(-0.25 * max(z, 0.0)), 0.35, 2.2);
  // rings of light in the wall, which rush by
  float ring = abs(fract(along * 0.9) - 0.5) / 0.9;
  float band = exp(-ring * ring / 0.00015) + 0.22 * exp(-ring * 9.0);
  lit += c.a * glow * band * mix(light, vec3(1.0), 0.25 * exp(-ring * 60.0)) * (0.35 + 0.65 * nearby + reached) * smoothstep(0.0, 0.5, z + 0.35);
  // haze, more of it the farther one looks
  lit = mix(lit, light * light * c.a * (0.12 + 0.5 * glow), (1.0 - exp(-0.10 * max(z, 0.0))) * 0.8);
  // bright light is held in, so that it keeps its colour
  c.rgb = mix(c.rgb, c.a * (1.0 - exp(-1.25 * lit)), deep);

  // the far end, with the next shot as large as fills it
  vec2 e = p - middle(off) / (1.0 + off);
  float hole = corner * 1.05 / (1.0 + off), d = length(e), narrow = min(ratio, 1.0);
  float full = 2.0 * hole / narrow, last = 2.1 * corner / narrow;
  float scale = full / pow(1.0 + pow(full, 4.0), 0.25) * pow(1.0 + pow(last, 4.0), 0.25) / last;
  float shown = smoothstep(0.03, 0.16, t), past = max(d - hole, 0.0);
  float halo = shown * (0.9 * exp(-past / (0.012 + 0.12 * hole)) + 0.5 * exp(-past / (0.05 + 0.6 * hole)));
  c.rgb = clamp(c.rgb + mix(light, vec3(1.0), 0.35) * c.a * halo * (0.25 + glow) * smoothstep(1.0, 0.8, t) * exp(-0.5 * max(off - z, 0.0)), 0.0, c.a);
  vec4 to = getToColor(mirror(e / (scale * frame) + 0.5));
  to.rgb = min(to.rgb * (1.0 + 0.5 * glow * smoothstep(0.75, 0.2, t)), to.a);
  return mix(c, to, out_ ? shown * smoothstep(0.0, 1.5 * dot_, near) : 0.0);
}
