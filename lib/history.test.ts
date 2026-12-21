import { it, expect } from "vitest";
import { suggestEntry, everyday, isRent, payload } from "./history";
import type { Asset } from "./planning";
import { cash } from "./planning";
import type { Entry } from "./finance";
const rent: Entry = {
  date: "2026-12-01",
  amount: 18500,
  type: "income",
  person: "A",
  category: "Rent",
  notes: "Niksha Nilayam 1st Floor",
  id: 2,
};
const a = {
  id: "unit",
  kind: "Property",
  name: "Niksha Nilayam - 1st Floor",
  rent: 18500,
  due_day: 10,
} as Asset;
const sip: Entry = {
  ...rent,
  type: "expense",
  category: "Savings",
  notes: "Monthly SIP",
};
it("only proposes a unique exact unit, never a similar floor", () => {
  expect(suggestEntry(rent, [a]).asset_id).toBe("unit");
  expect(suggestEntry(rent, [a, a]).asset_id).toBe("");
  expect(
    suggestEntry({ ...rent, notes: "Niksha Nilayam 2nd Floor" }, [a]).asset_id,
  ).toBe("");
});
it("requires manual review for possible advances and generic savings", () => {
  expect(
    suggestEntry({ ...rent, notes: "Advance amount" }, [a]).classification,
  ).toBe("");
  expect(suggestEntry({ ...sip, notes: "" }, []).classification).toBe("");
  expect(suggestEntry(sip, []).classification).toBe("Investment");
});
it("keeps a classified advance out of rental receipts", () => {
  expect(isRent({ ...rent, finance_class: "Advance" })).toBe(false);
  expect(
    cash(
      a,
      [
        {
          ...rent,
          asset_kind: "Property",
          asset_name: a.name,
          finance_class: "Rent",
        },
      ],
      "2026-12",
    ).status,
  ).toBe("Paid");
});
it("preserves original figures and distinguishes outflow from everyday spending", () => {
  expect(everyday(sip)).toBe(true);
  expect(everyday({ ...sip, finance_class: "Investment" })).toBe(false);
  expect(
    payload(sip, { classification: "Investment", asset_id: "fund" }),
  ).toMatchObject({ category: "Savings", amount: 18500, prior_batch: null });
});
it("does not infer a loan principal split or automatically map credit cards", () => {
  for (const category of ["EMI", "CC Bill"])
    expect(suggestEntry({ ...sip, category, notes: "" }, []).review).toBe(true);
});
