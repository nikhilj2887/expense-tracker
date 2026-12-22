import HistoryReview from "./HistoryReview";
import { everyday, isRent } from "@/lib/history";
import { useState, useEffect } from "react";
import {
  ListChecks,
  Wallet,
  CalendarDays,
  House,
  ChartNoAxesCombined,
  Users,
  FileText,
} from "lucide-react";
import { Entry, iso, label, money, totals, shift } from "@/lib/finance";
import { Plan, occurrence } from "@/lib/plans";
import { Asset, limits, cash, suggestions, wealth } from "@/lib/planning";
import { supabase } from "@/lib/supabase";
import Legacy, { Budget } from "./LegacyPlanner";
import { Dialog, Fields, FormSpec } from "./PlanForms";
import "./planning.css";

type Props = {
  mapping: boolean;
  owner: string;
  plans: Plan[];
  month: string;
  rows: Entry[];
  history: Entry[];
  update: (p: Plan[]) => void;
  open: (r: Partial<Entry>) => void;
};
const tabs = [
  ["Budgets", Wallet],
  ["Recurring", CalendarDays],
  ["Properties", House],
  ["Investments", ChartNoAxesCombined],
  ["Family", Users],
  ["Reports", FileText],
  ["History", ListChecks],
] as const;
type Tab = (typeof tabs)[number][0];
export default function Planner(props: Props) {
  const { owner, plans, month, rows, history, update, open } = props;
  const [tab, select] = useState<Tab>("Budgets");
  const [form, show] = useState<FormSpec | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [incoming, setIncoming] = useState<Plan[]>([]);
  const [readers, setReaders] = useState<string[]>([]);
  const [ready, setReady] = useState("loading");
  const [busy, lock] = useState(false);
  const [notice, tell] = useState("");
  const [error, warn] = useState("");
  const [family, include] = useState(false);
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(location.search);
    if (params.get("view") === "history") {
      select("History");
      const result = params.get("result");
      if (result === "applied" || result === "restored") {
        tell(
          result === "applied"
            ? "Batch applied. Review recent batches below."
            : "Previous mapping restored.",
        );
        params.delete("result");
        window.history.replaceState(
          window.history.state,
          "",
          "/planner?" + params,
        );
      }
    }
    async function load() {
      const [a, r, p] = await Promise.all([
        supabase.from("finance_assets").select("*").order("name"),
        supabase.from("finance_readers").select("reader").eq("owner", owner),
        supabase.from("finance_plans").select("*").neq("owner", owner),
      ]);
      if (!active) return;
      if (a.error || r.error || p.error) throw Error();
      setAssets(a.data || []);
      setReaders((r.data || []).map((x) => x.reader));
      setIncoming(p.data || []);
      setReady("ready");
    }
    load().catch(() => {
      if (active) setReady("failed");
    });
    return () => {
      active = false;
    };
  }, [owner]);
  if (ready === "loading") return <section>Loading planner…</section>;
  if (ready === "failed")
    return (
      <>
        <section>
          Extended planner unavailable. Check the family planner migration and
          connection. <button onClick={() => location.reload()}>Retry</button>
        </section>
        <Legacy {...props} />
      </>
    );
  const mine = assets.filter((a) => a.owner === owner);
  const budgets = limits(plans, month);
  const prior = limits(plans, shift(month, -1).slice(0, 7)).filter(
    (p) => !budgets.some((b) => b.category === p.category),
  );
  const overall = budgets.find((p) => p.category === "All expenses");
  const schedules = plans.filter(
    (p) => p.kind === "monthly" && p.starts.slice(0, 7) <= month,
  );
  const suggest = suggestions(history, month);
  const summary = wealth(mine);
  const t = totals(rows);
  const rental = totals(rows.filter(isRent)).income;
  const cards = [
    ["Monthly limit", overall ? money(Number(overall.amount)) : "Set a limit"],
    ["Expenses", money(t.expense)],
    ["Investments today", money(summary.invested)],
    ["Rent received", money(rental)],
  ];
  function launch(spec: FormSpec) {
    warn("");
    tell("");
    show(spec);
  }
  async function run(action: () => Promise<void>, message: string) {
    if (busy) return;
    lock(true);
    warn("");
    tell("");
    try {
      await action();
      tell(message);
      show(null);
    } catch (e) {
      const code = (e as { code?: string })?.code;
      warn(
        code === "23505"
          ? "Already exists. Check the saved records before retrying."
          : code === "23503"
            ? "Check the family account ID."
            : e instanceof RangeError
              ? e.message
              : "Could not confirm the change. Refresh and check before retrying.",
      );
    } finally {
      lock(false);
    }
  }
  async function write(table: string, id: string | undefined, values: object) {
    const q = supabase.from(table);
    const result = await (
      id ? q.update(values).eq("owner", owner).eq("id", id) : q.insert(values)
    )
      .select()
      .single();
    if (result.error || !result.data) throw result.error || Error();
    return result.data;
  }
  async function save(node: HTMLFormElement) {
    if (!form) return;
    const data = new FormData(node);
    const v = (key: string) => String(data.get(key) || "").trim();
    const shared = v("visibility") === "Family";
    const kind = form.kind;
    if (kind === "budget" || kind === "monthly") {
      const draft = "plan" in form ? form.plan : undefined;
      const category = v("category") || draft?.category;
      const current =
        kind === "budget"
          ? plans.find(
              (p) =>
                p.kind === "budget" &&
                p.category === category &&
                p.starts === month + "-01",
            )
          : draft;
      if (
        current?.id &&
        current.id !== draft?.id &&
        !confirm("Replace the existing limit for " + category + "?")
      )
        return;
      if (
        shared &&
        !draft?.shared &&
        !confirm("Share this plan with all current and future family readers?")
      )
        return;
      await run(
        async () => {
          const record = await write("finance_plans", current?.id, {
            kind,
            category,
            amount: Number(v("amount")),
            title: v("title"),
            direction: v("direction") || "expense",
            starts: v("starts") || month + "-01",
            carry: data.has("carry"),
            shared,
          });
          update([record, ...plans.filter((p) => p.id !== record.id)]);
        },
        kind === "budget" ? "Budget saved" : "Schedule saved",
      );
    } else {
      const old = "asset" in form ? form.asset : undefined;
      if (
        shared &&
        !old?.shared &&
        !confirm(
          "Share all details of this record with current and future family readers?",
        )
      )
        return;
      await run(async () => {
        if (!v("name")) throw new RangeError("Enter a name.");
        if (
          v("lease_start") &&
          v("lease_end") &&
          v("lease_start") > v("lease_end")
        )
          throw new RangeError("Lease end must follow lease start.");
        const record = await write("finance_assets", old?.id, {
          kind,
          shared,
          name: v("name"),
          class_name: v("class_name"),
          valuation: Number(v("valuation")),
          cost: Number(v("cost")),
          valued_on: v("valued_on"),
          tenant: v("tenant"),
          rent: Number(v("rent")),
          deposit: Number(v("deposit")),
          due_day: Number(v("due_day")) || 1,
          lease_start: v("lease_start") || null,
          lease_end: v("lease_end") || null,
          agreement: v("agreement"),
        });
        setAssets([record, ...assets.filter((a) => a.id !== record.id)]);
      }, kind + " saved");
    }
  }
  function remove(record: Plan | Asset) {
    if (
      !confirm(
        "Remove this record including any carry-forward or schedule? Existing transactions stay unchanged.",
      )
    )
      return;
    const plan = "category" in record;
    void run(async () => {
      const { error } = await supabase
        .from(plan ? "finance_plans" : "finance_assets")
        .delete()
        .eq("owner", owner)
        .eq("id", record.id)
        .select("id")
        .single();
      if (error) throw error;
      if (plan) update(plans.filter((p) => p.id !== record.id));
      else setAssets(assets.filter((a) => a.id !== record.id));
    }, "Record removed");
  }
  function copy() {
    if (
      !confirm(
        "Copy " +
          prior.length +
          " missing limits as personal budgets for " +
          label(month + "-01") +
          "?",
      )
    )
      return;
    void run(async () => {
      const { data, error } = await supabase
        .from("finance_plans")
        .insert(
          prior.map((p) => ({
            kind: "budget",
            category: p.category,
            amount: p.amount,
            starts: month + "-01",
          })),
        )
        .select();
      if (error) throw error;
      update([...data, ...plans]);
    }, "Previous limits copied");
  }
  function share(reader: string, revoke = false) {
    if (reader === owner) return warn("Enter another account ID.");
    if (
      !confirm(
        revoke
          ? "Revoke this reader’s future access?"
          : "Grant " +
              reader +
              " read access to all records marked Family, including future records and tenant details?",
      )
    )
      return;
    void run(
      async () => {
        const q = supabase.from("finance_readers");
        const { error } = await (
          revoke
            ? q.delete().eq("reader", reader).eq("owner", owner)
            : q.insert({ reader })
        )
          .select("reader")
          .single();
        if (error) throw error;
        setReaders(
          revoke ? readers.filter((id) => id !== reader) : [...readers, reader],
        );
      },
      revoke ? "Access revoked" : "Reader added",
    );
  }
  const property = tab === "Properties";
  const kind = property ? "Property" : "Investment";
  const named = mine.filter((a) => a.kind === kind);
  const tagged = Array.from(
    new Set(
      history
        .filter(
          (r) =>
            r.asset_kind === kind &&
            r.asset_name &&
            !named.some((a) => a.name === r.asset_name),
        )
        .map((r) => r.asset_name!),
    ),
  );
  const report = family ? assets : mine;
  const worth = wealth(report);
  const pending = suggest.recurring.filter(
    (s) =>
      !schedules.some(
        (p) =>
          p.direction === s.direction &&
          p.category === s.category &&
          (p.title === s.title || Number(p.amount) === s.amount),
      ),
  );
  return (
    <div className="workbook">
      <div className="metrics">
        {cards.map(([title, value]) => (
          <section key={title}>
            <small>{title}</small>
            <strong>{value}</strong>
          </section>
        ))}
      </div>
      <nav aria-label="Planner sections">
        {tabs.map(([name, Icon]) => (
          <button
            key={name}
            aria-pressed={tab === name}
            onClick={() => {
              select(name);
              tell("");
              warn("");
            }}
          >
            <Icon size={16} />
            {name}
          </button>
        ))}
      </nav>
      {notice && <p role="status">{notice}</p>}
      {error && !form && <p role="alert">{error}</p>}
      {tab === "History" &&
        (props.mapping ? (
          <HistoryReview
            history={history}
            assets={mine}
            owner={owner}
            month={month}
            register={(kind, name) => launch({ kind, suggestedName: name })}
          />
        ) : (
          <section>
            History mapping requires the Phase 11 migration. Check database
            access, then reload. Existing records remain available.
          </section>
        ))}
      {tab === "Budgets" && (
        <div className="columns">
          <section>
            <header>
              <h2>Monthly limits</h2>
              <button
                className="primary"
                onClick={() => launch({ kind: "budget" })}
              >
                + Set budget
              </button>
            </header>
            {!budgets.length && (
              <p>
                Start with one overall spending limit. Category limits are
                included in that total.
              </p>
            )}
            {budgets.map((p) => {
              const inherited = !p.starts.startsWith(month);
              return (
                <article key={p.id}>
                  <Budget
                    plan={{ ...p, starts: month + "-01" }}
                    month={month}
                    rows={rows}
                  />
                  <header>
                    <small>
                      {p.shared ? "Family" : "Personal"}
                      {inherited
                        ? " · Carried from " + label(p.starts)
                        : p.carry
                          ? " · Carry forward on"
                          : ""}
                    </small>
                    <div>
                      <button
                        onClick={() =>
                          launch({
                            kind: "budget",
                            plan: inherited ? { ...p, id: undefined } : p,
                          })
                        }
                      >
                        {inherited ? "Override" : "Edit"}
                      </button>
                      {!inherited && (
                        <button disabled={busy} onClick={() => remove(p)}>
                          Remove
                        </button>
                      )}
                    </div>
                  </header>
                </article>
              );
            })}
            {prior.length > 0 && (
              <button disabled={busy} onClick={copy}>
                Copy {prior.length} missing limits from last month
              </button>
            )}
            <small>
              Alerts at 80%, 90% and 100%. To stop a carried limit, override it
              with carry forward off.
            </small>
          </section>
          <section>
            <h2>Suggested budgets</h2>
            <small>
              Median spending across up to six prior completed months with
              ledger activity. Review before saving.
            </small>
            {!suggest.budgets.length && (
              <p>Two months of activity are needed.</p>
            )}
            {suggest.budgets.map((s) => (
              <article key={s.category}>
                <header>
                  <span>
                    {s.category}
                    <small>{s.months} months</small>
                  </span>
                  <button
                    onClick={() =>
                      launch({
                        kind: "budget",
                        plan: {
                          ...budgets.find(
                            (p) =>
                              p.category === s.category &&
                              p.starts.startsWith(month),
                          ),
                          category: s.category,
                          amount: s.amount,
                        },
                      })
                    }
                  >
                    {money(s.amount)} →
                  </button>
                </header>
              </article>
            ))}
          </section>
        </div>
      )}
      {tab === "Recurring" && (
        <div className="columns">
          <section>
            <header>
              <h2>Monthly schedules</h2>
              <button
                className="primary"
                onClick={() => launch({ kind: "monthly" })}
              >
                + Schedule
              </button>
            </header>
            {!schedules.length && (
              <p>
                Set up rent, salary or regular bills. Each payment needs your
                review before posting.
              </p>
            )}
            {schedules.map((p) => {
              const item = occurrence(p, month);
              const done = history.some(
                (r) => r.finance_ref === item.finance_ref,
              );
              const similar = rows.some(
                (r) =>
                  r.type === item.type &&
                  r.category === item.category &&
                  Number(r.amount) === Number(item.amount),
              );
              return (
                <article key={p.id}>
                  <header>
                    <b>{p.title || p.category}</b>
                    <b className={p.direction}>{money(Number(p.amount))}</b>
                  </header>
                  <small>
                    {label(item.date, true)} ·{" "}
                    {p.shared ? "Family" : "Personal"} ·{" "}
                    {done
                      ? "Posted"
                      : similar
                        ? "Possible duplicate"
                        : item.date <= iso()
                          ? "Due"
                          : "Upcoming"}
                  </small>
                  <header>
                    {!done && (
                      <button
                        className="primary"
                        onClick={() => {
                          if (
                            !similar ||
                            confirm(
                              "A similar entry exists. Continue to review?",
                            )
                          )
                            open(item);
                        }}
                      >
                        Review & post
                      </button>
                    )}
                    <button
                      onClick={() => launch({ kind: "monthly", plan: p })}
                    >
                      Edit
                    </button>
                    <button disabled={busy} onClick={() => remove(p)}>
                      Remove
                    </button>
                  </header>
                </article>
              );
            })}
          </section>
          <section>
            <h2>Recurring suggestions</h2>
            <small>
              One similar entry in at least three months, within a week of the
              same date. Amounts use the median.
            </small>
            {!pending.length && <p>No new patterns found.</p>}
            {pending.map((s, i) => (
              <article key={i}>
                <header>
                  <b>{s.title}</b>
                  <button onClick={() => launch({ kind: "monthly", plan: s })}>
                    Review
                  </button>
                </header>
                <small>
                  {s.person} · {s.category} · {money(s.amount)} · {s.months}{" "}
                  months
                </small>
              </article>
            ))}
          </section>
        </div>
      )}
      {(property || tab === "Investments") && (
        <section>
          <header>
            <h2>{property ? "Rent & leases" : "Investment portfolio"}</h2>
            <button className="primary" onClick={() => launch({ kind })}>
              + Add {kind.toLowerCase()}
            </button>
          </header>
          <small>
            {property
              ? "Use one record per rental unit. Payment status uses rent income and the exact property name. Full rent is assumed in each lease month."
              : "Update the current value and cost basis manually. Cash entries do not change the valuation automatically."}
          </small>
          {tagged.map((name) => (
            <article key={name}>
              <header>
                {name} · tagged in ledger
                <button
                  onClick={() => open({ asset_kind: kind, asset_name: name })}
                >
                  + Record
                </button>
              </header>
            </article>
          ))}
          {!named.length && (
            <p>
              Add{" "}
              {property
                ? "a property to track tenants and rent due"
                : "a holding to track contributions and current value"}
              .
            </p>
          )}
          <div className="holdings">
            {named.map((a) => {
              const flow = cash(a, rows, month);
              return (
                <article key={a.id}>
                  <header>
                    <b>{a.name}</b>
                    <small>{a.shared ? "Family" : "Personal"}</small>
                  </header>
                  <strong>{money(Number(a.valuation))}</strong>
                  <small>
                    {a.class_name} · Updated {label(a.valued_on, true)}
                  </small>
                  {property ? (
                    <>
                      <p>
                        {a.tenant || "No tenant"} · {flow.status}
                      </p>
                      <small>
                        {money(flow.received)} received of{" "}
                        {money(Number(a.rent))} · Due {label(flow.due, true)}
                      </small>
                      <small>
                        Deposit {money(Number(a.deposit))} · Costs{" "}
                        {money(flow.expense)}
                      </small>
                      <small>
                        {a.lease_start
                          ? label(a.lease_start, true)
                          : "Open start"}{" "}
                        – {a.lease_end ? label(a.lease_end, true) : "Open end"}{" "}
                        · {a.agreement}
                      </small>
                    </>
                  ) : (
                    <>
                      <p>
                        Cost {money(Number(a.cost))} · Change{" "}
                        {money(a.valuation - a.cost)}
                      </p>
                      <small>
                        In {money(flow.income)} · Out {money(flow.expense)}
                      </small>
                    </>
                  )}
                  <p>Net cash flow {money(flow.net)}</p>
                  <header>
                    <button
                      onClick={() =>
                        open({
                          asset_kind: kind,
                          asset_name: a.name,
                          date:
                            month === iso().slice(0, 7) ? iso() : month + "-01",
                          type: property ? "income" : "expense",
                          category: property ? "Rent" : "Savings",
                          amount: property && flow.left ? flow.left : undefined,
                        })
                      }
                    >
                      + Record
                    </button>
                    <button onClick={() => launch({ kind, asset: a })}>
                      Edit
                    </button>
                    <button disabled={busy} onClick={() => remove(a)}>
                      Remove
                    </button>
                  </header>
                </article>
              );
            })}
          </div>
        </section>
      )}
      {tab === "Family" && (
        <div className="columns">
          <section>
            <h2>Family readers</h2>
            <p>
              Share your account ID with someone who wants to share records with
              you.
            </p>
            <code>{owner}</code>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                share(
                  String(new FormData(e.currentTarget).get("reader")).trim(),
                );
              }}
            >
              <input
                aria-label="Reader account ID"
                required
                name="reader"
                placeholder="Family member’s account ID"
                pattern="[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}"
              />
              <button disabled={busy}>Grant read access</button>
            </form>
            <small>
              Readers can see all records marked Family. Personal records stay
              private. Transaction access remains unchanged.
            </small>
            {readers.map((id) => (
              <article key={id}>
                <header>
                  <code>{id}</code>
                  <button disabled={busy} onClick={() => share(id, true)}>
                    Revoke
                  </button>
                </header>
              </article>
            ))}
          </section>
          <section>
            <h2>Shared with me</h2>
            <small>Read only · refresh to update access</small>
            {[
              ...limits(incoming, month),
              ...incoming.filter(
                (p) => p.kind === "monthly" && p.starts.slice(0, 7) <= month,
              ),
            ].map((p) => (
              <article key={p.id}>
                {p.title || p.category} · {p.kind} · {money(Number(p.amount))}
                <small>{p.owner}</small>
              </article>
            ))}
            {assets
              .filter((a) => a.owner !== owner)
              .map((a) => (
                <article key={a.id}>
                  {a.name} · {a.kind} · {money(Number(a.valuation))}
                  <small>{a.owner}</small>
                </article>
              ))}
          </section>
        </div>
      )}
      {tab === "Reports" && (
        <>
          <section>
            <header>
              <h2>Current net worth</h2>
              <button onClick={() => window.print()}>Print / PDF</button>
            </header>
            <label>
              <input
                type="checkbox"
                checked={family}
                onChange={(e) => include(e.target.checked)}
              />{" "}
              Include assets and debts shared with me
            </label>
            <strong>{money(worth.net)}</strong>
            <small>
              Latest manual values, independent of the month selector.
              Refundable tenant deposits count as debt. Enter joint holdings
              once. Unrecorded assets and debts are excluded.
            </small>
            <div className="metrics">
              {[
                ["Investments", worth.invested],
                ["Properties", worth.property],
                ["Liabilities & deposits", worth.debt],
              ].map(([key, value]) => (
                <article key={key}>
                  <small>{key}</small>
                  <b>{money(Number(value))}</b>
                </article>
              ))}
            </div>
            {report.map((a) => (
              <header key={a.id}>
                <span>
                  {a.name} · {a.kind} {a.owner !== owner ? "(shared)" : ""}
                </span>
                <b>{money(Number(a.valuation))}</b>
              </header>
            ))}
          </section>
          <div className="columns">
            <section>
              <h2>Visible ledger · {label(month + "-01")}</h2>
              <small>
                Sharing plans does not grant ledger access. Only visible
                transactions are counted, once each. Everyday spending includes
                Expense, Property cost and unclassified outflows except tagged
                investments. Review unclassified entries in History. Original
                cash flow and budgets include all payments.
              </small>
              {[
                ["Income", t.income],
                ["Expenses", t.expense],
                [
                  "Everyday spending estimate",
                  totals(rows.filter(everyday)).expense,
                ],
                [
                  "Unclassified expenses",
                  totals(rows.filter((r) => !r.finance_class)).expense,
                ],
                ["Net cash flow", t.net],
                ["Rent received", rental],
                [
                  "Investment contributions",
                  totals(rows.filter((r) => r.asset_kind === "Investment"))
                    .expense,
                ],
              ].map(([key, value]) => (
                <header key={key}>
                  {key}
                  <b>{money(Number(value))}</b>
                </header>
              ))}
              {Array.from(new Set(rows.map((r) => r.person))).map((person) => (
                <header key={person}>
                  {person} · net
                  <b>
                    {money(totals(rows.filter((r) => r.person === person)).net)}
                  </b>
                </header>
              ))}
            </section>
            <section>
              <header>
                <h2>Outstanding debts</h2>
                <button onClick={() => launch({ kind: "Liability" })}>
                  + Liability
                </button>
              </header>
              {mine
                .filter((a) => a.kind === "Liability")
                .map((a) => (
                  <article key={a.id}>
                    <header>
                      {a.name}
                      <button
                        onClick={() => launch({ kind: "Liability", asset: a })}
                      >
                        Edit
                      </button>
                      <button disabled={busy} onClick={() => remove(a)}>
                        Remove
                      </button>
                    </header>
                  </article>
                ))}
            </section>
          </div>
        </>
      )}
      {form && (
        <Dialog
          busy={busy}
          close={() => {
            show(null);
            warn("");
          }}
          title={
            form.kind === "budget"
              ? "Set monthly budget"
              : form.kind === "monthly"
                ? "Monthly schedule"
                : form.kind
          }
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save(e.currentTarget);
            }}
          >
            <fieldset disabled={busy}>
              <Fields month={month} spec={form} />
              {error && <p role="alert">{error}</p>}
              <footer>
                <button className="primary">
                  {busy
                    ? "Saving…"
                    : "Save " +
                      (form.kind === "monthly"
                        ? "schedule"
                        : form.kind.toLowerCase())}
                </button>
              </footer>
            </fieldset>
          </form>
        </Dialog>
      )}
    </div>
  );
}
