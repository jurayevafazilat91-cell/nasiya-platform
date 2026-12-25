import { describe, expect, it } from "vitest";
import { createCloth, ink, paint, VALUES } from "@/components/silk-scene";

// A small picture with a bright violet fold across the middle.
const [w, h] = [96, 54];
const rgba = () => Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => [90, 60, 160, 255][i % 4] * (i % 4 === 3 ? 1 : Math.exp(-(((Math.floor(i / 4 / w) - 27) / 6) ** 2))));

const run = (cloth: ReturnType<typeof createCloth>, seconds: number) => {
  let points = cloth.weave(0);
  for (let t = 0; t < seconds; t += 1 / 60) points = cloth.weave(1 / 60);
  return points;
};
const column = (points: Float32Array, n: number) => points.filter((_, i) => i % VALUES === n);
const furthest = (a: Float32Array, b: Float32Array) => a.reduce((far, x, i) => Math.max(far, Math.abs(x - b[i])), 0);

describe("the moving silk", () => {
  it.each([
    [1920, 1080],
    [390, 844],
    [3440, 1200],
  ])("never shows the edge of the picture in a %i × %i window, even while it is pushed", (width, height) => {
    const cloth = createCloth(rgba(), w, h);
    cloth.fit(width, height);
    for (let i = 0; i < 40; i++) {
      cloth.touch((i % 7) / 6, (i % 5) / 4, 3);
      const points = run(cloth, 0.1);
      for (const n of [0, 1]) {
        const places = column(points, n);
        expect(Math.min(...places)).toBeGreaterThan(0);
        expect(Math.max(...places)).toBeLessThanOrEqual(0.9971); // `paint` also reads the next pixel
      }
    }
  });

  it("comes to rest again after a push", () => {
    const [still, pushed] = [createCloth(rgba(), w, h), createCloth(rgba(), w, h)];
    for (const cloth of [still, pushed]) cloth.fit(1600, 900);
    pushed.touch(0.5, 0.5, 3);
    pushed.leave();
    expect(furthest(run(still, 0.3), run(pushed, 0.3))).toBeGreaterThan(0.01);
    expect(furthest(run(still, 12), run(pushed, 12))).toBeLessThan(0.001);
  });

  it("is painted by the processor in the colours of the picture, without gaps", () => {
    const cloth = createCloth(rgba(), w, h);
    const { cols, rows } = cloth.fit(1600, 900);
    const out = new Uint32Array(cols * 2 * rows * 2);
    paint(out, 2, run(cloth, 5), cols, rows, ink(rgba()), w, h);
    expect(out.every((c) => c >>> 24 === 255)).toBe(true);
    const brightest = out.reduce((a, c) => ((c & 0xff0000) > (a & 0xff0000) ? c : a), 0);
    const [r, g, b] = [brightest & 255, (brightest >> 8) & 255, (brightest >> 16) & 255];
    expect(b).toBeGreaterThan(100);
    expect(b).toBeGreaterThan(r);
    expect(r).toBeGreaterThan(g);
  });
});
