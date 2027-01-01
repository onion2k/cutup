// Name: Liquid chrome
// Author: Cutup
// Group: Glass and water
// Levels: on
// @range(0, 1) How deep the metal is pressed
uniform float depth; // = 0.5
// @range(0, 1) How smooth it is, and how much of what is small melts away
uniform float smoothness; // = 0.3
// @range(0, 1) How much it flows
uniform float flow; // = 0.4
// @range(0, 1) How much of the picture's own colours are in the metal
uniform float tint; // = 0.15
// @range(0, 2) How fast it moves
uniform float speed; // = 1.0

const float TAU = 6.283185307179586;

// Slow waves across each other, each bent by the last, with which way they slope: it never comes round as one sees it.
vec3 swell(vec2 p, float t) {
  vec3 sum = vec3(0.0);
  float size = 1.0, many = 3.1, turn = 0.7;
  for (int i = 0; i < 5; i++) {
    vec2 way = vec2(cos(turn), sin(turn));
    float at = dot(p, way) * many + t * (0.55 + 0.13 * float(i)) + 1.7 * float(i);
    sum += size * vec3(sin(at), way * many * cos(at));
    p += way.yx * vec2(-1.0, 1.0) * 0.16 * size * sin(at);
    size *= 0.62; many *= 1.55; turn += 2.1;
  }
  return sum;
}
// Whether v is past a line, and never less than a dot from no to yes, or it would be jagged.
float past(float line, float v, float soft) { return smoothstep(line - soft, line + soft, v); }

float lobe(float v, float at, float wide) { v = (v - at) / wide; return exp(-v * v); }

// What stands about it, by formula: a wall that darkens upwards to a black ceiling, long soft lamps overhead and at one
// side, a black card at the other, and the one hard line of all chrome, where the wall meets a black floor.
float studio(float y, float x) {
  float soft = clamp(0.8 * length(vec2(fwidth(y), fwidth(x))), 0.02, 0.4);
  float wall = mix(1.05, 0.22, smoothstep(-0.42, 0.34, y));
  float ground = mix(0.0, 0.62, smoothstep(-0.38, -0.95, y));
  float c = mix(ground, wall, past(-0.40, y, soft));
  c += 1.15 * lobe(y, 0.52, 0.10) + 0.95 * lobe(x, 0.50, 0.11) * past(-0.7, y, 0.3) + 0.35 * lobe(y, -0.62, 0.05);
  c *= 1.0 - 0.92 * lobe(x, -0.44, 0.15);
  return c * (1.0 - 0.85 * lobe(y, 0.80, 0.13));
}

vec4 effect(vec2 uv) {
  vec4 was = getColor(uv);
  vec2 shape = vec2(ratio, 1.0), p = uv * shape;
  float t = seconds * speed;
  vec3 wave = swell(p, t);
  // the picture swims in it, but for its edges, past which there is nothing
  vec2 room = smoothstep(vec2(0.0), vec2(0.12), uv) * smoothstep(vec2(0.0), vec2(0.12), 1.0 - uv);
  vec2 at = uv + wave.yz / shape * 0.0022 * flow * strength * room;
  // how high it is, softened, and how that slopes, in one go: whole steps of brightness would be seen as steps in the metal
  float size = mix(0.007, 0.040, smoothness);
  vec2 slope = vec2(0.0), fine = vec2(0.0);
  vec4 mean = vec4(0.0);
  float all = 0.0;
  for (int i = 0; i < 28; i++) {
    float k = sqrt((float(i) + 0.5) / 28.0) * 2.4, turn = float(i) * 2.399963;
    vec2 way = vec2(cos(turn), sin(turn)) * k;
    float w = exp(-0.5 * k * k);
    vec4 c = getSoft(at + way * size / shape, size * dots.y);
    float high = dot(c.rgb, vec3(0.3, 0.55, 0.15));
    slope += w * way * high;
    mean += w * c;
    all += w;
    if (i < 14) {
      vec4 d = getSoft(at + way * size * 0.45 / shape, size * 0.5 * dots.y);
      fine += w * way * dot(d.rgb, vec3(0.3, 0.55, 0.15));
    }
  }
  slope /= all; mean /= all; fine /= all;
  float deep = 0.6 + 5.0 * depth;
  // fur and wood are to be a sheen and not a rash of dots, so what is hardly there is less than it was
  slope *= dot(slope, slope) / (dot(slope, slope) + 0.0004);
  fine *= dot(fine, fine) / (dot(fine, fine) + 0.0012);
  vec2 lean = slope * deep * 1.7 + fine * deep * 0.8 + wave.yz * 0.06 * (0.3 + flow);
  // it is never so steep that all of the room is seen in one dot
  lean /= sqrt(1.0 + 0.35 * dot(lean, lean));
  vec3 n = normalize(vec3(-lean, 1.0));
  vec3 r = reflect(normalize(vec3((uv - 0.5) * shape * 0.3, -1.0)), n);
  // What is light stands higher and reflects what is higher up, by which a face is still that face.
  float high = pow(clamp(dot(mean.rgb, vec3(0.3, 0.55, 0.15)) / max(mean.a, 0.01), 0.0, 1.0), 0.6);
  float metal = studio(r.y + 0.12 * wave.x * (0.3 + flow), r.x);
  metal = metal * mix(0.35, 1.25, high) + 0.10 * high;
  metal = metal / (1.0 + 0.18 * metal * metal);
  vec3 cool = mix(vec3(0.80, 0.92, 1.10), vec3(1.03, 1.0, 0.97), smoothstep(0.1, 0.9, metal));
  vec3 own = mean.rgb / max(max(mean.r, max(mean.g, mean.b)), 0.02);
  own = mix(vec3(1.0), own * own, smoothstep(0.02, 0.12, max(mean.r, max(mean.g, mean.b))));
  // colour is in what the metal reflects, and the lamps stay white
  vec3 c = metal * mix(cool, own * 1.15, 0.8 * tint * (1.0 - 0.6 * smoothstep(0.8, 1.1, metal)));
  c = clamp(c, 0.0, 1.0) * was.a;
  return vec4(mix(was.rgb, c, strength * (1.6 - 0.6 * strength)), was.a);
}
