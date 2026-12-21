import { useState, useEffect } from "react";
import { Entry, money, label } from "@/lib/finance";
export default function Offline({
  owner,
  history,
  open,
}: {
  owner: string;
  history: Entry[];
  open: (e: Partial<Entry>) => void;
}) {
  const [items, list] = useState<Entry[]>([]);
  const [offline, setOffline] = useState(false);
  const [error, fail] = useState(false);
  useEffect(() => {
    const prefix = "ff:" + owner + ":draft:";
    function refresh() {
      setOffline(!navigator.onLine);
      try {
        const pending = [];
        for (const k of Object.keys(localStorage).filter((k) =>
          k.startsWith(prefix),
        )) {
          const r = JSON.parse(localStorage.getItem(k) || "null");
          if (!r || k !== "ff:" + owner + ":" + r.finance_ref) continue;
          if (history.some((row) => row.finance_ref === r.finance_ref))
            localStorage.removeItem(k);
          else pending.push(r);
        }
        list(pending);
      } catch {
        fail(true);
      }
    }
    try {
      localStorage.setItem("ff-active", owner);
    } catch {
      fail(true);
    }
    if ("serviceWorker" in navigator)
      navigator.serviceWorker
        .register("/finance-worker.js")
        .catch(() => fail(true));
    else fail(true);
    refresh();
    const events = ["storage", "online", "offline", "pageshow", "focus"];
    events.forEach((e) => window.addEventListener(e, refresh));
    return () => events.forEach((e) => window.removeEventListener(e, refresh));
  }, [owner, history]);
  if (!items.length && !offline && !error) return null;
  return (
    <section className="plan">
      {error && <p>Offline storage unavailable. Use online entry.</p>}
      {offline && <a href="/offline.html">Offline · Open draft entry →</a>}
      {items.map((r) => (
        <header key={r.finance_ref}>
          <span>
            {r.category} · {money(Number(r.amount))} · {label(r.date, true)}
          </span>
          <button disabled={offline} onClick={() => open(r)}>
            Review & sync
          </button>
          <button
            onClick={() => {
              if (confirm("Discard this unsent draft?")) {
                localStorage.removeItem("ff:" + owner + ":" + r.finance_ref);
                list(items.filter((i) => i !== r));
              }
            }}
          >
            Discard
          </button>
        </header>
      ))}
    </section>
  );
}
