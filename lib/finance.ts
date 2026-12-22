export type Entry = {
  finance_class?: import("./history").Classification | null;
  mapping_batch?: string | null;
  finance_ref?: string | null;
  asset_kind?: "Property" | "Investment" | null;
  asset_name?: string | null;
  id: string | number;
  date: string;
  type: "expense" | "income";
  amount: number | string;
  category: string;
  notes?: string | null;
  person: string;
};
export const categories = {
  expense: [
    "Bills",
    "CC Bill",
    "Debt",
    "EMI",
    "Entertainment",
    "Food",
    "Food Card Expenses",
    "Gifts",
    "Holiday",
    "Home",
    "Household Expenses",
    "Medical",
    "Niksha Nilayam",
    "Other",
    "Personal",
    "Rapidnest",
    "Rent",
    "Sai Ganesh",
    "Savings",
    "Shopping",
    "Transportation",
    "Vasavi Flat",
    "Travel",
  ],
  income: [
    "Paycheck",
    "Bonus",
    "Interest",
    "Business Income",
    "Rent",
    "Savings",
    "Other Income",
  ],
};
export const money = (n: number) =>
  n.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
export function iso(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function shift(month: string, n: number, day = 1) {
  const [y, m] = month.split("-").map(Number);
  return iso(new Date(y, m - 1 + n, day));
}
export const label = (date: string, day = false) =>
  new Date(date.slice(0, 10) + "T12:00:00")
    .toLocaleDateString("en-GB", {
      month: "short",
      year: "numeric",
      day: day ? "2-digit" : undefined,
    })
    .replaceAll(" ", day ? "-" : " ");
export function totals(rows: Entry[]) {
  let income = 0,
    expense = 0;
  for (const r of rows) {
    const cents = Math.round(Number(r.amount) * 100);
    if (r.type === "income") income += cents;
    else expense += cents;
  }
  return {
    income: income / 100,
    expense: expense / 100,
    net: (income - expense) / 100,
    rate: income ? Math.round((100 * (income - expense)) / income) : null,
  };
}
export function group(rows: Entry[], key: "person" | "category") {
  const sums = new Map<string, number>();
  for (const r of rows)
    if (r.type === "expense") {
      const name = r[key] || "Unassigned";
      sums.set(
        name,
        (sums.get(name) || 0) + Math.round(Number(r.amount) * 100),
      );
    }
  return Array.from(sums, ([name, value]) => ({
    name,
    value: value / 100,
  })).sort((a, b) => b.value - a.value);
}
export function series(rows: Entry[], from: string, to: string) {
  const result = [];
  for (
    let d = from.slice(0, 7) + "-01";
    d <= to && d.length === 10;
    d = shift(d, 1)
  ) {
    const entries = rows.filter(
      (r) =>
        r.date.startsWith(d.slice(0, 7)) &&
        r.date >= from &&
        r.date.slice(0, 10) <= to,
    );
    result.push({
      name: label(d).replace(" 20", " ’"),
      count: entries.length,
      ...totals(entries),
    });
  }
  return result;
}
