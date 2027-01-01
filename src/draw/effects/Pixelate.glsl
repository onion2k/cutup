// Name: Pixelate
// Author: Cutup
// Group: Show, hide and sharpen
// Levels: on
// @range(0.01, 0.2) How large each block is, as a part of the height
uniform float size; // = 0.05
// @spot Where the middle of the hidden part is
uniform vec2 spot; // = vec2(0.5, 0.5)
// @range(0.02, 1) How wide the hidden part is, as a part of the width
uniform float width; // = 1.0
// @range(0.02, 1) How high the hidden part is, as a part of the height
uniform float height; // = 1.0

vec4 effect(vec2 uv) {
  vec4 c = getColor(uv);
  vec2 inside = (0.5 * vec2(width, height) - abs(uv - spot)) * dots + 0.5;
  float hidden = clamp(inside.x, 0.0, 1.0) * clamp(inside.y, 0.0, 1.0);
  if (hidden <= 0.0) return c;
  // the blocks go by the picture and not by the part that is hidden: were they to move with it, what is under them could be
  // worked out from one frame and the next
  vec2 block = vec2(size / ratio, size);
  vec2 middle = (floor((uv - 0.5) / block) + 0.5) * block + 0.5;
  // the average of all of a block, from sixteen parts of it
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 16; i++) {
    vec2 part = (vec2(i & 3, i >> 2) - 1.5) / 4.0;
    sum += getSoft(clamp(middle + part * block, 0.0, 1.0), size * dots.y / 4.0);
  }
  return mix(c, sum / 16.0, hidden * strength);
}
