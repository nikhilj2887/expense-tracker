import { useState, useRef, useEffect } from "react";
import { categories, Entry, iso, money } from "@/lib/finance";
import { supabase } from "@/lib/supabase";
import { X } from "lucide-react";

type Props = {
  tracking: boolean;
  initial: Partial<Entry>;
  history: Entry[];
  person: string;
  close: () => void;
  saved: (entry: Entry, again: boolean) => void;
};
export default function EntrySheet({
  tracking,
  initial,
  history,
  person,
  close,
  saved,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [kind, track] = useState(initial.asset_kind || "");
  const [asset, setAsset] = useState(initial.asset_name || "");
  const editing = initial.id != null;
  const [amount, setAmount] = useState(String(initial.amount ?? ""));
  const [type, setType] = useState(initial.type ?? "expense");
  const [category, setCategory] = useState(initial.category || "");
  const [date, setDate] = useState(initial.date?.slice(0, 10) || iso());
  const [notes, setNotes] = useState(initial.notes || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    input.current?.focus();
    return () => node.close();
  }, []);
  const recent = history
    .filter((r) => r.person === person && r.type === type)
    .slice(0, 100);
  const options = Array.from(
    new Set([
      ...categories[type],
      ...(initial.type === type && initial.category ? [initial.category] : []),
    ]),
  );
  const frequency = (name: string) =>
    recent.filter((r) => r.category === name).length;
  const popular = [...options]
    .sort((a, b) => frequency(b) - frequency(a))
    .slice(0, 6);
  async function submit(again: boolean) {
    if (busy) return;
    setNotice("");
    if (
      !/^\d+(\.\d{1,2})?$/.test(amount) ||
      Number(amount) <= 0 ||
      !Number.isSafeInteger(Math.round(Number(amount) * 100))
    )
      return setError("Enter a positive amount with up to two decimal places.");
    if (!category || !date) return setError("Choose a category and date.");
    if (kind && !asset.trim()) return setError("Enter a tracking name.");
    setBusy(true);
    setError("");
    try {
      const values = {
        ...(tracking
          ? { asset_kind: kind || null, asset_name: kind ? asset.trim() : null }
          : {}),
        ...(!editing && initial.finance_ref
          ? { finance_ref: initial.finance_ref }
          : {}),
        amount: Number(amount),
        category,
        type,
        notes: notes.trim(),
        date:
          editing && initial.date?.slice(0, 10) === date ? initial.date : date,
      };
      const table = supabase.from("transactions");
      const query = editing
        ? table.update(values).eq("id", initial.id!)
        : table.insert({ ...values, person });
      const result = await query.select().single();
      if (result.error?.code === "23505")
        return setError(
          "Already posted. Close and refresh to see the saved transaction.",
        );
      if (result.error || !result.data) throw Error();
      saved(result.data, again);
      if (again) {
        track("");
        setAsset("");
        setAmount("");
        setNotes("");
        setCategory("");
        setNotice(money(values.amount) + " saved");
        input.current?.focus();
      }
    } catch {
      setError(
        "Save could not be confirmed. Check your transactions before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="entry-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(
            (e.nativeEvent as SubmitEvent).submitter?.id === "another",
          );
        }}
      >
        <header>
          <h2 id="entry-title">
            {editing ? "Edit transaction" : "Add transaction"}
          </h2>
          <button
            type="button"
            aria-label="Close"
            disabled={busy}
            onClick={close}
          >
            <X size={18} />
          </button>
        </header>
        <fieldset disabled={busy}>
          <div className="switch">
            {(["expense", "income"] as const).map((t) => (
              <button
                type="button"
                key={t}
                aria-pressed={type === t}
                onClick={() => {
                  if (type !== t) {
                    setType(t);
                    setCategory("");
                  }
                }}
              >
                {t}
              </button>
            ))}
          </div>
          <label className="amount">
            ₹
            <input
              ref={input}
              aria-label="Amount"
              inputMode="decimal"
              placeholder="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <div className="chips">
            {popular.map((c) => (
              <button
                type="button"
                key={c}
                aria-pressed={category === c}
                onClick={() => setCategory(c)}
              >
                {c}
              </button>
            ))}
          </div>
          <select
            aria-label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All categories…</option>
            {options.sort().map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <input
            aria-label="Description"
            placeholder="Description (optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <header>
            <input
              aria-label="Date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            <small>{editing ? initial.person : person}</small>
          </header>
          {tracking && (
            <details open={kind !== ""}>
              <summary>{kind || "Track investment or property"}</summary>
              <select
                aria-label="Tracking"
                value={kind}
                onChange={(e) => {
                  track(e.target.value);
                  setAsset("");
                }}
              >
                <option value="">No tracking</option>
                <option>Investment</option>
                <option>Property</option>
              </select>
              {kind && (
                <>
                  <input
                    aria-label="Tracking name"
                    placeholder={kind + " name"}
                    value={asset}
                    onChange={(e) => setAsset(e.target.value)}
                    list="assets"
                    maxLength={100}
                  />
                  <datalist id="assets">
                    {Array.from(
                      new Set(
                        history
                          .filter((r) => r.asset_kind === kind)
                          .map((r) => r.asset_name),
                      ),
                    ).map((n) => n && <option key={n}>{n}</option>)}
                  </datalist>
                </>
              )}
            </details>
          )}
          {error && <p role="alert">{error}</p>}
          {notice && <p role="status">{notice}</p>}
          <footer>
            <button className="primary">{busy ? "Saving…" : "Save"}</button>
            {!editing && !initial.finance_ref && (
              <button id="another">Save & add another</button>
            )}
          </footer>
        </fieldset>
      </form>
    </dialog>
  );
}
