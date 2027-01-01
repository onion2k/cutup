// Name: Insect eye
// Author: Cutup
// Group: Glass and water
// Levels: on
// @range(0.025, 0.15) How large each lens is
uniform float size; // = 0.085
// @range(0, 1) How much of the scene is in each lens
uniform float view; // = 0.6
// @range(0, 1) How strongly it shimmers in colours
uniform float sheen; // = 0.5
// @range(0, 1) How round the whole eye is
uniform float dome; // = 0.6

vec2 inside(vec2 at) { return 1.0 - abs(1.0 - mod(at, 2.0)); }

vec4 effect(vec2 uv) {
  vec2 wide = vec2(ratio, 1.0), p = (uv - 0.5) * wide;
  // the lenses lie on a ball, so those at its sides are seen aslant
  float ball = 0.5 * length(wide) * mix(3.0, 1.03, dome), far = length(p), around = asin(min(far / ball, 0.999)) * ball;
  vec2 m = p * (far > 1e-4 ? around / far : 1.0) + vec2(sin(seconds * 0.11), cos(seconds * 0.083)) * 0.25;
  vec2 grid = vec2(1.0, 1.7320508), g = m / size;
  vec2 a = mod(g, grid) - 0.5 * grid, b = mod(g - 0.5 * grid, grid) - 0.5 * grid, q = dot(a, a) < dot(b, b) ? a : b;
  vec2 k = abs(q);
  float edge = 0.5 - max(k.x, dot(k, grid * 0.5)), dot_ = ball / sqrt(ball * ball - min(far * far, ball * ball * 0.97)) / (size * dots.y);
  vec2 mid = (g - q) * size - (m - p * (far > 1e-4 ? around / far : 1.0));
  float off = length(mid), turn = min(off / ball, 1.5);
  mid *= off > 1e-4 ? sin(turn) * ball / off : 1.0;

  // its own small view of all that is round it, but as light as the picture is there, by which that is known from afar
  float reach = mix(1.0, 11.0, view * strength) * size;
  vec2 middle = 0.5 + mid / wide;
  vec2 to = q * (1.0 + 0.5 * dot(q, q) * strength) * reach / wide;
  vec4 seen = vec4(0.0), its = vec4(0.0), round_ = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 tap = (vec2(i & 1, i >> 1) - 0.5) / wide;
    seen += getSoft(inside(middle + to + tap * reach * 0.5 * dot_), max(reach / size * 0.7, 1.0)) / 4.0;
    its += getSoft(inside(middle + tap * size * 0.5), size * 0.5 * dots.y) / 4.0;
    round_ += getSoft(inside(middle + tap * reach * 0.5), reach * 0.5 * dots.y) / 4.0;
  }
  vec4 c = getColor(uv);
  vec3 made = clamp(its.rgb * 0.85 + seen.rgb * 0.95 - round_.rgb * 0.7, 0.0, 1.0);

  vec3 up = normalize(vec3(p / ball + q * 1.5, sqrt(max(1.0 - far * far / ball / ball, 0.02))));
  vec3 lamp = normalize(vec3(-0.4 + 0.25 * sin(seconds * 0.27), 0.62, 0.68));
  float facing = clamp(up.z, 0.0, 1.0), rim = pow(1.0 - facing, 2.0);
  float shine = pow(max(dot(up, normalize(lamp + vec3(0, 0, 1))), 0.0), 90.0) + 0.3 * smoothstep(0.55, 0.9, dot(up, normalize(vec3(0.5, -0.6, 0.6)))) * smoothstep(0.0, 0.2, edge);
  // colours that go round as the face of each lens turns away
  float film = 1.3 * facing + 0.9 * dot(p, vec2(0.5, 0.8)) + seconds * 0.05;
  vec3 colours = 0.5 + 0.5 * cos(6.2831853 * (film + vec3(0.0, 0.33, 0.67)));
  made *= 0.62 + 0.5 * max(dot(up, lamp), 0.0);
  made = mix(made, made * (0.5 + 1.1 * colours) + colours * 0.16, sheen * (0.3 + 0.7 * smoothstep(0.0, 0.5, rim)));
  made += (1.0 - min(made, 1.0)) * (shine * 0.9 + colours * rim * 0.45 * sheen);
  made *= 0.12 + 0.88 * smoothstep(-0.02 - 0.6 * dot_, 0.02 + 0.6 * dot_, edge - 0.022);
  made *= 1.0 - 0.55 * smoothstep(0.55, 1.0, far / ball);
  return vec4(mix(c.rgb, clamp(made, 0.0, 1.0) * c.a, strength), c.a);
}
