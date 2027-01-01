// Name: Tiles
// Author: Cutup
// Group: Shapes

// @direction(8) Which way the tiles come, one after another
uniform vec2 direction; // = vec2(1.0, -1.0)
// @range(2, 16) How many tiles there are along the shorter side
uniform int count; // = 5
// @range(0, 1) How long each waits for the one before it
uniform float stagger; // = 0.6

vec4 transition(vec2 uv) {
  // Square tiles, laid out from the middle, so that those cut off are as large on both sides.
  vec2 many = float(count) * vec2(ratio, 1.0) / min(ratio, 1.0);
  vec2 at = (uv - 0.5) * many + 0.5 * float(count);
  vec2 middle = floor(at) + 0.5;
  vec2 q = at - middle;
  float dot_ = fwidth(at.y);
  vec2 centre = (middle - 0.5 * float(count)) / many + 0.5;
  float order = clamp(dot(centre - 0.5, direction) / (abs(direction.x) + abs(direction.y)) + 0.5, 0.0, 1.0);
  float wait = 4.0 * stagger;
  float t = clamp(progress * (1.0 + wait) - wait * order, 0.0, 1.0);
  if (t < 0.0001) return getFromColor(uv);
  if (t > 0.9999) return getToColor(uv);
  t = 1.0 - pow(1.0 - t, 1.5);
  t = t * t * (3.0 - 2.0 * t);
  // Each grows out of its own middle with its piece of the picture, its corners round until it has all of its place.
  float reach = 0.5 * t, corner = 0.5 * reach * (1.0 - t);
  vec2 past = abs(q) - reach + corner;
  float away = length(max(past, 0.0)) + min(max(past.x, past.y), 0.0) - corner;
  // Two that meet leave no line between them.
  float inside = clamp(0.5 + t - away / dot_, 0.0, 1.0) * min(1.0, 50.0 * t);
  vec4 old = getFromColor(uv);
  old.rgb *= 1.0 - 0.4 * min(1.0, 4.0 * t * (1.0 - t)) * exp(-max(away, 0.0) / 0.08);
  vec2 from = (middle + clamp(q / max(t, 1e-3), -0.5, 0.5) - 0.5 * float(count)) / many + 0.5;
  return mix(old, getToColor(mix(from, uv, t)), inside);
}
