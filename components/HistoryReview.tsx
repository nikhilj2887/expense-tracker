import { useEffect, useState } from "react";
import { Entry, label, money, totals } from "@/lib/finance";
import { Asset } from "@/lib/planning";
import {
  choices,
  Classification,
  everyday,
  kindFor,
  payload,
  Picked,
  suggestEntry,
} from "@/lib/history";
import { supabase } from "@/lib/supabase";
import { Dialog } from "./PlanForms";
import "./history.css";

type Batch = { id: string; entry_count: number; created_at: string };
type Props = {
  history: Entry[];
  assets: Asset[];
  month: string;
  owner: string;
  register: (kind: "Investment" | "Property", name: string) => void;
};
const empty: Picked = { classification: "", asset_id: "" };
function Selector({
  value,
  types,
  assets,
  change,
}: {
  value: Picked;
  types: Classification[];
  assets: Asset[];
  change: (p: Picked) => void;
}) {
  const kind = kindFor(value.classification);
  return (
    <div className="mapping-choice">
      <select
        aria-label="Classification"
        value={value.classification}
        onChange={(e) =>
          change({
            classification: e.target.value as Classification,
            asset_id: "",
          })
        }
      >
        <option value="">Choose classification</option>
        {types.map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
      {kind && (
        <select
          aria-label={kind}
          value={value.asset_id}
          onChange={(e) => change({ ...value, asset_id: e.target.value })}
        >
          <option value="">Choose {kind.toLowerCase()}</option>
          {assets
            .filter((a) => a.kind === kind)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
        </select>
      )}
    </div>
  );
}
export default function HistoryReview({
  history,
  assets,
  month,
  owner,
  register,
}: Props) {
  const [status, filter] = useState("Unclassified");
  const [search, find] = useState("");
  const [period, range] = useState("");
  const [person, who] = useState("");
  const [category, limit] = useState("");
  const [page, go] = useState(0);
  const [selected, select] = useState<string[]>([]);
  const [edits, change] = useState<Record<string, Picked>>({});
  const [bulk, setBulk] = useState<Picked>(empty);
  const [preview, show] = useState(false);
  const [batches, log] = useState<Batch[]>([]);
  const [busy, lock] = useState(false);
  const [error, warn] = useState("");
  useEffect(() => {
    let live = true;
    async function load() {
      const result = await supabase
        .from("finance_mapping_batches")
        .select("id,entry_count,created_at")
        .eq("owner", owner)
        .order("created_at", { ascending: false })
        .limit(20);
      if (!live) return;
      if (result.error)
        warn("Batch history unavailable. Refresh before applying changes.");
      else log(result.data || []);
    }
    void load();
    return () => {
      live = false;
    };
  }, [owner]);
  const all = history.map((r) => {
    const hint = suggestEntry(r, assets);
    const pick: Picked = edits[r.id] || hint;
    const kind = kindFor(pick.classification);
    const asset = kind
      ? assets.find((a) => a.id === pick.asset_id && a.kind === kind)
      : undefined;
    const changed =
      pick.classification !== r.finance_class ||
      (asset?.name || null) !== (r.asset_name || null);
    const valid = !!pick.classification && (!kind || !!asset) && changed;
    return { r, hint, pick, kind, asset, valid, changed, id: String(r.id) };
  });
  const matches = all.filter(
    ({ r, hint, id }) =>
      (!period || r.date.startsWith(period)) &&
      (!person || person === r.person) &&
      (!category || category === r.category) &&
      (status === "All" ||
        (status === "Selected"
          ? selected.includes(id)
          : status === "Classified"
            ? r.finance_class
            : status === "Needs review"
              ? !r.finance_class && hint.review
              : status === "Suggested"
                ? !r.finance_class && !hint.review
                : !r.finance_class)) &&
      [r.notes, r.category, r.person, r.amount, r.asset_name, r.finance_class]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase().trim()),
  );
  const chosen = all.filter((x) => selected.includes(x.id));
  const issues = chosen.filter((x) => !x.valid);
  const pages = Math.max(1, Math.ceil(matches.length / 12));
  const index = Math.min(pages - 1, page);
  const visible = matches.slice(index * 12, index * 12 + 12);
  const types = chosen.length
    ? choices(chosen[0].r.type).filter((t) =>
        chosen.every((x) => choices(x.r.type).includes(t)),
      )
    : [];
  const before = chosen.map((x) => x.r);
  const after = chosen.map(({ r, pick, asset }) => ({
    ...r,
    finance_class: pick.classification || null,
    asset_kind: kindFor(pick.classification),
    asset_name: asset?.name || null,
  }));
  const spend = (rows: Entry[]) => totals(rows.filter(everyday)).expense;
  function mark(ids: string[]) {
    if (ids.length > 100) return warn("Select up to 100 entries per batch.");
    select(ids);
    setBulk(empty);
    warn("");
  }
  function setPick(ids: string[], p: Picked) {
    change({ ...edits, ...Object.fromEntries(ids.map((id) => [id, p])) });
    warn("");
  }
  async function submit(batch?: Batch) {
    if (busy) return;
    if (
      batch &&
      !confirm(
        "Restore the previous tags for " +
          batch.entry_count +
          " entries? No transactions will be deleted.",
      )
    )
      return;
    if (!batch && (!chosen.length || issues.length || !preview)) return;
    lock(true);
    warn("");
    try {
      const params = batch
        ? { undo_id: batch.id }
        : {
            items: chosen.map(({ r, pick }) =>
              payload(r, {
                classification: pick.classification,
                asset_id: pick.asset_id,
              }),
            ),
          };
      const result = await supabase.rpc("review_finance_history", params);
      if (result.error || !result.data) throw Error();
      location.assign(
        "/planner?month=" +
          month +
          "&view=history&result=" +
          (batch ? "restored" : "applied"),
      );
    } catch {
      warn(
        "Could not confirm this batch. Refresh and check recent batches before retrying. Changed, removed or inaccessible entries can block a batch.",
      );
      lock(false);
    }
  }
  function options(
    title: string,
    current: string,
    update: (v: string) => void,
    values: string[],
  ) {
    return (
      <select
        aria-label={title}
        value={current}
        onChange={(e) => {
          update(e.target.value);
          go(0);
        }}
      >
        {values.map((v) => (
          <option key={v} value={v}>
            {!v ? title : title === "All months" ? label(v + "-01") : v}
          </option>
        ))}
      </select>
    );
  }
  return (
    <section className="review-ledger">
      <header>
        <h2>Historical transactions</h2>
        <small>
          {history.filter((r) => r.finance_class).length} of {history.length}{" "}
          classified
        </small>
      </header>
      <small>
        Review existing entries across all months. Suggestions are never saved
        automatically. Tags and asset names are visible to everyone with ledger
        access.
      </small>
      <div className="review-filters">
        <input
          type="search"
          aria-label="Search history"
          placeholder="Description, amount or name"
          value={search}
          onChange={(e) => {
            find(e.target.value);
            go(0);
          }}
        />
        {options("Review status", status, filter, [
          "Unclassified",
          "Suggested",
          "Needs review",
          "Classified",
          "Selected",
          "All",
        ])}
        {options("All months", period, range, [
          "",
          ...new Set(history.map((r) => r.date.slice(0, 7))),
        ])}
        {options("Everyone", person, who, [
          "",
          ...Array.from(
            new Set(history.map((r) => r.person).filter(Boolean)),
          ).sort(),
        ])}
        {options("All categories", category, limit, [
          "",
          ...Array.from(
            new Set(history.map((r) => r.category).filter(Boolean)),
          ).sort(),
        ])}
        <button
          onClick={() => {
            find("");
            range("");
            filter("Unclassified");
            who("");
            limit("");
            go(0);
          }}
        >
          Reset filters
        </button>
      </div>
      <header>
        <b>{matches.length} matches</b>
        <button
          disabled={!visible.length}
          onClick={() =>
            mark(
              Array.from(new Set([...selected, ...visible.map((x) => x.id)])),
            )
          }
        >
          Select page
        </button>
      </header>
      {chosen.length > 0 && (
        <div className="review-bulk">
          <header>
            <b>{chosen.length} selected across filters</b>
            <button onClick={() => mark([])}>Clear selection</button>
          </header>
          <Selector
            assets={assets}
            types={types}
            value={bulk}
            change={setBulk}
          />
          <header>
            <button
              disabled={
                !bulk.classification ||
                (!!kindFor(bulk.classification) && !bulk.asset_id)
              }
              onClick={() => setPick(selected, bulk)}
            >
              Set for selection
            </button>
            <button
              className="primary"
              disabled={!!issues.length}
              onClick={() => show(true)}
            >
              Preview changes
            </button>
          </header>
          {issues.length > 0 && (
            <small>
              {issues.length} need a classification, a matching asset or a
              change.{" "}
              <button
                onClick={() => {
                  filter("Selected");
                  go(0);
                }}
              >
                Show selected
              </button>
            </small>
          )}
        </div>
      )}
      {error && !preview && <p role="alert">{error}</p>}
      {!matches.length && <p>No entries match these filters.</p>}
      {visible.map(({ r, hint, pick, id, kind, asset, changed }) => (
        <article key={id} className="review-item">
          <label>
            <input
              type="checkbox"
              checked={selected.includes(id)}
              onChange={(e) =>
                mark(
                  e.target.checked
                    ? [...selected, id]
                    : selected.filter((v) => v !== id),
                )
              }
            />
            <span>
              <b>{r.notes || r.category}</b>
              <small>
                {label(r.date, true)} · {r.person} · {r.category}
              </small>
              <small>{hint.reason}</small>
              {(r.asset_name || r.finance_class) && (
                <small>
                  Current ·{" "}
                  {[r.finance_class, r.asset_name].filter(Boolean).join(" / ")}
                </small>
              )}
            </span>
          </label>
          <b className={r.type}>
            {r.type === "expense" ? "−" : "+"}
            {money(Number(r.amount))}
          </b>
          <div>
            <Selector
              value={pick}
              assets={assets}
              types={choices(r.type)}
              change={(p) => setPick([id], p)}
            />
            {kind && !asset && (
              <button onClick={() => register(kind, hint.name.slice(0, 100))}>
                + Register {kind.toLowerCase()}
              </button>
            )}
            {selected.includes(id) && !changed && <small>Already mapped</small>}
          </div>
        </article>
      ))}
      {pages > 1 && (
        <footer>
          <button disabled={!index} onClick={() => go(index - 1)}>
            Previous
          </button>
          {index + 1} / {pages}
          <button disabled={index + 1 === pages} onClick={() => go(index + 1)}>
            Next
          </button>
        </footer>
      )}
      <h2>Recent batches</h2>
      <small>
        Undo restores prior classifications and asset tags. Undo overlapping
        changes newest first. Registrations are separate.
      </small>
      {!batches.length && <small>No active batches.</small>}
      {batches.map((b) => (
        <header key={b.id}>
          <span>
            {new Date(b.created_at).toLocaleString("en-GB")} · {b.entry_count}{" "}
            entries
          </span>
          <button disabled={busy} onClick={() => submit(b)}>
            Undo batch
          </button>
        </header>
      ))}
      {preview && (
        <Dialog
          title={"Review " + chosen.length + " changes"}
          busy={busy}
          close={() => show(false)}
        >
          <div className="review-confirm">
            <p>Everyday spending in this selection</p>
            <strong>
              {money(spend(before))} → {money(spend(after))}
            </strong>
            <small>
              Cash flow, original categories and budget totals stay unchanged.
              Mapping replaces any existing asset tag. Non-asset classifications
              clear that tag.
            </small>
            {chosen.map(({ id, r, pick, asset }) => (
              <article key={id}>
                <header>
                  <b>{r.notes || r.category}</b>
                  <span>{money(Number(r.amount))}</span>
                </header>
                <small>
                  {label(r.date, true)} · {r.person}
                </small>
                <span>
                  {[r.finance_class || r.category, r.asset_name]
                    .filter(Boolean)
                    .join(" / ")}{" "}
                  →{" "}
                  {[pick.classification, asset?.name]
                    .filter(Boolean)
                    .join(" / ")}
                </span>
              </article>
            ))}
            {error && <p role="alert">{error}</p>}
            <footer>
              <button
                disabled={busy}
                className="primary"
                onClick={() => submit()}
              >
                {busy ? "Saving…" : "Apply " + chosen.length + " changes"}
              </button>
            </footer>
          </div>
        </Dialog>
      )}
    </section>
  );
}
