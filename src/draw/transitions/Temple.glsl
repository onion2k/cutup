// Name: Fractal flight
// Author: Cutup
// Group: Space and illusions
// Space is folded over and over, as in a kaleidoscope, until one plain box is a cathedral with no end. The shot is its front wall,
// which hollows out to it from the middle; the camera flies through, and the wall at its far end fills up again as the next shot.
// @range(0, 1) How much the building turns as we fly
uniform float twist; // = 0.5
// @range(0, 1) How brightly it glows
uniform float glow; // = 0.55
// @color What it is made of
uniform vec3 gold; // = vec3(1.0, 0.70, 0.32)

const float LONG = 5.0, EYE = 1.0;
float hollow, filled, turned;
vec2 wall;

vec2 spun(vec2 v, float a) { return vec2(v.x * cos(a) - v.y * sin(a), v.x * sin(a) + v.y * cos(a)); }
float temple(vec3 p) {
  float far = length(p.xy), shut = p.z > LONG - 0.7 ? filled : hollow;
  // eight walls round a nave, all of them one
  float a = atan(p.x, p.y + 1e-6) + turned * (p.z - 1.0);
  a = abs(mod(a, 0.785398) - 0.392699);
  vec3 q = vec3(far * sin(a), far * cos(a) - 0.78, abs(mod(p.z, 0.9) - 0.45));
  wall = vec2(p.z, q.x);
  float s = 1.0, d = 1e3;
  for (int i = 0; i < 4; i++) {
    q = abs(q);
    if (q.x < q.y) q.xy = q.yx;
    if (q.y < q.z) q.yz = q.zy;
    q = q * 2.0 - vec3(0.32, 0.22, 0.20);
    s *= 2.0;
    vec3 b = abs(q) - vec3(0.24, 0.10, 0.24);
    d = min(d, (length(max(b, 0.0)) + min(max(b.x, max(b.y, b.z)), 0.0)) / s);
  }
  d = min(d, 0.98 - far) - 0.9 * shut;
  return max(d, max(-p.z, p.z > LONG - 1.3 ? LONG - p.z : p.z - LONG + 1.3));
}
vec2 mirror(vec2 v) { return 1.0 - abs(1.0 - mod(v, 2.0)); }

vec4 transition(vec2 uv) {
  float t = clamp(progress, 0.0, 1.0);
  if (t <= 0.0) return getFromColor(uv);
  if (t >= 1.0) return getToColor(uv);
  hollow = 1.0 - smoothstep(0.0, 0.3, t);
  filled = 0.04 + 0.96 * smoothstep(0.68, 0.96, t);
  float on = smoothstep(0.0, 0.25, t) * smoothstep(1.0, 0.75, t), solid = mix(getFromColor(uv).a, getToColor(uv).a, smoothstep(0.4, 0.6, t));
  turned = twist * 0.5 * on;
  vec2 frame = vec2(ratio, 1.0), p = (uv - 0.5) * frame;
  float a = twist * 1.2 * on * sin(6.2831853 * t), dot_ = fwidth(uv.y);
  vec3 o = vec3(0.0, 0.0, mix(-EYE, LONG - EYE, smoothstep(0.05, 0.95, t))), d = normalize(vec3(spun(p, a), EYE));
  float z = 0.0, by = 0.0, lit = 0.0, steps = 0.0;
  for (int i = 0; i < 48; i++) {
    by = temple(o + d * z);
    if (by < 0.5 * dot_ * z || z > 7.0) break;
    lit += exp(-by * 30.0);
    z += by;
    steps++;
  }
  vec3 q = o + d * z;
  temple(q);
  vec2 its = wall;
  vec2 e = vec2(max(dot_ * z, 4e-4), 0.0);
  vec3 n = vec3(temple(q + e.xyy) - temple(q - e.xyy), temple(q + e.yxy) - temple(q - e.yxy), temple(q + e.yyx) - temple(q - e.yyx));
  n /= max(length(n), 1e-6);
  // on the two walls at the ends the shots lie as they are, and along the nave each of its sides has them
  float ends = smoothstep(0.03, 0.01, min(q.z, LONG - q.z));
  vec2 at = mirror(mix(vec2(its.x * 1.3, 0.25 - its.y), q.xy, ends) / frame + 0.5);
  vec4 c = mix(getFromColor(at), getToColor(at), smoothstep(0.35, 0.65, q.z / LONG));
  float shut = 1.0 / (1.0 + steps * steps * 0.0009);
  vec3 to = vec3(0.0, 0.1, o.z + 0.7) - q;
  float off = dot(to, to), day = max(dot(n, to) / max(sqrt(off), 1e-4), 0.0) / (0.8 + 1.3 * off);
  float shine = pow(max(dot(reflect(d, n), normalize(to + 1e-4)), 0.0), 20.0);
  float light_ = dot(c.rgb, vec3(0.3, 0.6, 0.1));
  vec3 stuff = mix(gold * (0.3 * c.a + 1.1 * light_), c.rgb, 0.45 + 0.55 * ends);
  vec3 look = shut * stuff * (vec3(0.26, 0.29, 0.38) + ends * 0.6 + vec3(1.0, 0.88, 0.7) * 1.9 * day) + gold * c.a * shine * 0.5 * shut;
  look += gold * solid * glow * (0.006 * lit + (1.0 - exp(-0.3 * max(z - 0.5, 0.0))) * 1.5 * exp(-5.0 * length(p)));
  look = mix(c.rgb, look / (0.74 + 0.5 * look), on);
  return vec4(clamp(look, 0.0, c.a), c.a);
}
