import { expect, it } from "vitest";
import { localDate, monthDays, shiftDate } from "../src/lib/dates";
it("uses the local diary day rather than converting it to UTC", () => {
  expect(localDate(new Date(2026, 9, 19, 0, 5))).toBe("2026-10-19");
});
it("moves across month/year and leap-day boundaries", () => {
  expect(shiftDate("2026-12-31", 1)).toBe("2027-01-01");
  expect(shiftDate("2024-03-01", -1)).toBe("2024-02-29");
});
it("builds a Monday-first calendar with all actual days", () => {
  const days = monthDays("2026-02");
  expect(days.slice(0, 6)).toEqual([null, null, null, null, null, null]);
  expect(days.filter(Boolean)).toHaveLength(28);
  expect(days.at(-1)).toBe("2026-02-28");
});
