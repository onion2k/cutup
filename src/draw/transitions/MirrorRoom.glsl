// Name: Hall of mirrors
// Author: Cutup
// Group: Space and illusions
// A room with a shot on either end wall, and mirrors for the rest of it. The ray goes from wall to wall and is turned back at each, which
// is all there is to a room that goes on for ever. The eye draws back, turns to the other end and goes up to it.
// @range(0, 1) How clear the mirrors are
uniform float clear; // = 0.7
// @range(0, 1) How bright the tubes of light are
uniform float lights; // = 0.6
// @switch Turn to the left
uniform bool left; // = false
// @color The tubes along the corners
uniform vec3 tube; // = vec3(0.70, 0.86, 1.0)

vec4 transition(vec2 uv) {
  float t = clamp(progress, 0.0, 1.0);
  if (t <= 0.0) return getFromColor(uv);
  if (t >= 1.0) return getToColor(uv);
  float side = left ? -1.0 : 1.0, out_ = smoothstep(0.0, 0.42, t) * smoothstep(1.0, 0.58, t);
  // where a shot fills the frame, and the half of the room each way
  const float LENS = 1.25;
  vec3 room = vec3(0.5 * ratio + 0.42, 0.72, LENS + 0.4);
  // one that is narrow sees less to its sides, so there the lens is wider and the turn is quicker
  float slim = max(1.0 - ratio, 0.0), turn = 3.14159265 * smoothstep(0.16 + 0.25 * slim, 0.84 - 0.25 * slim, t), go = smoothstep(0.1, 0.9, t);
  vec3 at = vec3(-side * 0.5 * ratio * out_, 0.12 * out_, mix(LENS - room.z, room.z - LENS, go));
  vec3 ray = normalize(vec3((uv.x - 0.5) * ratio, uv.y - 0.5 - 0.1 * out_, -LENS * (1.0 - out_ * slim)));
  ray.xz = vec2(ray.x * cos(turn) - side * ray.z * sin(turn), ray.z * cos(turn) + side * ray.x * sin(turn));
  vec3 held = vec3(1.0), light = vec3(0.0);
  float spread = fwidth(uv.y) / LENS, gone = 0.0, solid = mix(getFromColor(uv).a, getToColor(uv).a, smoothstep(0.4, 0.6, t));
  vec4 end = vec4(0.0);
  for (int i = 0; i < 18; i++) {
    vec3 far = (sign(ray) * room - at) / (sign(ray) * max(abs(ray), 1e-5));
    float d = min(far.x, min(far.y, far.z));
    at += ray * d;
    gone += d;
    vec3 near = room - abs(at);
    // the tubes lie where two walls meet
    float line = near.z + min(near.x, near.y), dot_ = gone * spread;
    light += held * lights * out_ * (mix(tube, vec3(1.0), 0.6) * 1.6 * smoothstep(0.012 + dot_, 0.008, line) + tube * (0.10 * exp(-line * 9.0) + 0.35 * exp(-line * 40.0)));
    if (d == far.z) {
      vec2 q = at.xy / vec2(ratio, 1.0), away = abs(at.xy) - 0.5 * vec2(ratio, 1.0);
      bool first = at.z < 0.0;
      float edge = max(away.x, away.y);
      if (edge < dot_) {
        end = (first ? getFromColor(q + 0.5) : getToColor(vec2(-q.x, q.y) + 0.5)) * smoothstep(dot_, -dot_, edge);
        break;
      }
      if (edge < 0.018) held *= 0.12;
    }
    // each mirror takes a little, and least of the green, and the floor and the ceiling are polished stone
    held *= (d == far.y ? 0.45 : 1.0) * mix(vec3(0.66, 0.71, 0.68), vec3(0.91, 0.94, 0.925), clear);
    if (held.g < 0.03) break;
    vec3 flip = step(near, vec3(min(near.x, min(near.y, near.z))));
    ray *= 1.0 - 2.0 * flip;
  }
  // as far as it goes it is all haze
  light += tube * lights * out_ * 0.3 * (1.0 - exp(-gone * 0.05));
  vec3 look = end.rgb * held + light * solid;
  return vec4(min(look, solid), solid);
}
