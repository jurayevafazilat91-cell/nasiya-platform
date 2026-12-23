import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  AdditiveBlending,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  type Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  Shape,
  ShapeGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Texture,
  Vector2,
  WebGLRenderer,
} from "three";
import { LATE_MONTH, MARKS, payAt, STORY, type StoryState, storyAt } from "@/lib/story";
import { type Coin, coinAt, createSprites, FOV, LAYER, layout, phoneAt, type Pose } from "./story-sprites";

// The 3D half of components/story.tsx, loaded on demand. GSAP ties one timeline to the scroll
// position; three.js draws a frame only when that timeline or the pointer has moved something.
//
// The twelve payments leave the phone and ride around it like a carousel, each month coming to the
// front to be paid. At the end the ring stands up and becomes a clock face: month 12 at the top.

type Elements = { section: HTMLElement; stage: HTMLElement; picture: HTMLElement };

export async function playStory({ section, stage, picture }: Elements, onState: (state: StoryState) => void) {
  gsap.registerPlugin(ScrollTrigger);

  const pose: Pose = { turn: 0, near: 1, spin: -2.5, tilt: 0.3, centre: -0.45, done: 0, lookX: 0, lookY: 0 };
  const coins: Coin[] = Array.from({ length: STORY.months }, () => ({ out: 0, lit: 0, late: 0 }));

  let scene: Awaited<ReturnType<typeof createScene | typeof createSprites>> | undefined;
  let gone = false;
  // If the pictures do not load either, the flat clock stays and the timeline still tells the story.
  const sprites = () => createSprites(stage, picture).catch(() => undefined);
  const onLost = async () => {
    if (gone) return;
    scene?.dispose();
    scene = undefined;
    delete stage.dataset.ready;
    const next = await sprites();
    if (gone) return next?.dispose();
    scene = next;
    touch();
    start();
  };
  try {
    scene = await createScene(stage, picture, onLost);
  } catch {
    scene = await sprites();
  }

  let dirty = true;
  let shown = "";
  const touch = () => {
    dirty = true;
  };
  const draw = () => {
    if (!dirty || !scene) return;
    dirty = false;
    scene.draw(pose, coins);
    stage.dataset.ready = "";
  };

  let look: ((e: PointerEvent) => void) | undefined;
  const context = gsap.context(() => {
    const story = gsap.timeline({
      defaults: { ease: "power2.inOut" },
      scrollTrigger: { trigger: section, start: "top 50%", end: "bottom bottom", scrub: 0.5 },
      onUpdate() {
        touch();
        const state = storyAt(story.time());
        const key = JSON.stringify(state);
        if (key !== shown) onState(state);
        shown = key;
      },
    });

    story.to(pose, { turn: 1, duration: 1.7, ease: "power2.out" }, 0);

    story.to(coins, { out: 1, duration: 0.75, stagger: 0.04, ease: "power3.out" }, MARKS.schedule);
    story.to(pose, { spin: 0.5, near: 0, duration: 1.2, ease: "power2.out" }, MARKS.schedule);

    coins.forEach((coin, i) => {
      const month = i + 1;
      const due = month === LATE_MONTH ? MARKS.late : payAt(month);
      story.to(pose, { spin: month, duration: 0.24 }, due - 0.24);
      if (month === LATE_MONTH) story.to(coin, { late: 1, duration: 0.08 }, due).to(coin, { late: 0, duration: 0.2 }, payAt(month));
      story.to(coin, { lit: 1, duration: 0.24, ease: "power2.out" }, payAt(month) - 0.02);
    });

    story.to(pose, { tilt: -Math.PI / 2, centre: 0, done: 1, duration: 1.1 }, MARKS.close - 0.1);
    story.set({}, {}, MARKS.end);

    if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
      const to = { duration: 0.7, ease: "power3", onUpdate: touch };
      const lookX = gsap.quickTo(pose, "lookX", to);
      const lookY = gsap.quickTo(pose, "lookY", to);
      look = (e) => {
        lookX((e.clientX / innerWidth) * 2 - 1);
        lookY((e.clientY / innerHeight) * 2 - 1);
      };
      stage.addEventListener("pointermove", look, { passive: true });
    }
  }, section);

  const resize = new ResizeObserver(() => {
    scene?.fit();
    touch();
  });
  resize.observe(stage);

  const start = () => {
    if (!gone) gsap.ticker.add(draw);
  };
  // Shaders are built before the first frame, so scrolling into the section does not stutter.
  if (scene) scene.ready().then(start, start);

  return () => {
    gone = true;
    gsap.ticker.remove(draw);
    resize.disconnect();
    if (look) stage.removeEventListener("pointermove", look);
    context.revert();
    scene?.dispose();
    delete stage.dataset.ready;
  };
}

// Opening WebGL and lighting the studio each hold the main thread for about 0.3 s on a laptop, so the
// browser gets a turn in between to answer taps.
const breathe = () => new Promise((resolve) => setTimeout(resolve));

async function createScene(stage: HTMLElement, picture: HTMLElement, onLost: () => void) {
  // Without a real GPU this throws, and pictures of the scene take over instead of a stuttering one.
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, failIfMajorPerformanceCaveat: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = NeutralToneMapping;
  renderer.domElement.setAttribute("aria-hidden", "true");
  renderer.domElement.className = LAYER;
  stage.prepend(renderer.domElement);
  await breathe();

  const scene = new Scene();
  const environment = studio(renderer);
  scene.environment = environment.texture;
  await breathe();
  scene.add(keyLight());

  const phone = createPhone();
  scene.add(phone.group);

  const font = getComputedStyle(stage.querySelector("h2") ?? stage).fontFamily;
  const coins = Array.from({ length: STORY.months }, (_, i) => createCoin(i + 1, font));
  scene.add(...coins.map((c) => c.group));

  const camera = new PerspectiveCamera(FOV, 1, 1, 60);

  function fit() {
    const { width, height, x, y, distance } = layout(stage, picture);
    camera.aspect = width / height;
    camera.position.z = distance;
    camera.setViewOffset(width, height, width / 2 - x, height / 2 - y, width, height);
    renderer.setSize(width, height, false);
  }
  fit();

  function draw(pose: Pose, states: Coin[]) {
    const at = phoneAt(pose);
    phone.group.rotation.set(0.03 + pose.lookY * 0.08, at.yaw + pose.lookX * 0.14, 0);
    phone.group.position.y = at.y;
    phone.group.scale.setScalar(at.scale);
    phone.screen.emissiveIntensity = at.light;

    coins.forEach((coin, i) => {
      const { x, y, z, scale, yaw } = coinAt(i + 1, pose, states[i]);
      coin.group.visible = states[i].out > 0.02;
      coin.group.position.set(x, y, z);
      coin.group.scale.setScalar(scale);
      coin.body.rotation.set(-0.1 * (1 - pose.done), yaw, 0);
      tint(coin, states[i]);
    });
    renderer.render(scene, camera);
  }

  function dispose() {
    scene.traverse(free);
    environment.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  }

  if (renderer.getContext().isContextLost()) {
    dispose();
    throw new Error("The graphics process stopped while the scene was built");
  }
  renderer.domElement.addEventListener("webglcontextlost", onLost, { once: true });
  return { fit, draw, dispose, ready: () => renderer.compileAsync(scene, camera) };
}

// The parts below are exported for scripts/story-sprites.mts, which takes their pictures.

const IDLE = new Color("#4a4559");
const PAID = new Color("#7446e0");
const LATE = new Color("#f2565a");

export function tint({ metal, label, halo }: ReturnType<typeof createCoin>, { lit, late }: Omit<Coin, "out">) {
  const alarm = late * (1 - lit);
  const strength = Math.max(lit, alarm);
  metal.color.copy(IDLE).lerp(PAID, lit).lerp(LATE, alarm);
  metal.emissive.copy(metal.color).multiplyScalar(0.45 * strength);
  label.opacity = MathUtils.lerp(0.62, 1, strength);
  halo.color.copy(alarm > lit ? LATE : PAID);
  halo.opacity = 0.55 * strength;
}

export function keyLight() {
  const light = new DirectionalLight("#ffffff", 1.4);
  light.position.set(2, 5, 6);
  return light;
}

// The landing page's light as a room to reflect: a white strip overhead, violet on the left.
export function studio(renderer: WebGLRenderer) {
  const room = new Scene();
  room.background = new Color("#0a0910");
  const lamp = (color: string, power: number, width: number, height: number, x: number, y: number, z: number) => {
    const mesh = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }));
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  lamp("#ffffff", 12, 11, 3.5, 0, 9, 3);
  lamp("#6d40d2", 14, 4, 11, -9, 0, 2);
  lamp("#b09bf0", 6, 2.5, 11, 9, 1, 1);
  lamp("#cfc2f7", 1.6, 7, 4, 0, 3, 12);
  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, 0.03);
  pmrem.dispose();
  room.traverse(free);
  return target;
}

export function createPhone() {
  const group = new Group();
  const frame = new MeshPhysicalMaterial({ color: "#8b8798", metalness: 1, roughness: 0.28 });
  const body = new ExtrudeGeometry(roundedRect(1.36, 2.8, 0.22), { depth: 0.09, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 5, curveSegments: 20 });
  body.translate(0, 0, -0.045);
  group.add(new Mesh(body, frame));

  const screen = new MeshStandardMaterial({ color: "#000000", roughness: 0.12, metalness: 0, emissive: "#ffffff", emissiveMap: wallpaper() });
  const front = new Mesh(flat(1.34, 2.78, 0.21), screen);
  front.position.z = 0.084;
  group.add(front);

  const back = new Group();
  back.rotation.y = Math.PI;
  back.position.z = -0.084;
  back.add(new Mesh(flat(1.34, 2.78, 0.21), new MeshPhysicalMaterial({ color: "#3a2a6e", metalness: 0.55, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 })));
  // Two lenses on a pill: a phone, not any particular one.
  const pill = new Mesh(new ExtrudeGeometry(roundedRect(0.42, 0.92, 0.21), { depth: 0.03, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 3, curveSegments: 16 }), frame);
  pill.position.set(-0.36, 0.83, 0);
  back.add(pill);
  const glass = new MeshPhysicalMaterial({ color: "#08070c", roughness: 0.05, clearcoat: 1 });
  for (const y of [1.05, 0.61]) {
    const lens = new Mesh(new CylinderGeometry(0.15, 0.15, 0.05, 32), glass);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(-0.36, y, 0.05);
    back.add(lens);
  }
  group.add(back);
  return { group, screen };
}

let coinShape: LatheGeometry | undefined;

export function createCoin(month: number, font: string) {
  // A dished face inside a raised rim, so the edge catches the light.
  const half = [
    [0.27, 0.032],
    [0.29, 0.036],
    [0.315, 0.056],
    [0.35, 0.06],
    [0.385, 0.045],
    [0.4, 0.015],
  ];
  const profile = [[0, -0.032], ...half.map(([x, y]) => [x, -y]), ...half.toReversed(), [0, 0.032]].map(([x, y]) => new Vector2(x, y));
  const shape = month === 1 || !coinShape ? (coinShape = new LatheGeometry(profile, 56).rotateX(Math.PI / 2)) : coinShape;

  const metal = new MeshPhysicalMaterial({ metalness: 0.7, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2 });
  const label = new MeshBasicMaterial({ map: numeral(month, font), transparent: true, depthWrite: false, toneMapped: false });
  const halo = new SpriteMaterial({ map: glow(), blending: AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 });

  const body = new Group();
  const face = new Mesh(new CircleGeometry(0.27, 32), label);
  face.position.z = 0.036;
  // The number is on both sides: a visitor may stop scrolling while the coin is turning over.
  const reverse = face.clone();
  reverse.position.z = -0.036;
  reverse.rotation.y = Math.PI;
  body.add(new Mesh(shape, metal), face, reverse);
  const light = new Sprite(halo);
  light.scale.setScalar(1.9);
  light.position.z = -0.12;
  const group = new Group();
  group.add(light, body);
  return { group, body, metal, label, halo };
}

function roundedRect(width: number, height: number, radius: number) {
  const [x, y] = [width / 2 - radius, height / 2 - radius];
  return new Shape()
    .absarc(x, y, radius, 0, Math.PI / 2, false)
    .absarc(-x, y, radius, Math.PI / 2, Math.PI, false)
    .absarc(-x, -y, radius, Math.PI, Math.PI * 1.5, false)
    .absarc(x, -y, radius, Math.PI * 1.5, Math.PI * 2, false);
}

// A flat rounded panel whose texture covers it once (ShapeGeometry's own UVs are its coordinates).
function flat(width: number, height: number, radius: number) {
  const geometry = new ShapeGeometry(roundedRect(width, height, radius), 16);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / width + 0.5, uv.getY(i) / height + 0.5);
  return geometry;
}

function paint(width: number, height: number, brush: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  brush(canvas.getContext("2d")!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// The phone's screen: the hero's arcs with the Nasiya star.
const wallpaper = () =>
  paint(512, 1062, (c) => {
    const sky = c.createLinearGradient(0, 0, 160, 1062);
    sky.addColorStop(0, "#0d0918");
    sky.addColorStop(0.55, "#33206b");
    sky.addColorStop(1, "#7a4cf0");
    c.fillStyle = sky;
    c.fillRect(0, 0, 512, 1062);
    for (const [radius, alpha] of [[430, 0.1], [310, 0.12], [190, 0.16]]) {
      c.fillStyle = `rgb(176 155 240 / ${alpha})`;
      c.beginPath();
      c.arc(256, 531, radius, 0, Math.PI * 2);
      c.fill();
    }
    c.translate(256 - 120, 531 - 120);
    c.scale(10, 10);
    c.fillStyle = "#ffffff";
    c.fill(new Path2D("M12 0c.9 7.2 4.8 11.1 12 12-7.2.9-11.1 4.8-12 12-.9-7.2-4.8-11.1-12-12C7.2 11.1 11.1 7.2 12 0Z"));
    c.resetTransform();
    c.fillStyle = "#05040a";
    c.beginPath();
    c.roundRect(196, 34, 120, 32, 16);
    c.fill();
  });

const numeral = (month: number, font: string) =>
  paint(128, 128, (c) => {
    c.fillStyle = "#ffffff";
    c.font = `500 ${month > 9 ? 66 : 76}px ${font}`;
    c.textAlign = "center";
    c.textBaseline = "alphabetic";
    const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = c.measureText(String(month));
    c.fillText(String(month), 64, 64 + (up - down) / 2);
  });

const glow = () =>
  paint(64, 64, (c) => {
    const light = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    light.addColorStop(0, "rgb(255 255 255 / 0.75)");
    light.addColorStop(0.45, "rgb(255 255 255 / 0.22)");
    light.addColorStop(1, "rgb(255 255 255 / 0)");
    c.fillStyle = light;
    c.fillRect(0, 0, 64, 64);
  });

function free(object: Object3D) {
  if (!(object instanceof Mesh || object instanceof Sprite)) return;
  object.geometry.dispose();
  for (const value of Object.values(object.material)) if (value instanceof Texture) value.dispose();
  object.material.dispose();
}
