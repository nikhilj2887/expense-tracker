import { useState } from "react";
import Link from "next/link";
import { Pencil, Copy, Trash2 } from "lucide-react";
import { Entry, money, label, totals } from "@/lib/finance";
type Props = {
  rows: Entry[];
  preview: boolean;
  edit: (entry: Partial<Entry>) => void;
  remove: (entry: Entry) => void;
  period: string;
};
export default function Ledger({ rows, preview, edit, remove, period }: Props) {
  const [search, setSearch] = useState("");
  const [filters, set] = useState({ type: "", person: "", category: "" });
  const [page, go] = useState(1);
  const filtered = rows.filter(
    (r) =>
      (Object.keys(filters) as (keyof typeof filters)[]).every(
        (k) => !filters[k] || r[k] === filters[k],
      ) &&
      [r.category, r.person, r.notes, r.finance_class, r.asset_name, r.amount]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 15)),
    current = Math.min(page, pages);
  const visible = preview
    ? filtered.slice(0, 8)
    : filtered.slice((current - 1) * 15, current * 15);
  return (
    <section>
      <header>
        <h2>
          {preview ? "Recent transactions" : filtered.length + " transactions"}
        </h2>
        {preview ? (
          <Link href={"/transactions?month=" + period}>View all →</Link>
        ) : (
          <small>Net {money(totals(filtered).net)}</small>
        )}
      </header>
      {!preview && (
        <div className="filters">
          <input
            type="search"
            placeholder="Search transactions"
            aria-label="Search transactions"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              go(1);
            }}
          />
          {(["type", "category", "person"] as const).map((k) => (
            <select
              key={k}
              aria-label={k}
              value={filters[k]}
              onChange={(e) => {
                set({ ...filters, [k]: e.target.value });
                go(1);
              }}
            >
              <option value="">
                {
                  {
                    type: "All types",
                    person: "Everyone",
                    category: "All categories",
                  }[k]
                }
              </option>
              {Array.from(new Set(rows.map((r) => r[k]).filter(Boolean)))
                .sort()
                .map((v) => (
                  <option key={v}>{v}</option>
                ))}
            </select>
          ))}
          <button
            onClick={() => {
              setSearch("");
              set({ type: "", person: "", category: "" });
              go(1);
            }}
          >
            Reset
          </button>
        </div>
      )}
      {!visible.length && <p>No matching transactions.</p>}
      {visible.map((row) => (
        <div key={row.id} className="record">
          <small>{label(row.date, true)}</small>
          <span>{row.category}</span>
          <small>
            {[row.notes, row.finance_class, row.asset_name]
              .filter(Boolean)
              .join(" · ") || "—"}
          </small>
          <small>{row.person}</small>
          <b className={row.type}>
            {row.type === "expense" ? "−" : "+"}
            {money(Number(row.amount))}
          </b>
          <div>
            <button
              title="Repeat"
              aria-label="Repeat"
              onClick={() =>
                edit({
                  category: row.category,
                  type: row.type,
                  amount: row.amount,
                  notes: row.notes,
                  asset_kind: row.asset_kind,
                  asset_name: row.asset_name,
                })
              }
            >
              <Copy />
            </button>
            <button title="Edit" aria-label="Edit" onClick={() => edit(row)}>
              <Pencil />
            </button>
            <button
              title="Delete"
              aria-label="Delete"
              onClick={() => remove(row)}
            >
              <Trash2 />
            </button>
          </div>
        </div>
      ))}
      {!preview && pages > 1 && (
        <footer>
          <button disabled={current === 1} onClick={() => go(current - 1)}>
            Previous
          </button>
          {current} / {pages}
          <button disabled={current === pages} onClick={() => go(current + 1)}>
            Next
          </button>
        </footer>
      )}
    </section>
  );
}
