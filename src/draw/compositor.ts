/**
 * Runs the passes for a frame on one WebGL2 context. A picture goes to the graphics card once and stays there. Everything on
 * the way is multiplied by how solid it is, so that a clear edge does not darken, and what a shader wants otherwise is
 * made so for it and back again.
 */
import { SHOT, type Inside, type Pass, type Size, type Target } from './passes';
import type { Look } from '../core/project';
import { valuesOf, type Shader } from './shader';

export interface Upright extends Size {
  /** How far what is given is to be turned clockwise to stand upright. The size is that once it does. */
  readonly turn: 0 | 90 | 180 | 270;
}
type Picture = VideoFrame | ImageBitmap;

export interface Compositor {
  /** The sizes of the pictures at hand. */
  readonly sizes: ReadonlyMap<string, Size>;
  /** How many programs were made since the beginning. It is not to grow while anything plays. */
  readonly made: number;
  resize(size: Size): void;
  /** Takes a picture in, in place of the last by that name. Whoever gave it closes it. */
  take(key: string, picture: Picture, as: Upright): void;
  forget(key: string): void;
  /**
   * Makes these ready, so that nothing is made as they are first seen, and gives back the names of those that this browser
   * cannot make. A transition that was never made ready is the first one that was, which is to be a plain one, and an effect
   * that was not does nothing.
   */
  ready(shaders: readonly Shader[]): string[];
  /** The passes are in pixels of this frame, which is the project's, whatever size it is drawn at. */
  draw(passes: readonly Pass[], frame: Size, ground?: 'white'): void;
  /** What was drawn, from the top left. To be asked for before anything else is awaited. */
  read(): Uint8ClampedArray<ArrayBuffer>;
  /**
   * Waits until what was drawn last is done with on the graphics card. The next is begun only then, so that no more than one
   * is ever on its way, and decoders have the time between.
   */
  free(): Promise<void>;
}

const START = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\n';
/** A rectangle, turned about its middle and a pixel larger all round, for its edges to be smooth when they lie aslant. */
const PLACE_VERTEX = `${START}
uniform vec2 frame, middle, half_, turn;
uniform float dot_, beyond;
out vec2 at;
void main() {
  at = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * (half_ + dot_ + beyond);
  vec2 p = middle + vec2(turn.x * at.x - turn.y * at.y, turn.y * at.x + turn.x * at.y);
  gl_Position = vec4(p.x / frame.x * 2.0 - 1.0, 1.0 - p.y / frame.y * 2.0, 0.0, 1.0);
}`;
/**
 * What is cut off at a box, in dots of the canvas from its bottom left. Straight sides are where a dot begins or ends and never
 * half in one, so that two that meet have each dot between them once, and nothing of what is behind is seen there.
 */
const INSIDE = `uniform vec4 inside;
uniform float round_, rim;
uniform bool cut, sharp;
vec4 within_box(vec4 colour, float solid) {
  if (!cut) return colour;
  vec2 at = gl_FragCoord.xy;
  vec2 near = min(at - inside.xy, inside.zw - at);
  if (round_ > 0.0) {
    if (sharp) {
      if (near.y <= 0.0) return vec4(0.0);
      near.y = at.y - inside.y;
    }
    vec2 past = max(round_ - near, 0.0);
    return colour * clamp(round_ - length(past) + 0.5, 0.0, 1.0);
  }
  if (any(lessThan(at, inside.xy)) || any(greaterThanEqual(at, inside.zw))) return vec4(0.0);
  return min(near.x, near.y) < rim ? vec4(solid) : colour;
}`;
const PLACE_FRAGMENT = `${START}
${INSIDE}
uniform sampler2D source;
uniform vec2 half_;
uniform float opacity, dot_;
uniform int quarter;
in vec2 at;
out vec4 colour;
void main() {
  vec2 uv = at / half_ * 0.5 + 0.5;
  if (quarter == 1) uv = vec2(uv.y, 1.0 - uv.x);
  else if (quarter == 2) uv = 1.0 - uv;
  else if (quarter == 3) uv = vec2(1.0 - uv.y, uv.x);
  else if (quarter == 4) uv.y = 1.0 - uv.y;
  vec2 from = half_ - abs(at);
  // One that goes up to the side of its box goes all the way, though that is half way through a dot.
  float there = clamp(min(from.x, from.y) / dot_ + (cut ? 1.0 : 0.5), 0.0, 1.0);
  colour = within_box(texture(source, uv) * opacity * there, opacity * there);
}`;
/**
 * The same with its edges going on to those of the frame: right beside it just what is at the edge, and farther out more and
 * more of what is along there, run together. So a plain ground goes on as it is, and of anything else a soft glow is left.
 * That takes far too long to work out for each dot of a frame. It is drawn `rough` first, in a small picture, and only beside
 * the picture, where it would be seen, is it worked out for each dot.
 */
const AROUND_FRAGMENT = `${START}
${INSIDE}
uniform sampler2D source, glow;
uniform vec2 half_, canvas;
uniform float opacity, around, grain, cell;
uniform int quarter;
uniform bool small, rough;
in vec2 at;
out vec4 colour;
vec2 turned(vec2 uv) {
  if (quarter == 1) return vec2(uv.y, 1.0 - uv.x);
  if (quarter == 2) return 1.0 - uv;
  if (quarter == 3) return vec2(1.0 - uv.y, uv.x);
  if (quarter == 4) return vec2(uv.x, 1.0 - uv.y);
  return uv;
}
vec4 along_edge(vec2 past, float far) {
  vec2 edge = clamp(at, -half_, half_);
  // Along the edge, over as much of it as it is away, up to a third of the picture.
  vec2 along = past.yx / far;
  float apart = min(far, min(half_.x, half_.y) * 0.67) / 8.0;
  float level = log2(max(1.0, apart * grain));
  vec4 sum = vec4(0.0);
  float all = 0.0;
  for (int i = -8; i <= 8; i++) {
    float weight = exp(-float(i * i) / 24.0);
    vec2 there = clamp(edge + along * apart * float(i), -half_, half_);
    sum += textureLod(source, turned(there / half_ * 0.5 + 0.5), level) * weight;
    all += weight;
  }
  return sum / all;
}
void main() {
  vec2 uv = turned(at / half_ * 0.5 + 0.5);
  vec4 within = small ? texture(source, uv) : textureLod(source, uv, 0.0);
  vec2 past = max(abs(at) - half_, 0.0);
  float far = length(past);
  if (rough) colour = far == 0.0 ? within : along_edge(past, far);
  else if (far == 0.0) colour = within * opacity;
  else {
    // So near that a dot of the small picture could have something of what is within in it, it is not gone by.
    float by = smoothstep(cell, 3.0 * cell, far);
    vec4 its = by > 0.0 ? texture(glow, gl_FragCoord.xy / canvas) : vec4(0.0);
    if (by < 1.0) its = mix(along_edge(past, far), its, by);
    colour = its * opacity * around;
  }
  if (!rough) colour = within_box(colour, opacity);
}`;
/** How many dots the longer side of that small picture has at least, and how many of the frame go in one of its own at most. */
const ROUGH = 120;
const MOST_ROUGH = 8;
const JOIN_VERTEX = `${START}
out vec2 cut_uv;
void main() {
  cut_uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(cut_uv * 2.0 - 1.0, 0.0, 1.0);
}`;
/** What a transition is given by its contract. */
const FOR_TRANSITION = `uniform float progress, ratio;
vec4 getFromColor(vec2 uv) { return cut_given(texture(cut_from, uv)); }
vec4 getToColor(vec2 uv) { return cut_given(texture(cut_to, uv)); }`;
/**
 * And an effect: the picture as the pass before left it, and as it was before the first; the average of so many of its dots
 * about a place; how strong it is, over 0 and up to 1; how far into the video it is; how much wider than high the picture
 * is, and how many dots it has each way.
 */
const FOR_EFFECT = `uniform float strength, seconds, ratio;
uniform vec2 dots;
uniform int pass;
vec4 getColor(vec2 uv) { return cut_given(texture(cut_from, uv)); }
vec4 getFirst(vec2 uv) { return cut_given(texture(cut_to, uv)); }
vec4 getSoft(vec2 uv, float across) { return cut_given(textureLod(cut_from, uv, log2(max(across, 1.0)))); }`;
const fragmentOf = ({ kind, source, straight }: Shader) => `${START}
uniform sampler2D cut_from, cut_to;
in vec2 cut_uv;
out vec4 cut_colour;
vec4 cut_given(vec4 c) { return ${straight ? 'c.a > 0.0 ? vec4(c.rgb / c.a, c.a) : vec4(0.0)' : 'c'}; }
${kind === 'effect' ? FOR_EFFECT : FOR_TRANSITION}
${source}
void main() {
  vec4 c = ${kind}(cut_uv);
  cut_colour = ${straight ? 'c.a > 0.0 ? vec4(clamp(c.rgb, 0.0, 1.0) * c.a, c.a) : vec4(0.0)' : 'c'};
}`;

/** How many dots the longer side of a picture can have on its way through effects. */
const MOST_DOTS = 4096;

interface Program {
  readonly program: WebGLProgram;
  at(name: string): WebGLUniformLocation | null;
}

export function createCompositor(canvas: OffscreenCanvas): Compositor {
  const context = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
  if (!context) throw new Error('This browser has no WebGL2.');
  const gl = context;
  let made = 0;

  function programOf(vertex: string, fragment: string): Program {
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      // prettier-ignore
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const why = gl.getAttachedShaders(program)?.map((shader) => gl.getShaderInfoLog(shader));
      gl.deleteProgram(program);
      throw new Error([...(why ?? []), gl.getError()].filter(Boolean).join('\n'));
    }
    made++;
    const known = new Map<string, WebGLUniformLocation | null>();
    return {
      program,
      at(name) {
        if (!known.has(name)) known.set(name, gl.getUniformLocation(program, name));
        return known.get(name)!;
      },
    };
  }

  function texture(): WebGLTexture {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return texture;
  }
  /** A picture to draw in, of the size of the canvas if no other is said. */
  function aside({ width, height }: Size = canvas) {
    const its = texture();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const buffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, its, 0);
    return { texture: its, buffer };
  }
  const away = ({ texture, buffer }: ReturnType<typeof aside>) => {
    gl.deleteFramebuffer(buffer);
    gl.deleteTexture(texture);
  };

  const place = programOf(PLACE_VERTEX, PLACE_FRAGMENT);
  const rounded = programOf(PLACE_VERTEX, AROUND_FRAGMENT);
  const looks = new Map<string, { readonly shader: Shader; readonly program: Program }>();
  /**
   * What effects are drawn in, three for each size: one to read, one to write, and what there was before the first pass. They
   * are kept from frame to frame while there is anything of that size.
   */
  const rooms = new Map<string, { readonly sides: ReturnType<typeof aside>[]; used: boolean }>();
  let shot: (Size & { readonly room: ReturnType<typeof aside>[]; now: ReturnType<typeof aside> }) | undefined;
  let sent: WebGLSync | undefined;
  const pictures = new Map<
    string,
    Upright & { readonly texture: WebGLTexture; readonly room: string; levels: boolean }
  >();
  let frame: Size = { width: canvas.width, height: canvas.height };
  let sides = { from: aside(), to: aside() };
  /** What goes on round a picture, drawn small, once there is any. */
  let glow: (Size & ReturnType<typeof aside>) | undefined;
  /** Something to read where there is nothing yet. */
  const blank = aside({ width: 1, height: 1 }).texture;
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const keyOf = ({ kind, id }: Pick<Shader, 'kind' | 'id'>) => `${kind} ${id}`;
  const first = () => [...looks.values()].find(({ shader }) => shader.kind === 'transition');
  /** A clear one to draw on, or the screen as it is, over which it is laid. */
  const onto = (to: Target, over = false) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to === 'screen' ? null : sides[to].buffer);
    if (to === 'screen' || over) gl.enable(gl.BLEND);
    else {
      gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
  };
  const bind = (unit: number, texture: WebGLTexture) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  };

  function lay({ source, to, middle, half, turn, opacity, around, inside, over }: Pass & { kind: 'place' }): void {
    const made = source === SHOT ? shot : undefined;
    const picture = made ? undefined : pictures.get(source)!;
    if (!around) onto(to, over);
    bind(0, made ? made.now.texture : picture!.texture);
    // One far larger than it is seen is averaged down, or it would shimmer as it moves. A shot is as large as it is laid.
    const dot = frame.width / canvas.width;
    const small = !!picture && (half[0] * 4) / dot < picture.width;
    if (made && around) gl.generateMipmap(gl.TEXTURE_2D);
    else if (picture && (small || around) && !picture.levels) {
      gl.generateMipmap(gl.TEXTURE_2D);
      picture.levels = true;
    }
    const grain = (made ?? picture!).width / (half[0] * 2);
    const quarter = picture ? picture.turn / 90 : 4;
    const its = { small, dot, frame, middle, half, turn, opacity, quarter, inside };
    if (!around) return rectangle(its);
    const by = Math.min(MOST_ROUGH, Math.max(1, Math.floor(Math.max(canvas.width, canvas.height) / ROUGH)));
    if (!glow) {
      gl.activeTexture(gl.TEXTURE1);
      const size = { width: Math.ceil(canvas.width / by), height: Math.ceil(canvas.height / by) };
      glow = { ...size, ...aside(size) };
    }
    into(glow, glow);
    // It is read as another is drawn, and not in this, in which it is drawn itself.
    bind(1, blank);
    gl.activeTexture(gl.TEXTURE0);
    rectangle({ ...its, around, grain, rough: true });
    outOf();
    onto(to, over);
    bind(1, glow.texture);
    gl.activeTexture(gl.TEXTURE0);
    rectangle({ ...its, around, grain, cell: by * dot });
  }
  /** What is bound, as a rectangle in a frame. */
  function rectangle(its: {
    small: boolean;
    dot: number;
    frame: Size;
    middle: readonly [number, number];
    half: readonly [number, number];
    turn: number;
    opacity: number;
    quarter: number;
    /** Of one whose edges go on: how solid those are, and how many dots of the picture there are to one of the frame. */
    around?: number;
    grain?: number;
    /** That only the small picture of it is drawn, or how many dots of the frame go in one of that. */
    rough?: boolean;
    cell?: number;
    /** What it is cut off at. */
    inside?: Inside | undefined;
  }): void {
    // prettier-ignore
    const { small, dot, frame, middle, half, turn, opacity, quarter, around, grain = 1, rough = false, cell = 1, inside } = its;
    const program = around ? rounded : place;
    gl.useProgram(program.program);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small || around ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.uniform1i(program.at('source'), 0);
    gl.uniform1f(program.at('dot_'), dot);
    gl.uniform2f(program.at('frame'), frame.width, frame.height);
    gl.uniform2f(program.at('middle'), ...middle);
    gl.uniform2f(program.at('half_'), ...half);
    gl.uniform2f(program.at('turn'), Math.cos(turn), Math.sin(turn));
    gl.uniform1f(program.at('opacity'), opacity);
    gl.uniform1i(program.at('quarter'), quarter);
    gl.uniform1i(program.at('cut'), Number(!!inside && !rough));
    if (inside && !rough) {
      const { box, round = 0, rim = 0, sharp = false } = inside;
      // By the canvas and not by `dot`, as its sides are rounded.
      const [left, top, right, bottom] = box.map((one, i) => (i % 2 ? (one / frame.height) * canvas.height : (one / frame.width) * canvas.width)) as [number, number, number, number]; // prettier-ignore
      gl.uniform4f(program.at('inside'), left, canvas.height - bottom, right, canvas.height - top);
      gl.uniform1f(program.at('round_'), round / dot);
      gl.uniform1i(program.at('sharp'), Number(sharp));
      gl.uniform1f(program.at('rim'), rim && Math.max(1, rim / dot));
    }
    // Far enough to be past every edge of the frame, wherever it lies and however it is turned.
    const beyond = around ? 2 * (frame.width + frame.height) + Math.hypot(...middle) : 0;
    gl.uniform1f(program.at('beyond'), beyond);
    if (around) {
      gl.uniform1f(program.at('around'), around);
      gl.uniform1f(program.at('grain'), grain);
      gl.uniform1i(program.at('small'), Number(small));
      gl.uniform1i(program.at('glow'), 1);
      gl.uniform1i(program.at('rough'), Number(rough));
      gl.uniform1f(program.at('cell'), cell);
      gl.uniform2f(program.at('canvas'), canvas.width, canvas.height);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  /** Has what is in one of the two be less solid, all of it at once. */
  function fade({ to, opacity }: Pass & { kind: 'fade' }): void {
    onto(to, true);
    gl.blendColor(0, 0, 0, opacity);
    gl.blendFunc(gl.ZERO, gl.CONSTANT_ALPHA);
    bind(0, blank);
    const half = [frame.width / 2, frame.height / 2] as const;
    rectangle({ small: false, dot: 1, frame, middle: half, half, turn: 0, opacity: 1, quarter: 0 });
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  /** One of its own to draw in, all of it, with nothing under it. */
  const into = ({ buffer }: ReturnType<typeof aside>, { width, height }: Size) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.viewport(0, 0, width, height);
    gl.disable(gl.BLEND);
  };
  const outOf = () => gl.viewport(0, 0, canvas.width, canvas.height);

  function take({ source, width: across, height: down }: Pass & { kind: 'take' }): void {
    const picture = pictures.get(source)!;
    // As many dots as it is seen with, but no more than there are in it or on the canvas, whichever are more.
    const seen = canvas.width / frame.width;
    const most = Math.min(MOST_DOTS, Math.max(picture.width, picture.height, canvas.width, canvas.height));
    const by = Math.min(seen, most / Math.max(across, down));
    const size = { width: Math.max(1, Math.round(across * by)), height: Math.max(1, Math.round(down * by)) };
    const key = `${size.width} ${size.height}`;
    gl.activeTexture(gl.TEXTURE0);
    const its = rooms.get(key) ?? { sides: [aside(size), aside(size), aside(size)], used: true };
    its.used = true;
    rooms.set(key, its);
    shot = { ...size, room: its.sides, now: its.sides[0]! };
    into(shot.now, size);
    bind(0, picture.texture);
    const small = size.width * 2 < picture.width;
    if (small && !picture.levels) {
      gl.generateMipmap(gl.TEXTURE_2D);
      picture.levels = true;
    }
    const half = [size.width / 2, size.height / 2] as const;
    rectangle({ small, dot: 1, frame: size, middle: half, half, turn: 0, opacity: 1, quarter: picture.turn / 90 });
    outOf();
  }

  function effect({ look, strength, seconds }: Pass & { kind: 'effect' }): void {
    const its = looks.get(keyOf({ kind: 'effect', id: look.id }));
    if (!its || !shot) return;
    const { shader, program } = its;
    const first = shot.now;
    for (let pass = 0; pass < shader.passes; pass++) {
      const from = shot.now;
      const to = shot.room.find((one) => one !== from && one !== first)!;
      into(to, shot);
      gl.useProgram(program.program);
      bind(1, first.texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      bind(0, from.texture);
      if (shader.levels) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, shader.levels ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.uniform1f(program.at('strength'), Math.min(1, strength));
      gl.uniform1f(program.at('seconds'), seconds);
      gl.uniform1f(program.at('ratio'), shot.width / shot.height);
      gl.uniform2f(program.at('dots'), shot.width, shot.height);
      gl.uniform1i(program.at('pass'), pass);
      run(shader, program, look.settings);
      shot.now = to;
    }
    outOf();
  }

  function join({ transition, progress }: Pass & { kind: 'join' }): void {
    const { shader, program } = looks.get(keyOf({ kind: 'transition', id: transition.id })) ?? first()!;
    onto('screen');
    gl.useProgram(program.program);
    bind(1, sides.to.texture);
    bind(0, sides.from.texture);
    gl.uniform1f(program.at('progress'), progress);
    gl.uniform1f(program.at('ratio'), frame.width / frame.height);
    // One put in place of another that is not known has its own settings, and not those meant for that.
    run(shader, program, shader.id === transition.id ? transition.settings : {});
  }
  /** Over all there is to draw on, by what was chosen. */
  function run(shader: Shader, program: Program, chosen: Look['settings']): void {
    gl.uniform1i(program.at('cut_from'), 0);
    gl.uniform1i(program.at('cut_to'), 1);
    for (const setting of shader.settings) {
      const at = program.at(setting.name);
      const values = valuesOf(setting, chosen);
      if (setting.type === 'int' || setting.type === 'bool') gl.uniform1i(at, values[0]!);
      else if (setting.type === 'float') gl.uniform1f(at, values[0]!);
      else if (setting.type === 'vec2') gl.uniform2fv(at, values);
      else if (setting.type === 'vec3') gl.uniform3fv(at, values);
      else gl.uniform4fv(at, values);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  const compositor: Compositor = {
    sizes: pictures,
    get made() {
      return made;
    },
    resize({ width, height }) {
      if (canvas.width === width && canvas.height === height) return;
      canvas.width = width;
      canvas.height = height;
      Object.values(sides).forEach(away);
      gl.activeTexture(gl.TEXTURE0);
      sides = { from: aside(), to: aside() };
      if (glow) away(glow);
      glow = undefined;
    },
    take(key, picture, as) {
      const was = pictures.get(key);
      const its = was?.texture ?? texture();
      bind(0, its);
      // Into the room there is for the frame before it. New room for each would be hundreds of megabytes a second.
      const room = 'displayWidth' in picture ? `${picture.displayWidth} ${picture.displayHeight}` : `${picture.width} ${picture.height}`; // prettier-ignore
      if (was?.room === room) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, picture);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
      pictures.set(key, { ...as, texture: its, room, levels: false });
    },
    forget(key) {
      const picture = pictures.get(key);
      if (picture) gl.deleteTexture(picture.texture);
      pictures.delete(key);
    },
    ready(shaders) {
      const refused = shaders.filter((shader) => {
        if (looks.has(keyOf(shader))) return false;
        try {
          const program = programOf(JOIN_VERTEX, fragmentOf(shader));
          looks.set(keyOf(shader), { shader, program });
          // Some drivers put off the most of it until it is first drawn, so it is drawn, small and out of sight.
          into(sides.from, { width: 1, height: 1 });
          gl.useProgram(program.program);
          bind(1, blank);
          bind(0, blank);
          run(shader, program, {});
          return false;
        } catch (error) {
          console.warn(shader.id, error);
          return true;
        }
      });
      outOf();
      gl.finish();
      return refused.map(({ name }) => name);
    },
    draw(passes, whole, ground) {
      frame = whole;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const behind = ground ? 1 : 0;
      gl.clearColor(behind, behind, behind, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      for (const pass of passes) {
        if (pass.kind === 'place') lay(pass);
        else if (pass.kind === 'take') take(pass);
        else if (pass.kind === 'effect') effect(pass);
        else if (pass.kind === 'clear') onto(pass.to);
        else if (pass.kind === 'fade') fade(pass);
        else join(pass);
      }
      for (const [key, room] of rooms) {
        if (!room.used) {
          room.sides.forEach(away);
          rooms.delete(key);
        }
        room.used = false;
      }
      if (sent) gl.deleteSync(sent);
      sent = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) ?? undefined;
      gl.flush();
    },
    read() {
      const { width, height } = canvas;
      const [rows, out] = [new Uint8Array(width * height * 4), new Uint8ClampedArray(width * height * 4)];
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, rows);
      const row = width * 4;
      for (let y = 0; y < height; y++) out.set(rows.subarray(y * row, (y + 1) * row), (height - 1 - y) * row);
      return out;
    },
    async free() {
      const its = sent;
      sent = undefined;
      if (!its) return;
      while (gl.clientWaitSync(its, 0, 0) === gl.TIMEOUT_EXPIRED)
        await new Promise((resolve) => setTimeout(resolve, 1));
      gl.deleteSync(its);
    },
  };
  return compositor;
}
