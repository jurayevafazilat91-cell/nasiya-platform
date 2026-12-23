import { NeutralToneMapping, type Object3D, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { createCoin, createPhone, keyLight, studio, tint } from "../components/story-scene";
import { COIN, PHONE, phoneAt, phoneInFrame, RADIUS } from "../components/story-sprites";

// Runs inside Chrome for scripts/story-sprites.mts: renders every frame of both sheets and leaves
// them in the page as PNG data.

const DISTANCE = 12.4; // the camera's usual distance on a laptop

const renderer = new WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(2);
renderer.toneMapping = NeutralToneMapping;
const environment = studio(renderer).texture;

function sheet(object: Object3D, cell: { unit: number; width: number; height: number }, columns: number, frames: number, pose: (frame: number) => number) {
  const scene = new Scene();
  scene.environment = environment;
  scene.add(keyLight(), object);
  const camera = new PerspectiveCamera((Math.atan(cell.height / cell.unit / 2 / DISTANCE) * 360) / Math.PI, cell.width / cell.height, 1, 60);
  camera.position.z = DISTANCE;
  renderer.setSize(cell.width, cell.height);

  const canvas = document.createElement("canvas");
  canvas.width = columns * cell.width;
  canvas.height = Math.ceil(frames / columns) * cell.height;
  const c = canvas.getContext("2d")!;
  c.imageSmoothingQuality = "high";
  for (let frame = 0; frame < frames; frame++) {
    const x = pose(frame); // the object stands here, in the middle of its picture
    object.position.x = x;
    camera.setViewOffset(cell.width, cell.height, x * cell.unit, 0, cell.width, cell.height);
    renderer.render(scene, camera);
    c.drawImage(renderer.domElement, (frame % columns) * cell.width, Math.floor(frame / columns) * cell.height, cell.width, cell.height);
  }
  const out = document.createElement("pre");
  out.textContent = canvas.toDataURL("image/png");
  document.body.append(out);
}

const phone = createPhone();
sheet(phone.group, PHONE, PHONE.columns, PHONE.turns + 1 + PHONE.facing, (frame) => {
  const { yaw, light } = phoneAt({ near: 0, ...phoneInFrame(frame) });
  phone.group.rotation.set(0.03, yaw, 0);
  phone.screen.emissiveIntensity = light;
  return 0;
});

const coin = createCoin(1, "sans-serif");
coin.label.visible = false;
coin.halo.visible = false;
sheet(coin.group, { unit: COIN.unit, width: COIN.size, height: COIN.size }, COIN.columns, COIN.yaws * 3, (frame) => {
  const state = Math.floor(frame / COIN.yaws);
  const half = ((frame % COIN.yaws) * Math.PI) / COIN.yaws;
  const yaw = half > Math.PI / 2 ? half - Math.PI : half;
  tint(coin, { lit: state === 1 ? 1 : 0, late: state === 2 ? 1 : 0 });
  coin.body.rotation.set(-0.1, yaw, 0);
  // Up to half a radian the coin rides the carousel, turned as far as it is out to the side.
  return Math.abs(yaw) <= 0.5 ? (yaw / 0.5) * RADIUS : 0;
});
