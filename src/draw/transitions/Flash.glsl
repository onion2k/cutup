// Name: Flash
// Author: Cutup
// Group: Light

// @range(0, 1) How bright it gets
uniform float strength; // = 1.0
// @range(0, 1) How warm its light is
uniform float warmth; // = 0.25
// @range(0.1, 0.6) When it is at its brightest
uniform float peak; // = 0.28

// Lit, but never more than it is solid, so that what is clear is still clear.
vec4 lit(vec4 c, float light) {
  vec3 most = mix(vec3(1.0), vec3(1.0, 0.84, 0.6), warmth * (1.0 - 0.6 * light)) * c.a;
  // What is bright is blown out first, and all of it at the peak.
  return vec4(mix(min(c.rgb * (1.0 + 2.5 * light), vec3(c.a)), most, light * light * (3.0 - 2.0 * light)), c.a);
}

vec4 transition(vec2 uv) {
  float rise = clamp(progress / peak, 0.0, 1.0), fall = clamp((1.0 - progress) / (1.0 - peak), 0.0, 1.0);
  float light = strength * (progress < peak ? rise * rise * rise : fall * fall * fall);
  // The new shot comes while there is nothing to see but light.
  vec4 c = mix(getFromColor(uv), getToColor(uv), smoothstep(peak - 0.05, peak + 0.05, progress));
  return lit(c, light);
}
