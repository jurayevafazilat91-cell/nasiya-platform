// The landing page's installment story: one sample agreement told along a timeline that the scroll
// position drives. components/story.tsx shows the words and figures, components/story-scene.ts the 3D.

export const STORY = { total: 4_890_000, down: 690_000, months: 12, monthly: 350_000 } as const;

// The month that is paid late.
export const LATE_MONTH = 5;

// Moments on the timeline, in its own units (one is about 40% of a screen of scrolling).
export const MARKS = { down: 1.3, schedule: 1.9, payments: 3.2, late: 4.5, close: 7.2, end: 8.8 } as const;

// When each month is paid: evenly, with a pause before the late one.
export const payAt = (month: number) => 3.4 + (month - 1) * 0.28 + (month >= LATE_MONTH ? 0.5 : 0);

export type StoryState = { step: number; paid: number; late: boolean; rest: number };

export function storyAt(time: number): StoryState {
  const step = [MARKS.schedule, MARKS.payments, MARKS.close].filter((at) => time >= at).length;
  let paid = 0;
  while (paid < STORY.months && time >= payAt(paid + 1)) paid++;
  return {
    step,
    paid,
    late: time >= MARKS.late && time < payAt(LATE_MONTH),
    rest: time < MARKS.down ? STORY.total : STORY.total - STORY.down - paid * STORY.monthly,
  };
}
