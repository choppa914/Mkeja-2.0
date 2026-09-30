"use client";

/* ==========================================================================
   Bills, penalties and the evidence behind them.

   A penalty is only fair if the person paying it can see how it was reached.
   So every charge carries three things: the estate rule it came from, the facts
   the office checked, and the arithmetic. They travel together from the
   database, through this file, onto the invoice the tenant can print.

   `InvoiceDocument` is the printable bill and is used both inside the app and
   on /invoice/[id]. It takes plain data and no context, so it renders on the
   server too.
   ========================================================================== */

import React, { useState, useEffect } from "react";
import {
  Scale, FileText, Download, Printer, Check, X, ChevronDown, Camera, Sparkles,
  ShieldAlert, Receipt, Clock, Wallet,
} from "lucide-react";
import { api } from "@/lib/api-client";
import {
  T, t, display, num, fmt, kes, cx, plural, useApp,
  Panel, PanelHead, Btn, Chip, Item, Lead, Money, Field, Seg, Steps, Timeline, Drop, Insight, Bar,
} from "./ui";

/* ---------------------------------------------------------------- labelling */
export const LINE_LABEL = {
  rent: "Rent", service_charge: "Service charge", utility: "Utilities", management_fee: "Management fee",
  order: "Marketplace order", penalty: "Penalty", credit: "Credit", fee: "Fee",
  booking_fee: "Booking fee", deposit: "Deposit", sale_balance: "Balance of the price",
};
const STATUS_TONE = { paid: "ok", unpaid: "due", pending: "info", void: "neutral" };
const STATUS_WORD = { paid: "Paid", unpaid: "Unpaid", pending: "Payment in progress", void: "Cancelled" };
const PENALTY_TONE = { charged: "bad", disputed: "due", waived: "ok", upheld: "bad" };
const PENALTY_WORD = { charged: "Charged", disputed: "You've disputed this", waived: "Waived", upheld: "Upheld after review" };
const day = (iso) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "—";
const monthOf = (iso) => (iso ? new Date(iso).toLocaleDateString("en-GB", { month: "long", year: "numeric" }) : null);

/* ------------------------------------------------------------- the evidence */
/** The rule, the facts and the arithmetic behind one charge. */
export const Evidence = ({ evidence, tight }) => {
  const e = evidence || {};
  const facts = e.facts || [];
  if (!e.rule && !facts.length && !e.computed) {
    return <p style={t(12.5, 400, T.dim)}>No evidence was attached to this line.</p>;
  }
  return (
    <div className="space-y-3">
      {e.rule && (
        <div className="p-3" style={{ background: T.sunk, borderRadius: 14 }}>
          <div className="flex items-center gap-1.5" style={t(12, 600, T.ink2)}><Scale size={13} /> {e.rule.label}</div>
          {e.rule.detail && <p style={t(12.5, 400, T.ink2)} className="mt-1">{e.rule.detail}</p>}
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2" style={t(11.5, 500, T.dim)}>
            {e.rule.graceDays > 0 && <span>{plural(e.rule.graceDays, "day", "days")} of grace</span>}
            {e.rule.mode === "per_day" && e.rule.amountKes != null && <span>{fmt(e.rule.amountKes)} a day</span>}
            {e.rule.mode === "flat" && e.rule.amountKes != null && <span>{fmt(e.rule.amountKes)} flat</span>}
            {e.rule.mode === "percent" && e.rule.percent != null && <span>{e.rule.percent}% of the bill</span>}
            {e.rule.capKes != null && <span>capped at {fmt(e.rule.capKes)}</span>}
          </div>
        </div>
      )}
      {facts.length > 0 && (
        <dl className={cx("grid gap-px overflow-hidden", tight ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3")}
          style={{ background: T.line, borderRadius: 14 }}>
          {facts.map((f, i) => (
            <div key={`${f.label}-${i}`} className="p-2.5" style={{ background: T.paper }}>
              <dt style={t(11.5, 500, T.dim)}>{f.label}</dt>
              <dd style={t(13, 600, T.ink)} className="mt-0.5 m-0">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {e.computed && (
        <p style={t(13, 500, T.ink)} className="flex items-start gap-2">
          <span style={{ ...t(11.5, 600, T.dim), whiteSpace: "nowrap", paddingTop: 1 }}>WORKED OUT AS</span>
          <span>{e.computed}</span>
        </p>
      )}
      {(e.raisedBy || e.raisedOn) && (
        <p style={t(12, 400, T.dim)}>
          {e.raisedBy}{e.raisedOn ? ` · ${e.raisedOn}` : ""}
        </p>
      )}
      {(e.sources || []).length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {e.sources.map((s) => (
            <span key={`${s.kind}-${s.id}`} className="inline-flex items-center gap-1.5 px-2.5 py-1"
              style={{ background: T.skySoft, borderRadius: 999, ...t(11.5, 500, T.sky) }}>
              <FileText size={12} /> {s.label}
            </span>
          ))}
        </div>
      )}
      {e.dispute && (
        <div className="p-3" style={{ background: T.lightSoft, borderRadius: 14 }}>
          <div style={t(12, 600, T.lightDk)}>Disputed on {e.dispute.at}</div>
          <p style={t(13, 400, T.ink)} className="mt-1">{e.dispute.reason}</p>
          {(e.dispute.paths || []).length > 0 && (
            <div className="flex items-center gap-1.5 mt-1.5" style={t(11.5, 500, T.lightDk)}>
              <Camera size={12} /> {plural(e.dispute.paths.length, "photo attached", "photos attached")}
            </div>
          )}
        </div>
      )}
      {e.answer && (
        <div className="p-3" style={{ background: T.murramSoft, borderRadius: 14 }}>
          <div style={t(12, 600, T.murram)}>Upheld on {e.answer.at}</div>
          <p style={t(13, 400, T.ink)} className="mt-1">{e.answer.reason}</p>
        </div>
      )}
      {e.waiver && (
        <div className="p-3" style={{ background: T.sageSoft, borderRadius: 14 }}>
          <div style={t(12, 600, T.sage)}>Waived on {e.waiver.at}</div>
          <p style={t(13, 400, T.ink)} className="mt-1">{e.waiver.reason}</p>
          {e.waiver.credited && <p style={t(12, 500, T.sage)} className="mt-1">The bill was already paid, so this came back as a credit on the next one.</p>}
        </div>
      )}
    </div>
  );
};

/* ------------------------------------------------------- the invoice itself */
const PRINT_CSS = `
@media print {
  .k-noprint { display: none !important }
  .k-doc { box-shadow: none !important; border-radius: 0 !important; padding: 0 !important; max-width: none !important }
  body { background: #fff !important }
  .k-break { break-inside: avoid }
}
`;

/**
 * The document a tenant receives, and the one they can print. Charges first,
 * penalties next with the evidence for each, then what was paid.
 */
export const InvoiceDocument = ({ doc, onDispute, onWaive, onUphold, canWaive, standalone }) => {
  const [openLine, setOpenLine] = useState(null);
  const charges = doc.lines.filter((l) => l.kind !== "penalty" && l.kind !== "credit");
  const penalties = doc.lines.filter((l) => l.kind === "penalty");
  const credits = doc.lines.filter((l) => l.kind === "credit");
  const penaltyById = Object.fromEntries((doc.penalties || []).map((p) => [p.id, p]));
  const paid = doc.status === "paid";

  const row = (l, tone) => {
    const pen = l.penaltyId ? penaltyById[l.penaltyId] : null;
    const on = openLine === l.id;
    const hasWhy = !!(l.evidence && (l.evidence.facts?.length || l.evidence.computed || l.evidence.rule));
    return (
      <div key={l.id} className="k-break" style={{ borderTop: `1px solid ${T.line}` }}>
        <div className="flex items-start gap-3 px-4 sm:px-5 py-3.5" style={{ background: tone || "transparent" }}>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span style={t(13.5, 500, T.ink)}>{l.description}</span>
              {l.kind === "penalty" && <Chip tone={pen ? PENALTY_TONE[pen.status] : "bad"}>{pen ? PENALTY_WORD[pen.status] : "Penalty"}</Chip>}
              {l.kind === "credit" && <Chip tone="ok">Credit</Chip>}
            </div>
            <div style={t(12, 400, T.dim)} className="mt-0.5">{LINE_LABEL[l.kind] ?? l.kind}</div>
            {hasWhy && (
              <button onClick={() => setOpenLine(on ? null : l.id)} aria-expanded={on}
                className="k-btn k-noprint inline-flex items-center gap-1 mt-2" style={t(12, 600, T.jac)}>
                {on ? "Hide the evidence" : "Why this charge"}
                <ChevronDown size={13} style={{ transform: on ? "rotate(180deg)" : "none", transition: "transform .25s" }} />
              </button>
            )}
          </div>
          <span style={{ ...t(14, 600, l.amountKes < 0 ? T.sage : T.ink), ...num, whiteSpace: "nowrap" }}>
            {l.amountKes < 0 ? "−" : ""}{fmt(Math.abs(l.amountKes))}
          </span>
        </div>
        {/* Printed copies always carry the evidence; on screen it opens on request. */}
        <div className={cx("k-collapse", !on && "is-gone")}>
          <div><div className="px-4 sm:px-5 pb-4"><Evidence evidence={l.evidence} /></div></div>
        </div>
        {hasWhy && (
          <div className="hidden print:block px-5 pb-4"><Evidence evidence={l.evidence} /></div>
        )}
      </div>
    );
  };

  return (
    <div className={cx("k-doc", standalone && "mx-auto")} style={{ background: T.paper, borderRadius: 24, maxWidth: 860 }}>
      <style>{PRINT_CSS}</style>

      <header className="p-5 sm:p-7" style={{ borderBottom: `1px solid ${T.line}` }}>
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2.5">
              <svg width="30" height="30" viewBox="0 0 34 34" aria-hidden="true">
                <rect width="34" height="34" rx="10" fill={T.night} />
                <path d="M9 16.5 17 10l8 6.5V25H9z" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" />
                <rect x="14.5" y="17" width="5" height="5" rx="1" fill={T.light} />
              </svg>
              <span style={t(16, 600, T.ink, { letterSpacing: "-0.02em" })}>MKeja</span>
            </div>
            <h1 style={display(24)} className="mt-3">{doc.description}</h1>
            <p style={t(13, 400, T.dim)} className="mt-1">
              Invoice {doc.number}
              {monthOf(doc.period) ? ` · ${monthOf(doc.period)}` : ""}
              {doc.unit ? ` · ${doc.unit.estate}, ${doc.unit.code}` : ""}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <Chip tone={STATUS_TONE[doc.status] ?? "neutral"}>{STATUS_WORD[doc.status] ?? doc.status}</Chip>
            <div className="mt-2.5"><Money v={doc.totalKes} size={26} /></div>
            <p style={t(12.5, 400, T.dim)} className="mt-1">
              {paid ? `Paid ${day(doc.paidAt)}` : doc.dueOn ? `Due ${day(doc.dueOn)}` : "No due date"}
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6">
          {[
            ["From", doc.issuer?.name ?? "The estate office"],
            ["KRA PIN", doc.issuer?.kraPin ?? "Not on file"],
            ["Billed to", doc.payer?.name ?? "—"],
            ["Phone", doc.payer?.phone ?? "—"],
          ].map(([k, v]) => (
            <div key={k}>
              <dt style={t(11.5, 500, T.dim)}>{k}</dt>
              <dd style={t(13, 600, T.ink)} className="mt-0.5 m-0 break-words">{v}</dd>
            </div>
          ))}
        </dl>
      </header>

      <section>
        <div className="flex items-center justify-between px-4 sm:px-5 pt-4 pb-1">
          <h2 style={t(13.5, 600, T.ink)}>What you're being charged</h2>
          <span style={t(11.5, 500, T.dim)}>Amount</span>
        </div>
        {charges.map((l) => row(l))}
        {penalties.length > 0 && (
          <>
            <div className="flex items-center gap-2 px-4 sm:px-5 pt-5 pb-1" style={{ borderTop: `1px solid ${T.line}` }}>
              <ShieldAlert size={14} color={T.murram} />
              <h2 style={t(13.5, 600, T.ink)}>{plural(penalties.length, "Penalty", "Penalties")}</h2>
              <span style={t(11.5, 400, T.dim)}>each with the rule and the facts behind it</span>
            </div>
            {penalties.map((l) => row(l, T.murramSoft + "55"))}
          </>
        )}
        {credits.map((l) => row(l, T.sageSoft + "55"))}
      </section>

      <section className="px-4 sm:px-5 py-5" style={{ borderTop: `1px solid ${T.line}` }}>
        <div className="ml-auto" style={{ maxWidth: 340 }}>
          {[
            ["Charges", doc.chargesKes, T.ink2],
            ...(doc.penaltyKes ? [["Penalties", doc.penaltyKes, T.murram]] : []),
            ...(doc.creditKes ? [["Credits", -doc.creditKes, T.sage]] : []),
          ].map(([label, v, c]) => (
            <div key={label} className="flex items-center justify-between py-1.5">
              <span style={t(13, 500, T.dim)}>{label}</span>
              <span style={{ ...t(13.5, 600, c), ...num }}>{v < 0 ? "−" : ""}{fmt(Math.abs(v))}</span>
            </div>
          ))}
          <div className="flex items-center justify-between pt-3 mt-1.5" style={{ borderTop: `1px solid ${T.line}` }}>
            <span style={t(14, 600, T.ink)}>{paid ? "Paid in full" : "Total to pay"}</span>
            <span style={{ ...display(20), ...num }}>{fmt(doc.totalKes)}</span>
          </div>
        </div>
      </section>

      {(doc.penalties || []).length > 0 && (
        <section className="px-4 sm:px-5 pb-5">
          <h2 style={t(13.5, 600, T.ink)} className="mb-3">The evidence for each penalty</h2>
          <div className="space-y-4">
            {doc.penalties.map((p) => (
              <article key={p.id} className="k-break p-4" style={{ background: T.sunk, borderRadius: 18 }}>
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <div style={t(13.5, 600, T.ink)}>{p.note || LINE_LABEL.penalty}</div>
                    <div style={t(12, 400, T.dim)} className="mt-0.5">
                      {fmt(p.amountKes)}
                      {p.daysLate != null ? ` · ${plural(p.daysLate, "day", "days")} late` : ""}
                      {p.createdAt ? ` · charged ${day(p.createdAt)}` : ""}
                    </div>
                  </div>
                  <Chip tone={PENALTY_TONE[p.status]}>{PENALTY_WORD[p.status]}</Chip>
                </div>
                <div className="mt-3" style={{ background: T.paper, borderRadius: 14, padding: 14 }}>
                  <Evidence evidence={p.evidence} />
                </div>
                {p.resolution && <p style={t(12.5, 500, T.ink2)} className="mt-2.5">Outcome: {p.resolution}</p>}
                <div className="flex flex-wrap gap-2 mt-3 k-noprint">
                  {onDispute && p.status === "charged" && (
                    <Btn sm kind="line" onClick={() => onDispute(p)}>This isn&apos;t right</Btn>
                  )}
                  {canWaive && onWaive && p.status !== "waived" && (
                    <Btn sm kind="line" onClick={() => onWaive(p)}>Waive it</Btn>
                  )}
                  {canWaive && onUphold && p.status === "disputed" && (
                    <Btn sm onClick={() => onUphold(p)}>Uphold it</Btn>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {doc.payments?.length > 0 && (
        <section className="px-4 sm:px-5 pb-5">
          <h2 style={t(13.5, 600, T.ink)} className="mb-1">Payments against this invoice</h2>
          {doc.payments.map((p, i) => (
            <Item key={`${p.receipt}-${i}`} lead={<Lead icon={p.status === "success" ? Check : Clock} tone={p.status === "success" ? "ok" : "due"} />}
              title={`${fmt(p.amountKes)} by ${p.method === "mpesa" ? "M-Pesa" : p.method}`}
              detail={`${day(p.at)}${p.receipt ? ` · receipt ${p.receipt}` : ""}`}
              last={i === doc.payments.length - 1} />
          ))}
        </section>
      )}

      <footer className="px-4 sm:px-5 py-5" style={{ borderTop: `1px solid ${T.line}`, background: T.sunk, borderRadius: "0 0 24px 24px" }}>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <div style={t(12, 600, T.ink2)}>How to pay</div>
            <p style={t(12.5, 400, T.dim)} className="mt-1">
              Pay in the app with M-Pesa, or by paybill using {doc.unit?.code ?? doc.number} as the account number. Part payments are allowed and show on this invoice.
            </p>
          </div>
          <div>
            <div style={t(12, 600, T.ink2)}>If a penalty looks wrong</div>
            <p style={t(12.5, 400, T.dim)} className="mt-1">
              Open the charge, tap &ldquo;This isn&apos;t right&rdquo; and say why. The office has to answer in writing, and their answer is added to this invoice.
            </p>
          </div>
        </div>
        {doc.etimsReceipt && <p style={t(12, 500, T.ink2)} className="mt-4">KRA eTIMS receipt {doc.etimsReceipt}</p>}
      </footer>
    </div>
  );
};

/* -------------------------------------------------------- inside the app */
/** Fetches one invoice and shows it, with the tenant's dispute flow wired up. */
export const InvoicePanel = ({ invoiceId, demoDoc, canWaive }) => {
  const { live, toast, fail } = useApp();
  const [doc, setDoc] = useState(demoDoc ?? null);
  const [busy, setBusy] = useState(!!live && !!invoiceId);
  const [form, setForm] = useState(null);   // { penalty, mode: 'dispute' | 'waive' | 'uphold' }
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!live || !invoiceId) return;
    let alive = true;
    setBusy(true);
    api.invoice(invoiceId)
      .then((d) => alive && setDoc(d))
      .catch((e) => alive && fail(e))
      .finally(() => alive && setBusy(false));
    return () => { alive = false; };
  }, [live, invoiceId]);

  const submit = async () => {
    const { penalty, mode } = form;
    if (live) {
      try { await api.penaltyAction(penalty.id, mode, reason); } catch (e) { fail(e); return; }
    }
    // Demo mode moves the same row locally, so the flow reads the same either way.
    setDoc((d) => d && {
      ...d,
      penalties: d.penalties.map((p) => (p.id === penalty.id
        ? {
            ...p,
            status: mode === "dispute" ? "disputed" : mode === "waive" ? "waived" : "upheld",
            resolution: mode === "dispute" ? p.resolution : reason,
            evidence: {
              ...p.evidence,
              ...(mode === "dispute" ? { dispute: { at: "Today", reason } } : {}),
              ...(mode === "waive" ? { waiver: { at: "Today", reason } } : {}),
              ...(mode === "uphold" ? { answer: { at: "Today", outcome: "upheld", reason } } : {}),
            },
          }
        : p)),
      ...(mode === "waive"
        ? {
            lines: d.lines.filter((l) => l.penaltyId !== penalty.id),
            penaltyKes: Math.max(0, d.penaltyKes - penalty.amountKes),
            totalKes: Math.max(0, d.totalKes - penalty.amountKes),
          }
        : {}),
    });
    toast(mode === "dispute" ? "Sent to the estate office" : mode === "waive" ? "Penalty waived" : "Penalty upheld");
    setForm(null); setReason("");
  };

  if (busy && !doc) {
    return <Panel pad={24}><div className="k-dots" aria-label="Loading the invoice"><span /><span /><span /></div></Panel>;
  }
  if (!doc) {
    return <Panel pad={24}><p style={t(13.5, 400, T.dim)}>There is no open bill for you right now. Invoices appear here as soon as they are raised.</p></Panel>;
  }

  const TITLE = { dispute: "Tell the office what's wrong", waive: "Waive this penalty", uphold: "Uphold this penalty" };
  const HINT = {
    dispute: "The office has to answer in writing, and their answer is added to your invoice.",
    waive: "The tenant sees this reason on their invoice. If the bill is already paid it comes back as a credit.",
    uphold: "Say what you checked. This is added to the invoice next to their dispute.",
  };
  const MIN = { dispute: 10, waive: 3, uphold: 3 };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 k-noprint">
        <Btn sm kind="line" icon={Printer} onClick={() => window.print()}>Print</Btn>
        <Btn sm kind="line" icon={Download} onClick={() => window.open(`/invoice/${doc.id}`, "_blank", "noopener")}>
          Open the full invoice
        </Btn>
        {doc.etimsReceipt && <Chip tone="ok"><Check size={12} /> eTIMS {doc.etimsReceipt}</Chip>}
      </div>
      <InvoiceDocument
        doc={doc}
        canWaive={canWaive}
        onDispute={canWaive ? null : (p) => { setForm({ penalty: p, mode: "dispute" }); setReason(""); }}
        onWaive={canWaive ? (p) => { setForm({ penalty: p, mode: "waive" }); setReason(""); } : null}
        onUphold={canWaive ? (p) => { setForm({ penalty: p, mode: "uphold" }); setReason(""); } : null}
      />
      {form && (
        <Panel pad={20} className="k-rise">
          <PanelHead title={TITLE[form.mode]} note={HINT[form.mode]} />
          <p style={t(13, 500, T.ink)} className="mb-3">{form.penalty.note || "Penalty"}, {fmt(form.penalty.amountKes)}</p>
          <Field label="In your own words" area value={reason} onChange={setReason}
            placeholder={form.mode === "dispute" ? "For example: the rent left my account on the 4th, the estate received it on the 8th." : "For example: first time, and they told us in advance."} />
          {form.mode === "dispute" && <div className="grid grid-cols-3 gap-3 mt-3"><Drop label="Photo" /><Drop label="Receipt" /><Drop label="Screenshot" /></div>}
          <div className="flex flex-wrap gap-2 mt-4">
            <Btn disabled={reason.trim().length < MIN[form.mode]} onClick={submit}>
              {form.mode === "dispute" ? "Send to the office" : form.mode === "waive" ? "Waive the penalty" : "Uphold the penalty"}
            </Btn>
            <Btn kind="line" onClick={() => setForm(null)}>Cancel</Btn>
          </div>
        </Panel>
      )}
    </div>
  );
};

/** The list a tenant, an owner or the office reads: every penalty, newest first. */
export const PenaltyList = ({ items, title = "Penalties", note, staff, onAct, empty }) => {
  const [open, setOpen] = useState(null);
  if (!items.length) {
    return (
      <Panel>
        <PanelHead title={title} note={note} />
        <p style={t(13.5, 400, T.dim)}>{empty ?? "No penalties. Nothing has been charged on top of your bills."}</p>
      </Panel>
    );
  }
  return (
    <Panel pad={0} style={{ overflow: "hidden" }}>
      <div className="px-5 pt-4 pb-1"><PanelHead title={title} note={note} /></div>
      {items.map((p) => {
        const on = open === p.id;
        return (
          <div key={p.id} style={{ borderTop: `1px solid ${T.line}` }}>
            <button onClick={() => setOpen(on ? null : p.id)} aria-expanded={on}
              className="k-btn k-rowh w-full text-left flex items-start gap-3 px-5 py-3.5">
              <Lead icon={Scale} tone={PENALTY_TONE[p.status]} />
              <span className="flex-1 min-w-0">
                <span style={t(13.5, 600, T.ink)} className="block">{p.note || p.label}</span>
                <span style={t(12, 400, T.dim)} className="block">
                  {p.label}
                  {p.home ? ` · ${p.home}` : ""}
                  {staff && p.who ? ` · ${p.who}` : ""}
                  {p.when ? ` · ${p.when}` : ""}
                </span>
              </span>
              <span className="flex items-center gap-2.5 shrink-0">
                <span style={{ ...t(13.5, 600, p.status === "waived" ? T.dim : T.ink), ...num, textDecoration: p.status === "waived" ? "line-through" : "none" }}>{fmt(p.amount)}</span>
                <ChevronDown size={15} color={T.faint} style={{ transform: on ? "rotate(180deg)" : "none", transition: "transform .25s" }} />
              </span>
            </button>
            <div className={cx("k-collapse", !on && "is-gone")}>
              <div>
                <div className="px-5 pb-4 space-y-3">
                  <Chip tone={PENALTY_TONE[p.status]}>{PENALTY_WORD[p.status]}</Chip>
                  <Evidence evidence={p.evidence} />
                  {p.resolution && <p style={t(12.5, 500, T.ink2)}>Outcome: {p.resolution}</p>}
                  {onAct && (
                    <div className="flex flex-wrap gap-2">
                      {!staff && p.status === "charged" && <Btn sm kind="line" onClick={() => onAct(p, "dispute")}>This isn&apos;t right</Btn>}
                      {staff && p.status !== "waived" && <Btn sm kind="line" onClick={() => onAct(p, "waive")}>Waive it</Btn>}
                      {staff && p.status === "disputed" && <Btn sm onClick={() => onAct(p, "uphold")}>Uphold it</Btn>}
                      {p.invoiceId && <Btn sm kind="line" icon={Receipt} onClick={() => window.open(`/invoice/${p.invoiceId}`, "_blank", "noopener")}>See the invoice</Btn>}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </Panel>
  );
};

/** Bill history, with penalties called out and a link to each document. */
export const TenantBills = ({ bills }) => (
  <Panel pad={0} style={{ overflow: "hidden" }}>
    <div className="px-5 pt-4 pb-1">
      <PanelHead title="Your bills" note="Every invoice you have been sent, with what was on it" />
    </div>
    <div className="hidden sm:grid grid-cols-12 gap-3 px-5 pb-2" style={t(12, 500, T.dim)}>
      <span className="col-span-5">Bill</span><span className="col-span-2">Due</span>
      <span className="col-span-2">Penalties</span><span className="col-span-2 text-right">Total</span><span className="col-span-1" />
    </div>
    {bills.length === 0 && <p className="px-5 pb-5" style={t(13.5, 400, T.dim)}>No bills yet.</p>}
    {bills.map((b) => (
      <div key={b.id} className="grid grid-cols-12 gap-3 items-center px-5 py-3 k-rowh" style={{ borderTop: `1px solid ${T.line}` }}>
        <span className="col-span-8 sm:col-span-5 min-w-0">
          <span style={t(13.5, 600, T.ink)} className="block truncate">{b.what}</span>
          <span style={t(12, 400, T.dim)} className="block truncate">{b.number} · {LINE_LABEL[b.kind] ?? b.kind}</span>
        </span>
        <span className="hidden sm:block sm:col-span-2" style={t(12.5, 400, T.dim)}>{b.dueOn ? day(b.dueOn) : "—"}</span>
        <span className="col-span-4 sm:col-span-2">
          {b.penaltyKes ? <Chip tone="bad">{fmt(b.penaltyKes)}</Chip> : <span style={t(12.5, 400, T.faint)}>None</span>}
        </span>
        <span className="col-span-8 sm:col-span-2 text-left sm:text-right">
          <span style={{ ...t(13.5, 600, T.ink), ...num }}>{fmt(b.amount)}</span>
          <span className="block"><Chip tone={STATUS_TONE[b.status] ?? "neutral"}>{STATUS_WORD[b.status] ?? b.status}</Chip></span>
        </span>
        <span className="col-span-4 sm:col-span-1 flex justify-end">
          <button className="k-btn p-2" aria-label={`Open invoice ${b.number}`} onClick={() => window.open(`/invoice/${b.id}`, "_blank", "noopener")}>
            <Receipt size={16} color={T.ink2} />
          </button>
        </span>
      </div>
    ))}
  </Panel>
);

/** What the estate may charge, in plain words. Residents see this before they are charged. */
export const RuleBook = ({ rules, title = "The estate's penalty rules" }) => (
  <Panel>
    <PanelHead title={title} note="Agreed at the AGM. A penalty can only come from one of these, and it has to show its working." />
    {rules.length === 0 && <p style={t(13.5, 400, T.dim)}>Your estate has not published any penalty rules, so nothing can be charged on top of your bills.</p>}
    {rules.map((r, i) => (
      <div key={r.reason} className="py-3.5" style={{ borderTop: i ? `1px solid ${T.line}` : "none" }}>
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex-1 min-w-0">
            <div style={t(13.5, 600, T.ink)}>{r.label}</div>
            {r.detail && <p style={t(12.5, 400, T.dim)} className="mt-0.5">{r.detail}</p>}
          </div>
          <div className="text-right">
            <div style={{ ...t(13.5, 600, T.ink), ...num }}>{r.how}</div>
            <div style={t(11.5, 500, T.dim)}>
              {r.graceDays ? `after ${plural(r.graceDays, "day", "days")}` : "no grace period"}
              {r.capKes ? `, up to ${fmt(r.capKes)}` : ""}
            </div>
          </div>
        </div>
      </div>
    ))}
  </Panel>
);
