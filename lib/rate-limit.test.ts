import { expect, it } from "vitest";
import { tooManyAttempts, recordFailure, clearFailures } from "./rate-limit";

it("blocks after max failures and clears on success", () => {
  const k = "a@b.uz";
  for (let i = 0; i < 5; i++) {
    expect(tooManyAttempts(k)).toBe(false);
    recordFailure(k);
  }
  expect(tooManyAttempts(k)).toBe(true);
  clearFailures(k);
  expect(tooManyAttempts(k)).toBe(false);
});
