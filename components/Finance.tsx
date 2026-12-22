"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Wallet,
  Plus,
  ChevronLeft,
  ChevronRight,
  ChartColumn,
  LayoutDashboard,
  ListFilter,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Entry, iso, label, shift, money } from "@/lib/finance";
import Planner from "./Planner";
import Offline from "./Offline";
import { Plan } from "@/lib/plans";
import { CalendarDays } from "lucide-react";
import Ledger from "./Ledger";
import EntrySheet from "./EntrySheet";
import Insights, { Metrics } from "./Insights";
import LogoutButton from "./LogoutButton";
import "./finance.css";

const tabs = [
  ["Dashboard", "/", LayoutDashboard],
  ["Transactions", "/transactions", ListFilter],
  ["Analytics", "/analytics", ChartColumn],
  ["Planner", "/planner", CalendarDays],
] as const;
export default function Finance({ view }: { view: (typeof tabs)[number][0] }) {
  const planning = view === "Planner";
  const [mapping, enableMapping] = useState(false);
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [owner, setOwner] = useState("");
  const router = useRouter();
  const dashboard = view === "Dashboard",
    analytics = view === "Analytics";
  const today = iso(),
    current = today.slice(0, 7);
  const [month, setMonth] = useState(current);
  const [range, change] = useState(analytics ? "12" : "1");
  const [from, setFrom] = useState(shift(current, -11));
  const [to, setTo] = useState(today);
  const [person, identify] = useState("");
  const [all, setAll] = useState<Entry[]>([]);
  const [ready, loaded] = useState(false);
  const [error, fail] = useState("");
  const [notice, notify] = useState("");
  const [entry, edit] = useState<Partial<Entry> | null>(null);
  const [deleting, lock] = useState(false);
  useEffect(() => {
    let cancelled = false;
    async function init() {
      const param = new URLSearchParams(location.search).get("month");
      if (param && /^\d{4}-(0[1-9]|1[012])$/.test(param)) setMonth(param);
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/login");
        return;
      }
      const result = await supabase
        .from("finance_plans")
        .select("*")
        .eq("owner", user.id)
        .order("starts", { ascending: false });
      const enabled = !result.error && !!result.data;
      if (cancelled) return;
      setPlans(enabled ? result.data : null);
      setOwner(user.id);
      const mapped =
        enabled &&
        !(
          await supabase
            .from("transactions")
            .select("finance_class,mapping_batch")
            .limit(1)
        ).error;
      if (cancelled) return;
      enableMapping(mapped);
      const email = user.email?.toLowerCase() || "";
      const rows: Entry[] = [];
      while (!cancelled) {
        const { data, error, count } = await supabase
          .from("transactions")
          .select(
            mapped
              ? "id,date,type,amount,category,person,notes,asset_name,asset_kind,finance_ref,finance_class,mapping_batch"
              : enabled
                ? "id,date,type,amount,category,person,notes,asset_name,asset_kind,finance_ref"
                : "id,date,type,amount,category,person,notes",
            {
              count: "exact",
            },
          )
          .order("date", { ascending: false })
          .order("id", { ascending: false })
          .range(rows.length, rows.length + 499)
          .overrideTypes<Entry[], { merge: false }>();
        if (error || !data) throw Error();
        rows.push(...data);
        if (rows.length >= (count ?? Infinity) || !data.length) break;
      }
      if (cancelled) return;
      identify(
        user.user_metadata?.name ||
          (email.includes("nikhil")
            ? "Nikhil"
            : email.includes("sirisha")
              ? "Sirisha"
              : "User"),
      );
      setAll(rows.filter((r) => r.date));
      loaded(true);
    }
    init().catch(() => {
      if (!cancelled) fail("Could not load transactions. Please retry.");
    });
    return () => {
      cancelled = true;
    };
  }, [router]);
  useEffect(() => {
    if (notice) {
      const id = setTimeout(() => notify(""), 3200);
      return () => clearTimeout(id);
    }
  }, [notice]);
  if (!ready)
    return (
      <main className="finance">
        {error ? (
          <button onClick={() => location.reload()}>{error}</button>
        ) : (
          "Loading family finances…"
        )}
      </main>
    );
  const year = Number(month.slice(0, 4)),
    fy = year - (Number(month.slice(5)) < 4 ? 1 : 0);
  const years = Array.from(
    new Set([
      year,
      Number(current.slice(0, 4)),
      ...all.map((r) => Number(r.date.slice(0, 4))),
    ]),
  ).sort((a, b) => b - a);
  let start = month + "-01",
    end = shift(month, 1, 0);
  if (range === "custom") {
    start = from;
    end = to;
  } else if (range === "year") {
    start = year + "-01-01";
    end = year + "-12-31";
  } else if (range === "fy") {
    start = fy + "-04-01";
    end = fy + 1 + "-03-31";
  } else if (range === "all") {
    start = all.at(-1)?.date.slice(0, 10) || start;
    end = all[0]?.date.slice(0, 10) || end;
  } else start = shift(month, 1 - Number(range));
  const valid =
    start.length === 10 &&
    end.length === 10 &&
    start <= end &&
    Number(start.slice(0, 4)) >= 1000 &&
    Number(end.slice(0, 4)) < 9999;
  const rows = all.filter((r) => r.date >= start && r.date.slice(0, 10) <= end);
  const previous = all.filter((r) =>
    r.date.startsWith(shift(month, -1).slice(0, 7)),
  );
  const move = (n: number) => {
    const next = shift(month, n);
    if (
      next.length === 10 &&
      Number(next.slice(0, 4)) >= 1000 &&
      Number(next.slice(0, 4)) < 9999
    )
      setMonth(next.slice(0, 7));
  };
  async function remove(r: Entry) {
    if (
      deleting ||
      !confirm(
        "Delete " +
          money(Number(r.amount)) +
          " · " +
          r.category +
          " on " +
          label(r.date, true) +
          "?",
      )
    )
      return;
    lock(true);
    try {
      const { error } = await supabase
        .from("transactions")
        .delete()
        .eq("id", r.id)
        .select("id")
        .single();
      if (error) throw Error();
      setAll((list) => list.filter((item) => item.id !== r.id));
      notify("Transaction deleted");
    } catch {
      notify("Could not confirm deletion. Refresh to check.");
    } finally {
      lock(false);
    }
  }
  return (
    <main className="finance">
      <div className="wrap">
        <div className="top">
          <b>
            <Wallet /> Family Finance
          </b>
          <nav>
            {tabs.map(([name, path, Icon]) => (
              <Link
                key={name}
                href={path}
                aria-current={view === name ? "page" : undefined}
              >
                <Icon size={17} />
                {name}
              </Link>
            ))}
          </nav>
          <button
            className="primary add"
            aria-label="Add transaction"
            onClick={() => {
              if (plans && !navigator.onLine) location.assign("/offline.html");
              else edit({});
            }}
          >
            <Plus />
            <span>Add transaction</span>
          </button>
          <details className="profile">
            <summary>{person}</summary>
            <div>
              <button
                onClick={() => {
                  document
                    .querySelector<HTMLDetailsElement>(".profile")
                    ?.removeAttribute("open");
                  document
                    .querySelector<HTMLDialogElement>("#mobile-settings")
                    ?.showModal();
                }}
              >
                Settings
              </button>
              <LogoutButton />
            </div>
          </details>
        </div>
        <dialog id="mobile-settings">
          <header>
            <h2>Mobile & offline entry</h2>
            <form method="dialog">
              <button>Close</button>
            </form>
          </header>
          <p>
            Use Install app or Add to Home Screen in your browser. Sign in
            online once on this device. Review drafts after reconnecting.
          </p>
          <a href="/offline.html">Open draft entry →</a>
        </dialog>
        <div className="bar">
          <div>
            <h1>{view}</h1>
            {valid && (
              <small>
                {label(start, true)} – {label(end, true)}
                {dashboard ? " · vs " + label(shift(month, -1)) : ""}
              </small>
            )}
          </div>
          <div className="period">
            {!dashboard && !planning && (
              <select
                aria-label="Date range"
                value={range}
                onChange={(e) => change(e.target.value)}
              >
                {Object.entries({
                  "1": "Selected month",
                  "3": "Last 3 months",
                  "6": "Last 6 months",
                  "12": "Last 12 months",
                  year: "Calendar year",
                  fy: "Financial year",
                  all: "All time",
                  custom: "Custom dates",
                }).map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
            )}
            {range === "custom" ? (
              <>
                <input
                  type="date"
                  aria-label="Start date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
                <input
                  type="date"
                  aria-label="End date"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </>
            ) : (
              range !== "all" && (
                <>
                  <button aria-label="Previous month" onClick={() => move(-1)}>
                    <ChevronLeft />
                  </button>
                  <select
                    aria-label="Month"
                    value={month.slice(5)}
                    onChange={(e) => setMonth(year + "-" + e.target.value)}
                  >
                    {Array.from({ length: 12 }, (_, i) => (
                      <option key={i} value={String(i + 1).padStart(2, "0")}>
                        {label(shift("2026-01", i)).slice(0, 3)}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Year"
                    value={year}
                    onChange={(e) => setMonth(e.target.value + month.slice(4))}
                  >
                    {years.map((y) => (
                      <option key={y}>{y}</option>
                    ))}
                  </select>
                  <button aria-label="Next month" onClick={() => move(1)}>
                    <ChevronRight />
                  </button>
                  {month !== current && (
                    <button onClick={() => setMonth(current)}>Today</button>
                  )}
                </>
              )
            )}
          </div>
        </div>
        {plans && <Offline owner={owner} history={all} open={edit} />}
        {!valid ? (
          <section role="alert">Choose a valid start and end date.</section>
        ) : planning ? (
          plans ? (
            <>
              <Planner
                mapping={mapping}
                owner={owner}
                key={month}
                plans={plans}
                month={month}
                rows={rows}
                history={all}
                update={setPlans}
                open={edit}
              />
            </>
          ) : (
            <section>
              Planner unavailable. Check your connection and finance migration.
            </section>
          )
        ) : (
          <>
            <Metrics rows={rows} previous={dashboard ? previous : undefined} />
            {(dashboard || analytics) && (
              <Insights
                plans={plans}
                rows={rows}
                history={all}
                start={start}
                end={end}
                dashboard={dashboard}
              />
            )}
            {!analytics && (
              <Ledger
                key={start + end}
                rows={rows}
                preview={dashboard}
                edit={edit}
                remove={remove}
                period={month}
              />
            )}
          </>
        )}
        {entry && (
          <EntrySheet
            tracking={!!plans}
            initial={entry}
            history={all}
            person={person}
            close={() => edit(null)}
            saved={(item, again) => {
              setAll((list) =>
                [item, ...list.filter((r) => r.id !== item.id)].sort((a, b) =>
                  b.date.localeCompare(a.date),
                ),
              );
              if (!again) {
                edit(null);
                notify(
                  "Saved · " +
                    money(Number(item.amount)) +
                    " · " +
                    label(item.date, true),
                );
              }
            }}
          />
        )}
        {notice && (
          <div role="status" className="toast">
            {notice}
          </div>
        )}
      </div>
    </main>
  );
}
