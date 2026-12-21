import { expect, it } from "vitest";
import { Plan, usage, occurrence, median } from "./plans";
const p: Plan = {
  kind: "monthly",
  id: "test",
  direction: "expense",
  amount: 100,
  category: "Food",
  starts: "2026-01-31",
  title: "Lunch",
};
it("clamps month ends without drifting or changing the posting key", () => {
  expect(occurrence(p, "2028-02").date).toBe("2028-02-29");
  expect(occurrence(p, "2026-02").date).toBe("2026-02-28");
  expect(occurrence(p, "2026-03").date).toBe("2026-03-31");
  expect(occurrence(p, "2026-02").finance_ref).toBe("monthly:test:2026-02");
});
it("counts only matching expenses and tracks overspend in paise", () => {
  const r = {
    id: 1,
    amount: 110.01,
    category: "Food",
    person: "Test",
    type: "expense" as const,
    date: "2026-01-10",
  };
  expect(
    usage({ ...p, kind: "budget" }, [
      r,
      { ...r, date: "2025-01-01" },
      { ...r, type: "income" },
      { ...r, category: "Bills" },
    ]).left,
  ).toBe(-10.01);
});
it("summarises typical monthly spending despite spikes", () =>
  expect(median([1, 900, 2, 3])).toBe(2.5));
