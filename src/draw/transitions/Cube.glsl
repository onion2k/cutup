// Name: Cube
// Author: Cutup
// Group: In 3D

// @direction(4) Which way the cube turns
uniform vec2 direction; // = vec2(-1.0, 0.0)
// @range(0, 1) How deep it looks
uniform float perspective; // = 0.5
// @range(0, 1) How far away it moves as it turns
uniform float away; // = 0.4
// @range(0, 1) How dark a side gets as it turns away
uniform float shadow; // = 0.6

// Where on a side of the cube, turned so far, is what is seen here. The last is how much of the dot is on it.
vec3 side(vec2 at, float angle, float back, float eye, vec2 halves, float dot_) {
  vec2 normal = vec2(sin(angle), cos(angle));
  vec2 centre = vec2(0.0, -halves.x - back) + halves.x * normal;
  float facing = dot(vec2(0.0, eye) - centre, normal);
  float slant = dot(vec2(at.x, -eye), normal);
  if (facing < 1e-4 || slant > -1e-4) return vec3(0.0);
  float ray = -facing / slant;
  vec2 hit = vec2(dot(vec2(at.x, -eye) * ray + vec2(0.0, eye) - centre, vec2(normal.y, -normal.x)), at.y * ray);
  // A dot of the screen is this wide on the side, which is seen aslant.
  vec2 wide = dot_ * ray * vec2(eye / -slant, 1.0);
  vec2 inside = clamp((halves - abs(hit)) / wide + 0.75, 0.0, 1.0);
  // One seen almost along itself is a broken line, so it comes in softly.
  return vec3(hit, inside.x * inside.y * smoothstep(0.0, 0.06, facing));
}

vec4 transition(vec2 uv) {
  float p = progress;
  float k = p * p * (3.0 - 2.0 * p);
  k = mix(k, k * k * (3.0 - 2.0 * k), 0.5);
  vec2 frame = vec2(ratio, 1.0), across = vec2(-direction.y, direction.x);
  vec2 halves = 0.5 * vec2(dot(frame, abs(direction)), dot(frame, abs(across)));
  vec2 at = (uv - 0.5) * frame;
  at = vec2(dot(at, direction), dot(at, across));
  float turn = 1.57079633 * k, eye = mix(5.0, 1.3, perspective);
  float back = 1.6 * away * halves.x * sin(2.0 * turn), dot_ = fwidth(uv.y);
  vec4 c = vec4(0.0);
  // From the far to the near, so that nothing is seen between the two.
  for (int i = 0; i < 2; i++) {
    float angle = turn - 1.57079633 * float(i);
    vec3 on = side(at, angle, back, eye, halves, dot_);
    if (on.z <= 0.0) continue;
    vec2 from = clamp((direction * on.x + across * on.y) / frame + 0.5, 0.0, 1.0);
    vec4 its = i == 0 ? getFromColor(from) : getToColor(from);
    its.rgb *= 1.0 - shadow * (1.0 - cos(angle));
    c = mix(c, its, on.z);
  }
  return c;
}
