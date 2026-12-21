import { Entry, shift, totals } from "./finance";
export type Plan = {
  owner?: string;
  shared?: boolean;
  carry?: boolean;
  id: string;
  kind: "budget" | "monthly";
  starts: string;
  category: string;
  amount: number;
  direction: Entry["type"];
  title: string;
};
export function occurrence(p: Plan, month: string) {
  const day = Math.min(
    Number(p.starts.slice(-2)),
    Number(shift(month, 1, 0).slice(-2)),
  );
  return {
    date: month + "-" + String(day).padStart(2, "0"),
    type: p.direction,
    category: p.category,
    amount: p.amount,
    notes: p.title,
    finance_ref: "monthly:" + p.id + ":" + month,
  };
}
export function usage(plan: Plan, rows: Entry[]) {
  const spent = totals(
    rows.filter(
      (r) =>
        r.date.startsWith(plan.starts.slice(0, 7)) &&
        (plan.category === "All expenses" || r.category === plan.category),
    ),
  ).expense;
  return {
    spent,
    left: Math.round((plan.amount - spent) * 100) / 100,
    percent: Math.floor(
      (Math.round(spent * 100) * 100) / Math.round(plan.amount * 100),
    ),
  };
}
export function median(values: number[]) {
  const a = [...values].sort((a, b) => a - b);
  return a.length
    ? (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2
    : 0;
}
