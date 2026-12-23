import { describe, expect, it } from "vitest";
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
