import Link from "next/link";
import { Plan, median, usage, occurrence } from "@/lib/plans";
import { Budget } from "./LegacyPlanner";
import { limits } from "@/lib/planning";
import { Entry, group, series, totals, money, shift, iso } from "@/lib/finance";
import {
  BarChart,
  Bar,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Area,
  AreaChart,
} from "recharts";
import { useState, useId } from "react";

export function Metrics({
  rows,
  previous,
}: {
  rows: Entry[];
  previous?: Entry[];
}) {
  const now = totals(rows),
    before = totals(previous || []);
  return (
    <div className="metrics">
      {(["income", "expense", "net", "rate"] as const).map((key, i) => {
        const value = now[key],
          prior = before[key];
        const change =
          value != null && prior != null
            ? Math.round((value - prior) * 100) / 100
            : null;
        return (
          <section key={key}>
            <small>
              {["Income", "Expenses", "Net cash flow", "Savings rate"][i]}
            </small>
            <strong>
              {value === null
                ? "—"
                : key === "rate"
                  ? value + "%"
                  : money(value)}
            </strong>
            {previous && (
              <small>
                {!previous.length || change === null
                  ? "No comparison"
                  : change === 0
                    ? "Unchanged"
                    : (change > 0 ? "+" : "") +
                      (key === "rate"
                        ? change + " percentage points"
                        : money(change) +
                          (prior
                            ? " (" +
                              Math.round((change / Math.abs(prior)) * 100) +
                              "%)"
                            : ""))}
              </small>
            )}
          </section>
        );
      })}
    </div>
  );
}
const accents: Record<string, string> = {
  "Vasavi Flat": "#52caff",
  "CC Bill": "#ff9971",
  "Sai Ganesh": "#ffc95b",
  Savings: "#51e2b4",
  Other: "#bd9cff",
  Food: "#ff82b7",
  Medical: "#62e1ee",
  Bills: "#859aff",
  "Niksha Nilayam": "#f490fd",
  Personal: "#b4df67",
};
function accent(name: string, by: string) {
  if (by === "category" && Object.hasOwn(accents, name)) return accents[name];
  const hue = Array.from(by + name).reduce(
    (n, c) => (n * 31 + c.charCodeAt(0)) % 360,
    0,
  );
  return "hsl(" + hue + " 86% 70%)";
}
export function Ranking({
  rows,
  by,
  limit = 10,
}: {
  rows: Entry[];
  by: "person" | "category";
  limit?: number;
}) {
  const list = group(rows, by),
    total = totals(rows).expense;
  const [open, toggle] = useState(false);
  return (
    <section>
      <header>
        <h2>{by === "person" ? "Family spending" : "Spending by category"}</h2>
        {list.length > limit && (
          <button onClick={() => toggle(!open)}>
            {open ? "Less" : "All " + list.length}
          </button>
        )}
      </header>
      {!list.length && <small>No expenses recorded</small>}
      {list.slice(0, open ? undefined : limit).map(({ name, value }) => (
        <div className="rank" key={name}>
          <header>
            <span>{name}</span>
            <b>
              {money(value)}{" "}
              <small>{total ? ((value / total) * 100).toFixed(1) : 0}%</small>
            </b>
          </header>
          <progress
            aria-label={name}
            style={{ color: accent(name, by) }}
            value={value}
            max={total || 1}
          />
        </div>
      ))}
    </section>
  );
}
const compact = (v: number) =>
  Math.abs(v) >= 100000
    ? +(v / 100000).toFixed(1) + "L"
    : Math.abs(v) >= 1000
      ? +(v / 1000).toFixed(1) + "k"
      : String(v);
const tip = {
  itemStyle: { color: "#eef6ff" },
  contentStyle: {
    background: "#132338",
    border: "1px solid #30435a",
    borderRadius: 10,
  },
  formatter: (v: unknown) => money(Number(v)),
};
export default function Insights({
  plans,
  rows,
  history,
  start,
  end,
  dashboard,
}: {
  rows: Entry[];
  history: Entry[];
  start: string;
  end: string;
  dashboard: boolean;
  plans?: Plan[] | null;
}) {
  const id = useId().replace(/:/g, "");
  const [detail, setDetail] = useState(false);
  if (dashboard && plans)
    plans = [
      ...plans.filter((p) => p.kind === "monthly"),
      ...limits(plans, start.slice(0, 7)).map((p) => ({ ...p, starts: start })),
    ];
  const alerts = (dashboard ? plans || [] : []).flatMap((plan) => {
    if (plan.kind === "budget" && plan.starts === start) {
      const stats = usage(plan, rows);
      if (stats.left < 0)
        return [plan.category + " over by " + money(-stats.left)];
      if (stats.percent >= 80)
        return [
          plan.category +
            " · " +
            (stats.percent >= 100
              ? "100%"
              : stats.percent >= 90
                ? "90%"
                : "80%") +
            " reached · " +
            money(stats.left) +
            " left",
        ];
    }
    if (plan.kind === "monthly" && plan.starts <= end) {
      const due = occurrence(plan, start.slice(0, 7));
      if (
        due.date <= iso() &&
        !history.some((e) => e.finance_ref === due.finance_ref)
      )
        return [
          (plan.title || plan.category) +
            " due · " +
            money(Number(plan.amount)),
        ];
    }
    return [];
  });
  const [months, set] = useState(12);
  const data = series(history, dashboard ? shift(end, 1 - months) : start, end);
  const active = data.filter((m) => m.count);
  const peak = active.reduce<(typeof data)[number] | undefined>(
    (a, b) => (!a || a.expense < b.expense ? b : a),
    undefined,
  );
  const maximum = Math.max(
    1,
    ...data.map((m) => Math.max(m.income, m.expense)),
  );
  const ceiling =
    Math.ceil(maximum / 10 ** Math.floor(Math.log10(maximum))) *
    10 ** Math.floor(Math.log10(maximum));
  const daily = start.slice(0, 7) === end.slice(0, 7);
  const days = daily
    ? Array.from(
        { length: Number(end.slice(-2)) - Number(start.slice(-2)) + 1 },
        (_, i) => {
          const day = Number(start.slice(-2)) + i;
          return {
            name: day,
            expense: totals(
              rows.filter((r) => Number(r.date.slice(8, 10)) === day),
            ).expense,
          };
        },
      )
    : [];
  return (
    <>
      <div className="columns">
        <section>
          <header>
            <h2>Income vs expenses</h2>
            {dashboard && (
              <select
                aria-label="Trend period"
                value={months}
                onChange={(e) => set(+e.target.value)}
              >
                {[3, 6, 12].map((m) => (
                  <option key={m} value={m}>
                    {m} months
                  </option>
                ))}
              </select>
            )}
          </header>
          <div className="chart-key">
            <p className="legend">
              <span>● Income</span>　<span>● Expenses</span>
            </p>
            <button
              type="button"
              aria-pressed={detail}
              title="Use a square-root scale to see smaller amounts"
              onClick={() => setDetail(!detail)}
            >
              {detail ? "√ Scale · Reset" : "Zoom small values"}
            </button>
          </div>
          {detail && (
            <small>
              Square-root scale · Smaller values appear taller. Amounts are
              unchanged.
            </small>
          )}
          <ResponsiveContainer width="100%" height={224}>
            <BarChart
              data={data}
              margin={{ top: 12, right: 6, left: 0, bottom: 0 }}
            >
              <defs>
                {[
                  ["income", "#57f5be", "#0ca4a4"],
                  ["expense", "#ffbb69", "#fa597e"],
                ].map(([key, a, b]) => (
                  <linearGradient
                    key={key}
                    id={id + key}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop stopColor={a} />
                    <stop offset="1" stopColor={b} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid vertical={false} stroke="#233246" />
              <XAxis tick={{ fill: "#b8cbe1" }} dataKey="name" minTickGap={8} />
              <YAxis
                tick={{ fill: "#b8cbe1" }}
                scale={detail ? "sqrt" : "linear"}
                domain={detail ? [0, ceiling] : [0, "auto"]}
                ticks={
                  detail
                    ? [0, 1, 4, 9, 16].map((v) => (v * ceiling) / 16)
                    : undefined
                }
                width={48}
                tickFormatter={compact}
              />
              <Tooltip {...tip} cursor={{ fill: "#ffffff09" }} />
              <Bar
                name="Income"
                dataKey="income"
                fill={"url(#" + id + "income)"}
                radius={[4, 4, 0, 0]}
              />
              <Bar
                name="Expenses"
                dataKey="expense"
                fill={"url(#" + id + "expense)"}
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
          {peak && (
            <small>
              Highest spending · {peak.name} · {money(peak.expense)}　 Avg. per
              active month ·{" "}
              {money(active.reduce((s, m) => s + m.expense, 0) / active.length)}{" "}
              · Median {money(median(active.map((m) => m.expense)))}
            </small>
          )}
        </section>
        <Ranking rows={rows} by="category" limit={5} />
      </div>
      <div className="columns">
        {daily ? (
          <section>
            <h2>Daily spending</h2>
            <ResponsiveContainer width="100%" height={126}>
              <AreaChart data={days}>
                <defs>
                  <linearGradient id={id + "line"}>
                    <stop stopColor="#52dafe" />
                    <stop offset=".5" stopColor="#b095ff" />
                    <stop offset="1" stopColor="#ff8bc6" />
                  </linearGradient>
                  <linearGradient id={id + "area"} x1="0" y1="0" x2="0" y2="1">
                    <stop stopColor="#9782ff" stopOpacity={0.6} />
                    <stop offset="1" stopColor="#9782ff" stopOpacity={0.04} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#293a50" />
                <XAxis tick={{ fill: "#b8cbe1" }} dataKey="name" />
                <YAxis
                  tick={{ fill: "#b8cbe1" }}
                  width={46}
                  tickFormatter={compact}
                />
                <Tooltip {...tip} />
                <Area
                  dataKey="expense"
                  name="Expenses"
                  stroke={"url(#" + id + "line)"}
                  strokeWidth={2.5}
                  fill={"url(#" + id + "area)"}
                  fillOpacity={1}
                  activeDot={{ fill: "#62ddff", r: 5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </section>
        ) : (
          <section>
            <h2>Monthly cash flow</h2>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {["Month", "Income", "Expenses", "Net", "Saved"].map(
                      (h) => (
                        <th key={h}>{h}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {data.map((m) => (
                    <tr key={m.name}>
                      <td>{m.name}</td>
                      <td>{money(m.income)}</td>
                      <td>{money(m.expense)}</td>
                      <td>{money(m.net)}</td>
                      <td>{m.rate == null ? "—" : m.rate + "%"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        <div className="stack">
          <Ranking by="person" rows={rows} />
          {dashboard && (
            <section>
              {plans ? (
                <Budget
                  plan={plans.find(
                    (p) =>
                      p.kind === "budget" &&
                      p.category === "All expenses" &&
                      p.starts === start,
                  )}
                  month={start.slice(0, 7)}
                  rows={rows}
                />
              ) : (
                <small>Budgets unavailable</small>
              )}
              {alerts.length > 0 && (
                <Link href={"/planner?month=" + start.slice(0, 7)}>
                  <p>
                    {alerts[0]}
                    {alerts.length > 1
                      ? " + " + (alerts.length - 1) + " more"
                      : ""}{" "}
                    →
                  </p>
                </Link>
              )}
            </section>
          )}
        </div>
      </div>
    </>
  );
}
