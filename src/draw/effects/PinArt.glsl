// Name: Pin art
// Author: Cutup
// Group: Drawn and made
// Levels: on
// @range(30, 90, 1) How many rows of pins there are
uniform float pins; // = 43.0
// @range(0.1, 1) How far the picture pushes them out
uniform float push; // = 0.55
// @color The colour of the metal
uniform vec3 metal; // = vec3(0.8, 0.84, 0.9)
// @range(0, 1) How much of its own colours the picture keeps
uniform float keep; // = 0.6

const float ROUND = 0.46;
const vec3 LAMP = vec3(-0.48, 0.62, 0.62);

vec2 placeOf(vec2 at) { return 1.0 - abs(1.0 - mod((at * vec2(1.0, 0.92)) / pins / vec2(ratio, 1.0) + 0.5, 2.0)); }
vec4 pushed(vec2 at) {
  vec4 c = getSoft(placeOf(at), 0.7 * dots.y / pins);
  c.rgb /= max(c.a, 0.01);
  // a wave goes through under all of them
  float wave = sin(dot(at, vec2(0.11, 0.07)) * 70.0 / pins - 1.7 * seconds) + sin(dot(at, vec2(-0.05, 0.13)) * 70.0 / pins - 1.1 * seconds);
  c.a = push * (6.5 * dot(c.rgb, vec3(0.3, 0.55, 0.15)) + 0.3 * wave + 0.6);
  return c;
}
// The studio: a wide soft lamp above, a narrow one at the side, a dark floor.
float studio(vec3 r) {
  float wide = smoothstep(0.15, 0.5, r.y) * smoothstep(1.0, 0.75, r.y) * smoothstep(0.75, 0.45, abs(r.x + 0.15));
  float side = smoothstep(0.55, 0.7, r.x) * smoothstep(0.95, 0.85, r.x) * smoothstep(0.6, 0.3, abs(r.y));
  return 0.1 + 0.4 * smoothstep(-0.3, 0.1, r.y) + 1.25 * wide + 0.5 * side;
}
// every other row is moved by half a pin
vec2 middle(vec2 p) { float y = floor(p.y); return vec2(floor(p.x + 0.5 * mod(y, 2.0)) - 0.5 * mod(y, 2.0), y) + 0.5; }

vec3 seen(vec2 p) {
  // The eye is below the middle and looks up along the pins, so that they are seen from the side as well.
  vec2 lean = vec2(-p.x / pins * 0.55, 0.62 - 0.3 * p.y / pins);
  float z = push * 7.7 + ROUND, low = 0.0;
  vec3 eye = normalize(vec3(-lean, 1.0)), up = vec3(0.0, 0.0, 1.0);
  p -= lean * 3.5 * push;
  for (int i = 0; i < 14; i++) {
    vec2 q = p + lean * z, at = middle(q);
    vec4 c = pushed(at);
    q = p - at;
    // the head, half a ball, and the shaft beneath it
    vec3 o = vec3(q, 0.0) - vec3(0.0, 0.0, c.a), d = vec3(lean, 1.0);
    float a = dot(d, d), b = dot(o, d), k = b * b - a * (dot(o, o) - ROUND * ROUND);
    float hit = (-b + sqrt(max(k, 0.0))) / a;
    if (k > 0.0 && hit > c.a && hit <= z + 0.01) {
      up = (o + d * hit) / ROUND;
      vec3 r = reflect(-eye, up);
      float shade = 1.0;
      for (int j = 1; j <= 3; j++) {
        float far = float(j) * 0.95;
        shade -= 0.3 * smoothstep(-0.1, 0.9, pushed(middle(at + LAMP.xy * far)).a - c.a - LAMP.z * far * 0.8);
      }
      float high = c.a / (push * 7.5), most = max(c.r, max(c.g, c.b)) + 0.05;
      vec3 tint = mix(metal, pow((c.rgb + 0.05) / most, vec3(1.7)), keep) * (0.16 + 1.08 * high * sqrt(high));
      float gleam = pow(max(dot(r, LAMP), 0.0), 60.0) * shade * (0.25 + 0.75 * high);
      // where heads meet, little light comes in
      float open_ = smoothstep(0.0, 0.75, up.z) * 0.75 + 0.25;
      return tint * (studio(r) * 1.1 + 0.5 * max(dot(up, LAMP), 0.0) * shade) * open_ * (0.45 + 0.55 * shade) + gleam * 0.9;
    }
    a = dot(lean, lean) + 1e-6; b = dot(q, lean);
    const float THIN = 0.28;
    k = b * b - a * (dot(q, q) - THIN * THIN);
    hit = (-b + sqrt(max(k, 0.0))) / a;
    if (k > 0.0 && hit < c.a && hit < z) {
      vec2 n = (q + lean * hit) / THIN;
      return metal * (0.3 + 0.8 * smoothstep(0.2, 0.9, dot(n, vec2(-0.6, -0.5)))) * exp(0.35 * (hit - c.a));
    }
    // on to where the ray leaves this pin's own place
    vec2 out_ = (at - 0.5 * sign(lean) - p) / (abs(lean) + 1e-5) * sign(lean);
    z = min(z, max(out_.x, out_.y)) - 1e-3;
    if (z < 0.0) break;
  }
  return metal * 0.12;
}

vec4 effect(vec2 uv) {
  vec4 was = getColor(uv);
  vec2 p = (uv - 0.5) * vec2(ratio, 1.0) * pins;
  // drawn small, with a pin on a few dots, each dot is looked at in more places
  int looks = pins > 0.12 * dots.y ? 8 : 2;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < looks; i++) {
    vec2 to = vec2((float(i) + 0.5) / float(looks), looks > 2 ? fract(float(i) * 0.618 + 0.3) : float(i) * 0.5 + 0.25) - 0.5;
    sum += clamp(seen((p + to * pins / dots.y) / vec2(1.0, 0.92)), 0.0, 1.0) / float(looks);
  }
  return vec4(mix(was.rgb, sum * was.a, strength), was.a);
}
