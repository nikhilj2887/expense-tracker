import { expect, it } from "vitest";
import { Entry, series, shift, totals } from "./finance";
const row: Entry = {
  id: 1,
  type: "expense",
  amount: "10.10",
  person: "Test",
  category: "Bills",
  date: "2026-01-05",
};
it("separates matching months and fills empty periods", () => {
  const months = series(
    [row, { ...row, id: 2, date: "2027-01-01", amount: 20 }],
    "2026-01-01",
    "2027-01-31",
  );
  expect(months).toHaveLength(13);
  expect(months.map((m) => m.expense)).toEqual([
    10.1,
    ...Array(11).fill(0),
    20,
  ]);
});
it("handles January rollover and leap years", () => {
  expect(shift("2027-01", -1)).toBe("2026-12-01");
  expect(shift("2028-02", 1, 0)).toBe("2028-02-29");
});
it("keeps paise and avoids dividing by zero", () => {
  expect(totals([row, { ...row, amount: 0.2 }])).toEqual({
    income: 0,
    expense: 10.3,
    rate: null,
    net: -10.3,
  });
});
