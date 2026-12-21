import { expect, it } from "vitest";
import { Asset, limits, cash, suggestions, wealth } from "./planning";
import { Plan, usage } from "./plans";
import { Entry } from "./finance";
const base: Plan = {
  owner: "a",
  id: "a",
  kind: "budget",
  title: "",
  category: "Food",
  amount: 100,
  direction: "expense",
  starts: "2024-01-01",
  carry: true,
};
it("carries a limit across years but stops at a one-month override", () => {
  const once = { ...base, id: "b", starts: "2025-02-01", carry: false };
  expect(limits([base, once], "2025-01")).toEqual([base]);
  expect(limits([base, once], "2025-02")).toEqual([once]);
  expect(limits([once, base], "2025-03")).toEqual([]);
  expect(limits([base, { ...base, owner: "b" }], "2025-03")).toHaveLength(2);
});
const rows: Entry[] = [99, 100, 101, 100, 100, 100].map((amount, i) => ({
  date: "2024-0" + (i + 1) + "-05",
  category: "Food",
  amount,
  type: "expense",
  person: "A",
  notes: "Lunch",
  id: i,
}));
it("detects regular entries without including the selected month or old data", () => {
  const result = suggestions(
    [
      ...rows,
      { ...rows[0], date: "2024-07-01", amount: 3000 },
      { ...rows[0], date: "2023-12-01", amount: 10 },
    ],
    "2024-07",
  );
  expect(result.recurring).toHaveLength(1);
  expect(result.budgets[0].amount).toBe(100);
  expect(result.recurring[0].months).toBe(6);
});
it("rejects duplicates and uses median despite an outlier", () => {
  const data = suggestions(
    [...rows, { ...rows[2], amount: 900000 }],
    "2024-07",
  );
  expect(data.recurring).toHaveLength(0);
  expect(data.budgets[0].amount).toBe(100);
});
const a = {
  name: "Flat",
  kind: "Property",
  valuation: 5000,
  deposit: 300,
  due_day: 31,
  rent: 100,
} as Asset;
it("subtracts deposits and liabilities once", () =>
  expect(
    wealth([a, { ...a, kind: "Liability", valuation: 120, deposit: 0 }]).net,
  ).toBe(4580));
it("handles partial rent and leap days without counting other units", () => {
  const rent = {
    ...rows[1],
    type: "income" as const,
    asset_kind: "Property" as const,
    asset_name: "Flat",
    amount: 40,
    category: "Rent",
  };
  expect(
    cash(a, [rent, { ...rent, asset_name: "Shop" }], "2024-02"),
  ).toMatchObject({ left: 60, due: "2024-02-29", received: 40 });
});
it("waits for the actual alert threshold", () => {
  const plan = { ...base, amount: 100 };
  for (const threshold of [80, 90, 100]) {
    expect(
      usage(plan, [{ ...rows[0], amount: threshold - 0.01 }]).percent,
    ).toBe(threshold - 1);
    expect(usage(plan, [{ ...rows[0], amount: threshold }]).percent).toBe(
      threshold,
    );
  }
});
