import { Entry, group, series, totals, money, shift } from "@/lib/finance";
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
import { useState } from "react";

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
                        ? change + " pp"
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
          <progress value={value} max={total || 1} />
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
  contentStyle: {
    background: "#132338",
    border: "1px solid #30435a",
    borderRadius: 10,
  },
  formatter: (v: unknown) => money(Number(v)),
};
export default function Insights({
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
}) {
  const [months, set] = useState(12);
  const data = series(history, dashboard ? shift(end, 1 - months) : start, end);
  const active = data.filter((m) => m.count);
  const peak = active.reduce<(typeof data)[number] | undefined>(
    (a, b) => (!a || a.expense < b.expense ? b : a),
    undefined,
  );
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
          <p className="legend">
            <span>● Income</span>　<span>● Expenses</span>
          </p>
          <ResponsiveContainer width="100%" height={224}>
            <BarChart
              data={data}
              margin={{ top: 12, right: 6, left: 0, bottom: 0 }}
            >
              <CartesianGrid vertical={false} stroke="#233246" />
              <XAxis dataKey="name" minTickGap={8} />
              <YAxis width={46} tickFormatter={compact} />
              <Tooltip {...tip} cursor={{ fill: "#ffffff09" }} />
              <Bar
                name="Income"
                dataKey="income"
                fill="#39d6b0"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                name="Expenses"
                dataKey="expense"
                fill="#fb9077"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
          {peak && (
            <small>
              Highest spending · {peak.name} · {money(peak.expense)}　 Avg. per
              active month ·{" "}
              {money(active.reduce((s, m) => s + m.expense, 0) / active.length)}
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
                <XAxis dataKey="name" />
                <YAxis width={46} tickFormatter={compact} />
                <Tooltip {...tip} />
                <Area
                  dataKey="expense"
                  name="Expenses"
                  stroke="#a599ff"
                  fill="#9583ff"
                  fillOpacity={0.18}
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
              <header>
                <h2>Monthly budget</h2>
                <small>Not configured</small>
              </header>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
