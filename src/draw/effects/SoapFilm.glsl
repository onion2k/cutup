// Name: Soap film
// Author: Cutup
// Group: Light
// Levels: on
// @range(0, 1) How bright its colours are
uniform float amount; // = 0.55
// @range(0, 1) How many bands of colour there are
uniform float bands; // = 0.45
// @range(0, 1) How much the film bends the picture
uniform float bend; // = 0.4
// @range(0, 2) How fast it flows
uniform float speed; // = 1.0

vec2 inside(vec2 at) { return 1.0 - abs(1.0 - mod(at, 2.0)); }

// how thick it is, in millionths of a metre: it drains, so it is thickest below, but eddies in eddies stir it
float thick(vec2 p, float t) {
  vec2 q = p;
  float k = 2.4;
  for (int i = 0; i < 7; i++) {
    vec2 r = vec2(q.x * 0.8 + q.y * 0.6, q.y * 0.8 - q.x * 0.6) * k + float(i) * 2.4;
    q += vec2(sin(r.y + t * 0.21), cos(r.x + sin(r.y * 0.6) - t * 0.17)) * (i == 0 ? 0.42 : 0.52) / k;
    k *= 1.62;
  }
  float h = 0.4 - q.y * (0.35 + 1.1 * bands) + 0.08 * sin(q.x * 5.0 + t * 0.1);
  return 0.5 * (h + sqrt(h * h + 0.01));
}

vec4 effect(vec2 uv) {
  vec2 wide = vec2(ratio, 1.0), p = (uv - 0.5) * wide;
  float t = seconds * speed, h = thick(p, t), e = 0.006;
  vec2 slope = (vec2(thick(p + vec2(e, 0), t), thick(p + vec2(0, e), t)) - h) / e;
  // and the whole of it sways like a sail
  vec2 sail = vec2(cos(p.x * 2.3 + p.y * 1.1 + t * 0.4), sin(p.y * 2.9 - p.x * 0.8 + t * 0.31));
  vec3 up = normalize(vec3(slope * 0.07 + sail * 0.22, 1.0));
  vec4 c = getColor(inside(uv - up.xy * bend * 0.085 * strength / wide));

  // light comes back from both faces of it, and each wavelength is put out or made stronger by how thick it is there
  float slant = sqrt(1.0 - dot(up.xy, up.xy) / 1.77);
  vec3 film = vec3(0.0), all = vec3(0.0);
  for (int i = 0; i < 9; i++) {
    float wave = 0.4 + 0.0335 * float(i), back = sin(6.2831853 * 1.33 * h * slant / wave);
    vec3 w = exp(-pow((wave - vec3(0.605, 0.545, 0.45)) / vec3(0.038, 0.036, 0.026), vec3(2.0)));
    w.r += 0.12 * exp(-pow((wave - 0.43) / 0.02, 2.0));
    film += w * back * back;
    all += w;
  }
  film /= all;
  // greyness is taken out of it, as the eye does before a dark room
  film = clamp(mix(vec3(dot(film, vec3(0.33))), film, 1.2), 0.0, 1.0);

  // what it mirrors: two tall windows, bent as it is, and the scene itself
  vec2 r = p + sail * 0.1 + slope * 0.015;
  float window = smoothstep(0.13, 0.02, abs(r.x + 0.42 + 0.3 * r.y)) * smoothstep(-0.35, 0.1, r.y) + 0.7 * smoothstep(0.07, 0.0, abs(r.x - 0.5 + 0.25 * r.y)) * smoothstep(0.3, -0.2, r.y);
  float edge = smoothstep(0.35, 1.0, length(p / wide) * 1.5);
  vec3 room = 0.4 + 0.6 * window + 0.35 * edge + 0.5 * getSoft(inside(vec2(1.0 - uv.x, uv.y) + up.xy * 0.3), 0.15 * dots.y).rgb;
  vec3 light = film * room * amount * 1.15 * strength;
  vec3 made = c.rgb * (1.0 - 0.35 * amount * strength * (1.0 - film));
  return vec4(made + min(light, 1.0) * max(c.a - made, 0.0), c.a);
}
