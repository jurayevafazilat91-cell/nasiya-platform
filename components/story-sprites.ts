import coinSheet from "./story-coins.webp";
import phoneSheet from "./story-phone.webp";

// The 3D scene for browsers without WebGL. Some computers never have it, and Chrome switches it off
// for itself after its graphics process has crashed a few times. The phone and the coins are then
// pictures of the real scene (rendered by scripts/story-sprites.mts), and a 2D canvas puts them where
// the 3D camera would. The places below are shared with components/story-scene.ts.

export type Pose = { turn: number; near: number; spin: number; tilt: number; centre: number; done: number; lookX: number; lookY: number };
export type Coin = { out: number; lit: number; late: number };

export const RADIUS = 2.3;
export const FOV = 28;
export const LAYER = "pointer-events-none absolute inset-0 size-full opacity-0 transition-opacity duration-500 group-data-ready/stage:opacity-100";

const lerp = (from: number, to: number, t: number) => from + (to - from) * t;

// The canvas covers the whole stage; the picture's box says where in it the ring belongs, so the
// layout stays in CSS. `unit` is one scene unit in pixels.
export function layout(stage: HTMLElement, picture: HTMLElement) {
  const { width, height, left, top } = stage.getBoundingClientRect();
  const box = picture.getBoundingClientRect();
  const unit = Math.min(box.width / 5.8, box.height / 5.7);
  return {
    width,
    height,
    unit,
    x: box.left - left + box.width / 2,
    y: box.top - top + box.height / 2,
    distance: height / (2 * Math.tan((FOV * Math.PI) / 360) * unit),
  };
}

export const phoneAt = ({ turn, near, done }: Pick<Pose, "turn" | "near" | "done">) => ({
  yaw: lerp(lerp(Math.PI + 0.75, -0.34, turn), 0, done),
  y: lerp(-0.5, 0, turn),
  scale: lerp(lerp(1, 1.5, near), 1.06, done),
  light: lerp(0.1, 0.95, turn) + done * 0.25,
});

export function coinAt(month: number, pose: Pose, { out, lit }: Coin) {
  const angle = ((month - pose.spin) * Math.PI) / 6;
  const depth = Math.cos(angle) * RADIUS * out;
  return {
    x: Math.sin(angle) * RADIUS * out,
    y: pose.centre * out - depth * Math.sin(pose.tilt),
    z: depth * Math.cos(pose.tilt),
    scale: lerp(0.35, 1, out),
    // A coin faces the viewer, turned a little with the carousel, and flips once when it is paid.
    yaw: Math.sin(angle) * 0.5 * (1 - pose.done) + lit * Math.PI * 2 + pose.lookX * 0.12,
  };
}

// The sheets. Phone: its first turn in 54 frames, closer together where the turn slows down, then 6
// more to face the viewer. Coin: half a turn in 60 frames (its back looks like its front), three
// times over: idle, paid, late.
export const PHONE = { unit: 220, width: 396, height: 704, columns: 10, turns: 53, facing: 6 } as const;
export const COIN = { unit: 184, size: 160, columns: 20, yaws: 60 } as const;

export const phoneFrame = ({ turn, done }: Pick<Pose, "turn" | "done">) =>
  done > 0 ? PHONE.turns + Math.round(done * PHONE.facing) : Math.round((1 - (1 - turn) ** (2 / 3)) * PHONE.turns);
// The other way round, for rendering them.
export const phoneInFrame = (frame: number) => ({
  turn: 1 - (1 - Math.min(1, frame / PHONE.turns)) ** 1.5,
  done: Math.max(0, frame - PHONE.turns) / PHONE.facing,
});
export const coinFrame = (yaw: number) => ((Math.round((yaw / Math.PI) * COIN.yaws) % COIN.yaws) + COIN.yaws) % COIN.yaws;

async function load(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  // A bitmap stays decoded; an image this large may be decoded again in the middle of a scroll.
  return createImageBitmap(image);
}

export async function createSprites(stage: HTMLElement, picture: HTMLElement) {
  const [phone, coin] = await Promise.all([load(phoneSheet.src), load(coinSheet.src)]);
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.className = LAYER;
  const c = canvas.getContext("2d")!;
  const ratio = Math.min(devicePixelRatio, 2);
  const family = getComputedStyle(stage.querySelector("h2") ?? stage).fontFamily;
  const [paidGlow, lateGlow] = ["116 70 224", "242 86 90"].map(glow);
  let view = layout(stage, picture);

  function fit() {
    view = layout(stage, picture);
    canvas.width = Math.round(view.width * ratio);
    canvas.height = Math.round(view.height * ratio);
  }
  fit();
  stage.prepend(canvas);

  // Moves the origin to a point of the scene; from there one scene unit is one canvas unit, y down.
  function goTo(x: number, y: number, z: number, scale: number) {
    const size = (view.unit * view.distance) / (view.distance - z);
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.translate(view.x + x * size, view.y - y * size);
    c.scale(size * scale, size * scale);
  }

  function drawPhone(pose: Pose) {
    const { y, scale } = phoneAt(pose);
    const frame = phoneFrame(pose);
    const [width, height] = [PHONE.width / PHONE.unit, PHONE.height / PHONE.unit];
    goTo(0, y, 0, scale);
    c.drawImage(phone, (frame % PHONE.columns) * PHONE.width, Math.floor(frame / PHONE.columns) * PHONE.height, PHONE.width, PHONE.height, -width / 2, -height / 2, width, height);
  }

  function drawCoin(month: number, place: ReturnType<typeof coinAt>, { lit, late }: Coin) {
    const alarm = late * (1 - lit);
    const strength = Math.max(lit, alarm);
    goTo(place.x, place.y, place.z, place.scale);

    if (strength > 0) {
      c.globalAlpha = 0.55 * strength;
      c.globalCompositeOperation = "lighter";
      c.drawImage(alarm > lit ? lateGlow : paidGlow, -0.95, -0.95, 1.9, 1.9);
      c.globalCompositeOperation = "source-over";
    }

    const size = COIN.size / COIN.unit;
    const frame = coinFrame(place.yaw);
    [1, lit, alarm].forEach((alpha, state) => {
      if (alpha <= 0) return;
      const cell = state * COIN.yaws + frame;
      c.globalAlpha = alpha;
      c.drawImage(coin, (cell % COIN.columns) * COIN.size, Math.floor(cell / COIN.columns) * COIN.size, COIN.size, COIN.size, -size / 2, -size / 2, size, size);
    });

    // The number is on both sides, so the nearer one always reads the right way round.
    const facing = Math.cos(place.yaw);
    const em = (month > 9 ? 0.278 : 0.32) / 100;
    c.globalAlpha = lerp(0.62, 1, strength);
    c.translate(Math.sin(place.yaw) * Math.sign(facing) * 0.036, 0);
    c.scale(em * Math.abs(facing), em);
    const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = c.measureText(String(month));
    c.fillText(String(month), 0, (up - down) / 2);
    c.globalAlpha = 1;
  }

  function draw(pose: Pose, states: Coin[]) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.font = `500 100px ${family}`;
    c.textAlign = "center";
    c.fillStyle = "#ffffff";
    const coins = states
      .map((state, i) => ({ state, month: i + 1, place: coinAt(i + 1, pose, state) }))
      .filter(({ state }) => state.out > 0.02)
      .sort((a, b) => a.place.z - b.place.z);
    for (const { month, place, state } of coins) if (place.z < 0) drawCoin(month, place, state);
    drawPhone(pose);
    for (const { month, place, state } of coins) if (place.z >= 0) drawCoin(month, place, state);
  }

  function dispose() {
    canvas.remove();
    phone.close();
    coin.close();
  }

  return { fit, draw, dispose, ready: async () => {} };
}

function glow(rgb: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d")!;
  const light = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  light.addColorStop(0, `rgb(${rgb} / 0.75)`);
  light.addColorStop(0.45, `rgb(${rgb} / 0.22)`);
  light.addColorStop(1, `rgb(${rgb} / 0)`);
  c.fillStyle = light;
  c.fillRect(0, 0, 128, 128);
  return canvas;
}
