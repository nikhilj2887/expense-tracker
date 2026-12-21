import type { Entry } from "./finance";
import type { Asset } from "./planning";
export const classes = [
  "Income",
  "Expense",
  "Rent",
  "Property cost",
  "Property purchase",
  "Investment",
  "Card settlement",
  "Loan payment",
  "Transfer",
  "Advance",
] as const;
export type Classification = (typeof classes)[number];
export type Picked = { classification: Classification | ""; asset_id: string };
export function choices(type: Entry["type"]) {
  return classes.filter(
    (c) =>
      ["Transfer", "Advance", "Investment"].includes(c) ||
      (type === "income"
        ? ["Income", "Rent"]
        : [
            "Expense",
            "Property cost",
            "Property purchase",
            "Card settlement",
            "Loan payment",
          ]
      ).includes(c),
  );
}
export function kindFor(c: string): "Property"|"Investment"|null {
  return c === "Investment"
    ? "Investment"
    : ["Rent", "Property cost", "Property purchase"].includes(c)
      ? "Property"
      : null;
}
export function isRent(r: Entry) {
  return (
    r.type === "income" &&
    (r.finance_class ? r.finance_class === "Rent" : r.category === "Rent")
  );
}
export function everyday(r: Entry) {
  return (
    r.type === "expense" &&
    (r.finance_class
      ? ["Expense", "Property cost"].includes(r.finance_class)
      : r.asset_kind !== "Investment")
  );
}
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
export function suggestEntry(r: Entry, assets: Asset[]) {
  const description = (r.notes || "").trim();
  const words = norm(r.category + " " + description);
  const expense = r.type === "expense";
  let classification: Picked["classification"] = "";
  let reason = "Choose a classification";
  let name = "";
  if (r.finance_class || r.asset_kind) {
    classification =
      r.finance_class ||
      (r.asset_kind === "Investment"
        ? "Investment"
        : expense
          ? "Property cost"
          : isRent(r)
            ? "Rent"
            : "");
    name = r.asset_name || "";
    reason = "Existing classification or tag";
  } else if (
    /\b(advance|deposit|refund|reversal|reimbursement)\b/.test(words)
  ) {
    reason = "Possible advance, deposit or refund • check manually";
  } else if (!expense && norm(r.category) === "rent") {
    classification = "Rent";
    name = description;
    reason = "Rental income • confirm unit";
  } else if (
    expense &&
    /\b(cc bill|credit card payment|card settlement)\b/.test(words)
  ) {
    classification = "Card settlement";
    reason = "Check whether individual purchases were recorded";
  } else if (
    expense &&
    /\b(emi|loan repayment|loan payment|debt)\b/.test(words)
  ) {
    classification = "Loan payment";
    reason = "Check principal and interest before classifying";
  } else if (
    /\b(sip|mutual fund|ppf|epf|chit fund|fixed deposit)\b/.test(words)
  ) {
    classification = "Investment";
    name = description;
    reason = "Investment keyword • confirm holding";
  } else if (norm(r.category) === "savings") {
    reason = "Savings could be a transfer or investment";
  } else if (/\b(self transfer|own account|internal transfer)\b/.test(words)) {
    classification = "Transfer";
    reason = "Possible movement between own accounts";
  } else if (
    expense &&
    /\b(property purchase|flat purchase|house purchase|land purchase)\b/.test(
      words,
    )
  ) {
    classification = "Property purchase";
    name = r.category;
    reason = "Possible property purchase";
  } else if (
    expense &&
    (assets.some(
      (a) => a.kind === "Property" && norm(a.name) === norm(r.category),
    ) ||
      /\b(flat|nilayam|apartments?)\b/.test(norm(r.category)))
  ) {
    classification = "Property cost";
    name = r.category;
    reason = "Property category • confirm unit";
  }
  const kind = kindFor(classification);
  const matches = assets.filter(
    (a) => a.kind === kind && norm(a.name) && norm(a.name) === norm(name),
  );
  const asset_id = matches.length === 1 ? matches[0].id : "";
  return {
    classification,
    asset_id,
    reason,
    name,
    review:
      !classification ||
      (!!kind && !asset_id) ||
      /settlement|Loan|Transfer/.test(classification),
  };
}
export function payload(r: Entry, p: Picked) {
  return {
    id: String(r.id),
    date: r.date,
    amount: r.amount,
    person: r.person ?? null,
    category: r.category,
    type: r.type,
    notes: r.notes ?? null,
    before: r.finance_class ?? null,
    asset_kind: r.asset_kind ?? null,
    asset_name: r.asset_name ?? null,
    prior_batch: r.mapping_batch ?? null,
    ...p,
  };
}
