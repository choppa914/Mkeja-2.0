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
  Scale, FileText, Printer, Check, ChevronDown, Camera, X, ExternalLink, ShieldAlert, Receipt, Clock,
} from "lucide-react";
import { api } from "@/lib/api-client";
import {
  T, t, display, num, fmt, cx, plural, useApp, CSS, Panel, PanelHead, Btn, Chip, Item, Lead, Field,
  Seg, Drop, Insight,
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
export const InvoiceDocument = ({ doc, onDispute = null, onWaive = null, onUphold = null, canWaive = false, standalone = false }) => {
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
        {hasWhy && (
          <>
            <div className={cx("k-collapse", !on && "is-gone")}>
              <div><div className="px-4 sm:px-5 pb-4"><Evidence evidence={l.evidence} /></div></div>
            </div>
            <div className="hidden print:block px-5 pb-4"><Evidence evidence={l.evidence} /></div>
          </>
        )}
      </div>
    );
  };

  return (
    <div className={cx("k-doc", standalone && "mx-auto")} style={{ background: T.paper, borderRadius: 24, maxWidth: 860 }}>
      {standalone && <style>{CSS}</style>}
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
            <div className="mt-2.5" style={{ ...display(26), ...num }}>
              <span style={t(11, 500, T.ink, { opacity: 0.6, marginRight: 5 })}>KES</span>{doc.totalKes.toLocaleString("en-KE")}
            </div>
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

/* ---------------------------------------------------------------- the popup */
// Printing a modal would otherwise print the page behind it. The overlay is a
// direct child of .k-app, so for print we hide its siblings and let the panel
// flow down the page at full height.
const MODAL_PRINT_CSS = `
@media print {
  body { background: #fff !important }
  .k-app > *:not(.k-inv) { display: none !important }
  .k-inv { position: static !important; display: block !important; padding: 0 !important }
  .k-inv-back { display: none !important }
  .k-inv-panel { max-height: none !important; overflow: visible !important; box-shadow: none !important;
                 border-radius: 0 !important; max-width: none !important; width: 100% !important }
  .k-inv-bar { display: none !important }
}
`;

/** A bill the app already knows about, shown without leaving the screen you're on. */
const docFromBill = (b) => ({
  id: b.id,
  number: b.number,
  kind: b.kind,
  description: b.what,
  period: b.period ?? null,
  dueOn: b.dueOn ?? null,
  status: b.status,
  paidAt: b.paidAt ?? null,
  etimsReceipt: b.etims ?? null,
  totalKes: b.amount,
  chargesKes: b.amount - (b.penaltyKes ?? 0) + (b.creditKes ?? 0),
  penaltyKes: b.penaltyKes ?? 0,
  creditKes: b.creditKes ?? 0,
  lines: (b.lines?.length
    ? b.lines.map((l, i) => ({ id: `${b.id}-${i}`, kind: l.kind, description: l.description, amountKes: l.amount, evidence: null, penaltyId: null }))
    : [{ id: `${b.id}-1`, kind: b.kind, description: b.what, amountKes: b.amount - (b.penaltyKes ?? 0), evidence: null, penaltyId: null },
       ...(b.penaltyKes ? [{ id: `${b.id}-p`, kind: "penalty", description: "Estate penalty", amountKes: b.penaltyKes, evidence: null, penaltyId: null }] : [])]),
  penalties: [],
  payer: null,
  unit: null,
  issuer: null,
  payments: [],
});

/**
 * The invoice, opened over whatever you were doing. It loads the bill fresh, so
 * what you read here is what the estate office has, not what the screen behind
 * it happened to be holding.
 */
export const InvoiceModal = ({ data, close }) => {
  const { live, fail, modal } = useApp();
  const [doc, setDoc] = useState(data.doc ?? null);
  const [busy, setBusy] = useState(!doc);
  const [err, setErr] = useState(null);
  const out = modal && modal.closing;

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  useEffect(() => {
    if (doc || !data.invoiceId) { setBusy(false); return; }
    if (!live) { setBusy(false); setErr("This bill isn't in the sample data."); return; }
    let alive = true;
    api.invoice(data.invoiceId)
      .then((d) => alive && setDoc(d))
      .catch((e) => { if (alive) { setErr(e.message); fail(e); } })
      .finally(() => alive && setBusy(false));
    return () => { alive = false; };
  }, [live, data.invoiceId]);

  return (
    <div className="k-inv fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog" aria-modal="true" aria-label={doc ? `Invoice ${doc.number}` : "Invoice"}>
      <style>{MODAL_PRINT_CSS}</style>
      <div className={cx("k-inv-back absolute inset-0", out ? "k-fadeout" : "k-fadein")}
        style={{ background: "rgba(20,21,36,.55)" }} onClick={close} />
      <div className={cx("k-inv-panel relative w-full flex flex-col rounded-t-3xl sm:rounded-3xl overflow-hidden", out ? "k-out" : "k-rise")}
        style={{ background: T.paper, maxWidth: 880, maxHeight: "92vh", boxShadow: "0 30px 60px -24px rgba(20,21,40,.6)" }}>

        <div className="k-inv-bar flex items-center justify-between gap-3 px-4 sm:px-5 py-3 shrink-0"
          style={{ borderBottom: `1px solid ${T.line}`, background: T.paper }}>
          <div className="min-w-0">
            <div style={t(14.5, 600, T.ink)} className="truncate">{doc ? doc.description : "Invoice"}</div>
            <div style={t(12, 400, T.dim)} className="truncate">{doc ? doc.number : "Loading"}</div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {doc && <Btn sm kind="line" icon={Printer} onClick={() => window.print()}>Print</Btn>}
            {doc && !doc.demo && (
              <a href={`/invoice/${doc.id}`} target="_blank" rel="noopener noreferrer" aria-label="Open the invoice in a new tab"
                className="k-btn hidden sm:inline-flex items-center justify-center" style={{ width: 36, height: 36, borderRadius: 999, background: T.sunk }}>
                <ExternalLink size={15} color={T.ink2} />
              </a>
            )}
            <button className="k-btn flex items-center justify-center" aria-label="Close" onClick={close}
              style={{ width: 36, height: 36, borderRadius: 999, background: T.sunk }}>
              <X size={17} color={T.dim} />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto" style={{ background: T.stone }}>
          {busy && (
            <div className="px-5 py-10 text-center">
              <div className="k-dots inline-block" aria-label="Loading the invoice"><span /><span /><span /></div>
            </div>
          )}
          {!busy && !doc && (
            <div className="px-5 py-10 text-center">
              <p style={t(14, 600, T.ink)}>We couldn&apos;t open that invoice.</p>
              <p style={t(13, 400, T.dim)} className="mt-1">{err ?? "It may belong to another account, or it may have been cancelled."}</p>
            </div>
          )}
          {doc && (
            <div className="p-0 sm:p-4">
              <InvoiceDocument doc={doc} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------- inside the app */
/** Fetches one invoice and shows it, with the tenant's dispute flow wired up. */
export const InvoicePanel = ({ invoiceId, demoDoc, canWaive }) => {
  const { live, toast, fail, open: openModal } = useApp();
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
        <Btn sm kind="line" icon={Receipt} onClick={() => openModal("invoice", { doc })}>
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
  const { open: openModal } = useApp();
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
                      {p.invoiceId && <Btn sm kind="line" icon={Receipt} onClick={() => openModal("invoice", { invoiceId: p.invoiceId })}>See the invoice</Btn>}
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
export const TenantBills = ({ bills }) => {
  const { open: openModal, live } = useApp();
  return (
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
          <button className="k-btn p-2" aria-label={`Open invoice ${b.number}`} onClick={() => openModal("invoice", { invoiceId: b.id, doc: live ? null : docFromBill(b) })}>
            <Receipt size={16} color={T.ink2} />
          </button>
        </span>
      </div>
    ))}
  </Panel>
  );
};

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

/** Turns an invoice's penalties into the row shape the lists read. */
export const penaltiesFromDoc = (doc) =>
  (doc?.penalties ?? []).map((p) => ({
    id: p.id,
    reason: p.reason,
    label: (REASONS.find(([k]) => k === p.reason) ?? [])[1] ?? "Penalty",
    status: p.status,
    amount: p.amountKes,
    daysLate: p.daysLate,
    note: p.note,
    resolution: p.resolution,
    invoiceId: doc.id,
    when: p.evidence?.raisedOn ?? day(p.createdAt),
    evidence: p.evidence,
  }));

/* ---------------------------------------------------------------- operator */
export const REASONS = [
  ["late_rent", "Late rent"],
  ["late_service_charge", "Late service charge"],
  ["bounced_payment", "Reversed payment"],
  ["noise", "Noise"],
  ["damage", "Damage"],
  ["parking", "Parking"],
  ["waste", "Waste"],
  ["unauthorised_pet", "Unregistered pet"],
  ["other", "Something else"],
];
const REASON_OF_KIND = { noise: "noise", parking: "parking", waste: "waste", pets: "unauthorised_pet", vandalism: "damage" };

export const DEMO_RULES = [
  { reason: "late_rent", label: "Late rent charge", detail: "Rent is due on the 5th. After a 3-day grace period, KES 500 a day applies, capped at KES 5,000.", mode: "per_day", how: "KES 500 a day", graceDays: 3, capKes: 5000 },
  { reason: "late_service_charge", label: "Late service charge", detail: "A quarterly service charge unpaid 7 days after the due date attracts 2% of the bill.", mode: "percent", how: "2% of the bill", graceDays: 7, capKes: null },
  { reason: "noise", label: "Quiet hours breach", detail: "Quiet hours run from 10 PM to 6 AM. A confirmed breach is KES 2,000, after one written warning.", mode: "flat", how: "KES 2,000", graceDays: 0, capKes: null },
  { reason: "parking", label: "Parking in another bay", detail: "Using a bay you were not allotted is KES 1,000 per occasion.", mode: "flat", how: "KES 1,000", graceDays: 0, capKes: null },
  { reason: "waste", label: "Waste left in common areas", detail: "Rubbish left outside the bin store is KES 1,500, plus the cost of clearing it.", mode: "flat", how: "KES 1,500", graceDays: 0, capKes: null },
  { reason: "unauthorised_pet", label: "Unregistered pet", detail: "A pet kept without registering it is KES 3,000, waived if it is registered within 14 days.", mode: "flat", how: "KES 3,000", graceDays: 14, capKes: null },
  { reason: "bounced_payment", label: "Reversed payment", detail: "A payment reversed after the estate has receipted it is KES 1,000, to cover the bank charge.", mode: "flat", how: "KES 1,000", graceDays: 0, capKes: null },
];
export const DEMO_OPS_PENALTIES = [
  {
    id: "p1", reason: "late_rent", label: "Late rent", status: "charged", amount: 2500, daysLate: 8,
    note: "Late rent charge, 8 days late", resolution: null, when: "14 September, 9 AM", invoiceId: "demo",
    home: "B-04", estate: "Kilimani Heights", who: "Faith Adhiambo",
    evidence: {
      rule: { label: "Late rent charge", detail: DEMO_RULES[0].detail, mode: "per_day", graceDays: 3, amountKes: 500, capKes: 5000 },
      facts: [
        { label: "Bill", value: "September rent" },
        { label: "Amount", value: "KES 45,000" },
        { label: "Was due on", value: "05 Sep 2026" },
        { label: "Grace period", value: "3 days" },
        { label: "Paid on", value: "13 Sep 2026" },
        { label: "Days late", value: "8" },
      ],
      computed: "5 days past the 3-day grace period x KES 500 a day",
      sources: [{ kind: "invoice", id: "sep", label: "September rent, MK-7F21C088" }],
      raisedBy: "Automatic, from the estate late-payment rule", raisedOn: "14 Sep 2026",
    },
  },
  {
    id: "p2", reason: "noise", label: "Noise", status: "disputed", amount: 2000, daysLate: null,
    note: "Quiet hours breach, 27 September", resolution: null, when: "28 September, 9 AM", invoiceId: "demo",
    home: "B-07", estate: "Kilimani Heights", who: "Peter Njuguna",
    evidence: {
      rule: { label: "Quiet hours breach", detail: DEMO_RULES[2].detail, mode: "flat", graceDays: 0, amountKes: 2000, capKes: null },
      facts: [
        { label: "Reported by", value: "2 neighbours, B-02 and B-06" },
        { label: "Night", value: "20 Sep 2026, 11:40 PM to 1:20 AM" },
        { label: "Checked by", value: "Night guard log, gate B" },
        { label: "Warning given", value: "21 Sep 2026, first written warning" },
        { label: "Second breach", value: "27 Sep 2026, 12:10 AM" },
      ],
      computed: "Quiet hours breach, a flat charge, after one written warning",
      sources: [{ kind: "incident", id: "i1", label: "Noise report INC-4B21, block B" }],
      raisedBy: "The estate office", raisedOn: "28 Sep 2026",
      dispute: { at: "29 Sep 2026", reason: "We had a family gathering that ended at 11 PM. The noise after that was from the flat above, not ours.", paths: [] },
    },
  },
  {
    id: "p3", reason: "parking", label: "Parking", status: "waived", amount: 1000, daysLate: null,
    note: "Parking in bay 14 without permission", resolution: "First time, and the visitor was told the wrong bay by the gate.",
    when: "22 September, 11 AM", invoiceId: null, home: "C-02", estate: "Kilimani Heights", who: "Alice Wairimu",
    evidence: {
      rule: { label: "Parking in another bay", detail: DEMO_RULES[3].detail, mode: "flat", graceDays: 0, amountKes: 1000, capKes: null },
      facts: [{ label: "Bay", value: "14, allotted to B-04" }, { label: "Date", value: "18 Sep 2026" }, { label: "Photos", value: "2, from the resident" }],
      computed: "Parking in another bay, a flat charge",
      sources: [{ kind: "incident", id: "i2", label: "Parking report INC-38C0" }],
      raisedBy: "The estate office", raisedOn: "22 Sep 2026",
      waiver: { at: "23 Sep 2026", reason: "First time, and the visitor was told the wrong bay by the gate.", credited: false },
    },
  },
];

/** The office's side: charge a penalty with its evidence, and answer disputes. */
export const OpsPenalties = () => {
  const { live, fail, toast, params, go } = useApp();
  const rules = live ? (live.ops?.rules ?? []) : DEMO_RULES;
  const units = live ? (live.ops?.units ?? []) : [
    { id: "u1", code: "B-04", estate: "Kilimani Heights" }, { id: "u2", code: "B-07", estate: "Kilimani Heights" },
    { id: "u3", code: "A-11", estate: "Kilimani Heights" }, { id: "u4", code: "C-02", estate: "Riverside Gardens" },
  ];
  const [items, setItems] = useState(live ? (live.ops?.penalties ?? []) : DEMO_OPS_PENALTIES);
  const [tab, setTab] = useState(params.incident ? "new" : "all");
  const [busy, setBusy] = useState(false);
  const [act, setAct] = useState(null);      // { penalty, mode }
  const [reason, setReason] = useState("");

  // Arriving from a report carries the home and the reason across, so the
  // office never has to retype what the resident already told them.
  const [f, setF] = useState({
    unitId: params.unitId ?? units[0]?.id ?? "",
    reason: REASON_OF_KIND[params.reason] ?? (params.reason && REASONS.some(([k]) => k === params.reason) ? params.reason : "late_rent"),
    amount: "",
    note: params.title ?? "",
    facts: params.ref
      ? [{ label: "From report", value: params.ref }, { label: "Home reported", value: params.home ?? "" }, { label: "", value: "" }]
      : [{ label: "", value: "" }, { label: "", value: "" }, { label: "", value: "" }],
  });
  const rule = rules.find((r) => r.reason === f.reason);
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const setFact = (i, key) => (v) => setF((s) => ({ ...s, facts: s.facts.map((x, j) => (j === i ? { ...x, [key]: v } : x)) }));
  const cleanFacts = f.facts.filter((x) => x.label.trim() && x.value.trim());
  const unit = units.find((u) => u.id === f.unitId);
  const amountNow = Number(f.amount) || (rule && rule.mode === "flat" ? Number(String(rule.how).replace(/[^\d]/g, "")) : 0);
  const disputed = items.filter((p) => p.status === "disputed");
  const shown = items.filter((p) => tab === "all" || (tab === "disputed" ? p.status === "disputed" : true));

  const charge = async () => {
    setBusy(true);
    let made = null;
    if (live) {
      try {
        made = await api.raisePenalty({
          unitId: f.unitId, reason: f.reason, amountKes: Number(f.amount) || undefined,
          note: f.note.trim() || undefined, facts: cleanFacts, evidencePaths: [],
          incidentId: params.incident ?? undefined,
        });
      } catch (e) { setBusy(false); fail(e); return; }
    }
    setBusy(false);
    const amount = made?.amountKes ?? amountNow;
    setItems((s) => [{
      id: made?.penaltyId ?? "p" + Date.now(),
      reason: f.reason, label: (REASONS.find(([k]) => k === f.reason) ?? [])[1] ?? "Penalty",
      status: "charged", amount, daysLate: null,
      note: f.note.trim() || (rule?.label ?? "Penalty"), resolution: null, when: "Just now",
      invoiceId: made?.invoiceId ?? null, home: unit?.code ?? "", estate: unit?.estate ?? "", who: "The resident",
      evidence: {
        rule: rule ? { label: rule.label, detail: rule.detail, mode: rule.mode, graceDays: rule.graceDays, amountKes: rule.mode !== "percent" ? amount : null, capKes: rule.capKes } : null,
        facts: cleanFacts,
        computed: Number(f.amount) ? "Set by the estate office" : rule ? `${rule.label}, ${rule.how}` : "Set by the estate office",
        sources: params.ref ? [{ kind: "incident", id: params.incident, label: `Report ${params.ref}` }] : [],
        raisedBy: "The estate office", raisedOn: "Today",
      },
    }, ...s]);
    setF((s) => ({ ...s, amount: "", note: "", facts: [{ label: "", value: "" }, { label: "", value: "" }, { label: "", value: "" }] }));
    setTab("all");
    toast(`${fmt(amount)} added to ${unit?.code ?? "the home"}'s next bill`);
  };

  const answer = async () => {
    const { penalty, mode } = act;
    setBusy(true);
    if (live) {
      try { await api.penaltyAction(penalty.id, mode, reason.trim()); } catch (e) { setBusy(false); fail(e); return; }
    }
    setBusy(false);
    setItems((s) => s.map((p) => (p.id === penalty.id ? {
      ...p,
      status: mode === "waive" ? "waived" : "upheld",
      resolution: reason.trim(),
      evidence: { ...p.evidence, ...(mode === "waive" ? { waiver: { at: "Today", reason: reason.trim() } } : { answer: { at: "Today", outcome: "upheld", reason: reason.trim() } }) },
    } : p)));
    setAct(null); setReason("");
    toast(mode === "waive" ? "Penalty waived, and the tenant has been told" : "Penalty upheld, and the reason added to their invoice");
  };

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 style={display(24)}>
            {disputed.length ? `${plural(disputed.length, "penalty", "penalties")} disputed and waiting on you.` : "No penalties are in dispute."}
          </h1>
          <p style={t(13, 400, T.dim)} className="mt-1">
            Every charge quotes the rule it came from and the facts behind it. The tenant reads the same thing on their invoice.
          </p>
        </div>
        <Btn sm icon={Scale} onClick={() => setTab("new")}>Charge a penalty</Btn>
      </div>

      <Seg label="View" value={tab} onChange={setTab}
        options={[["all", `All (${items.length})`], ["disputed", `Disputed (${disputed.length})`], ["new", "Charge one"], ["rules", "The rules"]]} />

      <div key={tab} className="k-page space-y-5">
        {tab === "new" && (
          <div className="grid lg:grid-cols-12 gap-5 items-start">
            <Panel className="lg:col-span-7" pad={24}>
              <PanelHead title="Charge a penalty" note="Nothing is charged without a rule and the facts you checked. Both go onto the tenant's invoice." />
              {params.ref && (
                <div className="mb-4 p-3" style={{ background: T.skySoft, borderRadius: 14 }}>
                  <div style={t(12, 600, T.sky)}>From report {params.ref}</div>
                  <p style={t(13, 400, T.ink)} className="mt-0.5">{params.title}</p>
                </div>
              )}
              <div className="space-y-4">
                <label className="block">
                  <span style={t(12.5, 500, T.ink2)} className="block mb-1.5">Which home?</span>
                  <select value={f.unitId} onChange={(e) => set("unitId")(e.target.value)} className="w-full outline-none"
                    style={{ ...t(14, 400, T.ink), background: T.sunk, borderRadius: 14, padding: "11px 14px", border: "none" }}>
                    {units.map((u) => <option key={u.id} value={u.id}>{u.code} — {u.estate}</option>)}
                  </select>
                </label>
                <div>
                  <span style={t(12.5, 500, T.ink2)} className="block mb-2">What for?</span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {REASONS.map(([k, l]) => {
                      const on = f.reason === k;
                      return (
                        <button key={k} onClick={() => set("reason")(k)} aria-pressed={on}
                          className="k-btn text-left px-3 py-2" style={{ borderRadius: 12, background: on ? T.night : T.sunk, ...t(12.5, 600, on ? "#fff" : T.ink2) }}>{l}</button>
                      );
                    })}
                  </div>
                </div>
                {rule ? (
                  <div className="p-3.5" style={{ background: T.sunk, borderRadius: 16 }}>
                    <div className="flex items-center gap-1.5" style={t(12, 600, T.ink2)}><Scale size={13} /> {rule.label}</div>
                    <p style={t(12.5, 400, T.ink2)} className="mt-1">{rule.detail}</p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2" style={t(11.5, 500, T.dim)}>
                      <span>{rule.how}</span>
                      {rule.graceDays > 0 && <span>{plural(rule.graceDays, "day", "days")} of grace</span>}
                      {rule.capKes && <span>capped at {fmt(rule.capKes)}</span>}
                    </div>
                  </div>
                ) : (
                  <p style={t(12.5, 500, T.murram)}>Your estate has no rule for this. You can still charge it, but say why and set the amount yourself.</p>
                )}
                <Field label={`Amount in KES${rule ? ", or leave it blank to use the rule" : ""}`} type="number" value={f.amount} onChange={set("amount")}
                  placeholder={rule ? String(rule.how).replace(/[^\d]/g, "") || "2000" : "2000"} />
                <Field label="What the tenant will see on the line" value={f.note} onChange={set("note")}
                  placeholder={rule?.label ?? "Quiet hours breach, 27 September"} />
                <div>
                  <span style={t(12.5, 500, T.ink2)} className="block mb-1.5">The facts you checked</span>
                  <p style={t(12, 400, T.dim)} className="mb-2">These appear on the invoice as the evidence. Write them so a stranger could follow them.</p>
                  <div className="space-y-2">
                    {f.facts.map((x, i) => (
                      <div key={i} className="grid grid-cols-5 gap-2">
                        <input value={x.label} onChange={(e) => setFact(i, "label")(e.target.value)} placeholder="Reported by" aria-label={`Fact ${i + 1} label`}
                          className="col-span-2 outline-none" style={{ ...t(13, 500, T.ink), background: T.sunk, borderRadius: 12, padding: "9px 12px", border: "none" }} />
                        <input value={x.value} onChange={(e) => setFact(i, "value")(e.target.value)} placeholder="2 neighbours, B-02 and B-06" aria-label={`Fact ${i + 1} value`}
                          className="col-span-3 outline-none" style={{ ...t(13, 400, T.ink), background: T.sunk, borderRadius: 12, padding: "9px 12px", border: "none" }} />
                      </div>
                    ))}
                  </div>
                  <button onClick={() => setF((s) => ({ ...s, facts: [...s.facts, { label: "", value: "" }] }))}
                    className="k-btn inline-flex items-center gap-1 mt-2" style={t(12, 600, T.jac)}>Add another fact</button>
                </div>
                <div className="grid grid-cols-3 gap-3"><Drop label="Photo" /><Drop label="Log" /><Drop label="Warning" /></div>
                <div className="p-3" style={{ background: T.lightSoft, borderRadius: 14 }}>
                  <p style={t(12.5, 500, T.lightDk)}>
                    This goes on the home&apos;s next open bill, so the tenant pays once. If there is no open bill, it becomes its own invoice due in seven days.
                  </p>
                </div>
                <Btn full icon={Scale} disabled={!f.unitId || cleanFacts.length === 0 || (!rule && !Number(f.amount)) || busy} onClick={charge}>
                  {busy ? "Charging…" : "Charge it and bill it"}
                </Btn>
                {cleanFacts.length === 0 && <p style={t(12, 500, T.murram)}>Add at least one fact. A charge without evidence is not one a tenant can answer.</p>}
              </div>
            </Panel>
            <div className="lg:col-span-5 space-y-5">
              <Panel pad={22}>
                <PanelHead title="What the tenant will see" note="This is the line and the evidence, as it appears on their invoice" />
                <div className="p-3.5" style={{ background: T.murramSoft, borderRadius: 16 }}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div style={t(13.5, 600, T.ink)}>{f.note.trim() || rule?.label || "Penalty"}</div>
                      <div style={t(12, 400, T.dim)}>Penalty</div>
                    </div>
                    <span style={{ ...t(14, 600, T.ink), ...num }}>{amountNow ? fmt(amountNow) : "—"}</span>
                  </div>
                </div>
                <div className="mt-3">
                  <Evidence tight evidence={{
                    rule: rule ? { label: rule.label, detail: rule.detail, mode: rule.mode, graceDays: rule.graceDays, amountKes: rule.mode !== "percent" ? amountNow : null, capKes: rule.capKes } : null,
                    facts: cleanFacts,
                    computed: Number(f.amount) ? "Set by the estate office" : rule ? `${rule.label}, ${rule.how}` : undefined,
                    raisedBy: "The estate office", raisedOn: "Today",
                  }} />
                </div>
              </Panel>
              <Panel pad={22}>
                <PanelHead title="Before you charge" />
                <Insight>A charge a tenant can follow is one they pay. A charge they cannot follow is one they dispute, and a dispute costs more to answer than the penalty is worth.</Insight>
                <Insight last>For a repeat breach, name the first warning in the facts. Without it the charge looks like it came out of nowhere.</Insight>
              </Panel>
            </div>
          </div>
        )}

        {(tab === "all" || tab === "disputed") && (
          <>
            {act ? (
              <Panel pad={22} className="k-rise">
                <PanelHead title={act.mode === "waive" ? "Waive this penalty" : "Uphold this penalty"}
                  note={act.mode === "waive" ? "The tenant sees this reason on their invoice. If the bill is already paid it comes back as a credit on the next one." : "Say what you checked. It is added to the invoice next to their dispute."} />
                <p style={t(13, 500, T.ink)} className="mb-3">{act.penalty.note || act.penalty.label}, {fmt(act.penalty.amount)}, {act.penalty.home}</p>
                {act.penalty.evidence?.dispute?.reason && (
                  <div className="p-3 mb-3" style={{ background: T.lightSoft, borderRadius: 14 }}>
                    <div style={t(12, 600, T.lightDk)}>What they said</div>
                    <p style={t(13, 400, T.ink)} className="mt-0.5">{act.penalty.evidence.dispute.reason}</p>
                  </div>
                )}
                <Field label="Your reason" area value={reason} onChange={setReason}
                  placeholder={act.mode === "waive" ? "First time, and they told us in advance." : "The guard's log puts the noise at their door at 12:10 AM, after a written warning on the 21st."} />
                <div className="flex flex-wrap gap-2 mt-4">
                  <Btn disabled={reason.trim().length < 3 || busy} onClick={answer}>{act.mode === "waive" ? "Waive it" : "Uphold it"}</Btn>
                  <Btn kind="line" onClick={() => { setAct(null); setReason(""); }}>Cancel</Btn>
                </div>
              </Panel>
            ) : null}
            <PenaltyList
              items={shown} staff title={tab === "disputed" ? "Disputed penalties" : "Every penalty"}
              note={tab === "disputed" ? "Each of these needs an answer in writing" : "Newest first, with the evidence behind each one"}
              empty={tab === "disputed" ? "Nothing is in dispute." : "Nothing has been charged."}
              onAct={(p, mode) => { setAct({ penalty: p, mode }); setReason(""); }} />
          </>
        )}

        {tab === "rules" && (
          <div className="grid lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7"><RuleBook rules={rules} title="What the estate may charge" /></div>
            <Panel className="lg:col-span-5" pad={22}>
              <PanelHead title="Why the rules live here" />
              <p style={t(13.5, 400, T.ink2)}>
                A penalty can only come from one of these rules, and the charge saves a copy of the rule as it stood that day. If the AGM changes a rule later, an old charge still shows the wording the tenant was held to.
              </p>
              <p style={t(13.5, 400, T.ink2)} className="mt-3">
                Late rent and late service charge are applied by the nightly job, not by hand, so nobody is charged because someone remembered and nobody is let off because someone forgot.
              </p>
            </Panel>
          </div>
        )}
      </div>
    </div>
  );
};
