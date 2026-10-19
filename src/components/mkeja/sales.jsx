"use client";

/* ==========================================================================
   Sales: the other half of the operator's business.

   Letting a home earns rent every month. Selling one earns a booking fee that
   holds it, a deposit that commits the buyer, and the balance that closes it.
   Each of those is a plain invoice, so the money arrives through the same
   M-Pesa and eTIMS path as rent, and the pipeline follows the money rather
   than the other way round: the two "paid" stages cannot be clicked, only
   earned.
   ========================================================================== */

import React, { useState } from "react";
import {
  Handshake, Building2, Receipt, Check, Plus, Phone, Mail, BadgeCheck, Home, Landmark, Trees, Store, Clock,
} from "lucide-react";
import { api } from "@/lib/api-client";
import {
  T, t, display, num, fmt, short, plural, useApp, Panel, PanelHead, OpsHead, Ticker, Chip, Btn, Seg, Lead,
  Item, Money, Bar, Field, Figures, Timeline, StageDots, Insight, Sheet,
} from "./ui";
import { BuyerOnboarding, DealVetting, saleBillDoc } from "./onboarding";

export const STAGES = ["enquiry", "viewing", "reserved", "booking_paid", "deposit_paid", "agreement", "completed"];
const STAGE_LABEL = {
  enquiry: "Enquiry", viewing: "Viewing", reserved: "Reserved", booking_paid: "Booking paid",
  deposit_paid: "Deposit paid", agreement: "Sale agreement", completed: "Completed", cancelled: "Cancelled",
};
const STAGE_STEPS = STAGES.map((k) => STAGE_LABEL[k]);
const NEXT_WORD = {
  enquiry: "Book a viewing", viewing: "Reserve it", reserved: "Booking fee paid",
  booking_paid: "Deposit paid", deposit_paid: "Send the agreement", agreement: "Complete the sale",
};
// The two paid stages are earned, not clicked. The database refuses them until
// the invoice is settled, and the UI says so rather than offering a dead button.
const EARNED = { reserved: "booking_fee", booking_paid: "deposit" };
const BILL_LABEL = { booking_fee: "Booking fee", deposit: "Deposit", sale_balance: "Balance of the price" };
const BILL_WHY = {
  booking_fee: "Holds the home while the paperwork is prepared.",
  deposit: "Commits the buyer. Usually a tenth of the price.",
  sale_balance: "Everything left after the deposit, on completion.",
};
const KIND_ICON = { apartment: Building2, maisonette: Home, townhouse: Home, bungalow: Home, plot: Trees, commercial: Store };
const PROP_TONE = { live: "ok", reserved: "due", sold: "neutral", removed: "neutral" };
const PROP_WORD = { live: "Available", reserved: "Reserved", sold: "Sold", removed: "Withdrawn" };
const SOURCES = [["online", "Online"], ["walk_in", "Walk-in"], ["referral", "Referral"], ["agent", "Agent"], ["repeat_buyer", "Repeat buyer"]];
const day = (iso) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : null);

/* --------------------------------------------------------------- demo data */
const DEMO_PROPERTIES = [
  { id: "sp1", name: "Kilimani Heights, B-12", kind: "apartment", beds: "2 bed", area: "Kilimani", sizeSqm: 96, price: 12_800_000, bookingFee: 100_000, depositPct: 10, status: "reserved", handoverOn: "2026-12-01" },
  { id: "sp2", name: "Riverside Gardens, C-02", kind: "maisonette", beds: "4 bed", area: "Riverside", sizeSqm: 210, price: 28_500_000, bookingFee: 250_000, depositPct: 15, status: "live", handoverOn: null },
  { id: "sp3", name: "Ngong View, plot 17", kind: "plot", beds: "—", area: "Ngong Road", sizeSqm: 500, price: 6_500_000, bookingFee: 50_000, depositPct: 20, status: "live", handoverOn: null },
  { id: "sp4", name: "Kilimani Heights, A-03", kind: "apartment", beds: "1 bed", area: "Kilimani", sizeSqm: 58, price: 7_900_000, bookingFee: 75_000, depositPct: 10, status: "sold", handoverOn: "2026-08-15" },
  { id: "sp5", name: "Riverside Gardens, shop 2", kind: "commercial", beds: "—", area: "Riverside", sizeSqm: 74, price: 9_400_000, bookingFee: 100_000, depositPct: 10, status: "live", handoverOn: null },
];
const deal = (o) => {
  const paid = o.bills.filter((b) => b.status === "paid").reduce((s, b) => s + b.amount, 0);
  const awaiting = o.bills.filter((b) => b.status !== "paid").reduce((s, b) => s + b.amount, 0);
  const raised = new Set(o.bills.map((b) => b.kind));
  return {
    ...o,
    stageLabel: STAGE_LABEL[o.stage],
    st: Math.max(0, STAGES.indexOf(o.stage)),
    open: o.stage !== "completed" && o.stage !== "cancelled",
    commission: Math.round((o.price * o.commissionPct) / 100),
    paid, awaiting,
    balance: Math.max(0, o.price - paid),
    progress: Math.min(100, Math.round((paid / o.price) * 100)),
    canBill: ["booking_fee", "deposit", "sale_balance"].filter((k) => !raised.has(k)),
  };
};
const DEMO_DEALS = [
  deal({
    id: "d1", ref: "DL-91A2", buyer: "Wanjiku Mbatia", phone: "0722 884 110", email: "wanjiku@example.com",
    source: "referral", sourceLabel: "Referral", stage: "deposit_paid", price: 12_800_000, bookingFee: 100_000,
    deposit: 1_280_000, commissionPct: 1.5, expectedClose: "2026-11-28", age: "2 days",
    property: { id: "sp1", name: "Kilimani Heights, B-12", beds: "2 bed", area: "Kilimani", kind: "apartment" },
    note: "Cash buyer, no mortgage. Wants handover before the December holidays.",
    bills: [
      { id: "b1", kind: "booking_fee", label: "Booking fee", amount: 100_000, dueOn: "2026-09-12", status: "paid", paidAt: "2026-09-11" },
      { id: "b2", kind: "deposit", label: "Deposit", amount: 1_280_000, dueOn: "2026-09-26", status: "paid", paidAt: "2026-09-24" },
    ],
    events: [
      ["2 days ago", "Deposit of KES 1,280,000 received.", "ok"],
      ["19 days ago", "Booking fee of KES 100,000 received.", "ok"],
      ["21 days ago", "Reserved after a second viewing.", "neutral"],
      ["26 days ago", "Enquiry from Wanjiku Mbatia opened on Kilimani Heights, B-12.", "neutral"],
    ],
  }),
  deal({
    id: "d2", ref: "DL-4F70", buyer: "Samuel Kiprono", phone: "0733 220 907", email: null,
    source: "online", sourceLabel: "Online", stage: "reserved", price: 28_500_000, bookingFee: 250_000,
    deposit: 4_275_000, commissionPct: 1.5, expectedClose: "2027-02-01", age: "4 days",
    property: { id: "sp2", name: "Riverside Gardens, C-02", beds: "4 bed", area: "Riverside", kind: "maisonette" },
    note: "Mortgage with Equity, pre-approval letter received.",
    bills: [{ id: "b3", kind: "booking_fee", label: "Booking fee", amount: 250_000, dueOn: "2026-10-03", status: "unpaid", paidAt: null }],
    events: [
      ["4 days ago", "Booking fee of KES 250,000 raised.", "due"],
      ["5 days ago", "Reserved after viewing on Saturday.", "neutral"],
      ["12 days ago", "Enquiry from Samuel Kiprono opened on Riverside Gardens, C-02.", "neutral"],
    ],
  }),
  deal({
    id: "d3", ref: "DL-2B18", buyer: "Amina Hassan", phone: "0701 553 224", email: "amina@example.com",
    source: "walk_in", sourceLabel: "Walk-in", stage: "viewing", price: 6_500_000, bookingFee: 50_000,
    deposit: 1_300_000, commissionPct: 2, expectedClose: null, age: "1 day",
    property: { id: "sp3", name: "Ngong View, plot 17", beds: "—", area: "Ngong Road", kind: "plot" },
    note: "Wants to see the title and the survey map before reserving.",
    bills: [],
    events: [["1 day ago", "Viewing booked for Saturday, 10 AM.", "neutral"], ["3 days ago", "Walked into the office asking about plots.", "neutral"]],
  }),
  deal({
    id: "d4", ref: "DL-77C5", buyer: "Joseph Ndirangu", phone: "0711 907 442", email: null,
    source: "agent", sourceLabel: "Agent", stage: "enquiry", price: 9_400_000, bookingFee: 100_000,
    deposit: 940_000, commissionPct: 1.5, expectedClose: null, age: "6 hours",
    property: { id: "sp5", name: "Riverside Gardens, shop 2", beds: "—", area: "Riverside", kind: "commercial" },
    note: "Looking for retail space for a pharmacy.",
    bills: [],
    events: [["6 hours ago", "Enquiry from Joseph Ndirangu opened on Riverside Gardens, shop 2.", "neutral"]],
  }),
  deal({
    id: "d5", ref: "DL-08EE", buyer: "Grace Njoroge", phone: "0722 111 222", email: "grace@example.com",
    source: "repeat_buyer", sourceLabel: "Repeat buyer", stage: "completed", price: 7_900_000, bookingFee: 75_000,
    deposit: 790_000, commissionPct: 1.5, expectedClose: "2026-08-15", age: "46 days",
    property: { id: "sp4", name: "Kilimani Heights, A-03", beds: "1 bed", area: "Kilimani", kind: "apartment" },
    note: "Her third purchase through IHS. Now let out as a rental.",
    bills: [
      { id: "b4", kind: "booking_fee", label: "Booking fee", amount: 75_000, dueOn: "2026-06-04", status: "paid", paidAt: "2026-06-03" },
      { id: "b5", kind: "deposit", label: "Deposit", amount: 790_000, dueOn: "2026-06-20", status: "paid", paidAt: "2026-06-19" },
      { id: "b6", kind: "sale_balance", label: "Balance", amount: 7_035_000, dueOn: "2026-08-14", status: "paid", paidAt: "2026-08-12" },
    ],
    events: [
      ["46 days ago", "Sale completed and handed over.", "ok"],
      ["49 days ago", "Balance of KES 7,035,000 received.", "ok"],
      ["103 days ago", "Deposit of KES 790,000 received.", "ok"],
    ],
  }),
];
const demoSales = () => {
  const list = DEMO_DEALS;
  const live = list.filter((d) => d.open);
  const won = list.filter((d) => d.stage === "completed");
  const kindPaid = (k) => list.reduce((s, d) => s + d.bills.filter((b) => b.kind === k && b.status === "paid").reduce((x, b) => x + b.amount, 0), 0);
  return {
    properties: DEMO_PROPERTIES,
    deals: list,
    stages: STAGES.map((k) => ({ key: k, label: STAGE_LABEL[k], count: list.filter((d) => d.stage === k).length })),
    summary: {
      pipelineKes: live.reduce((s, d) => s + d.price, 0),
      wonKes: won.reduce((s, d) => s + d.price, 0),
      collectedKes: list.reduce((s, d) => s + d.paid, 0),
      awaitingKes: live.reduce((s, d) => s + d.awaiting, 0),
      bookingFeesKes: kindPaid("booking_fee"),
      depositsKes: kindPaid("deposit"),
      commissionKes: live.reduce((s, d) => s + d.commission, 0),
      liveDeals: live.length, wonDeals: won.length,
      available: DEMO_PROPERTIES.filter((p) => p.status === "live").length,
      reserved: DEMO_PROPERTIES.filter((p) => p.status === "reserved").length,
      sold: DEMO_PROPERTIES.filter((p) => p.status === "sold").length,
    },
  };
};

/* --------------------------------------------------------------- the bills */
const Bills = ({ d, onRaise, busy }) => {
  const { open } = useApp();
  return (
  <div>
    <h3 style={t(13, 600, T.ink)} className="mb-2">Money on this sale</h3>
    <div className="grid gap-px overflow-hidden" style={{ background: T.line, borderRadius: 16 }}>
      {[["Agreed price", d.price, T.ink], ["Paid so far", d.paid, T.sage], ["Raised, not paid", d.awaiting, d.awaiting ? T.lightDk : T.dim], ["Still to bill", Math.max(0, d.balance - d.awaiting), T.ink2]].map(([l, v, c]) => (
        <div key={l} className="p-3" style={{ background: T.paper }}>
          <div style={t(11.5, 500, T.dim)}>{l}</div>
          <div style={{ ...t(14, 600, c), ...num }} className="mt-0.5">{short(v)}</div>
        </div>
      ))}
    </div>
    <div className="mt-3"><Bar pct={d.progress} color={d.progress === 100 ? T.sage : T.night} /></div>
    <p style={t(12, 400, T.dim)} className="mt-1.5">{d.progress}% of the price is in. {d.progress === 100 ? "Nothing left to collect." : `${fmt(d.balance)} to go.`}</p>

    {d.bills.length > 0 && (
      <div className="mt-4">
        {d.bills.map((b, i) => (
          <Item key={b.id} onClick={() => open("pdf", { doc: saleBillDoc(d, b) })} lead={<Lead icon={b.status === "paid" ? Check : Receipt} tone={b.status === "paid" ? "ok" : "due"} />}
            title={`${BILL_LABEL[b.kind] ?? b.label}, ${fmt(b.amount)}`}
            detail={b.status === "paid" ? `Paid${b.paidAt ? ` ${day(b.paidAt)}` : ""}` : `Due ${day(b.dueOn) ?? "on issue"}, unpaid`}
            last={i === d.bills.length - 1}
            right={b.status === "paid" ? <Chip tone="ok">Paid</Chip> : <Chip tone="due">Awaiting payment</Chip>} />
        ))}
      </div>
    )}

    {d.open && d.canBill.length > 0 && (
      <div className="mt-4">
        <div style={t(12.5, 500, T.ink2)} className="mb-2">Raise the next bill</div>
        <div className="grid sm:grid-cols-3 gap-2">
          {d.canBill.map((k) => {
            const amount = k === "booking_fee" ? d.bookingFee : k === "deposit" ? d.deposit : Math.max(0, d.balance - d.awaiting);
            return (
              <button key={k} onClick={() => onRaise(k, amount)} disabled={busy || amount <= 0}
                className="k-btn text-left p-3" style={{ borderRadius: 16, background: T.sunk, opacity: amount <= 0 ? 0.4 : 1 }}>
                <div style={t(12.5, 600, T.ink)}>{BILL_LABEL[k]}</div>
                <div style={{ ...t(14, 600, T.ink), ...num }} className="mt-0.5">{fmt(amount)}</div>
                <div style={t(11.5, 400, T.dim)} className="mt-1">{BILL_WHY[k]}</div>
              </button>
            );
          })}
        </div>
      </div>
    )}
  </div>
  );
};

/* ---------------------------------------------------------------- new forms */
const NewDeal = ({ properties, close, onDone }) => {
  const { live, fail, toast } = useApp();
  const open = properties.filter((p) => p.status === "live");
  const [f, setF] = useState({ propertyId: open[0]?.id ?? "", buyerName: "", buyerPhone: "", buyerEmail: "", source: "online", note: "" });
  const [busy, setBusy] = useState(false);
  const prop = properties.find((p) => p.id === f.propertyId);
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));

  const create = async () => {
    setBusy(true);
    let made = null;
    if (live) {
      try {
        made = await api.createDeal({
          propertyId: f.propertyId, buyerName: f.buyerName.trim(),
          buyerPhone: f.buyerPhone.trim() || undefined, buyerEmail: f.buyerEmail.trim() || undefined,
          source: f.source, note: f.note.trim() || undefined,
        });
      } catch (e) { setBusy(false); fail(e); return; }
    }
    setBusy(false);
    onDone(deal({
      id: made?.id ?? "d" + Date.now(),
      ref: `DL-${Math.random().toString(16).slice(2, 6).toUpperCase()}`,
      buyer: f.buyerName.trim(), phone: f.buyerPhone.trim() || null, email: f.buyerEmail.trim() || null,
      source: f.source, sourceLabel: (SOURCES.find(([k]) => k === f.source) ?? [])[1] ?? f.source,
      stage: "enquiry", price: prop.price, bookingFee: prop.bookingFee,
      deposit: Math.round((prop.price * prop.depositPct) / 100), commissionPct: 1.5,
      expectedClose: null, age: "just now",
      property: { id: prop.id, name: prop.name, beds: prop.beds, area: prop.area, kind: prop.kind },
      note: f.note.trim() || null, bills: [],
      events: [["Just now", `Enquiry from ${f.buyerName.trim()} opened on ${prop.name}.`, "neutral"]],
    }));
    close();
    toast(`Deal opened for ${f.buyerName.trim()}`);
  };

  return (
    <Sheet title="Open a deal" onClose={close}>
      {open.length === 0 ? (
        <p style={t(13.5, 400, T.dim)}>Every property on your books is reserved or sold. Add one first.</p>
      ) : (
        <div className="space-y-4">
          <label className="block">
            <span style={t(12.5, 500, T.ink2)} className="block mb-1.5">Which property?</span>
            <select value={f.propertyId} onChange={(e) => set("propertyId")(e.target.value)} className="w-full outline-none"
              style={{ ...t(14, 400, T.ink), background: T.sunk, borderRadius: 14, padding: "11px 14px", border: "none" }}>
              {open.map((p) => <option key={p.id} value={p.id}>{p.name} — {fmt(p.price)}</option>)}
            </select>
          </label>
          {prop && (
            <div className="grid grid-cols-3 gap-3 p-3" style={{ background: T.sunk, borderRadius: 16 }}>
              {[["Price", short(prop.price)], ["Booking fee", short(prop.bookingFee)], ["Deposit", `${prop.depositPct}%`]].map(([a, b]) => (
                <div key={a}><div style={t(11.5, 500, T.dim)}>{a}</div><div style={{ ...t(13.5, 600, T.ink), ...num }}>{b}</div></div>
              ))}
            </div>
          )}
          <Field label="Buyer's name" value={f.buyerName} onChange={set("buyerName")} placeholder="Wanjiku Mbatia" />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Phone" value={f.buyerPhone} onChange={set("buyerPhone")} type="tel" placeholder="0722 884 110" />
            <Field label="Email" value={f.buyerEmail} onChange={set("buyerEmail")} placeholder="Optional" />
          </div>
          <div>
            <span style={t(12.5, 500, T.ink2)} className="block mb-1.5">Where did they come from?</span>
            <Seg soft label="Lead source" value={f.source} onChange={set("source")} options={SOURCES} />
          </div>
          <Field label="Anything worth remembering" area value={f.note} onChange={set("note")} placeholder="Cash buyer, wants handover before December." />
          <Btn full icon={Handshake} disabled={!f.propertyId || f.buyerName.trim().length < 2 || busy} onClick={create}>
            {busy ? "Opening…" : "Open the deal"}
          </Btn>
        </div>
      )}
    </Sheet>
  );
};

const NewProperty = ({ close, onDone }) => {
  const { live, fail, toast } = useApp();
  const [f, setF] = useState({ name: "", kind: "apartment", beds: "2 bed", price: "", bookingFee: "", depositPct: "10", area: "", sizeSqm: "" });
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const ready = f.name.trim().length >= 2 && Number(f.price) > 0;

  const add = async () => {
    setBusy(true);
    let made = null;
    const body = {
      name: f.name.trim(), kind: f.kind, beds: f.beds, priceKes: Number(f.price),
      bookingFeeKes: Number(f.bookingFee) || 0, depositPct: Number(f.depositPct) || 10,
      area: f.area.trim(), sizeSqm: Number(f.sizeSqm) || undefined,
    };
    if (live) { try { made = await api.addProperty(body); } catch (e) { setBusy(false); fail(e); return; } }
    setBusy(false);
    onDone({
      id: made?.id ?? "sp" + Date.now(), name: body.name, kind: body.kind, beds: body.beds,
      area: body.area, sizeSqm: body.sizeSqm ?? null, price: body.priceKes,
      bookingFee: body.bookingFeeKes, depositPct: body.depositPct, status: "live", handoverOn: null,
    });
    close();
    toast(`${body.name} is on the sales book`);
  };

  return (
    <Sheet title="Add a property for sale" onClose={close}>
      <div className="space-y-4">
        <Field label="What is it?" value={f.name} onChange={set("name")} placeholder="Kilimani Heights, B-12" />
        <div>
          <span style={t(12.5, 500, T.ink2)} className="block mb-1.5">Type</span>
          <Seg soft label="Property type" value={f.kind} onChange={set("kind")}
            options={[["apartment", "Apartment"], ["maisonette", "Maisonette"], ["plot", "Plot"], ["commercial", "Commercial"]]} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Bedrooms" value={f.beds} onChange={set("beds")} placeholder="2 bed" />
          <Field label="Area" value={f.area} onChange={set("area")} placeholder="Kilimani" />
        </div>
        <Field label="Asking price, KES" type="number" value={f.price} onChange={set("price")} placeholder="12800000" />
        <div className="grid grid-cols-3 gap-3">
          <Field label="Booking fee" type="number" value={f.bookingFee} onChange={set("bookingFee")} placeholder="100000" />
          <Field label="Deposit %" type="number" value={f.depositPct} onChange={set("depositPct")} />
          <Field label="Size, m²" type="number" value={f.sizeSqm} onChange={set("sizeSqm")} />
        </div>
        <p style={t(12.5, 400, T.dim)}>
          The booking fee holds the home while the paperwork is prepared. The deposit is worked out from the price when a deal is opened.
        </p>
        <Btn full icon={Plus} disabled={!ready || busy} onClick={add}>{busy ? "Adding…" : "Add to the sales book"}</Btn>
      </div>
    </Sheet>
  );
};

/* -------------------------------------------------------------- the screen */
export const OpsSales = () => {
  const { live, fail, toast } = useApp();
  const initial = live ? (live.ops?.sales ?? { properties: [], deals: [], stages: [], summary: {} }) : demoSales();
  const [deals, setDeals] = useState(initial.deals);
  const [properties, setProperties] = useState(initial.properties);
  const [tab, setTab] = useState("pipeline");
  const [stage, setStage] = useState("live");
  const [openId, setOpenId] = useState(initial.deals[0]?.id ?? null);
  const [sheet, setSheet] = useState(null);
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");

  const liveDeals = deals.filter((d) => d.open);
  const won = deals.filter((d) => d.stage === "completed");
  const kindPaid = (k) => deals.reduce((s, d) => s + d.bills.filter((b) => b.kind === k && b.status === "paid").reduce((x, b) => x + b.amount, 0), 0);
  const S = {
    pipelineKes: liveDeals.reduce((s, d) => s + d.price, 0),
    wonKes: won.reduce((s, d) => s + d.price, 0),
    collectedKes: deals.reduce((s, d) => s + d.paid, 0),
    awaitingKes: liveDeals.reduce((s, d) => s + d.awaiting, 0),
    bookingFeesKes: kindPaid("booking_fee"),
    depositsKes: kindPaid("deposit"),
    commissionKes: liveDeals.reduce((s, d) => s + d.commission, 0),
  };
  const shown = deals.filter((d) => (stage === "live" ? d.open : stage === "all" ? true : d.stage === stage));
  const sel = shown.find((d) => d.id === openId) ?? shown[0];

  const advance = async (d) => {
    setBusy(true);
    if (live) { try { await api.dealAction(d.id, "advance"); } catch (e) { setBusy(false); fail(e); return; } }
    setBusy(false);
    const next = STAGES[Math.min(STAGES.length - 1, d.st + 1)];
    setDeals((s) => s.map((x) => (x.id === d.id ? deal({ ...x, stage: next, events: [["Just now", `Moved to ${STAGE_LABEL[next].toLowerCase()}.`, "neutral"], ...x.events] }) : x)));
    if (next === "completed") {
      setProperties((s) => s.map((p) => (p.id === d.property?.id ? { ...p, status: "sold" } : p)));
    } else if (["reserved", "booking_paid", "deposit_paid", "agreement"].includes(next)) {
      setProperties((s) => s.map((p) => (p.id === d.property?.id ? { ...p, status: "reserved" } : p)));
    }
    toast(`${d.buyer} moved to ${STAGE_LABEL[next].toLowerCase()}`);
  };

  const raise = async (d, kind, amount) => {
    setBusy(true);
    if (live) { try { await api.raiseDealBill(d.id, kind); } catch (e) { setBusy(false); fail(e); return; } }
    setBusy(false);
    setDeals((s) => s.map((x) => (x.id === d.id ? deal({
      ...x,
      bills: [...x.bills, { id: "b" + Date.now(), kind, label: BILL_LABEL[kind], amount, dueOn: null, status: "unpaid", paidAt: null }],
      events: [["Just now", `${BILL_LABEL[kind]} of ${fmt(amount)} raised.`, "due"], ...x.events],
    }) : x)));
    toast(`${BILL_LABEL[kind]} of ${fmt(amount)} raised, and the buyer has been texted`);
  };

  const drop = async (d) => {
    setBusy(true);
    if (live) { try { await api.dealAction(d.id, "cancel", reason.trim()); } catch (e) { setBusy(false); fail(e); return; } }
    setBusy(false);
    setDeals((s) => s.map((x) => (x.id === d.id ? deal({ ...x, stage: "cancelled", lostReason: reason.trim(), events: [["Just now", `Cancelled: ${reason.trim()}`, "bad"], ...x.events] }) : x)));
    setProperties((s) => s.map((p) => (p.id === d.property?.id && p.status === "reserved" ? { ...p, status: "live" } : p)));
    setCancelling(false); setReason("");
    toast("Deal cancelled and any unpaid bills voided");
  };

  return (
    <div className="space-y-5">
      <OpsHead
        title={liveDeals.length ? `${short(S.pipelineKes)} in the pipeline across ${plural(liveDeals.length, "live deal", "live deals")}.` : "No live deals right now."}
        sub={`${plural(properties.filter((p) => p.status === "live").length, "property", "properties")} available, ${properties.filter((p) => p.status === "reserved").length} reserved, ${properties.filter((p) => p.status === "sold").length} sold.`}
        action={<div className="flex gap-2"><Btn sm kind="line" icon={Plus} onClick={() => setSheet("property")}>Add a property</Btn><Btn sm icon={Handshake} onClick={() => setSheet("deal")}>Open a deal</Btn></div>} />

      <Ticker items={[
        ["Pipeline", short(S.pipelineKes), `${liveDeals.length} live`],
        ["Collected", short(S.collectedKes), "on sales", "ok"],
        ["Booking fees", short(S.bookingFeesKes), "paid"],
        ["Deposits", short(S.depositsKes), "paid"],
        ["Raised, unpaid", short(S.awaitingKes), S.awaitingKes ? "chase" : "none", S.awaitingKes ? "bad" : "ok"],
        ["Commission", short(S.commissionKes), "expected"],
      ]} />

      <Seg label="View" value={tab} onChange={setTab} options={[["pipeline", `Pipeline (${liveDeals.length})`], ["onboarding", "Buyer onboarding"], ["properties", `Properties (${properties.length})`], ["money", "Sales money"]]} />

      <div key={tab} className="k-page space-y-5">
        {tab === "pipeline" && (
          <>
            <div className="grid grid-cols-3 sm:grid-cols-5 xl:grid-cols-9 gap-2">
              {[["live", "Live", liveDeals.length], ["all", "Everyone", deals.length], ...STAGES.map((k) => [k, STAGE_LABEL[k], deals.filter((d) => d.stage === k).length])].map(([k, l, c]) => {
                const on = stage === k;
                return (
                  <button key={k} onClick={() => { setStage(k); setOpenId(null); }} aria-pressed={on}
                    className="k-btn text-left px-3 py-2.5" style={{ borderRadius: 14, background: on ? T.night : T.paper, transition: "background-color .3s" }}>
                    <div style={t(11.5, 500, on ? T.nightDim : T.dim)} className="truncate">{l}</div>
                    <div style={{ ...display(18, on ? "#fff" : T.ink), ...num }}>{c}</div>
                  </button>
                );
              })}
            </div>

            <div className="grid lg:grid-cols-12 gap-5 items-start">
              <Panel pad={0} className="lg:col-span-5" style={{ overflow: "hidden" }}>
                <div key={stage} className="k-stag">
                  {shown.length === 0 && <p className="px-5 py-5 k-fadein" style={t(13.5, 400, T.dim)}>Nobody is at this stage.</p>}
                  {shown.map((d) => {
                    const on = sel && sel.id === d.id;
                    const I = KIND_ICON[d.property?.kind] ?? Building2;
                    return (
                      <button key={d.id} onClick={() => setOpenId(d.id)} aria-pressed={on}
                        className="k-btn k-rowh w-full text-left flex items-start gap-3 px-4 py-3 relative"
                        style={{ borderTop: `1px solid ${T.line}`, background: on ? T.sunk : "transparent" }}>
                        <span aria-hidden="true" style={{ position: "absolute", left: 0, top: 10, bottom: 10, width: 3, borderRadius: 3, background: T.night, transform: on ? "scaleY(1)" : "scaleY(0)", transition: "transform .3s cubic-bezier(.2,.8,.2,1)" }} />
                        <Lead icon={I} tone={d.stage === "completed" ? "ok" : d.stage === "cancelled" ? "neutral" : d.awaiting ? "due" : "info"} />
                        <span className="flex-1 min-w-0">
                          <span style={t(13.5, 600, T.ink)} className="block truncate">{d.buyer}</span>
                          <span style={t(12, 400, T.dim)} className="block truncate">{d.property?.name} · {d.stageLabel}</span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span style={{ ...t(13, 600, T.ink), ...num }} className="block">{short(d.price)}</span>
                          <span style={t(11.5, 500, d.progress === 100 ? T.sage : T.faint)}>{d.progress}% in</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </Panel>

              <div className="lg:col-span-7 lg:sticky" style={{ top: 20 }}>
                {sel ? (
                  <Panel pad={24} key={sel.id} className="k-page space-y-5">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <Chip tone={sel.stage === "completed" ? "ok" : sel.stage === "cancelled" ? "neutral" : "info"}>{sel.stageLabel}</Chip>
                        <Chip tone="neutral">{sel.sourceLabel}</Chip>
                        <span style={t(11.5, 500, T.faint)}>{sel.ref}</span>
                        <span style={t(12, 500, T.dim)}>Updated {sel.age} ago</span>
                      </div>
                      <h2 style={display(22)} className="mt-3">{sel.buyer} is buying {sel.property?.name}.</h2>
                      <p style={t(13.5, 400, T.dim)} className="mt-1">
                        {sel.property?.beds !== "—" ? `${sel.property?.beds}, ` : ""}{sel.property?.area}
                        {sel.expectedClose ? ` · expected to close ${day(sel.expectedClose)}` : ""}
                      </p>
                      <div className="flex flex-wrap gap-2 mt-3">
                        {sel.phone && <a href={`tel:${sel.phone.replace(/[^\d+]/g, "")}`} className="k-btn inline-flex items-center gap-1.5 px-3 py-1.5" style={{ borderRadius: 999, background: T.sunk, ...t(12, 600, T.ink) }}><Phone size={13} /> {sel.phone}</a>}
                        {sel.email && <a href={`mailto:${sel.email}`} className="k-btn inline-flex items-center gap-1.5 px-3 py-1.5" style={{ borderRadius: 999, background: T.sunk, ...t(12, 600, T.ink) }}><Mail size={13} /> {sel.email}</a>}
                      </div>
                    </div>

                    <div className="py-4" style={{ borderTop: `1px solid ${T.line}`, borderBottom: `1px solid ${T.line}` }}>
                      <div className="flex items-center gap-2 flex-wrap mb-3">
                        <StageDots at={sel.st} steps={STAGE_STEPS} />
                        <span style={t(12.5, 500, T.ink2)}>{sel.stageLabel}</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                        {[["Price", fmt(sel.price)], ["Booking fee", fmt(sel.bookingFee)], ["Deposit", fmt(sel.deposit)], [`Commission at ${sel.commissionPct}%`, fmt(sel.commission)]].map(([a, b]) => (
                          <div key={a}><div style={t(12, 500, T.dim)}>{a}</div><div style={{ ...t(13.5, 600, T.ink), ...num }} className="mt-0.5">{b}</div></div>
                        ))}
                      </div>
                    </div>

                    <DealVetting dealId={sel.id} onOpen={() => setTab("onboarding")} />

                    <Bills d={sel} busy={busy} onRaise={(k, amount) => raise(sel, k, amount)} />

                    {sel.note && <Insight last>{sel.note}</Insight>}

                    <div>
                      <h3 style={t(13, 600, T.ink)} className="mb-3">What has happened</h3>
                      <Timeline items={sel.events} />
                    </div>

                    {sel.open && (
                      cancelling ? (
                        <div className="space-y-3 k-rise">
                          <Field label="Why is the deal off?" area value={reason} onChange={setReason} placeholder="The buyer's mortgage was declined." />
                          <p style={t(12, 400, T.dim)}>Any unpaid bill on this deal is voided and the property goes back on the market.</p>
                          <div className="flex flex-wrap gap-2">
                            <Btn disabled={reason.trim().length < 3 || busy} onClick={() => drop(sel)}>Cancel the deal</Btn>
                            <Btn kind="line" onClick={() => { setCancelling(false); setReason(""); }}>Keep it open</Btn>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {EARNED[sel.stage] ? (
                            <Chip tone="due">
                              <Clock size={12} /> Waiting on the {BILL_LABEL[EARNED[sel.stage]].toLowerCase()} to be paid
                            </Chip>
                          ) : (
                            NEXT_WORD[sel.stage] && <Btn disabled={busy} onClick={() => advance(sel)}>{NEXT_WORD[sel.stage]}</Btn>
                          )}
                          <Btn kind="line" disabled={busy} onClick={() => setCancelling(true)}>Deal is off</Btn>
                        </div>
                      )
                    )}
                    {sel.stage === "cancelled" && sel.lostReason && <p style={t(13, 500, T.murram)}>Cancelled: {sel.lostReason}</p>}
                    {sel.stage === "completed" && <Chip tone="ok"><BadgeCheck size={12} /> Sold and handed over</Chip>}
                  </Panel>
                ) : (
                  <Panel pad={24}><p style={t(14, 600, T.ink)}>Nothing selected.</p><p style={t(13, 400, T.dim)} className="mt-1">Pick a deal on the left, or open a new one.</p></Panel>
                )}
              </div>
            </div>
          </>
        )}

        {tab === "onboarding" && <BuyerOnboarding />}

        {tab === "properties" && (
          <Panel pad={0} style={{ overflow: "hidden" }}>
            <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3 flex-wrap">
              <h2 style={t(14.5, 600, T.ink)}>On the sales book</h2>
              <Btn sm kind="line" icon={Plus} onClick={() => setSheet("property")}>Add a property</Btn>
            </div>
            <div className="hidden sm:grid grid-cols-12 gap-3 px-5 pb-2" style={t(12, 500, T.dim)}>
              <span className="col-span-4">Property</span><span className="col-span-2">Price</span>
              <span className="col-span-2">Booking fee</span><span className="col-span-2">Deposit</span><span className="col-span-2 text-right">Status</span>
            </div>
            {properties.map((p) => {
              const I = KIND_ICON[p.kind] ?? Building2;
              return (
                <div key={p.id} className="grid grid-cols-12 gap-3 items-center px-5 py-3 k-rowh" style={{ borderTop: `1px solid ${T.line}` }}>
                  <span className="col-span-8 sm:col-span-4 min-w-0 flex items-center gap-2.5">
                    <I size={16} color={T.dim} className="shrink-0" />
                    <span className="min-w-0">
                      <span style={t(13.5, 600, T.ink)} className="block truncate">{p.name}</span>
                      <span style={t(12, 400, T.dim)} className="block truncate">
                        {p.beds !== "—" ? `${p.beds}, ` : ""}{p.area}{p.sizeSqm ? `, ${p.sizeSqm} m²` : ""}
                        {p.handoverOn ? ` · handover ${day(p.handoverOn)}` : ""}
                      </span>
                    </span>
                  </span>
                  <span className="col-span-4 sm:col-span-2" style={{ ...t(13, 600, T.ink), ...num }}>{short(p.price)}</span>
                  <span className="hidden sm:block sm:col-span-2" style={{ ...t(13, 500, T.ink2), ...num }}>{fmt(p.bookingFee)}</span>
                  <span className="hidden sm:block sm:col-span-2" style={{ ...t(13, 500, T.ink2), ...num }}>{p.depositPct}%, {short(Math.round((p.price * p.depositPct) / 100))}</span>
                  <span className="col-span-12 sm:col-span-2 flex sm:justify-end items-center gap-2">
                    <Chip tone={PROP_TONE[p.status] ?? "neutral"}>{PROP_WORD[p.status] ?? p.status}</Chip>
                    {p.status === "live" && <Btn sm kind="line" onClick={() => setSheet("deal")}>Open a deal</Btn>}
                  </span>
                </div>
              );
            })}
          </Panel>
        )}

        {tab === "money" && (
          <div className="space-y-5">
            <Figures items={[
              ["Collected on sales", short(S.collectedKes), `${won.length} completed`, "ok"],
              ["Booking fees", short(S.bookingFeesKes), "hold the homes"],
              ["Deposits", short(S.depositsKes), "buyer committed"],
              ["Raised, unpaid", short(S.awaitingKes), S.awaitingKes ? "chase these" : "nothing owing", S.awaitingKes ? "bad" : "ok"],
            ]} />
            <div className="grid lg:grid-cols-12 gap-5 items-start">
              <Panel className="lg:col-span-7" pad={22}>
                <PanelHead title="Every sales bill" note="Booking fees, deposits and balances, newest first" />
                <div className="hidden sm:grid grid-cols-12 gap-3 pb-2" style={{ ...t(12, 500, T.dim), borderBottom: `1px solid ${T.line}` }}>
                  <span className="col-span-4">Buyer</span><span className="col-span-3">Bill</span>
                  <span className="col-span-3">Status</span><span className="col-span-2 text-right">Amount</span>
                </div>
                {deals.flatMap((d) => d.bills.map((b) => ({ ...b, buyer: d.buyer, prop: d.property?.name }))).length === 0 && (
                  <p style={t(13.5, 400, T.dim)} className="pt-3">Nothing has been billed yet.</p>
                )}
                {deals.flatMap((d) => d.bills.map((b) => ({ ...b, buyer: d.buyer, prop: d.property?.name, key: `${d.id}-${b.id}` }))).map((b) => (
                  <div key={b.key} className="grid grid-cols-12 gap-3 items-center py-3" style={{ borderBottom: `1px solid ${T.line}` }}>
                    <span className="col-span-8 sm:col-span-4 min-w-0">
                      <span style={t(13.5, 500, T.ink)} className="block truncate">{b.buyer}</span>
                      <span style={t(12, 400, T.dim)} className="block truncate">{b.prop}</span>
                    </span>
                    <span className="hidden sm:block sm:col-span-3" style={t(12.5, 500, T.ink2)}>{BILL_LABEL[b.kind] ?? b.label}</span>
                    <span className="col-span-4 sm:col-span-3"><Chip tone={b.status === "paid" ? "ok" : "due"}>{b.status === "paid" ? "Paid" : "Awaiting payment"}</Chip></span>
                    <span className="col-span-12 sm:col-span-2 text-left sm:text-right" style={{ ...t(13.5, 600, b.status === "paid" ? T.sage : T.ink), ...num }}>{fmt(b.amount)}</span>
                  </div>
                ))}
              </Panel>
              <div className="lg:col-span-5 space-y-5">
                <Panel pad={22}>
                  <PanelHead title="How a sale is paid for" note="Three bills, in this order" />
                  {[
                    [Receipt, "Booking fee", "Holds the home for the buyer while the paperwork is drawn up. It is not refundable once the agreement is sent."],
                    [Landmark, "Deposit", "Usually a tenth of the price. Paying it is what moves the deal to deposit paid, so the pipeline can't run ahead of the money."],
                    [BadgeCheck, "Balance", "The rest, on completion. The sale can only be marked complete once the full price is in."],
                  ].map(([I, a, b], i, arr) => <Item key={a} lead={<Lead icon={I} tone={i === 0 ? "info" : i === 1 ? "due" : "ok"} />} title={a} detail={b} last={i === arr.length - 1} />)}
                </Panel>
                <Panel pad={22}>
                  <PanelHead title="Commission" note={`Expected on live deals, at each deal's own rate`} />
                  <Money v={S.commissionKes} size={28} />
                  <p style={t(13, 400, T.dim)} className="mt-2">Earned on completion, not on reservation. Cancelled deals drop out of this figure.</p>
                </Panel>
              </div>
            </div>
          </div>
        )}
      </div>

      {sheet === "deal" && <NewDeal properties={properties} close={() => setSheet(null)} onDone={(d) => { setDeals((s) => [d, ...s]); setOpenId(d.id); setStage("live"); setTab("pipeline"); }} />}
      {sheet === "property" && <NewProperty close={() => setSheet(null)} onDone={(p) => { setProperties((s) => [p, ...s]); setTab("properties"); }} />}
    </div>
  );
};
