// Name: Sharpen
// Author: Cutup
// Group: Show, hide and sharpen
// Alpha: straight
// Levels: on
// @range(0, 1) How crisp it is made
uniform float amount; // = 0.6
// @range(0.0005, 0.008) How far from an edge it reaches, as a part of the height
uniform float size; // = 0.004

float lightOf(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

vec4 effect(vec2 uv) {
  vec4 c = getColor(uv);
  float light = lightOf(c.rgb);
  float least = light, most = light;
  vec2 sum = vec2(light, 1.0) * c.a;
  // two rings, the outer one turned by half a step so that no tap lies behind another
  for (int i = 0; i < 16; i++) {
    float far = i < 8 ? 0.5 : 1.0;
    float turn = (float(i) + (i < 8 ? 0.0 : 0.5)) * 0.785398163;
    vec4 near = getSoft(uv + vec2(cos(turn) / ratio, sin(turn)) * size * far, size * far * 0.7 * dots.y);
    float its = lightOf(near.rgb);
    float w = near.a * (i < 8 ? 1.0 : 0.5);
    sum += vec2(its, 1.0) * w;
    // what is clear has no light of its own to go by
    its = mix(light, its, near.a);
    least = min(least, its);
    most = max(most, its);
  }
  float by = sum.y > 0.0 ? light - sum.x / sum.y : 0.0;
  // the faintest differences are noise, and are mostly left alone
  by *= abs(by) / (abs(by) + 0.005);
  // it slows as it nears a little past the lightest and darkest that lie about it, or an edge would have a halo
  float room = 0.06 * amount;
  float reach = max(room + (by > 0.0 ? most - light : light - least), 0.0001);
  by *= 8.0 * amount;
  by *= reach / (reach + abs(by));
  // the same for all three colours, so that no edge is tinted
  return vec4(clamp(c.rgb + by * strength, 0.0, 1.0), c.a);
}
