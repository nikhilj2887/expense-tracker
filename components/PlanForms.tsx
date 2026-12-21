import { useEffect, useRef, useState, ReactNode } from "react";
import { categories, iso, shift } from "@/lib/finance";
import { Asset } from "@/lib/planning";
import { Plan } from "@/lib/plans";

export type FormSpec =
  | { kind: "budget" | "monthly"; plan?: Partial<Plan> }
  | { kind: Asset["kind"]; suggestedName?: string; asset?: Asset };
export function Dialog({
  title,
  close,
  children,
  busy,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  busy: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      className="planning-modal"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button disabled={busy} onClick={close}>
          Close
        </button>
      </header>
      {children}
    </dialog>
  );
}
function amount(name: string, title: string, value?: number, positive = false) {
  return (
    <label>
      {title}
      <input
        name={name}
        type="number"
        inputMode="decimal"
        step="0.01"
        min={positive ? ".01" : "0"}
        max="99999999999999.99"
        defaultValue={value}
        required
      />
    </label>
  );
}
export function Fields({ spec, month }: { spec: FormSpec; month: string }) {
  const p = "plan" in spec ? spec.plan : undefined;
  const a = "asset" in spec ? spec.asset : undefined;
  const [direction, choose] = useState(p?.direction || "expense");
  const property = spec.kind === "Property";
  const budget = spec.kind === "budget";
  const categoryList = Array.from(
    new Set([
      ...(budget ? ["All expenses"] : []),
      ...categories[direction],
      ...(p?.category && p.direction === direction ? [p.category] : []),
    ]),
  );
  return (
    <>
      {budget || spec.kind === "monthly" ? (
        <>
          {!budget && (
            <>
              <label>
                Description
                <input
                  name="title"
                  maxLength={120}
                  required
                  pattern=".*\S.*"
                  defaultValue={p?.title}
                />
              </label>
              <label>
                Type
                <select
                  name="direction"
                  value={direction}
                  onChange={(e) => choose(e.target.value as typeof direction)}
                >
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </select>
              </label>
              <label>
                First date
                <input
                  type="date"
                  required
                  name="starts"
                  min={p?.id ? undefined : month + "-01"}
                  max={p?.id ? undefined : shift(month, 1, 0)}
                  defaultValue={
                    p?.starts ||
                    (month === iso().slice(0, 7) ? iso() : month + "-01")
                  }
                />
              </label>
            </>
          )}
          <label>
            Category
            <select
              key={direction}
              name="category"
              defaultValue={p?.category}
              disabled={!!p?.id && budget}
            >
              {categoryList.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          {amount("amount", "Amount in ₹", p?.amount, true)}
          {budget && (
            <label>
              <input type="checkbox" name="carry" defaultChecked={p?.carry} />{" "}
              Carry forward until another limit replaces it
            </label>
          )}
        </>
      ) : (
        <>
          <label>
            Name
            <input
              name="name"
              required
              maxLength={100}
              readOnly={!!a}
              defaultValue={
                a?.name ?? ("suggestedName" in spec ? spec.suggestedName : "")
              }
              placeholder={property ? "Property or unit name" : "Unique name"}
            />
          </label>
          {spec.kind === "Investment" && (
            <label>
              Investment type
              <select name="class_name" defaultValue={a?.class_name}>
                {[
                  "SIP / Mutual fund",
                  "Fixed deposit",
                  "Gold / Silver",
                  "Stocks",
                  "Chit fund",
                  "PPF / EPF",
                  "Real estate",
                  "Other",
                ].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          )}
          {spec.kind !== "Liability" &&
            amount("cost", "Cost basis in ₹", a?.cost ?? 0)}
          {amount(
            "valuation",
            spec.kind === "Liability"
              ? "Outstanding balance in ₹"
              : "Current value in ₹",
            a?.valuation,
          )}
          <label>
            Value as of
            <input
              type="date"
              name="valued_on"
              defaultValue={a?.valued_on || iso()}
              required
              max={iso()}
            />
          </label>
          {property && (
            <>
              <label>
                Tenant
                <input name="tenant" defaultValue={a?.tenant} maxLength={120} />
              </label>
              {amount("rent", "Monthly rent in ₹", a?.rent ?? 0)}
              <label>
                Due day
                <input
                  type="number"
                  name="due_day"
                  min={1}
                  max={31}
                  defaultValue={a?.due_day || 1}
                  required
                />
              </label>
              {amount("deposit", "Refundable deposit in ₹", a?.deposit ?? 0)}
              <label>
                Lease start
                <input
                  name="lease_start"
                  type="date"
                  defaultValue={a?.lease_start || ""}
                />
              </label>
              <label>
                Lease end
                <input
                  name="lease_end"
                  type="date"
                  defaultValue={a?.lease_end || ""}
                />
              </label>
              <label>
                Agreement reference or terms
                <input
                  name="agreement"
                  maxLength={500}
                  defaultValue={a?.agreement}
                />
              </label>
            </>
          )}
        </>
      )}
      <label>
        Visibility
        <select
          name="visibility"
          defaultValue={a?.shared || p?.shared ? "Family" : "Personal"}
        >
          <option>Personal</option>
          <option>Family</option>
        </select>
      </label>
      <small>
        Family shares this entire record
        {property ? ", including tenant and agreement details" : ""}, with your
        approved readers. Ledger visibility stays unchanged.
      </small>
    </>
  );
}
