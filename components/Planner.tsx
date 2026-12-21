import { useState } from "react";
import Link from "next/link";
import {
  categories,
  Entry,
  label,
  money,
  totals,
  iso,
  shift,
} from "@/lib/finance";
import { Plan, occurrence, usage } from "@/lib/plans";
import { supabase } from "@/lib/supabase";

export function Budget({
  plan,
  rows,
  month,
}: {
  plan?: Plan;
  rows: Entry[];
  month: string;
}) {
  const stats = plan && usage(plan, rows);
  const today = iso();
  const remaining =
    Number(shift(month, 1, 0).slice(-2)) - Number(today.slice(-2)) + 1;
  return (
    <div className="rank">
      <header>
        <b>{plan?.category || "Monthly budget"}</b>
        {stats ? (
          <span className={stats.left < 0 ? "expense" : "income"}>
            {stats.percent}% used
          </span>
        ) : (
          <Link href={"/planner?month=" + month}>Set budget →</Link>
        )}
      </header>
      {stats && plan && (
        <>
          <progress
            style={{
              color:
                stats.left < 0
                  ? "#ff826e"
                  : stats.percent >= 80
                    ? "#ffc766"
                    : "#42dcb7",
            }}
            aria-label={plan.category}
            value={Math.min(stats.percent, 100)}
            max="100"
          />
          <small>
            {money(stats.spent)} of {money(Number(plan.amount))} ·{" "}
            {money(Math.abs(stats.left))}{" "}
            {stats.left < 0 ? "over budget" : "left"}
          </small>
          {stats.left > 0 && month === today.slice(0, 7) && (
            <p>
              <small>
                {money(Math.floor((stats.left * 100) / remaining) / 100)} per
                day remaining, including today
              </small>
            </p>
          )}
        </>
      )}
    </div>
  );
}
type Props = {
  plans: Plan[];
  month: string;
  rows: Entry[];
  history: Entry[];
  update: (p: Plan[]) => void;
  open: (r: Partial<Entry>) => void;
};
export default function Planner({
  plans,
  month,
  rows,
  history,
  update,
  open,
}: Props) {
  const [mode, setMode] = useState<Plan["kind"]>("budget");
  const [direction, setDir] = useState<Entry["type"]>("expense");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const budgets = plans.filter(
    (p) => p.kind === "budget" && p.starts.startsWith(month),
  );
  const recurring = plans.filter(
    (p) => p.kind === "monthly" && p.starts.slice(0, 7) <= month,
  );
  const monthly = mode === "monthly";
  async function save(form: HTMLFormElement) {
    const data = new FormData(form);
    const category = String(data.get("category"));
    const values = {
      category,
      kind: mode,
      amount: Number(data.get("amount")),
      starts: monthly ? String(data.get("starts")) : month + "-01",
      direction: monthly ? direction : "expense",
      title: String(data.get("title") || "").trim(),
    };
    const old = !monthly && budgets.find((p) => p.category === category);
    if (
      old &&
      !confirm(
        "Replace " + money(Number(old.amount)) + " for " + category + "?",
      )
    )
      return;
    setBusy(true);
    setMsg("");
    try {
      const table = supabase.from("finance_plans");
      const q = old
        ? table.update(values).eq("id", old.id)
        : table.insert(values);
      const { data: record, error } = await q.select().single();
      if (error || !record) throw Error();
      update([record, ...plans.filter((p) => p.id !== record.id)]);
      form.reset();
      setDir("expense");
      setMsg(
        monthly
          ? "Schedule saved. Review each month before posting."
          : "Budget saved.",
      );
    } catch {
      setMsg("Could not save. Refresh to check your plans.");
    } finally {
      setBusy(false);
    }
  }
  async function remove(p: Plan) {
    if (
      !confirm(
        "Remove this " +
          (p.kind === "monthly" ? "schedule for all months" : "budget") +
          "? Posted transactions will stay.",
      )
    )
      return;
    setBusy(true);
    try {
      const { error } = await supabase
        .from("finance_plans")
        .delete()
        .eq("id", p.id)
        .select("id")
        .single();
      if (error) throw Error();
      update(plans.filter((a) => a.id !== p.id));
      setMsg("Removed.");
    } catch {
      setMsg("Could not confirm removal. Refresh to check.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="columns">
        <section className="plan">
          <h2>Monthly budgets</h2>
          <small>
            Your limits apply to all visible expenses for {label(month + "-01")}
            . Category limits sit inside the overall budget.
          </small>
          {!budgets.length && <p>No limits set this month.</p>}
          {budgets.map((p) => (
            <div key={p.id}>
              <Budget plan={p} month={month} rows={rows} />
              <button disabled={busy} onClick={() => remove(p)}>
                Remove limit
              </button>
            </div>
          ))}
          <h2>Recurring transactions</h2>
          {!recurring.length && <small>No monthly schedules yet.</small>}
          {recurring.map((p) => {
            const item = occurrence(p, month);
            const posted = history.some(
              (r) => r.finance_ref === item.finance_ref,
            );
            const similar = rows.some(
              (r) =>
                r.type === item.type &&
                r.category === item.category &&
                Number(r.amount) === Number(item.amount),
            );
            return (
              <div className="schedule" key={p.id}>
                <header>
                  <b>{p.title || p.category}</b>
                  <span className={item.type}>{money(Number(p.amount))}</span>
                </header>
                <small>
                  {label(item.date, true)} · {p.category} ·{" "}
                  {posted
                    ? "Posted"
                    : similar
                      ? "Possible match in ledger"
                      : item.date > iso()
                        ? "Upcoming"
                        : "Due"}
                </small>
                <footer>
                  {!posted && (
                    <button
                      className="primary"
                      onClick={() => {
                        if (
                          !similar ||
                          confirm(
                            "A similar transaction exists. Review another entry?",
                          )
                        )
                          open(item);
                      }}
                    >
                      Review & post
                    </button>
                  )}
                  <button disabled={busy} onClick={() => remove(p)}>
                    Remove schedule
                  </button>
                </footer>
              </div>
            );
          })}
        </section>
        <section className="plan">
          <h2>{monthly ? "New monthly schedule" : "Set or change a limit"}</h2>
          <div className="switch">
            <button
              disabled={busy}
              aria-pressed={!monthly}
              onClick={() => setMode("budget")}
            >
              Budget
            </button>
            <button
              disabled={busy}
              aria-pressed={monthly}
              onClick={() => setMode("monthly")}
            >
              Recurring
            </button>
          </div>
          <form
            key={mode}
            onSubmit={(e) => {
              e.preventDefault();
              void save(e.currentTarget);
            }}
          >
            <fieldset disabled={busy}>
              {monthly && (
                <>
                  <input
                    name="title"
                    placeholder="Name, e.g. Monthly SIP"
                    required
                    maxLength={120}
                  />
                  <select
                    aria-label="Direction"
                    value={direction}
                    onChange={(e) => setDir(e.target.value as Entry["type"])}
                  >
                    <option value="expense">Expense</option>
                    <option value="income">Income</option>
                  </select>
                  <label>
                    First date
                    <input
                      name="starts"
                      type="date"
                      min={month + "-01"}
                      max={
                        month +
                        "-" +
                        new Date(
                          Number(month.slice(0, 4)),
                          Number(month.slice(5)),
                          0,
                        ).getDate()
                      }
                      defaultValue={
                        month === iso().slice(0, 7) ? iso() : month + "-01"
                      }
                      required
                    />
                  </label>
                </>
              )}
              <select
                key={monthly ? direction : "budget"}
                name="category"
                aria-label="Plan category"
              >
                {!monthly && <option>All expenses</option>}
                {categories[monthly ? direction : "expense"].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <input
                type="number"
                aria-label="Plan amount"
                name="amount"
                placeholder="Amount in ₹"
                min="0.01"
                step="0.01"
                required
                inputMode="decimal"
              />
              <button className="primary">
                {monthly ? "Save schedule" : "Save budget"}
              </button>
            </fieldset>
          </form>
          <p role="status">{msg}</p>
          <small>
            Only you can see these plans. Posting creates a normal transaction.
          </small>
        </section>
      </div>
      <div className="columns">
        {(["Investment", "Property"] as const).map((kind) => {
          const tagged = rows.filter((r) => r.asset_kind === kind);
          return (
            <section className="plan" key={kind}>
              <header>
                <h2>{kind} cash flow</h2>
                <button
                  onClick={() =>
                    open({
                      asset_kind: kind,
                      date: month === iso().slice(0, 7) ? iso() : month + "-01",
                    })
                  }
                >
                  + Record
                </button>
              </header>
              <small>
                {kind === "Property"
                  ? "Rent received less property costs"
                  : "Withdrawals less contributions · excludes changes in market value"}
              </small>
              {!tagged.length && (
                <p>
                  No tagged transactions this month. Use the tracking option
                  when adding or editing an entry.
                </p>
              )}
              {Array.from(new Set(tagged.map((r) => r.asset_name))).map(
                (name) => {
                  const t = totals(tagged.filter((r) => r.asset_name === name));
                  return (
                    <div key={name}>
                      <header>
                        <b>{name}</b>
                        <strong>{money(t.net)}</strong>
                      </header>
                      <small>
                        In {money(t.income)} · Out {money(t.expense)}
                      </small>
                    </div>
                  );
                },
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
