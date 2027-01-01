// Name: Glass ball
// Author: Cutup
// Group: In 3D
// A ball higher than the frame, so that it hides the line where the one shot ends and the other begins. A ray is bent as it goes in
// and as it comes out, each colour by its own measure, and where it then points to is looked up in the next shot.
// @range(0, 1) How far colours part at the rim
uniform float rainbow; // = 0.5
// @range(0, 1) How strong the light and the shadow are
uniform float shine; // = 0.6
// @switch Roll the other way
uniform bool back; // = false
// @color The light it gathers
uniform vec3 light; // = vec3(1.0, 0.93, 0.80)

vec2 mirror(vec2 v) { return 1.0 - abs(1.0 - mod(v, 2.0)); }
// a soft round lamp, as it is seen in the glass
float lampIn(vec3 way, vec3 at, float soft) {
  vec3 x = normalize(cross(at, vec3(0.0, 1.0, 0.0))), y = cross(x, at);
  vec2 q = vec2(dot(way, x), dot(way, y)) / max(dot(way, at), 0.05);
  return smoothstep(0.42 + soft, 0.36, length(q)) * (0.65 + 0.35 * smoothstep(0.1, 0.4, length(q))) * step(0.05, dot(way, at));
}

vec4 transition(vec2 uv) {
  float t = clamp(progress, 0.0, 1.0);
  if (t <= 0.0) return getFromColor(uv);
  if (t >= 1.0) return getToColor(uv);
  // it goes along the longer side, and down where that is the height
  bool tall = ratio < 1.0;
  float ball = 0.58 * min(ratio, 1.0), to = back ? -1.0 : 1.0, reach = 0.5 * max(ratio, 1.0) + ball * 1.35;
  vec2 frame = vec2(ratio, 1.0), p = (uv - 0.5) * frame, way = tall ? vec2(0.0, -to) : vec2(to, 0.0);
  float at = mix(0.0 - reach, reach - ball * 0.3, mix(t, smoothstep(0.0, 1.0, t), 0.6)), dot_ = fwidth(uv.y), shade = shine * smoothstep(0.0, 0.15, t);
  vec2 q = vec2(dot(p, way) - at, dot(p, vec2(-way.y, way.x))) / ball;
  float r = length(q);
  vec4 c = q.x < 0.0 ? getToColor(uv) : getFromColor(uv);

  // the shadow lies ahead, and in it the light comes together in a bright cusp
  vec2 s = q - vec2(0.9, -0.08);
  c.rgb *= 1.0 - 0.85 * shade * smoothstep(1.2, 0.3, length(s * vec2(0.85, 1.0)));
  vec3 run = (0.62 - s.x + vec3(0.07, 0.0, -0.08) * rainbow) * 1.5;
  vec3 side = s.y * s.y / (0.12 * pow(max(run, 0.0), vec3(1.6)) + 2e-3);
  vec3 pool = smoothstep(0.0, 0.5, run) * (exp(-side * 1.2) * 0.7 + 1.1 * exp(-9.0 * (side - 1.0) * (side - 1.0))) * exp(-run * 0.7);
  c.rgb = min(c.rgb + (c.rgb + 0.15 * c.a) * light * pool * shade * 1.7, c.a);
  if (r > 1.0 + 2.0 * dot_) return c;

  vec2 flat_ = (way * q.x + vec2(-way.y, way.x) * q.y) * min(1.0, 0.9995 / max(r, 1e-4));
  vec3 n = vec3(flat_, sqrt(1.0 - dot(flat_, flat_))), eye = vec3(0.0, 0.0, -1.0);
  vec3 sum = vec3(0.0), whole = vec3(0.0);
  float solid = 0.0;
  for (int i = 0; i < 8; i++) {
    float k = float(i) / 7.0, glass = 1.5 + (k - 0.5) * 0.16 * rainbow;
    vec3 in_ = refract(eye, n, 1.0 / glass), x = n - 2.0 * dot(n, in_) * in_, out_ = refract(in_, -x, glass);
    float turned = length(out_.xy), a = atan(turned, -out_.z);
    vec4 one = getToColor(mirror(out_.xy / max(turned, 1e-4) * a * 0.84 / frame + 0.5 + 0.12 * way * at / frame));
    vec3 part = clamp(1.5 - abs(4.0 * k - vec3(1.0, 2.0, 3.0)), 0.0, 1.0);
    sum += part * one.rgb;
    whole += part;
    solid += one.a / 8.0;
  }
  vec3 look = sum / whole;
  // the rim sends back more than it lets through, and the lamp is seen in the front of the ball and again in its far side
  float rim = pow(1.0 - n.z, 4.0);
  vec3 back_ = reflect(eye, n), lamp = normalize(vec3(-0.55, 0.6, 0.6));
  look *= 1.0 - 0.6 * smoothstep(0.75, 1.0, r) * (0.6 - 0.4 * dot(flat_, lamp.xy));
  vec3 lit = light * shine * (1.05 * lampIn(back_, lamp, 0.05) + 0.16 * lampIn(reflect(eye, normalize(vec3(-flat_ * 0.8, n.z))), lamp, 0.15));
  lit += light * shine * (0.55 * rim + 0.5 * smoothstep(0.8, 0.97, r) * smoothstep(1.0, 0.97, r) * smoothstep(0.1, 1.0, dot(flat_, -lamp.xy)));
  look += lit * solid;
  return mix(c, vec4(min(look, solid), solid), smoothstep(1.0 + dot_ / ball, 1.0 - dot_ / ball, r));
}
