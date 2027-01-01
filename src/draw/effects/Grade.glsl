// Name: Colour grading
// Author: Cutup
// Group: Colour
// Alpha: straight
// @range(-2, 2) Lighter or darker, in stops as a camera has them. Black stays black, and white white
uniform float exposure; // = 0.0
// @range(-1, 1) Towards orange, or towards blue
uniform float warmth; // = 0.0
// @range(-1, 1) Towards magenta, or towards green
uniform float tint; // = 0.0
// @range(-1, 1) How far light and dark lie apart
uniform float contrast; // = 0.25
// @range(-1, 1) How strong the colours are: none are left at the least
uniform float saturation; // = 0.05
// @wheel The colour that is added where it is dark
uniform vec2 shadows; // = vec2(-0.4, -0.12)
// @wheel The colour that is added where it is neither dark nor light
uniform vec2 midtones; // = vec2(0.0, 0.0)
// @wheel The colour that is added where it is light
uniform vec2 highlights; // = vec2(0.34, 0.2)
// @curve(-0.3, 0.3) How light black, dark, light and white become
uniform vec4 curve; // = vec4(0.0, 0.0, 0.0, 0.0)

const vec3 LIGHT = vec3(0.2126, 0.7152, 0.0722);

// How steep the curve is at a point between two: level where it turns back, or it would overshoot.
float slope(float a, float b) {
  return a * b > 0.0 ? 2.0 * a * b / (a + b) : 0.0;
}
// The same sums are in `draw/curve.ts`, which draws it, and a test holds the two to each other.
float curved(float x) {
  vec4 y = curve + vec4(0.0, 1.0 / 3.0, 2.0 / 3.0, 1.0);
  vec3 rise = y.yzw - y.xyz;
  vec4 m = vec4(rise.x, slope(rise.x, rise.y), slope(rise.y, rise.z), rise.z);
  float part = clamp(x, 0.0, 1.0) * 3.0;
  int i = int(min(part, 2.0));
  float t = part - float(i);
  float s = 1.0 - t;
  return y[i] * (1.0 + 2.0 * t) * s * s + m[i] * t * s * s + y[i + 1] * t * t * (3.0 - 2.0 * t) - m[i + 1] * t * t * s;
}
// A colour by its place on the wheel, red to the right and green a third of the way round, with no light of its own.
vec3 hue(vec2 at) {
  at /= max(1.0, length(at));
  vec3 colour = vec3(at.x, -0.5 * at.x + 0.866 * at.y, -0.5 * at.x - 0.866 * at.y);
  return colour - dot(colour, LIGHT);
}

vec4 effect(vec2 uv) {
  vec4 c = getColor(uv);
  // By how much light there is, as a lens or a lamp would have it. What is white stays so, and nothing is cut off.
  vec3 light = pow(clamp(c.rgb, 0.0, 1.0), vec3(2.2));
  vec3 gain = exp2(vec3(exposure + warmth, exposure - tint, exposure - warmth));
  light = gain * light / (1.0 + (gain - 1.0) * light);
  vec3 to = pow(light, vec3(1.0 / 2.2));
  to = clamp(vec3(curved(to.r), curved(to.g), curved(to.b)), 0.0, 1.0);
  to = contrast > 0.0 ? mix(to, to * to * (3.0 - 2.0 * to), contrast) : mix(to, vec3(0.5), -0.7 * contrast);
  to = mix(vec3(dot(to, LIGHT)), to, 1.0 + saturation);
  float l = clamp(dot(to, LIGHT), 0.0, 1.0);
  to += 0.3 * (hue(shadows) * (1.0 - l) * (1.0 - l) + hue(midtones) * 4.0 * l * (1.0 - l) + hue(highlights) * l * l);
  return vec4(mix(c.rgb, clamp(to, 0.0, 1.0), strength), c.a);
}
