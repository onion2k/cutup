// Name: Northern lights
// Author: Cutup
// Group: Light
// Passes: 2
// Levels: on
// @color The colour along its lower edge
uniform vec3 low; // = vec3(0.1, 1.0, 0.45)
// @color The colour it fades into above
uniform vec3 high; // = vec3(0.6, 0.15, 1.0)
// @range(0, 1) How bright it is
uniform float amount; // = 0.55
// @range(0, 1) How dark the picture is beside it
uniform float night; // = 0.5

float chance(int at) {
  uint v = uint(at) * 1664525u + 1013904223u;
  v = (v ^ (v >> 15u)) * 2246822519u;
  v = (v ^ (v >> 13u)) * 3266489917u;
  return float((v ^ (v >> 16u)) >> 8u) / 16777215.0;
}
float noise(float x) {
  float i = floor(x), f = x - i;
  return mix(chance(int(i)), chance(int(i) + 1), f * f * (3.0 - 2.0 * f));
}

// a ray goes up through the curtains, which hang over a plain and are seen from below
vec3 curtains(vec2 uv) {
  float t = seconds;
  vec3 way = vec3((uv.x - 0.5) * ratio * 1.15, 0.12 + 0.85 * uv.y, 1.0), sum = vec3(0.0);
  const int STEPS = 44;
  for (int i = 0; i < STEPS; i++) {
    float k = (float(i) + 0.5) / float(STEPS), up = 1.0 + 1.3 * k * k;
    vec2 p = way.xz * up / way.y;
    if (p.y > 9.0) continue;
    // as wide as it is from one step to the next, or the steps would show
    float gap = 2.6 * k / float(STEPS) / way.y, wide = 0.06 + 1.5 * gap * (1.0 + 0.6 * abs(way.x)), fine = gap * abs(way.x);
    // folds in folds, each swaying at its own pace
    float bend = 0.7 * sin(p.x * 0.8 + t * 0.11) + 0.3 * sin(p.x * 2.1 - t * 0.23 + p.y) + 0.12 * sin(p.x * 5.3 + t * 0.5 + p.y * 2.0);
    float across = (p.y + bend) * 0.62 + t * 0.02, sheet = floor(across);
    float off = (across - sheet - 0.5) / 0.62;
    float line = exp(-off * off / (wide * wide)) * sqrt(0.06 / wide) + 0.1 * exp(-abs(off) * 7.0);
    float along = p.x + off * 0.5 + sheet * 7.7;
    float rays = (0.25 + 1.1 * mix(noise(along * 9.0 + t * 0.35), 0.5, smoothstep(0.04, 0.12, fine))) * (0.4 + 0.9 * mix(noise(along * 26.0 - t * 0.5), 0.5, smoothstep(0.015, 0.04, fine))) * smoothstep(0.15, 0.7, noise(along * 0.9 + t * 0.09));
    vec3 tint = mix(low, high, smoothstep(0.1, 0.75, k));
    sum += tint * line * rays * exp(-3.2 * k) * smoothstep(0.0, 0.06, k) * k * smoothstep(9.0, 3.0, p.y);
  }
  return sum * 3.4;
}

vec4 effect(vec2 uv) {
  // what is dark is known by the whole of a place, not by a dot of it
  if (pass == 0) return vec4(1.0 - exp(-curtains(uv)), dot(getSoft(uv, 0.008 * dots.y).rgb, vec3(0.3, 0.6, 0.1)));
  vec4 c = getFirst(uv);
  float grey = 0.0;
  vec3 glow = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    float k = sqrt((float(i) + 0.5) / 12.0), turn = float(i) * 2.399963;
    vec2 to = vec2(cos(turn) / ratio, sin(turn)) * k;
    grey += getSoft(uv + to * 0.022, 0.014 * dots.y).a / 12.0;
    glow += getSoft(uv + to * 0.22 + vec2(0.0, 0.12), 0.12 * dots.y).rgb / 12.0;
  }
  // towards the top some of it hangs before what is light as well, or a light picture would have none
  float behind = mix(smoothstep(0.42, 0.14, grey), 1.0, 0.45 * smoothstep(0.35, 1.0, uv.y));
  vec3 lit = c.rgb * (1.0 - night * mix(0.65, 0.85, behind)) + (c.rgb * 3.0 + 0.05 * c.a) * glow * amount * 1.4;
  vec3 sky = getColor(uv).rgb * behind * amount * 1.9;
  lit += min(sky, 1.0) * (c.a - min(lit, c.a));
  return vec4(mix(c.rgb, clamp(lit, 0.0, c.a), strength), c.a);
}
