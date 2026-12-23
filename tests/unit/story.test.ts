import { describe, expect, it } from "vitest";
import { COIN, coinAt, coinFrame, PHONE, phoneFrame, phoneInFrame } from "@/components/story-sprites";
import { LATE_MONTH, MARKS, payAt, STORY, storyAt } from "@/lib/story";

describe("landing story", () => {
  it("adds up: the first payment and every month make the full price", () => {
    expect(STORY.down + STORY.months * STORY.monthly).toBe(STORY.total);
  });

  it("starts with the full price owed and ends with nothing owed", () => {
    expect(storyAt(0)).toEqual({ step: 0, paid: 0, late: false, rest: STORY.total });
    expect(storyAt(MARKS.end)).toEqual({ step: 3, paid: STORY.months, late: false, rest: 0 });
  });

  it("takes the first payment before the schedule appears", () => {
    expect(storyAt(MARKS.schedule)).toEqual({ step: 1, paid: 0, late: false, rest: STORY.total - STORY.down });
  });

  it("shows the late month only between its due date and its payment", () => {
    expect(storyAt(MARKS.late)).toMatchObject({ step: 2, paid: LATE_MONTH - 1, late: true });
    expect(storyAt(payAt(LATE_MONTH))).toMatchObject({ paid: LATE_MONTH, late: false });
  });

  it("collects every month before the agreement closes", () => {
    expect(payAt(STORY.months)).toBeLessThan(MARKS.close);
  });
});

describe("landing story without WebGL", () => {
  it("finds every phone picture again from the pose it was taken in", () => {
    for (let frame = 0; frame <= PHONE.turns + PHONE.facing; frame++) expect(phoneFrame(phoneInFrame(frame))).toBe(frame);
  });

  it("has a coin picture for every angle, the same from both sides", () => {
    for (let yaw = -7; yaw < 7; yaw += 0.1) {
      expect(coinFrame(yaw)).toBeGreaterThanOrEqual(0);
      expect(coinFrame(yaw)).toBeLessThan(COIN.yaws);
    }
    expect(coinFrame(Math.PI)).toBe(coinFrame(0));
  });

  it("brings the month being paid to the front of the ring", () => {
    const pose = { turn: 1, near: 0, spin: LATE_MONTH, tilt: 0.3, centre: -0.45, done: 0, lookX: 0, lookY: 0 };
    const depths = Array.from({ length: STORY.months }, (_, i) => coinAt(i + 1, pose, { out: 1, lit: 0, late: 0 }).z);
    expect(depths.indexOf(Math.max(...depths))).toBe(LATE_MONTH - 1);
  });
});
