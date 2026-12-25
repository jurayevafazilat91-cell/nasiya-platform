import type { StaticImageData } from "next/image";

// The living half of components/silk.tsx, loaded on demand.
//
// The picture is treated as a sheet of cloth: a height field on a coarse grid, seen by an eye that
// moves a little. The height is the folds of the picture, slow travelling waves, ripples left by the
// pointer (a wave equation) and a gust that crosses the sheet on arrival and on a change of page.
// Height seen at an angle moves the picture; its slope catches the light. All of that is plain
// arithmetic, so the same grid can be painted by the graphics card or, where a browser has WebGL
// switched off (D-028), by the processor at a lower resolution.

const ASPECT = 16 / 9; // of the picture; its height is the unit of length, y points down
const OVERSCAN = 1.13; // the picture is larger than the window by this much, so its edge never shows
const CELLS = 5200;
const STEP = 1 / 60;
const LIFT = 0.036; // the height of a wave of 1, in picture heights

// Trains of waves: direction and frequency, pace. The first four lift the cloth by SIZES, the last
// two are light running along the violet edges.
const TRAINS = [
  [4.6, -2.3, 0.62],
  [8.1, 2.9, 0.83],
  [-2.9, 7.1, 0.49],
  [13.5, -6.2, 1.21],
  [3.46, 3.55, 0.55],
  [6, -1.66, 0.95],
];
const SIZES = [0.52, 0.27, 0.24, 0.07];

const GUST_WIDTH = 0.17;
const GUST_SECONDS = 2.8;
const DIM = 0.3; // the light before the first gust brings more; the still picture starts there too

export const VALUES = 5; // per grid point: u, v, light on the cloth, light in its violet edges, sheen

const smooth = (x: number) => {
  const t = Math.min(Math.max(x, 0), 1);
  return t * t * (3 - 2 * t);
};
const soft = (x: number) => x / (1 + Math.abs(x)); // -1..1, never clipped
// The cloth is held at the edges of the picture: the nearer to one, the less a point can move to it.
const held = (at: number, by: number, end: number) => at + by / (1 + Math.abs(by) / (by > 0 ? end - at : at));

// The folds as a relief: a bright fold is a high one. `small` is the picture at sw × sh, RGBA.
function reliefOf(small: Uint8ClampedArray, sw: number, sh: number) {
  let height = Float32Array.from({ length: sw * sh }, (_, i) => Math.sqrt((small[i * 4] + small[i * 4 + 1] + small[i * 4 + 2]) / 765));
  const at = (a: Float32Array, x: number, y: number) => a[Math.min(Math.max(y, 0), sh - 1) * sw + Math.min(Math.max(x, 0), sw - 1)];
  const map = (f: (x: number, y: number) => number) => Float32Array.from({ length: sw * sh }, (_, i) => f(i % sw, Math.floor(i / sw)));
  for (let pass = 0; pass < 3; pass++) {
    const from = height;
    const across = map((x, y) => (at(from, x - 1, y) + 2 * at(from, x, y) + at(from, x + 1, y)) / 4);
    height = map((x, y) => (at(across, x, y - 1) + 2 * at(across, x, y) + at(across, x, y + 1)) / 4);
  }
  return {
    height,
    slopeX: map((x, y) => ((at(height, x + 1, y) - at(height, x - 1, y)) * sh) / 2),
    slopeY: map((x, y) => ((at(height, x, y + 1) - at(height, x, y - 1)) * sh) / 2),
  };
}

export function createCloth(small: Uint8ClampedArray, sw: number, sh: number) {
  const { height, slopeX, slopeY } = reliefOf(small, sw, sh);
  let cols = 0;
  let rows = 0;
  let cell = 0; // the side of a grid cell, in picture heights
  let left = 0;
  let top = 0;
  let ripple = new Float32Array(0);
  let speed = new Float32Array(0);
  let folds = new Float32Array(0);
  let points = new Float32Array(0);
  // Every train and the torch are products of a part along x and a part along y.
  let alongX: Float32Array[] = [];
  let alongY: Float32Array[] = [];

  let time = 0;
  let owed = 0;
  let gustAt = 0;
  let gustWay = 1;
  let arrived = false;
  const pointer = { x: 0, y: 0, active: false };
  const eye = { x: 0, y: 0, vx: 0, vy: 0 };
  const torch = { x: 0, y: 0, light: 0 };

  // Bilinear, `a` being laid over the whole picture.
  function sample(a: Float32Array, x: number, y: number) {
    const fx = Math.min(Math.max((x / ASPECT) * sw - 0.5, 0), sw - 1.001);
    const fy = Math.min(Math.max(y * sh - 0.5, 0), sh - 1.001);
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const tx = fx - ix;
    const ty = fy - iy;
    const k = iy * sw + ix;
    return (a[k] * (1 - tx) + a[k + 1] * tx) * (1 - ty) + (a[k + sw] * (1 - tx) + a[k + sw + 1] * tx) * ty;
  }

  // The grid covers a window of the given size, which shows the picture like `background-size: cover`.
  function fit(width: number, tall: number) {
    const aspect = width / tall;
    const viewHeight = Math.min(1, ASPECT / aspect) / OVERSCAN;
    const viewWidth = viewHeight * aspect;
    cols = Math.max(8, Math.round(Math.sqrt(CELLS * aspect)));
    rows = Math.max(8, Math.round(cols / aspect));
    cell = viewWidth / cols;
    // A narrow window (a phone) looks at the right-hand folds, where the violet is.
    left = aspect < 1 ? ASPECT * 0.66 - viewWidth / 2 : (ASPECT - viewWidth) / 2;
    top = (1 - viewHeight) / 2;
    const count = (cols + 1) * (rows + 1);
    ripple = new Float32Array(count);
    speed = new Float32Array(count);
    points = new Float32Array(count * VALUES);
    folds = Float32Array.from({ length: count }, (_, k) => sample(height, left + (k % (cols + 1)) * cell, top + Math.floor(k / (cols + 1)) * cell) - 0.35);
    alongX = Array.from({ length: TRAINS.length * 2 + 1 }, () => new Float32Array(cols + 1));
    alongY = Array.from({ length: TRAINS.length * 2 + 1 }, () => new Float32Array(rows + 1));
    return { cols, rows };
  }

  // The pointer, as a share of the window. A moving hand pushes the cloth; a tap (`push`) presses it.
  function touch(px: number, py: number, push = 0) {
    const x = left + px * cols * cell;
    const y = top + py * rows * cell;
    const force = push || (pointer.active ? Math.min(Math.hypot(x - pointer.x, y - pointer.y) * 14, 1.6) : 0);
    const reach = 5;
    const cx = px * cols;
    const cy = py * rows;
    for (let j = Math.max(1, Math.ceil(cy - reach * 2)); j < Math.min(rows, cy + reach * 2); j++) {
      for (let i = Math.max(1, Math.ceil(cx - reach * 2)); i < Math.min(cols, cx + reach * 2); i++) {
        speed[j * (cols + 1) + i] -= force * 0.16 * Math.exp(-((i - cx) ** 2 + (j - cy) ** 2) / (reach * reach));
      }
    }
    if (torch.light < 0.05) Object.assign(torch, { x, y });
    Object.assign(pointer, { x, y, active: true });
  }

  function leave() {
    pointer.active = false;
  }

  // way 1: from left to right, -1: back.
  function gust(way: number) {
    gustAt = time;
    gustWay = way;
  }

  // One fixed step of everything that has momentum.
  function settle() {
    const wide = cols + 1;
    for (let j = 1; j < rows; j++) {
      for (let k = j * wide + 1, end = j * wide + cols; k < end; k++) {
        speed[k] = (speed[k] + (ripple[k - 1] + ripple[k + 1] + ripple[k - wide] + ripple[k + wide] - 4 * ripple[k]) * 0.2) * 0.972;
      }
    }
    for (let k = 0; k < ripple.length; k++) ripple[k] = (ripple[k] + speed[k]) * 0.994;

    // The eye follows the pointer on a spring, so it never jumps, and wanders by itself.
    const wantX = Math.sin(time * 0.21) * 0.35 + (pointer.active ? ((pointer.x - left) / (cols * cell)) * 2 - 1 : 0);
    const wantY = Math.cos(time * 0.17) * 0.25 + (pointer.active ? ((pointer.y - top) / (rows * cell)) * 2 - 1 : 0);
    eye.vx = (eye.vx + (wantX - eye.x) * 0.0035) * 0.91;
    eye.vy = (eye.vy + (wantY - eye.y) * 0.0035) * 0.91;
    eye.x += eye.vx;
    eye.y += eye.vy;
    torch.x += (pointer.x - torch.x) * 0.09;
    torch.y += (pointer.y - torch.y) * 0.09;
    torch.light += ((pointer.active ? 1 : 0) - torch.light) * 0.04;
  }

  // sin(a + b) = sin a · cos b + cos a · sin b, so a frame needs a few hundred sines and not 60 000.
  function comb(parts: Float32Array[], start: number, axis: 0 | 1, torchAt: number) {
    const last = TRAINS.length * 2;
    for (let i = 0; i < parts[0].length; i++) {
      const at = start + i * cell;
      for (let n = 0; n < TRAINS.length; n++) {
        const phase = TRAINS[n][axis] * at - (axis ? 0 : TRAINS[n][2] * time);
        parts[n * 2][i] = Math.sin(phase);
        parts[n * 2 + 1][i] = Math.cos(phase);
      }
      parts[last][i] = Math.exp(-((at - torchAt) ** 2) * 9);
    }
  }

  // Moves the cloth on by `seconds` and returns the grid, VALUES numbers per point.
  function weave(seconds: number) {
    time += seconds;
    owed = Math.min(owed + seconds, STEP * 4);
    for (; owed >= STEP; owed -= STEP) settle();
    comb(alongX, left, 0, torch.x);
    comb(alongY, top, 1, torch.y);

    const wide = cols + 1;
    const swept = (time - gustAt) / GUST_SECONDS;
    if (swept > 1) arrived = true;
    // Runs a little past both edges, and slows down like something that has to stop.
    const run = 1 - (1 - Math.min(swept, 1)) ** 2;
    const front = gustWay > 0 ? -0.3 + run * 1.7 : 1.3 - run * 1.7;
    const force = swept < 1 ? 1 - smooth((swept - 0.6) / 0.4) : 0;

    const lightX = Math.sin(time * 0.27 + 0.6);
    const lightY = Math.cos(time * 0.19) * 0.9 - 0.25;
    const eyeX = LIFT * (0.3 + eye.x * 0.35);
    const eyeY = LIFT * (0.95 + eye.y * 0.25);
    const torchX = alongX[TRAINS.length * 2];
    const torchY = alongY[TRAINS.length * 2];

    for (let j = 0, k = 0, o = 0; j <= rows; j++) {
      const y = top + j * cell;
      for (let i = 0; i <= cols; i++, k++, o += VALUES) {
        const x = left + i * cell;

        let wave = ripple[k];
        let waveX = i && i < cols ? (ripple[k + 1] - ripple[k - 1]) / (2 * cell) : 0;
        let waveY = j && j < rows ? (ripple[k + wide] - ripple[k - wide]) / (2 * cell) : 0;
        for (let n = 0; n < SIZES.length; n++) {
          const sinX = alongX[n * 2][i];
          const cosX = alongX[n * 2 + 1][i];
          const sinY = alongY[n * 2][j];
          const cosY = alongY[n * 2 + 1][j];
          const slope = (cosX * cosY - sinX * sinY) * SIZES[n];
          wave += (sinX * cosY + cosX * sinY) * SIZES[n];
          waveX += slope * TRAINS[n][0];
          waveY += slope * TRAINS[n][1];
        }

        // The gust: a ridge, and with it light.
        const along = (x / ASPECT) * 0.82 + y * 0.18;
        let ridge = 0;
        if (force) {
          const off = (along - front) / GUST_WIDTH;
          ridge = force * Math.exp(-off * off);
          wave += ridge * 1.5;
          waveX -= ((ridge * 2 * off) / GUST_WIDTH) * 0.7;
        }

        // Seen from below and a little from the right: a higher point shows a lower part of the picture.
        const px = held(x, wave * eyeX + folds[k] * eye.x * LIFT * 1.3, ASPECT * 0.997);
        const py = held(y, wave * eyeY + folds[k] * eye.y * LIFT * 1.3, 0.997);

        const facing = sample(slopeX, px, py) * lightX + sample(slopeY, px, py) * lightY;
        const lean = waveX * lightX + waveY * lightY;
        const flow = (alongX[8][i] * alongY[9][j] + alongX[9][i] * alongY[8][j]) * 0.5 + (alongX[10][i] * alongY[11][j] + alongX[11][i] * alongY[10][j]) * 0.3;
        const near = torch.light * torchX[i] * torchY[j];
        const seen = arrived ? 1 : DIM + (1 - DIM) * smooth((front - along) / 0.3 + 0.5);

        points[o] = px / ASPECT;
        points[o + 1] = py;
        points[o + 2] = seen * (0.7 + soft(facing * 0.45 + lean * 0.07) * 0.46 + near * 0.35 + ridge * 0.3);
        points[o + 3] = seen * (0.46 + flow * 0.38 + near * 0.6 + ridge * 0.7);
        const shine = Math.max(0, soft(lean * 0.12 + facing * 0.5));
        points[o + 4] = seen * shine * shine * (0.05 + near * 0.1);
      }
    }
    return points;
  }

  return { fit, touch, leave, gust, weave };
}

// How the two painters below colour a pixel. In the picture blue above green is the violet light; the
// brightest edges are nearly white there, so they get more of it, or they would turn grey in the shade.
const EDGE = [0.6, 0.36, 1];
const SHEEN = [0.88, 0.84, 1];

// The picture for `paint`: one number per pixel, with the violet part where opacity would be.
export function ink(rgba: Uint8ClampedArray) {
  for (let i = 0; i < rgba.length; i += 4) rgba[i + 3] = Math.max(0, rgba[i + 2] - rgba[i + 1]) * (1 + (rgba[i + 1] / 128) ** 2);
  return new Uint32Array(rgba.buffer, rgba.byteOffset, rgba.length / 4);
}

const PAIR = 0xff00ff;
const NOISE = Int32Array.from({ length: 8192 }, () => Math.random() * 256);

// Paints a grid with the processor. Every cell is `size` pixels square, so `out` is cols·size × rows·size
// pixels of RGBA, one number each. The inner loop has whole numbers only, with 16 bits of fraction, or
// 8 for a colour. Noise is added before that fraction is dropped: it hides the steps in the dark gradients.
export function paint(out: Uint32Array, size: number, points: Float32Array, cols: number, rows: number, picture: Uint32Array, pw: number, ph: number) {
  const wide = (cols + 1) * VALUES;
  const across = cols * size;
  const scale = [pw * 65536, ph * 65536, 65536, 65536, 65280];
  const from = new Int32Array(VALUES);
  const by = new Int32Array(VALUES);
  const [edgeR, edgeG] = EDGE.map((x) => Math.round(x * 256));
  const [sheenR, sheenG] = SHEEN.map((x) => Math.round(x * 256));
  for (let j = 0; j < rows; j++) {
    for (let line = 0; line < size; line++) {
      const ty = line / size;
      let o = (j * size + line) * across;
      for (let i = 0, a = j * wide; i < cols; i++, a += VALUES) {
        for (let n = 0; n < VALUES; n++) {
          const start = points[a + n] + (points[a + wide + n] - points[a + n]) * ty;
          const stop = points[a + VALUES + n] + (points[a + wide + VALUES + n] - points[a + VALUES + n]) * ty;
          from[n] = start * scale[n];
          by[n] = ((stop - start) * scale[n]) / size;
        }
        let u = from[0];
        let v = from[1];
        let light = from[2];
        let violet = from[3];
        let shine = from[4];
        const du = by[0];
        const dv = by[1];
        const dLight = by[2];
        const dViolet = by[3];
        const dShine = by[4];
        for (const end = o + size; o < end; o++) {
          // Four neighbours, mixed two colours at a time inside one number.
          const at = Math.imul(v >> 16, pw) + (u >> 16);
          const tx = (u >> 8) & 255;
          const ty = (v >> 8) & 255;
          const c1 = picture[at];
          const c2 = picture[at + 1];
          const c3 = picture[at + pw];
          const c4 = picture[at + pw + 1];
          const rb1 = ((Math.imul(c1 & PAIR, 256 - tx) + Math.imul(c2 & PAIR, tx)) >>> 8) & PAIR;
          const rb2 = ((Math.imul(c3 & PAIR, 256 - tx) + Math.imul(c4 & PAIR, tx)) >>> 8) & PAIR;
          const rb = ((Math.imul(rb1, 256 - ty) + Math.imul(rb2, ty)) >>> 8) & PAIR;
          const ge1 = ((Math.imul((c1 >>> 8) & PAIR, 256 - tx) + Math.imul((c2 >>> 8) & PAIR, tx)) >>> 8) & PAIR;
          const ge2 = ((Math.imul((c3 >>> 8) & PAIR, 256 - tx) + Math.imul((c4 >>> 8) & PAIR, tx)) >>> 8) & PAIR;
          const ge = ((Math.imul(ge1, 256 - ty) + Math.imul(ge2, ty)) >>> 8) & PAIR;
          const lit = light >> 8;
          const edge = Math.imul(ge >> 16, violet >> 8);
          const noise = NOISE[o & 8191];
          let r = (Math.imul(rb & 255, lit) + ((Math.imul(edge, edgeR) + Math.imul(shine, sheenR)) >> 8) + noise) >> 8;
          let g = (Math.imul(ge & 255, lit) + ((Math.imul(edge, edgeG) + Math.imul(shine, sheenG)) >> 8) + noise) >> 8;
          let b = (Math.imul(rb >> 16, lit) + edge + shine + noise) >> 8;
          if (r > 255) r = 255;
          if (g > 255) g = 255;
          if (b > 255) b = 255;
          out[o] = 0xff000000 | (b << 16) | (g << 8) | r;
          u = (u + du) | 0;
          v = (v + dv) | 0;
          light = (light + dLight) | 0;
          violet = (violet + dViolet) | 0;
          shine = (shine + dShine) | 0;
        }
      }
    }
  }
}

// `every`: 2 draws every second frame.
type Painter = { every: number; fit(cols: number, rows: number, width: number, height: number): void; draw(points: Float32Array): void };

const VERTEX = `#version 300 es
in vec2 at;
in vec2 uv;
in vec3 light;
out vec2 vUv;
out vec3 vLight;
void main() {
  vUv = uv;
  vLight = light;
  gl_Position = vec4(at, 0, 1);
}`;
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D picture;
in vec2 vUv;
in vec3 vLight;
out vec4 color;
void main() {
  vec3 c = texture(picture, vUv).rgb;
  c = c * vLight.x + min(1., max(0., c.b - c.g) * (1. + c.g * c.g * 3.97)) * vLight.y * vec3(${EDGE}) + vLight.z * vec3(${SHEEN});
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;
  color = vec4(c + noise / 255., 1);
}`;

function graphicsPainter(canvas: HTMLCanvasElement, picture: HTMLImageElement): Painter | null {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, failIfMajorPerformanceCaveat: true });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  ["at", "uv", "light"].forEach((name, i) => gl.bindAttribLocation(program, i, name));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`silk: ${gl.getProgramInfoLog(program)}`);
  gl.useProgram(program);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const [places, values, order] = [gl.createBuffer(), gl.createBuffer(), gl.createBuffer()];
  const bytes = VALUES * 4;
  gl.bindBuffer(gl.ARRAY_BUFFER, places);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, values);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, bytes, 0);
  gl.vertexAttribPointer(2, 3, gl.FLOAT, false, bytes, 8);
  for (const i of [0, 1, 2]) gl.enableVertexAttribArray(i);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);

  let corners = 0;
  return {
    every: 1,
    fit(cols, rows, width, height) {
      // The cloth is soft: more pixels than this would only cost battery.
      const ratio = Math.min(devicePixelRatio, 1.5);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      const wide = cols + 1;
      gl.bindBuffer(gl.ARRAY_BUFFER, places);
      gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from({ length: wide * (rows + 1) * 2 }, (_, n) => (n % 2 ? 1 - (Math.floor(n / 2 / wide) / rows) * 2 : (((n / 2) % wide) / cols) * 2 - 1)), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, values);
      const cells = Array.from({ length: cols * rows }, (_, n) => Math.floor(n / cols) * wide + (n % cols));
      const triangles = new Uint16Array(cells.flatMap((k) => [k, k + wide, k + 1, k + 1, k + wide, k + wide + 1]));
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, triangles, gl.STATIC_DRAW);
      corners = triangles.length;
    },
    draw(points) {
      gl.bufferData(gl.ARRAY_BUFFER, points, gl.STREAM_DRAW);
      gl.drawElements(gl.TRIANGLES, corners, gl.UNSIGNED_SHORT, 0);
    },
  };
}

const FRAME_BUDGET = 13; // milliseconds, of the 33 between two drawn frames

function processorPainter(canvas: HTMLCanvasElement, image: HTMLImageElement): Painter {
  const context = canvas.getContext("2d", { alpha: false })!;
  let [cols, rows, size, average] = [0, 0, 14, 0];
  let [pw, ph] = [0, 0];
  let picture: Uint32Array;
  let frame: ImageData;
  let out: Uint32Array;
  const resize = () => {
    canvas.width = cols * size;
    canvas.height = rows * size;
    // As fine as the canvas: a finer picture would skip pixels and leave ragged edges.
    ph = Math.round(Math.max(canvas.height, canvas.width / ASPECT) * OVERSCAN);
    pw = Math.round(ph * ASPECT);
    picture = ink(pixels(image, pw, ph));
    frame = context.createImageData(canvas.width, canvas.height);
    out = new Uint32Array(frame.data.buffer);
    average = 0;
  };
  return {
    every: 2,
    fit(c, r, width) {
      [cols, rows] = [c, r];
      size = Math.min(size, Math.ceil((width * devicePixelRatio) / cols));
      resize();
    },
    draw(points) {
      const start = performance.now();
      paint(out, size, points, cols, rows, picture, pw, ph);
      context.putImageData(frame, 0, 0);
      average += (performance.now() - start - average) * 0.03;
      // A slow processor gets a softer picture instead of a stuttering one.
      if (average > FRAME_BUDGET && size > 4) {
        size -= 2;
        resize();
      }
    },
  };
}

function pixels(image: HTMLImageElement, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, width, height);
  return context.getImageData(0, 0, width, height).data;
}

// Hangs the moving cloth in `host`, over the still picture.
export async function hang(host: HTMLElement, { src }: Pick<StaticImageData, "src">) {
  const image = new Image();
  image.src = src;
  await image.decode();

  const [sw, sh] = [96, 54];
  const cloth = createCloth(pixels(image, sw, sh), sw, sh);
  const gone = new AbortController();
  const { signal } = gone;
  let canvas: HTMLCanvasElement;
  let painter: Painter;
  let request = 0;

  const fit = () => {
    if (!host.clientWidth || !host.clientHeight) return; // the page is being left
    const { cols, rows } = cloth.fit(host.clientWidth, host.clientHeight);
    painter.fit(cols, rows, host.clientWidth, host.clientHeight);
  };
  const start = (graphics: boolean): void => {
    canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 size-full animate-[fade_0.6s_ease]";
    // The graphics process of the browser may stop at any moment: go on with the processor.
    try {
      painter = (graphics && graphicsPainter(canvas, image)) || processorPainter(canvas, image);
    } catch (e) {
      if (graphics) return start(false);
      throw e;
    }
    canvas.addEventListener("webglcontextlost", () => {
      if (signal.aborted) return;
      canvas.remove();
      start(false);
    });
    host.append(canvas);
    fit();
  };
  start(true);

  const resize = new ResizeObserver(fit);
  resize.observe(host);

  let last = performance.now();
  let turn = 0;
  const draw = (now: number) => {
    request = requestAnimationFrame(draw);
    if (turn++ % painter.every) return;
    painter.draw(cloth.weave(Math.min((now - last) / 1000, 0.1))); // a hidden tab gets no frames: go on, do not jump
    last = now;
  };
  request = requestAnimationFrame(draw);

  const at = (e: PointerEvent, push?: number) => cloth.touch(e.clientX / host.clientWidth, e.clientY / host.clientHeight, push);
  const options = { signal, passive: true };
  addEventListener("pointermove", (e) => at(e), options);
  addEventListener("pointerdown", (e) => at(e, 3), options);
  addEventListener("pointerup", (e) => e.pointerType !== "mouse" && cloth.leave(), options);
  addEventListener("pointercancel", cloth.leave, options);
  document.documentElement.addEventListener("pointerleave", cloth.leave, options);

  return {
    gust: cloth.gust,
    stop() {
      gone.abort();
      resize.disconnect();
      cancelAnimationFrame(request);
      canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext(); // browsers allow only a few at a time
      canvas.remove();
    },
  };
}
