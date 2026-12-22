import { isRent } from "./history";
import { Entry, shift, totals, iso } from "./finance";
import { Plan, median } from "./plans";
export type Asset = {
  id: string;
  owner: string;
  shared: boolean;
  kind: "Investment" | "Property" | "Liability";
  name: string;
  class_name: string;
  cost: number;
  valuation: number;
  valued_on: string;
  tenant: string;
  rent: number;
  due_day: number;
  deposit: number;
  lease_start: string | null;
  lease_end: string | null;
  agreement: string;
};
export function limits(plans: Plan[], month: string) {
  const latest = new Map<string, Plan>();
  for (const p of plans) {
    if (p.kind !== "budget" || p.starts.slice(0, 7) > month) continue;
    const key = JSON.stringify([p.owner, p.category]);
    if ((latest.get(key)?.starts || "") < p.starts) latest.set(key, p);
  }
  return Array.from(latest.values()).filter(
    (p) => p.carry || p.starts.startsWith(month),
  );
}
export function previousSix(history: Entry[], month: string) {
  const anchor =
    month > iso().slice(0, 7) ? shift(iso(), 1).slice(0, 7) : month;
  const start = shift(anchor, -6);
  return history.filter(
    (r) =>
      r.date >= start &&
      r.date < anchor + "-01" &&
      r.date < iso().slice(0, 7) + "-01",
  );
}
export function suggestions(history: Entry[], month: string) {
  const past = previousSix(history, month);
  const months = Array.from(new Set(past.map((r) => r.date.slice(0, 7))));
  const expenses = past.filter((r) => r.type === "expense");
  const budgets = Array.from(
    new Set(["All expenses", ...expenses.map((r) => r.category)]),
  )
    .map((category) => {
      const rows = expenses.filter(
        (r) => category === "All expenses" || r.category === category,
      );
      const amounts = months.map(
        (m) => totals(rows.filter((r) => r.date.startsWith(m))).expense,
      );
      return {
        category,
        amount: Math.ceil(median(amounts)),
        months: amounts.length,
      };
    })
    .filter((b) => b.amount > 0 && b.months >= 2)
    .sort((a, b) => b.amount - a.amount);
  const groups = new Map<string, Entry[]>();
  for (const r of past) {
    const key = JSON.stringify([
      r.type,
      r.person,
      r.category,
      r.notes?.trim().toLowerCase() || "",
      r.asset_name || "",
    ]);
    groups.set(key, [...(groups.get(key) || []), r]);
  }
  const recurring = Array.from(groups.values()).flatMap((group) => {
    const dates = group.map((r) => r.date.slice(0, 7));
    if (new Set(dates).size < 3 || new Set(dates).size !== group.length)
      return [];
    const amount = median(group.map((r) => Number(r.amount)));
    const days = group.map((r) => Number(r.date.slice(8, 10)));
    if (
      group.some((r) => Math.abs(Number(r.amount) - amount) > amount * 0.25) ||
      Math.max(...days) - Math.min(...days) > 7
    )
      return [];
    const first = group[0];
    return [
      {
        category: first.category,
        direction: first.type,
        title: first.notes || first.category,
        amount: Math.round(amount * 100) / 100,
        starts:
          month +
          "-" +
          String(
            Math.min(
              Math.round(median(days)),
              Number(shift(month, 1, 0).slice(-2)),
            ),
          ).padStart(2, "0"),
        months: dates.length,
        person: first.person,
      },
    ];
  });
  return { budgets, recurring };
}
export function wealth(items: Asset[]) {
  const sum = (kind: Asset["kind"]) =>
    items
      .filter((a) => a.kind === kind)
      .reduce((s, a) => s + Math.round(Number(a.valuation) * 100), 0);
  const deposits = items.reduce(
    (s, a) => s + Math.round(Number(a.deposit) * 100),
    0,
  );
  return {
    invested: sum("Investment") / 100,
    property: sum("Property") / 100,
    debt: (sum("Liability") + deposits) / 100,
    net:
      (sum("Investment") + sum("Property") - sum("Liability") - deposits) / 100,
  };
}
export function cash(a: Asset, rows: Entry[], month: string) {
  const data = rows.filter(
    (r) =>
      r.asset_kind === a.kind &&
      r.asset_name === a.name &&
      r.date.startsWith(month),
  );
  const t = totals(data);
  const received = totals(data.filter(isRent)).income;
  const due =
    month +
    "-" +
    String(Math.min(a.due_day, Number(shift(month, 1, 0).slice(-2)))).padStart(
      2,
      "0",
    );
  const active =
    (!a.lease_start || a.lease_start.slice(0, 7) <= month) &&
    (!a.lease_end || a.lease_end.slice(0, 7) >= month);
  const left = Math.max(0, Math.round((Number(a.rent) - received) * 100) / 100);
  return {
    ...t,
    received,
    due,
    left,
    status: !active
      ? "Outside lease"
      : !Number(a.rent)
        ? "No rent set"
        : !left
          ? "Paid"
          : due < iso()
            ? "Overdue"
            : received
              ? "Part paid"
              : due === iso()
                ? "Due today"
                : "Upcoming",
  };
}
