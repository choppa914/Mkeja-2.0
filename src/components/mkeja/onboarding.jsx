"use client";

/* ==========================================================================
   Onboarding: from "approved" to "at home".

   Two journeys, one shape. A buyer becomes a homeowner; an applicant becomes a
   tenant. Each is a list of phases, each phase a list of tasks, and each task
   belongs to whoever has to do it: the person moving in, the office, the
   advocate, the bank, the Lands registry, the caretaker or the owner.

   The order follows how property actually changes hands in Kenya:

   Buying   Vetting and KYC (POCAMLA customer due diligence: real estate agents
            are reporting institutions, so identity, PEP screening and source of
            funds come before any money is taken), then the approval gate, the
            reservation, the advocate's due diligence (official search on
            Ardhisasa, rates and rent clearance, consents), the sale agreement
            and deposit, financing, completion (stamp duty on iTax, balance,
            transfer registered) and the handover.

   Renting  Application and consent (Data Protection Act 2019), vetting (IPRS,
            KRA PIN, income verified, rent no more than a third of income, CRB,
            previous landlord), the approval gate (the office, then the owner if
            the home is privately owned), the lease, move-in payments, the
            caretaker's inspection and keys, then two check-ins.

   Money tasks are earned, not ticked, the same rule the sales pipeline keeps:
   a booking fee or a move-in bill is done when its invoice is paid. Every
   invoice and letter opens as a printable PDF page.

   All the roles read one store, so approving a tenant in the office shows up
   on the owner's page, and the caretaker's keys show up on the tenant's.
   ========================================================================== */

import React, { useState, useEffect, useSyncExternalStore } from "react";
import {
  Check, Clock, CircleAlert, Minus, Circle, Lock, FileText, Receipt, Printer, ZoomIn, ZoomOut, X,
  ChevronDown, UserCheck, UserX, ShieldCheck, KeyRound, Home, Smartphone, Download, BadgeCheck, Landmark,
} from "lucide-react";
import {
  T, t, display, num, fmt, short, cx, plural, useApp, Panel, PanelHead, Title, Chip, Btn, Seg, Lead,
  Item, Bar, Field, Figures, Timeline, Ticker, Insight, Scene, FONT,
} from "./ui";

const TODAY = "2026-10-09";
const day = (iso) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : null);
const VAT = 0.16;

/* ----------------------------------------------------------------- who does it */
const OWNER_LABEL = {
  buyer: "You", tenant: "You", office: "Estate office", advocate: "Advocate", bank: "Lender",
  lands: "Lands registry", caretaker: "Caretaker", owner: "Homeowner",
};
const OWNER_FOR_OFFICE = { ...OWNER_LABEL, buyer: "Buyer", tenant: "Applicant" };

/* ------------------------------------------------------------------ the phases
   [key, label, who, why, bill]. `label` and `why` may be functions of the case. */
export const BUYER_PHASES = [
  { key: "vetting", label: "Vetting & KYC", gate: true, tasks: [
    ["consent", "Consent to identity and background checks", "buyer", "Kenya Data Protection Act 2019. Nothing is checked before this."],
    ["id", "National ID or passport verified against IPRS", "office", "The first test of customer due diligence under POCAMLA."],
    ["pin", "KRA PIN confirmed on iTax", "office", "Needed for stamp duty and the transfer."],
    ["pep", "PEP and sanctions screening", "office", "Politically exposed persons, UN and OFAC lists."],
    ["sof", "Source of funds declared and evidenced", "buyer", "Bank statements, sale proceeds, or a gift letter with the donor's ID."],
    ["pof", "Proof of funds or a mortgage pre-approval", "buyer", "Shows the buyer can complete."],
  ] },
  { key: "reserve", label: "Reservation", tasks: [
    ["offer", "Letter of offer issued", "office", "Price, deposit, completion period and the conditions."],
    ["accepted", "Offer accepted and signed", "buyer"],
    ["booking", "Booking fee paid", "buyer", "Holds the home. Credited against the price.", "booking_fee"],
  ] },
  { key: "diligence", label: "Due diligence", tasks: [
    ["search", "Official search on Ardhisasa", "advocate", "Confirms the registered owner, and no charges, cautions or court orders."],
    ["title", (c) => (c.property.kind === "plot" ? "Title and survey map confirmed" : "Sectional title confirmed"), "advocate", (c) => (c.property.kind === "plot" ? "Beacons pointed out on site." : "Sectional Properties Act 2020.")],
    ["rates", "Land rates clearance certificate", "advocate", "From the county. Unpaid rates follow the property."],
    ["rent", "Land rent clearance", "advocate", "For leasehold titles."],
    ["consents", "Spousal and lender consents to the sale", "advocate"],
  ] },
  { key: "agreement", label: "Agreement & deposit", tasks: [
    ["draft", "Sale agreement drafted", "advocate", "On the Law Society Conditions of Sale."],
    ["signed", "Agreement signed by buyer and seller", "buyer"],
    ["deposit", "Deposit paid", "buyer", "Held by the vendor's advocate as stakeholder.", "deposit"],
  ] },
  { key: "finance", label: "Financing", tasks: [
    ["valuation", "Bank valuation of the home", "bank"],
    ["loan", "Mortgage letter of offer accepted", "bank"],
    ["charge", "Charge documents signed", "bank"],
  ] },
  { key: "completion", label: "Completion", tasks: [
    ["valued", "Government valuation for stamp duty", "lands"],
    ["stamp", (c) => `Stamp duty paid on iTax, ${short(Math.round(c.price * 0.04))} at 4%`, "buyer", "Paid to KRA, not to the estate. The receipt goes with the transfer."],
    ["balance", "Balance of the price paid", "buyer", "The sale can only complete once the full price is in.", "sale_balance"],
    ["lodged", "Transfer lodged at the Lands registry", "advocate"],
    ["registered", "Transfer registered, title in the buyer's name", "lands", "Usually 30 to 90 days after lodging."],
  ] },
  { key: "handover", label: "Handover & welcome", tasks: [
    ["snag", "Snag inspection walked and signed", "caretaker", "Anything not right is fixed by the developer, at no cost."],
    ["keys", "Keys, gate tags and parking issued", "caretaker"],
    ["meters", "Meter readings recorded, utilities transferred", "caretaker", "KPLC and water accounts move into the new owner's name."],
    ["sc", "Service charge account opened", "buyer", "Deposit and the first quarter.", "sc_setup"],
    ["corp", "Registered with the owners' corporation", "office", "Every sectional owner is a member."],
    ["account", "MKeja homeowner account switched on", "office", "Repairs, service charge, the option to let."],
  ] },
];

export const TENANT_PHASES = [
  { key: "apply", label: "Application", tasks: [
    ["form", "Application form completed", "tenant"],
    ["consent", "Consent to background and CRB checks", "tenant", "Kenya Data Protection Act 2019. Nothing is checked before this."],
    ["fee", "Screening fee paid", "tenant", "Covers the IPRS, CRB and reference checks.", "screening"],
  ] },
  { key: "vetting", label: "Vetting", gate: true, tasks: [
    ["id", "ID verified against IPRS", "office"],
    ["pin", "KRA PIN confirmed", "office"],
    ["income", "Income verified", "office", "Three payslips, or six months of bank or M-Pesa statements."],
    ["ratio", "Rent is no more than a third of income", "office", "The same test for every applicant, written down before the first one."],
    ["crb", "CRB report checked", "office", "Metropol or TransUnion. Old, settled listings don't count against anyone."],
    ["ref", "Previous landlord reference", "office"],
    ["kin", "Emergency contact confirmed", "tenant"],
  ] },
  { key: "approval", label: "Approval", tasks: [
    ["owner", "The owner approves the tenant", "owner", "Privately owned homes only. The owner sees the result, not the CRB report."],
    ["letter", "Approval letter sent", "office"],
  ] },
  { key: "lease", label: "Lease", tasks: [
    ["draft", "Lease drafted from the estate template", "office"],
    ["signed", "Lease signed by the tenant", "tenant"],
    ["counter", "Countersigned for the landlord", "office"],
    ["stamp", "Lease stamped", "office", "Stamp duty on the lease, paid on iTax."],
  ] },
  { key: "payments", label: "Move-in payments", tasks: [
    ["movein", "First rent, deposit and water deposit paid", "tenant", "The deposit is refundable and held in a separate account.", "move_in"],
  ] },
  { key: "movein", label: "Move-in", tasks: [
    ["inspect", "Inspection and inventory, with photos", "caretaker", "Signed by both sides. It is what the deposit is measured against."],
    ["meters", "Meter readings recorded", "caretaker"],
    ["keys", "Keys and gate tags handed over", "caretaker"],
    ["account", "MKeja tenant account switched on", "office", "Rent, visitors, repairs and the caretaker, in one place."],
    ["rules", "House rules read and accepted", "tenant"],
  ] },
  { key: "settle", label: "Settling in", tasks: [
    ["d7", "7-day check-in: snags reported", "tenant"],
    ["d30", "30-day check-in with the caretaker", "caretaker"],
  ] },
];

/* ------------------------------------------------------------------- the bills */
const BILL_LABEL = {
  booking_fee: "Booking fee", deposit: "Deposit", sale_balance: "Balance of the price",
  sc_setup: "Service charge set-up", screening: "Screening fee", move_in: "Move-in invoice",
};
const billLines = (c, kind) => {
  const home = c.property?.name ?? c.home;
  switch (kind) {
    case "booking_fee": return [{ d: `Booking fee, ${home}. Credited against the purchase price.`, amount: c.bookingFee, tax: "none" }];
    case "deposit": return [{ d: `Deposit, ${c.depositPct}% of ${fmt(c.price)}, held by the vendor's advocate as stakeholder`, amount: Math.round((c.price * c.depositPct) / 100), tax: "none" }];
    case "sale_balance": return [
      { d: `Purchase price, ${home}`, amount: c.price, tax: "none" },
      { d: "Less the booking fee", amount: -c.bookingFee, tax: "none" },
      { d: "Less the deposit", amount: -Math.round((c.price * c.depositPct) / 100), tax: "none" },
    ];
    case "sc_setup": return [
      { d: "Service charge deposit, three months (refundable on sale)", amount: 18_000, tax: "none" },
      { d: "Service charge, first quarter", amount: 18_000, tax: "vat" },
    ];
    case "screening": return [{ d: "Application and screening: IPRS, CRB and reference checks", amount: 1_500, tax: "vat" }];
    case "move_in": return [
      { d: `First month's rent, ${home}`, amount: c.rent, tax: "exempt" },
      { d: "Security deposit, two months' rent (refundable)", amount: c.rent * 2, tax: "none" },
      { d: "Water deposit (refundable)", amount: 3_000, tax: "none" },
    ];
    default: return [];
  }
};
const totalOf = (lines) => lines.reduce((s, l) => s + l.amount + (l.tax === "vat" ? Math.round(l.amount * VAT) : 0), 0);
let seq = 0x4c10;
const newNumber = () => `MK-${(++seq).toString(16).toUpperCase()}${Math.random().toString(16).slice(2, 6).toUpperCase()}`;
const bill = (c, kind, o = {}) => {
  const lines = billLines(c, kind);
  return {
    id: o.id ?? `${c.id}-${kind}`, kind, label: BILL_LABEL[kind], number: o.number ?? newNumber(),
    issued: o.issued ?? TODAY, due: o.due ?? null, status: o.status ?? "unpaid", paidAt: o.paidAt ?? null,
    receipt: o.receipt ?? null, etims: o.etims ?? null, lines, amount: totalOf(lines),
  };
};

/* ------------------------------------------------------------------ the people */
const all = (phase, keys, at, s = "done") => Object.fromEntries(keys.map((k) => [`${phase}.${k}`, { s, at }]));
const one = (key, s, note, at) => ({ [key]: { s, note, at } });

const seed = () => {
  const P = {
    b12: { name: "Kilimani Heights, B-12", kind: "apartment", beds: "2 bed", area: "Kilimani", estate: "Kilimani Heights", code: "B-12" },
    c02: { name: "Riverside Gardens, C-02", kind: "maisonette", beds: "4 bed", area: "Riverside", estate: "Riverside Gardens", code: "C-02" },
    p17: { name: "Ngong View, plot 17", kind: "plot", beds: "—", area: "Ngong Road", estate: "Ngong View", code: "Plot 17" },
    a03: { name: "Kilimani Heights, A-03", kind: "apartment", beds: "1 bed", area: "Kilimani", estate: "Kilimani Heights", code: "A-03" },
  };
  const buyers = [
    {
      id: "ob-d1", dealId: "d1", type: "buyer", ref: "DL-91A2", name: "Wanjiku Mbatia", phone: "0722 884 110", email: "wanjiku@example.com",
      property: P.b12, price: 12_800_000, bookingFee: 100_000, depositPct: 10, financing: "cash", advocate: "Kamau & Odhiambo Advocates",
      risk: "low", opened: "2026-09-08", target: "2026-11-28",
      decision: { ok: true, by: "A. Mwangi, compliance", at: "2026-09-08", note: "Salary and the sale of a plot in Nyeri explain the funds." },
      tasks: {
        ...all("vetting", ["consent", "id", "pin", "pep", "sof", "pof"], "2026-09-08"),
        ...all("reserve", ["offer", "accepted"], "2026-09-09"),
        ...all("diligence", ["search", "title", "rates", "rent", "consents"], "2026-09-19"),
        ...all("agreement", ["draft", "signed"], "2026-09-22"),
        ...all("completion", ["valued"], "2026-10-02"),
        ...one("completion.stamp", "waiting", "Assessed at KES 512,000. The buyer is paying it on iTax this week.", "2026-10-06"),
      },
      bills: [["booking_fee", { number: "MK-4C11A0E2", issued: "2026-09-10", due: "2026-09-12", status: "paid", paidAt: "2026-09-11", receipt: "SIB4K7Q2NM" }],
        ["deposit", { number: "MK-4C12B771", issued: "2026-09-22", due: "2026-09-26", status: "paid", paidAt: "2026-09-24", receipt: "Bank transfer, KCB 88120" }]],
      events: [
        ["3 days ago", "Stamp duty assessed at KES 512,000.", "neutral"],
        ["15 days ago", "Deposit of KES 1,280,000 received.", "ok"],
        ["20 days ago", "The advocate's official search came back clean.", "ok"],
        ["28 days ago", "Booking fee of KES 100,000 received.", "ok"],
        ["31 days ago", "Vetting passed and the buyer approved.", "ok"],
      ],
    },
    {
      id: "ob-d2", dealId: "d2", type: "buyer", ref: "DL-4F70", name: "Samuel Kiprono", phone: "0733 220 907", email: null,
      property: P.c02, price: 28_500_000, bookingFee: 250_000, depositPct: 15, financing: "mortgage", lender: "Equity Bank", advocate: "Wekesa & Co. Advocates",
      risk: "medium", opened: "2026-09-27", target: "2027-02-01", decision: null,
      tasks: {
        ...all("vetting", ["consent", "id", "pin", "pep"], "2026-10-01"),
        ...one("vetting.sof", "flagged", "KES 6.0M came in from a third party on 14 Sep. A gift letter and the donor's ID have been asked for.", "2026-10-03"),
        ...one("vetting.pof", "done", "Equity Bank pre-approval for KES 24M, valid to January.", "2026-10-02"),
      },
      bills: [["booking_fee", { number: "MK-4C19D204", issued: "2026-10-05", due: "2026-10-12" }]],
      events: [
        ["4 days ago", "Booking fee of KES 250,000 raised. On hold until vetting clears.", "due"],
        ["6 days ago", "Source of funds flagged: a large third-party deposit.", "bad"],
        ["12 days ago", "Vetting opened.", "neutral"],
      ],
    },
    {
      id: "ob-d3", dealId: "d3", type: "buyer", ref: "DL-2B18", name: "Amina Hassan", phone: "0701 553 224", email: "amina@example.com",
      property: P.p17, price: 6_500_000, bookingFee: 50_000, depositPct: 20, financing: "cash", advocate: "To be appointed",
      risk: "low", opened: "2026-10-08", target: null, decision: null,
      tasks: { ...all("vetting", ["consent", "id"], "2026-10-08") },
      bills: [],
      events: [["1 day ago", "Consent given and ID verified. Vetting under way.", "neutral"]],
    },
    {
      id: "ob-d5", dealId: "d5", type: "buyer", ref: "DL-08EE", name: "Grace Njoroge", phone: "0722 111 222", email: "grace@example.com", mine: "homeowner",
      property: P.a03, price: 7_900_000, bookingFee: 75_000, depositPct: 10, financing: "cash", advocate: "Kamau & Odhiambo Advocates",
      risk: "low", opened: "2026-06-01", target: "2026-08-15",
      decision: { ok: true, by: "A. Mwangi, compliance", at: "2026-06-02", note: "Repeat buyer, KYC refreshed." },
      tasks: {
        ...all("vetting", ["consent", "id", "pin", "pep", "sof", "pof"], "2026-06-02"),
        ...all("reserve", ["offer", "accepted"], "2026-06-03"),
        ...all("diligence", ["search", "title", "rates", "rent", "consents"], "2026-06-15"),
        ...all("agreement", ["draft", "signed"], "2026-06-18"),
        ...all("completion", ["valued", "stamp", "lodged"], "2026-08-12"),
        ...one("completion.registered", "waiting", "Lodged on 12 August. Ardhisasa shows it under registration.", "2026-08-12"),
        ...all("handover", ["snag", "keys", "meters", "account"], "2026-08-15"),
        ...one("handover.corp", "waiting", "Change of owner sent to the owners' corporation secretary.", "2026-08-20"),
      },
      bills: [
        ["booking_fee", { number: "MK-3A02C118", issued: "2026-06-02", due: "2026-06-04", status: "paid", paidAt: "2026-06-03", receipt: "SF31L0PX2A", etims: "0060010211" }],
        ["deposit", { number: "MK-3A07E540", issued: "2026-06-18", due: "2026-06-20", status: "paid", paidAt: "2026-06-19", receipt: "Bank transfer, NCBA 55102" }],
        ["sale_balance", { number: "MK-3B91F003", issued: "2026-08-07", due: "2026-08-14", status: "paid", paidAt: "2026-08-12", receipt: "Bank transfer, NCBA 57719" }],
        ["sc_setup", { number: "MK-3C00A991", issued: "2026-08-15", due: "2026-08-22", status: "paid", paidAt: "2026-08-16", receipt: "SH16R2CW9E", etims: "0060011870" }],
      ],
      events: [
        ["50 days ago", "Owners' corporation told of the new owner.", "neutral"],
        ["55 days ago", "Keys handed over. Welcome home.", "ok"],
        ["58 days ago", "Balance received and the transfer lodged.", "ok"],
        ["112 days ago", "Sale agreement signed and the deposit paid.", "ok"],
        ["129 days ago", "Approved as a repeat buyer.", "ok"],
      ],
    },
  ];

  const H = (estate, code, beds) => ({ name: `${estate}, ${code}`, estate, code, beds, kind: "rental" });
  const tenants = [
    {
      id: "ot-1", type: "tenant", ref: "LS-B09-17", name: "Lilian Chebet", phone: "0712 908 331", email: "lilian.c@example.com",
      property: H("Kilimani Heights", "B-09", "2 bed"), rent: 45_000, income: 165_000, employer: "Safaricom PLC", score: 91, owner: null,
      moveIn: "2026-10-15", opened: "2026-09-26",
      decision: { ok: true, by: "Leasing desk", at: "2026-10-03", note: "Strong file. Every check passed first time." },
      tasks: {
        ...all("apply", ["form", "consent"], "2026-09-26"),
        ...all("vetting", ["id", "pin", "income", "ratio", "crb", "ref", "kin"], "2026-10-02"),
        ...all("approval", ["letter"], "2026-10-03"),
        ...all("lease", ["draft"], "2026-10-06"),
        ...one("lease.signed", "waiting", "Sent on 6 October. The offer lapses on 10 October.", "2026-10-06"),
      },
      bills: [["screening", { number: "MK-4C14E009", issued: "2026-09-26", status: "paid", paidAt: "2026-09-26", receipt: "SIQ2J8VV1A", etims: "0060012201" }],
        ["move_in", { number: "MK-4C1B2A40", issued: "2026-10-06", due: "2026-10-13" }]],
      events: [
        ["3 days ago", "Lease and move-in invoice sent.", "neutral"],
        ["6 days ago", "Approved. Approval letter sent.", "ok"],
        ["13 days ago", "Applied for B-09.", "neutral"],
      ],
    },
    {
      id: "ot-2", type: "tenant", ref: "LS-G02-04", name: "Wambui Kariuki", phone: "0723 447 120", email: "wambui.k@example.com",
      property: H("Ngong View", "G-02", "1 bed"), rent: 32_000, income: 118_000, employer: "Kenya Power", score: 84, owner: "Grace Njoroge",
      moveIn: "2026-10-15", opened: "2026-09-30",
      decision: { ok: true, by: "Leasing desk", at: "2026-10-07", note: "Recommended to the owner. Rent is 27% of income, clean CRB." },
      tasks: {
        ...all("apply", ["form", "consent"], "2026-09-30"),
        ...all("vetting", ["id", "pin", "income", "ratio", "crb", "ref", "kin"], "2026-10-06"),
        ...one("approval.owner", "waiting", "Sent to Grace Njoroge on 7 October.", "2026-10-07"),
      },
      bills: [["screening", { number: "MK-4C16B3F1", issued: "2026-09-30", status: "paid", paidAt: "2026-09-30", receipt: "SIU7P1RT0D", etims: "0060012244" }]],
      events: [
        ["2 days ago", "Recommended by the office. Waiting on the owner.", "due"],
        ["3 days ago", "All seven vetting checks passed.", "ok"],
        ["9 days ago", "Applied for G-02.", "neutral"],
      ],
    },
    {
      id: "ot-3", type: "tenant", ref: "LS-C14-02", name: "Mohamed Ali", phone: "0745 210 876", email: null,
      property: H("Riverside Villas", "C-14", "3 bed"), rent: 62_000, income: 190_000, employer: "Self-employed, logistics", score: 79, owner: null,
      moveIn: "2026-11-01", opened: "2026-10-01", decision: null,
      tasks: {
        ...all("apply", ["form", "consent"], "2026-10-01"),
        ...all("vetting", ["id", "pin", "income", "ratio", "crb"], "2026-10-05"),
        ...one("vetting.ref", "waiting", "The previous landlord in Lavington hasn't replied. Second request sent 7 October.", "2026-10-07"),
      },
      bills: [["screening", { number: "MK-4C17C044", issued: "2026-10-01", status: "paid", paidAt: "2026-10-01", receipt: "SJ01K3MM4E", etims: "0060012260" }]],
      events: [["2 days ago", "Second reference request sent.", "due"], ["8 days ago", "Applied for C-14.", "neutral"]],
    },
    {
      id: "ot-4", type: "tenant", ref: "LS-B09-15", name: "Brian Otieno", phone: "0718 333 902", email: null,
      property: H("Kilimani Heights", "B-09", "2 bed"), rent: 45_000, income: 107_000, employer: "Twiga Foods", score: 71, owner: null,
      moveIn: null, opened: "2026-09-24", decision: null,
      tasks: {
        ...all("apply", ["form", "consent"], "2026-09-24"),
        ...all("vetting", ["id", "pin", "income", "ref", "kin"], "2026-09-29"),
        ...one("vetting.ratio", "flagged", "Rent would be 42% of income. The estate's limit is 33%.", "2026-09-29"),
        ...one("vetting.crb", "flagged", "One account 90+ days in arrears on Metropol, KES 38,400.", "2026-09-29"),
      },
      bills: [["screening", { number: "MK-4C13A812", issued: "2026-09-24", status: "paid", paidAt: "2026-09-24", receipt: "SIH5D0QA3B", etims: "0060012190" }]],
      events: [["10 days ago", "Two checks flagged: affordability and CRB.", "bad"], ["15 days ago", "Applied for B-09.", "neutral"]],
    },
    {
      id: "ot-5", type: "tenant", ref: "LS-D12-08", name: "Amina Hassan", phone: "0701 553 224", email: "amina@example.com",
      property: H("Kilimani Heights", "D-12", "Bedsitter"), rent: 15_000, income: 68_000, employer: "Aga Khan Hospital", score: 88, owner: null,
      moveIn: "2026-11-01", opened: "2026-10-08", decision: null,
      tasks: { ...all("apply", ["form"], "2026-10-08") },
      bills: [],
      events: [["1 day ago", "Applied for D-12.", "neutral"]],
    },
    {
      id: "ot-6", type: "tenant", ref: "LS-N07-11", name: "Joseph Ndirangu", phone: "0711 907 442", email: null,
      property: H("Ngong View", "N-07", "2 bed"), rent: 40_000, income: 150_000, employer: "KCB Group", score: 86, owner: null,
      moveIn: "2026-10-01", opened: "2026-09-10",
      decision: { ok: true, by: "Leasing desk", at: "2026-09-16", note: "Approved." },
      tasks: {
        ...all("apply", ["form", "consent"], "2026-09-10"),
        ...all("vetting", ["id", "pin", "income", "ratio", "crb", "ref", "kin"], "2026-09-15"),
        ...all("approval", ["letter"], "2026-09-16"),
        ...all("lease", ["draft", "signed", "counter", "stamp"], "2026-09-22"),
        ...all("movein", ["inspect", "meters", "keys", "account", "rules"], "2026-10-01"),
        ...all("settle", ["d7"], "2026-10-08"),
      },
      bills: [["screening", { number: "MK-4B90E512", issued: "2026-09-10", status: "paid", paidAt: "2026-09-10", receipt: "SI91B6YX0C", etims: "0060011990" }],
        ["move_in", { number: "MK-4BA4F310", issued: "2026-09-22", due: "2026-09-29", status: "paid", paidAt: "2026-09-27", receipt: "SIR8Z2KD7F", etims: "0060012150" }]],
      events: [["1 day ago", "7-day check-in: no snags.", "ok"], ["8 days ago", "Moved in. Keys handed over.", "ok"], ["17 days ago", "Lease signed.", "ok"]],
    },
    {
      id: "ot-7", type: "tenant", ref: "LS-B04-03", name: "Faith Adhiambo", phone: "0712 345 678", email: "faith@example.com", mine: "tenant",
      property: H("Kilimani Heights", "B-04", "2 bed"), rent: 45_000, income: 160_000, employer: "Nation Media Group", score: 89, owner: null,
      moveIn: "2026-01-03", opened: "2025-12-08",
      decision: { ok: true, by: "Leasing desk", at: "2025-12-12", note: "Approved." },
      tasks: {
        ...all("apply", ["form", "consent"], "2025-12-08"),
        ...all("vetting", ["id", "pin", "income", "ratio", "crb", "ref", "kin"], "2025-12-11"),
        ...all("approval", ["letter"], "2025-12-12"),
        ...all("lease", ["draft", "signed", "counter", "stamp"], "2025-12-18"),
        ...all("movein", ["inspect", "meters", "keys", "account", "rules"], "2026-01-03"),
        ...all("settle", ["d7"], "2026-01-10"),
        ...all("settle", ["d30"], "2026-02-02"),
      },
      bills: [["screening", { number: "MK-2F11A090", issued: "2025-12-08", status: "paid", paidAt: "2025-12-08", receipt: "RL81A2BC4D", etims: "0060007710" }],
        ["move_in", { number: "MK-2F30C771", issued: "2025-12-18", due: "2025-12-28", status: "paid", paidAt: "2025-12-22", receipt: "RL92K0PL1Q", etims: "0060007788" }]],
      events: [
        ["2 Feb", "30-day check-in done with Musa, the caretaker.", "ok"],
        ["3 Jan", "Moved in. Inventory signed, keys handed over.", "ok"],
        ["18 Dec", "Lease signed and stamped.", "ok"],
        ["12 Dec", "Approved. Approval letter sent.", "ok"],
        ["8 Dec", "Applied for B-04.", "neutral"],
      ],
    },
  ];
  const cases = [...buyers, ...tenants].map((c) => ({ ...c, status: "open", bills: c.bills.map(([k, o]) => bill(c, k, o)) }));
  return { cases };
};

/* ------------------------------------------------------------------- the store
   One copy for the whole page, so every role sees the same file. */
let STATE = null;
const listeners = new Set();
const get = () => (STATE ??= seed());
const put = (fn) => { STATE = fn(get()); listeners.forEach((l) => l()); };
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
export const useOnboarding = () => useSyncExternalStore(subscribe, get, get);

const edit = (id, fn) => put((s) => ({ ...s, cases: s.cases.map((c) => (c.id === id ? fn(c) : c)) }));
const log = (c, text, tone = "neutral") => [["Just now", text, tone], ...c.events];

export const onboard = {
  task: (id, key, s, text, note) => edit(id, (c) => ({ ...c, tasks: { ...c.tasks, [key]: { s, note: note ?? null, at: TODAY } }, events: text ? log(c, text, s === "flagged" ? "bad" : "ok") : c.events })),
  decide: (id, ok, note, by = "Estate office") => edit(id, (c) => ({
    ...c, decision: { ok, by, at: TODAY, note }, status: ok ? "open" : "declined",
    ...(ok && c.type === "tenant" && c.owner ? { tasks: { ...c.tasks, "approval.owner": { s: "waiting", note: `Sent to ${c.owner} today.`, at: TODAY } } } : {}),
    events: log(c, ok ? (c.type === "tenant" && c.owner ? `Recommended by the office. Sent to ${c.owner} for approval.` : `Approved. ${note}`) : `Declined: ${note}`, ok ? "ok" : "bad"),
  })),
  ownerDecide: (id, ok, note) => edit(id, (c) => ({
    ...c, status: ok ? "open" : "declined",
    tasks: { ...c.tasks, "approval.owner": { s: ok ? "done" : "flagged", note: ok ? `Approved by ${c.owner}.` : `Declined by ${c.owner}: ${note}`, at: TODAY } },
    events: log(c, ok ? `${c.owner} approved ${c.name}.` : `${c.owner} declined: ${note}`, ok ? "ok" : "bad"),
  })),
  raise: (id, kind) => edit(id, (c) => {
    const b = bill(c, kind, { due: new Date(Date.parse(TODAY) + 7 * 864e5).toISOString().slice(0, 10) });
    return { ...c, bills: [...c.bills, b], events: log(c, `${b.label} of ${fmt(b.amount)} raised.`, "due") };
  }),
  pay: (id, billId, receipt) => edit(id, (c) => {
    const b = c.bills.find((x) => x.id === billId);
    return {
      ...c,
      bills: c.bills.map((x) => (x.id === billId ? { ...x, status: "paid", paidAt: TODAY, receipt: receipt ?? `S${Math.random().toString(36).slice(2, 11).toUpperCase()}` } : x)),
      events: log(c, `${b.label} of ${fmt(b.amount)} received.`, "ok"),
    };
  }),
};

/* ------------------------------------------------------------------ derivation */
const val = (x, c) => (typeof x === "function" ? x(c) : x);
const isNA = (c, phase, k) =>
  (c.type === "buyer" && phase === "finance" && c.financing === "cash")
  || (c.type === "buyer" && phase === "diligence" && k === "rent" && c.property.kind === "plot")
  || (c.type === "tenant" && phase === "approval" && k === "owner" && !c.owner);

/** Everything a screen needs to draw a case: phases with their tasks resolved,
    the percentages, where the case is now and what has to happen next. */
export const derive = (c) => {
  const tpl = c.type === "buyer" ? BUYER_PHASES : TENANT_PHASES;
  const gateAt = tpl.findIndex((p) => p.gate);
  // A privately owned home needs its owner's yes as well as the office's.
  const ownerOk = !(c.type === "tenant" && c.owner) || c.tasks["approval.owner"]?.s === "done";
  const approved = !!c.decision?.ok && ownerOk;
  const approvalAt = tpl.findIndex((p) => p.key === "approval");
  const phases = tpl.map((p, pi) => {
    const locked = (pi > gateAt && !c.decision?.ok) || (approvalAt > -1 && pi > approvalAt && !ownerOk);
    const tasks = p.tasks.map(([k, label, who, why, billKind]) => {
      const key = `${p.key}.${k}`;
      const rec = c.tasks[key] ?? {};
      const b = billKind ? c.bills.find((x) => x.kind === billKind) : null;
      let s = rec.s ?? "todo";
      let note = rec.note ?? null;
      if (isNA(c, p.key, k)) { s = "na"; note = null; }
      else if (billKind) {
        s = b ? (b.status === "paid" ? "done" : "waiting") : "todo";
        note = b ? (b.status === "paid" ? `${fmt(b.amount)} paid ${day(b.paidAt)}` : `${fmt(b.amount)} invoiced, due ${day(b.due) ?? "on receipt"}`) : null;
      }
      const held = locked || (key === "approval.letter" && !ownerOk);
      return { key, k, label: val(label, c), who, why: val(why, c), billKind, bill: b, s, note, at: rec.at ?? (b?.paidAt || null), locked: held };
    });
    const live = tasks.filter((x) => x.s !== "na");
    const done = live.filter((x) => x.s === "done").length;
    return {
      key: p.key, label: p.label, gate: !!p.gate, locked, tasks, done, total: live.length,
      na: live.length === 0, pct: live.length ? Math.round((done / live.length) * 100) : 100,
      flagged: live.filter((x) => x.s === "flagged").length,
    };
  });
  const live = phases.flatMap((p) => p.tasks).filter((x) => x.s !== "na");
  const done = live.filter((x) => x.s === "done").length;
  const pct = Math.round((done / live.length) * 100);
  const open = phases.findIndex((p) => !p.na && p.pct < 100);
  const current = open === -1 ? phases.length - 1 : open;
  const gate = phases[gateAt];
  const flags = live.filter((x) => x.s === "flagged");
  const needsDecision = !c.decision && c.status !== "declined";
  const vettingDone = gate.pct === 100;
  const ownerPending = c.type === "tenant" && !!c.owner && !!c.decision?.ok && c.tasks["approval.owner"]?.s === "waiting";
  const next = live.find((x) => x.s !== "done" && !x.locked);
  const status =
    c.status === "declined" ? "declined"
      : pct === 100 ? "done"
        : needsDecision ? (vettingDone ? "decide" : flags.length ? "flagged" : "vetting")
          : ownerPending ? "owner" : "progress";
  return { ...c, phases, pct, done, total: live.length, current, flags, next, approved, needsDecision, vettingDone, ownerPending, st: status };
};

const STATUS = {
  vetting: ["info", "Vetting"], flagged: ["bad", "Checks flagged"], decide: ["due", "Ready for a decision"],
  owner: ["due", "Waiting on the owner"], progress: ["ok", "Approved, in progress"], done: ["ok", "Onboarded"], declined: ["neutral", "Declined"],
};
const SChip = ({ c }) => <Chip tone={STATUS[c.st][0]}>{STATUS[c.st][1]}</Chip>;

/* =========================================================== the PDF preview
   A real page, A4 at 96 dpi, on a viewer's grey desk. "Download" goes through
   the browser's print dialog, which saves exactly this page as a PDF. */
const A4W = 794, A4H = 1123;
const PDF_PRINT_CSS = `
@media print {
  @page { size: A4; margin: 0 }
  html, body { background: #fff !important }
  .k-app > *:not(.k-pdf) { display: none !important }
  .k-pdf { position: static !important; display: block !important; padding: 0 !important; background: none !important }
  .k-pdf-back, .k-pdf-bar { display: none !important }
  .k-pdf-frame { max-height: none !important; height: auto !important; box-shadow: none !important; border-radius: 0 !important; background: #fff !important; max-width: none !important; width: auto !important }
  .k-pdf-desk { overflow: visible !important; max-height: none !important; padding: 0 !important; background: #fff !important }
  .k-pdf-page { zoom: 1 !important; box-shadow: none !important; margin: 0 !important }
}
`;

const MkMark = ({ s = 30 }) => (
  <svg width={s} height={s} viewBox="0 0 34 34" aria-hidden="true">
    <rect width="34" height="34" rx="10" fill={T.night} />
    <path d="M9 16.5 17 10l8 6.5V25H9z" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" />
    <rect x="14.5" y="17" width="5" height="5" rx="1" fill={T.light} />
  </svg>
);
const p = (s, w = 400, c = T.ink2, x = {}) => ({ fontFamily: FONT, fontSize: s, fontWeight: w, color: c, lineHeight: 1.5, ...x });
const ISSUER = { name: "IHS Estate Management Ltd", line: "Argwings Kodhek Road, Kilimani, Nairobi", pin: "P051234567M", email: "accounts@ihs.co.ke" };

const PdfInvoice = ({ d }) => {
  const net = d.lines.reduce((s, l) => s + l.amount, 0);
  const vat = d.lines.reduce((s, l) => s + (l.tax === "vat" ? Math.round(l.amount * VAT) : 0), 0);
  const total = net + vat;
  const paid = d.status === "paid";
  const TAX = { vat: "16%", exempt: "Exempt", none: "—" };
  return (
    <>
      <div className="flex items-start justify-between gap-6">
        <div>
          <div className="flex items-center gap-2.5"><MkMark /><span style={p(17, 600, T.ink, { letterSpacing: "-0.02em" })}>MKeja</span></div>
          <div style={p(11.5, 600, T.ink)} className="mt-4">{ISSUER.name}</div>
          <div style={p(10.5, 400, T.dim)}>{ISSUER.line}</div>
          <div style={p(10.5, 400, T.dim)}>KRA PIN {ISSUER.pin} · {ISSUER.email}</div>
        </div>
        <div className="text-right">
          <div style={p(26, 700, T.ink, { letterSpacing: "0.06em" })}>{paid ? "RECEIPT" : "INVOICE"}</div>
          <table style={{ marginLeft: "auto", marginTop: 8 }}>
            <tbody>
              {[["Number", d.number], ["Issued", day(d.issued)], [paid ? "Paid" : "Due", paid ? day(d.paidAt) : day(d.due) ?? "On receipt"], ["Reference", d.ref]].map(([k, v]) => (
                <tr key={k}><td style={p(10.5, 500, T.dim, { paddingRight: 14, textAlign: "left" })}>{k}</td><td style={p(10.5, 600, T.ink, { textAlign: "right" })}>{v}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-6 mt-9 pt-5" style={{ borderTop: `1.5px solid ${T.ink}` }}>
        <div>
          <div style={p(9.5, 600, T.dim, { letterSpacing: "0.08em", textTransform: "uppercase" })}>Billed to</div>
          <div style={p(12.5, 600, T.ink)} className="mt-1">{d.to.name}</div>
          {d.to.phone && <div style={p(10.5, 400, T.ink2)}>{d.to.phone}</div>}
          {d.to.email && <div style={p(10.5, 400, T.ink2)}>{d.to.email}</div>}
        </div>
        <div>
          <div style={p(9.5, 600, T.dim, { letterSpacing: "0.08em", textTransform: "uppercase" })}>For</div>
          <div style={p(12.5, 600, T.ink)} className="mt-1">{d.title}</div>
          <div style={p(10.5, 400, T.ink2)}>{d.place}</div>
        </div>
      </div>

      <table className="w-full mt-8" style={{ borderCollapse: "collapse" }}>
        <thead>
          <tr style={{ background: T.sunk }}>
            {["Description", "Tax", "Amount, KES"].map((h, i) => (
              <th key={h} style={p(9.5, 600, T.dim, { letterSpacing: "0.06em", textTransform: "uppercase", textAlign: i ? "right" : "left", padding: "9px 12px" })}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {d.lines.map((l, i) => (
            <tr key={i} style={{ borderBottom: `1px solid ${T.line}` }}>
              <td style={p(11, 400, T.ink, { padding: "11px 12px" })}>{l.d}</td>
              <td style={p(10.5, 500, T.dim, { padding: "11px 12px", textAlign: "right", whiteSpace: "nowrap" })}>{TAX[l.tax]}</td>
              <td style={{ ...p(11, 600, T.ink, { padding: "11px 12px", textAlign: "right", whiteSpace: "nowrap" }), ...num }}>
                {l.amount < 0 ? "(" : ""}{Math.abs(l.amount).toLocaleString("en-KE")}{l.amount < 0 ? ")" : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex justify-between gap-6 mt-5">
        <div style={{ position: "relative", width: 200 }}>
          {paid && (
            <div style={{ position: "absolute", top: 4, left: 10, transform: "rotate(-12deg)", border: `3px solid ${T.sage}`, borderRadius: 10, padding: "6px 16px", ...p(22, 700, T.sage, { letterSpacing: "0.12em" }), opacity: 0.85 }}>
              PAID
              <div style={p(9, 600, T.sage, { letterSpacing: "0.04em" })}>{day(d.paidAt)}</div>
            </div>
          )}
        </div>
        <table style={{ minWidth: 280 }}>
          <tbody>
            {[["Subtotal", net], ["VAT at 16%", vat]].map(([k, v]) => (
              <tr key={k}><td style={p(11, 500, T.dim, { padding: "4px 12px" })}>{k}</td><td style={{ ...p(11, 600, T.ink, { padding: "4px 12px", textAlign: "right" }), ...num }}>{v.toLocaleString("en-KE")}</td></tr>
            ))}
            <tr style={{ borderTop: `1.5px solid ${T.ink}` }}>
              <td style={p(12.5, 700, T.ink, { padding: "9px 12px" })}>Total, KES</td>
              <td style={{ ...p(15, 700, T.ink, { padding: "9px 12px", textAlign: "right" }), ...num }}>{total.toLocaleString("en-KE")}</td>
            </tr>
            <tr>
              <td style={p(11, 500, T.dim, { padding: "4px 12px" })}>{paid ? "Amount paid" : "Balance due"}</td>
              <td style={{ ...p(11.5, 700, paid ? T.sage : T.murram, { padding: "4px 12px", textAlign: "right" }), ...num }}>{total.toLocaleString("en-KE")}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-2 gap-6 mt-10 p-4" style={{ background: T.sunk, borderRadius: 10 }}>
        <div>
          <div style={p(10.5, 600, T.ink)}>{paid ? "Payment received" : "How to pay"}</div>
          <div style={p(10, 400, T.ink2)} className="mt-1">
            {paid
              ? `Receipt ${d.receipt ?? "on file"}.`
              : `In the MKeja app with M-Pesa, or by M-Pesa paybill with ${d.ref} as the account number. Bank transfers: quote ${d.number}.`}
          </div>
        </div>
        <div>
          <div style={p(10.5, 600, T.ink)}>Tax</div>
          <div style={p(10, 400, T.ink2)} className="mt-1">
            {d.etims ? `KRA eTIMS invoice ${d.etims}.` : "An eTIMS tax invoice is issued once this is paid. Residential rent is exempt; refundable deposits are not a supply."}
          </div>
        </div>
      </div>
    </>
  );
};

const PdfLetter = ({ d }) => (
  <>
    <div className="flex items-start justify-between gap-6">
      <div className="flex items-center gap-2.5"><MkMark /><span style={p(17, 600, T.ink, { letterSpacing: "-0.02em" })}>MKeja</span></div>
      <div className="text-right">
        <div style={p(11.5, 600, T.ink)}>{ISSUER.name}</div>
        <div style={p(10.5, 400, T.dim)}>{ISSUER.line}</div>
        <div style={p(10.5, 400, T.dim)}>{ISSUER.email}</div>
      </div>
    </div>
    <div className="mt-10" style={p(11, 400, T.ink2)}>
      <div>{day(d.issued)}</div>
      <div className="mt-1">Our reference: {d.ref}</div>
      <div className="mt-5" style={p(11.5, 600, T.ink)}>{d.to.name}</div>
      {d.to.phone && <div>{d.to.phone}</div>}
      {d.to.email && <div>{d.to.email}</div>}
    </div>
    <div className="mt-7" style={p(13, 700, T.ink, { textTransform: "uppercase", letterSpacing: "0.04em" })}>{d.subject}</div>
    <div className="mt-4 space-y-3" style={p(11.5, 400, T.ink)}>
      <p>Dear {d.to.name.split(" ")[0]},</p>
      {d.body.map((x, i) => <p key={i}>{x}</p>)}
    </div>
    {d.facts?.length > 0 && (
      <table className="w-full mt-5" style={{ borderCollapse: "collapse" }}>
        <tbody>
          {d.facts.map(([k, v]) => (
            <tr key={k} style={{ borderBottom: `1px solid ${T.line}` }}>
              <td style={p(10.5, 500, T.dim, { padding: "8px 0", width: "38%" })}>{k}</td>
              <td style={{ ...p(11, 600, T.ink, { padding: "8px 0" }), ...num }}>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    )}
    <div className="mt-6 space-y-3" style={p(11.5, 400, T.ink)}>
      {d.close.map((x, i) => <p key={i}>{x}</p>)}
      <p className="pt-2">Yours sincerely,</p>
    </div>
    <div className="mt-10" style={{ width: 200, borderTop: `1px solid ${T.ink}` }} />
    <div style={p(11, 600, T.ink)} className="mt-1">{d.sign}</div>
    <div style={p(10.5, 400, T.dim)}>For {ISSUER.name}</div>
  </>
);

export const PdfModal = ({ data, close }) => {
  const { modal } = useApp();
  const d = data.doc;
  const out = modal && modal.closing;
  const fit = () => (typeof window === "undefined" ? 1 : Math.min(1, Math.max(0.4, (window.innerWidth - 48) / A4W)));
  const [z, setZ] = useState(fit);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);
  const file = `${d.number ?? d.ref}-${d.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`;
  const ZB = ({ icon: I, label, on }) => (
    <button onClick={on} aria-label={label} title={label} className="k-btn flex items-center justify-center" style={{ width: 32, height: 32, borderRadius: 8, background: "rgba(255,255,255,.08)" }}>
      <I size={15} color="#E6E7EE" />
    </button>
  );
  return (
    <div className="k-pdf fixed inset-0 z-50 flex items-center justify-center sm:p-4" role="dialog" aria-modal="true" aria-label={`${d.title}, PDF preview`}>
      <style>{PDF_PRINT_CSS}</style>
      <div className={cx("k-pdf-back absolute inset-0", out ? "k-fadeout" : "k-fadein")} style={{ background: "rgba(14,15,26,.7)" }} onClick={close} />
      <div className={cx("k-pdf-frame relative w-full h-full sm:h-auto flex flex-col sm:rounded-2xl overflow-hidden", out ? "k-out" : "k-rise")}
        style={{ maxWidth: 940, maxHeight: "100vh", background: "#3A3C47", boxShadow: "0 30px 70px -20px rgba(0,0,0,.6)" }}>
        <div className="k-pdf-bar flex items-center gap-2 px-3 py-2.5 shrink-0" style={{ background: "#2A2C35", borderBottom: "1px solid rgba(255,255,255,.08)" }}>
          <span className="shrink-0 flex items-center justify-center" style={{ width: 30, height: 30, borderRadius: 7, background: T.murram }}>
            <FileText size={15} color="#fff" />
          </span>
          <div className="min-w-0 flex-1">
            <div style={t(12.5, 600, "#fff")} className="truncate">{file}</div>
            <div style={t(11, 400, "#A3A6B6")}>Page 1 of 1 · A4</div>
          </div>
          <div className="hidden sm:flex items-center gap-1.5">
            <ZB icon={ZoomOut} label="Zoom out" on={() => setZ((v) => Math.max(0.4, +(v - 0.1).toFixed(2)))} />
            <span style={{ ...t(11.5, 600, "#E6E7EE"), ...num, width: 44, textAlign: "center" }}>{Math.round(z * 100)}%</span>
            <ZB icon={ZoomIn} label="Zoom in" on={() => setZ((v) => Math.min(1.6, +(v + 0.1).toFixed(2)))} />
          </div>
          <button onClick={() => window.print()} className="k-btn inline-flex items-center gap-1.5 px-3" style={{ height: 32, borderRadius: 8, background: "rgba(255,255,255,.08)", ...t(12, 600, "#fff") }} title="Save as PDF or print">
            <Download size={14} /> <span className="hidden sm:inline">Download</span>
          </button>
          <button onClick={() => window.print()} className="k-btn hidden sm:inline-flex items-center justify-center" aria-label="Print" style={{ width: 32, height: 32, borderRadius: 8, background: "rgba(255,255,255,.08)" }}>
            <Printer size={14} color="#fff" />
          </button>
          <button onClick={close} aria-label="Close" className="k-btn flex items-center justify-center" style={{ width: 32, height: 32, borderRadius: 8 }}>
            <X size={17} color="#E6E7EE" />
          </button>
        </div>
        <div className="k-pdf-desk overflow-auto flex-1" style={{ padding: "24px 16px 32px", maxHeight: "calc(100vh - 2rem - 53px)" }}>
          <div className="k-pdf-page mx-auto" style={{ zoom: z, width: A4W, minHeight: A4H, background: "#fff", boxShadow: "0 10px 30px -10px rgba(0,0,0,.5)", padding: "64px 64px 48px", position: "relative", fontFamily: FONT }}>
            {d.type === "letter" ? <PdfLetter d={d} /> : <PdfInvoice d={d} />}
            <div className="flex justify-between" style={{ position: "absolute", left: 64, right: 64, bottom: 28, ...p(9, 400, T.faint) }}>
              <span>Generated by MKeja on {day(TODAY)}{data.demo !== false ? " · sample document" : ""}</span>
              <span>Page 1 of 1</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* What the viewer is handed: a bill, or one of the two letters. */
const invoiceDoc = (c, b) => ({
  id: b.id, type: "invoice", number: b.number, title: b.label, issued: b.issued, due: b.due, status: b.status,
  paidAt: b.paidAt, receipt: b.receipt, etims: b.etims, ref: c.ref, place: c.property.name,
  to: { name: c.name, phone: c.phone, email: c.email }, lines: b.lines,
});
const offerLetter = (c) => {
  const deposit = Math.round((c.price * c.depositPct) / 100);
  return {
    id: `${c.id}-offer`, type: "letter", title: "Letter of offer", ref: c.ref, issued: c.tasks["reserve.offer"]?.at ?? TODAY,
    to: { name: c.name, phone: c.phone, email: c.email },
    subject: `Letter of offer: ${c.property.name}`,
    body: [
      `Following your viewing and the completion of our customer due diligence, we are pleased to offer you ${c.property.name}${c.property.beds !== "—" ? `, a ${c.property.beds} ${c.property.kind}` : ""}, on the terms below.`,
      "This offer is subject to contract. The sale agreement, prepared on the Law Society Conditions of Sale, will govern the transaction once signed by both parties.",
    ],
    facts: [
      ["Purchase price", fmt(c.price)], ["Booking fee", `${fmt(c.bookingFee)}, credited against the price`],
      ["Deposit", `${c.depositPct}%, ${fmt(deposit)}, on signing the agreement`], ["Balance", `${fmt(c.price - deposit - c.bookingFee)}, on completion`],
      ["Financing", c.financing === "mortgage" ? `Mortgage, ${c.lender}` : "Cash"], ["Vendor's advocate", c.advocate],
      ["Stamp duty", `Payable by the purchaser, 4% (about ${fmt(Math.round(c.price * 0.04))})`], ["Completion", c.target ? day(c.target) : "90 days from the agreement"],
    ],
    close: ["Please sign and return a copy of this letter, and pay the booking fee within seven days, to hold the property for you. The offer lapses after that."],
    sign: "A. Mwangi, Sales",
  };
};
const approvalLetter = (c) => ({
  id: `${c.id}-approval`, type: "letter", title: "Approval letter", ref: c.ref, issued: c.decision?.at ?? TODAY,
  to: { name: c.name, phone: c.phone, email: c.email },
  subject: `Your application for ${c.property.name}`,
  body: [
    `We are pleased to tell you that your application to rent ${c.property.name} has been approved${c.owner ? " by the estate office and by the owner" : ""}.`,
    "Your lease will follow by email for signature in the app. Your move-in invoice is raised at the same time, and your keys are handed over after the move-in inspection.",
  ],
  facts: [
    ["Home", `${c.property.name}, ${c.property.beds}`], ["Monthly rent", fmt(c.rent)],
    ["Security deposit", `${fmt(c.rent * 2)}, two months, refundable`], ["Water deposit", fmt(3_000)],
    ["Rent due", "On the 5th of each month"], ["Move-in date", c.moveIn ? day(c.moveIn) : "To be agreed"],
  ],
  close: ["Please accept within five days. After that the home may be offered to the next applicant."],
  sign: "Leasing desk",
});
/** A bill from the sales pipeline, in the same PDF form. */
export const saleBillDoc = (d, b) => ({
  id: `sale-${b.id}`, type: "invoice", number: b.number ?? `MK-${String(b.id).toUpperCase().padStart(8, "0").slice(-8)}`,
  title: BILL_LABEL[b.kind] ?? b.label, issued: b.issuedOn ?? b.dueOn ?? TODAY, due: b.dueOn, status: b.status === "paid" ? "paid" : "unpaid",
  paidAt: b.paidAt, receipt: null, etims: null, ref: d.ref, place: d.property?.name ?? "",
  to: { name: d.buyer, phone: d.phone, email: d.email },
  lines: [{ d: `${BILL_LABEL[b.kind] ?? b.label}, ${d.property?.name ?? "the property"}`, amount: b.amount, tax: "none" }],
});
const docsOf = (c) => [
  ...(c.type === "buyer" && c.tasks["reserve.offer"]?.s === "done" ? [offerLetter(c)] : []),
  ...(c.type === "tenant" && c.decision?.ok && c.tasks["approval.letter"]?.s === "done" ? [approvalLetter(c)] : []),
  ...c.bills.map((b) => invoiceDoc(c, b)),
];

/* ============================================================== the pieces */
const S_ICON = {
  done: [Check, T.sage, T.sageSoft], waiting: [Clock, T.lightDk, T.lightSoft], flagged: [CircleAlert, T.murram, T.murramSoft],
  na: [Minus, T.faint, T.sunk], todo: [Circle, T.faint, "transparent"],
};
const Status = ({ s, locked }) => {
  const [I, fg, bg] = locked && s !== "done" ? [Lock, T.faint, T.sunk] : S_ICON[s];
  return (
    <span className="shrink-0 flex items-center justify-center" style={{ width: 24, height: 24, borderRadius: 999, background: bg, border: s === "todo" && !locked ? `1.5px solid ${T.line}` : "none", marginTop: 1 }}>
      {s !== "todo" || locked ? <I size={13} color={fg} strokeWidth={2.4} /> : null}
    </span>
  );
};

/** Each phase as a tile with its own progress bar, the current one lit. */
export const PhaseTrack = ({ c, wide }) => (
  <div className={cx("grid gap-2", wide ? "grid-cols-2 sm:grid-cols-4 lg:grid-cols-7" : "grid-cols-2 sm:grid-cols-4")}>
    {c.phases.map((ph, i) => {
      const on = i === c.current && c.pct < 100 && c.st !== "declined";
      return (
        <div key={ph.key} className="p-2.5 min-w-0" style={{ borderRadius: 14, background: on ? T.night : T.sunk, opacity: ph.na ? 0.55 : 1 }}>
          <div className="flex items-center justify-between gap-1">
            <span style={t(10.5, 500, on ? T.nightDim : T.dim)}>Step {i + 1}</span>
            {ph.pct === 100 && !ph.na ? <Check size={12} color={on ? T.light : T.sage} /> : ph.locked ? <Lock size={11} color={T.faint} /> : ph.flagged ? <CircleAlert size={12} color={T.murram} /> : null}
          </div>
          <div style={t(12, 600, on ? "#fff" : T.ink)} className="truncate" title={ph.label}>{ph.label}</div>
          <div className="mt-2"><Bar pct={ph.na ? 0 : ph.pct} h={4} color={ph.pct === 100 ? T.sage : on ? T.light : T.night} track={on ? "rgba(255,255,255,.16)" : T.line} /></div>
          <div style={t(10.5, 500, on ? T.nightDim : T.faint)} className="mt-1">{ph.na ? "Not needed" : ph.locked ? "After approval" : `${ph.done} of ${ph.total}`}</div>
        </div>
      );
    })}
  </div>
);

/** The headline bar: how far along, and the one thing that happens next. */
export const Overall = ({ c, dark, self }) => (
  <div>
    <div className="flex items-end justify-between gap-3 mb-2">
      <div>
        <div style={t(12, 500, dark ? T.nightDim : T.dim)}>Overall progress</div>
        <div style={{ ...display(26, dark ? "#fff" : T.ink), ...num }}>{c.pct}%</div>
      </div>
      <div className="text-right" style={t(12, 500, dark ? T.nightDim : T.dim)}>
        {c.done} of {c.total} steps<br />
        {c.st === "declined" ? "Closed" : c.pct === 100 ? "Complete" : `Now: ${c.phases[c.current].label}`}
      </div>
    </div>
    <Bar pct={c.pct} h={10} color={c.st === "declined" ? T.faint : c.pct === 100 ? T.sage : dark ? T.light : T.night} track={dark ? "rgba(255,255,255,.14)" : T.sunk} />
    {c.next && c.st !== "declined" && (
      <p style={t(12.5, 500, dark ? "#fff" : T.ink2)} className="mt-2">
        Next: {c.next.label} <span style={{ color: dark ? T.nightDim : T.dim }}>· {(self ? OWNER_LABEL : OWNER_FOR_OFFICE)[c.next.who]}</span>
      </p>
    )}
  </div>
);

/** Who may tick what. Money is never ticked: it is paid. */
const canDo = (as, task) => {
  if (task.locked || task.s === "done" || task.s === "na" || task.billKind) return false;
  if (as === "office") return task.who !== "owner";
  if (as === "buyer") return task.who === "buyer";
  if (as === "tenant") return task.who === "tenant";
  if (as === "caretaker") return task.who === "caretaker";
  return false;
};
const DO_WORD = {
  "vetting.consent": "I consent", "apply.consent": "I consent", "reserve.accepted": "Sign the offer", "agreement.signed": "Sign",
  "lease.signed": "Sign the lease", "movein.rules": "I accept", "apply.form": "Submit", "vetting.sof": "Upload", "vetting.pof": "Upload",
  "vetting.kin": "Confirm", "settle.d7": "All good", "completion.stamp": "Upload receipt",
};

/** The phases, opened one at a time, with whatever this person can do in each. */
export const PhaseList = ({ c, as }) => {
  const { toast, open } = useApp();
  const [openKey, setOpenKey] = useState(() =>
    as === "caretaker"
      ? (c.phases.find((ph) => ph.tasks.some((x) => x.who === "caretaker" && x.s !== "done" && x.s !== "na")) ?? c.phases[c.current])?.key
      : c.phases[c.current]?.key);
  const self = as === "buyer" || as === "tenant";

  const doTask = (task) => {
    onboard.task(c.id, task.key, "done", `${task.label}${as === "office" ? "" : ` (${OWNER_LABEL[task.who] === "You" ? c.name : OWNER_LABEL[task.who]})`}.`);
    toast(self ? "Done, and the office has been told" : `${task.label}: done`);
  };
  const flag = (task) => { onboard.task(c.id, task.key, "flagged", `Flagged: ${task.label}.`, "Flagged for review by the office."); toast("Flagged for review", "error"); };
  const payBill = (b) => open("pay", {
    amount: b.amount, what: b.label, to: ISSUER.name, kind: "onboarding", demo: true,
    onPaid: () => onboard.pay(c.id, b.id),
  });

  return (
    <div className="space-y-2">
      {c.phases.map((ph, i) => {
        const on = openKey === ph.key;
        return (
          <div key={ph.key} style={{ background: T.sunk, borderRadius: 16, opacity: ph.na ? 0.6 : 1 }}>
            <button onClick={() => setOpenKey(on ? null : ph.key)} aria-expanded={on} className="k-btn w-full text-left flex items-center gap-3 px-3.5 py-3">
              <span className="shrink-0 flex items-center justify-center" style={{ width: 26, height: 26, borderRadius: 999, background: ph.pct === 100 && !ph.na ? T.sage : i === c.current ? T.night : T.paper, ...t(11.5, 700, ph.pct === 100 || i === c.current ? "#fff" : T.dim) }}>
                {ph.pct === 100 && !ph.na ? <Check size={14} color="#fff" /> : i + 1}
              </span>
              <span className="flex-1 min-w-0">
                <span className="flex items-center gap-2">
                  <span style={t(13.5, 600, T.ink)} className="truncate">{ph.label}</span>
                  {ph.locked && <Chip tone="neutral"><Lock size={11} /> After approval</Chip>}
                  {ph.flagged > 0 && <Chip tone="bad">{plural(ph.flagged, "flag", "flags")}</Chip>}
                </span>
                <span className="block mt-1.5" style={{ maxWidth: 240 }}><Bar pct={ph.na ? 0 : ph.pct} h={4} color={ph.pct === 100 ? T.sage : T.night} track={T.line} /></span>
              </span>
              <span style={{ ...t(12, 600, T.dim), ...num }}>{ph.na ? "Not needed" : `${ph.done}/${ph.total}`}</span>
              <ChevronDown size={15} color={T.dim} style={{ transform: on ? "rotate(180deg)" : "none", transition: "transform .25s" }} />
            </button>
            <div className={cx("k-collapse", !on && "is-gone")}>
              <div>
                <div className="px-3.5 pb-2">
                  {ph.tasks.map((task) => {
                    const mine = canDo(as, task);
                    const payable = task.bill && task.bill.status !== "paid";
                    const onHold = payable && !c.approved;
                    return (
                      <div key={task.key} className="flex items-start gap-3 py-2.5" style={{ borderTop: `1px solid ${T.line}` }}>
                        <Status s={task.s} locked={task.locked} />
                        <div className="flex-1 min-w-0">
                          <div style={t(13, 500, task.s === "na" ? T.faint : T.ink)}>{task.label}</div>
                          <div style={t(11.5, 400, T.dim)}>
                            {(self ? OWNER_LABEL : OWNER_FOR_OFFICE)[task.who]}
                            {task.at && task.s === "done" ? ` · ${day(task.at)}` : ""}
                            {task.why ? ` · ${task.why}` : ""}
                          </div>
                          {task.note && <div style={t(12, 500, task.s === "flagged" ? T.murram : task.s === "waiting" ? T.lightDk : T.sage)} className="mt-1">{task.note}</div>}
                        </div>
                        <div className="shrink-0 flex flex-wrap justify-end gap-1.5">
                          {task.bill && (
                            <Btn sm kind="line" icon={FileText} onClick={() => open("pdf", { doc: invoiceDoc(c, task.bill) })}>View</Btn>
                          )}
                          {payable && self && (onHold
                            ? <Chip tone="due">On hold</Chip>
                            : <Btn sm icon={Smartphone} onClick={() => payBill(task.bill)}>Pay</Btn>)}
                          {payable && as === "office" && (onHold
                            ? <Chip tone="due">Hold until approved</Chip>
                            : <Btn sm onClick={() => { onboard.pay(c.id, task.bill.id, "Recorded by the office"); toast(`${task.bill.label} recorded as paid`); }}>Record payment</Btn>)}
                          {!task.bill && task.billKind && as === "office" && !task.locked && task.s !== "na" && (
                            <Btn sm onClick={() => { onboard.raise(c.id, task.billKind); toast(`${BILL_LABEL[task.billKind]} raised and sent to ${c.name}`); }}>Raise invoice</Btn>
                          )}
                          {mine && (
                            <Btn sm kind={self ? "ink" : "line"} onClick={() => doTask(task)}>{self || as === "caretaker" ? DO_WORD[task.key] ?? "Done" : task.s === "flagged" ? "Resolve" : "Mark done"}</Btn>
                          )}
                          {mine && as === "office" && task.s !== "flagged" && ph.gate && (
                            <button onClick={() => flag(task)} className="k-btn px-2" style={t(11.5, 600, T.murram)}>Flag</button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

/** Letters and invoices, each opening as a PDF. */
export const Documents = ({ c, title = "Documents and invoices" }) => {
  const { open } = useApp();
  const docs = docsOf(c);
  return (
    <div>
      <h3 style={t(13, 600, T.ink)} className="mb-1">{title}</h3>
      {docs.length === 0 && <p style={t(13, 400, T.dim)} className="py-2">Nothing issued yet. Letters and invoices appear here as each step is reached.</p>}
      {docs.map((d, i) => (
        <Item key={d.id} onClick={() => open("pdf", { doc: d })}
          lead={<Lead icon={d.type === "letter" ? FileText : Receipt} tone={d.type === "letter" ? "info" : d.status === "paid" ? "ok" : "due"} />}
          title={d.type === "letter" ? d.title : `${d.title}, ${fmt(totalOf(d.lines))}`}
          detail={d.type === "letter" ? `Issued ${day(d.issued)} · PDF` : `${d.number} · ${d.status === "paid" ? `paid ${day(d.paidAt)}` : `due ${day(d.due) ?? "on receipt"}`} · PDF`}
          right={d.type === "letter" ? <Chip tone="info">Letter</Chip> : <Chip tone={d.status === "paid" ? "ok" : "due"}>{d.status === "paid" ? "Paid" : "Unpaid"}</Chip>}
          last={i === docs.length - 1} />
      ))}
    </div>
  );
};

/** The tenant's affordability and score, in the terms the criteria use. */
const Affordability = ({ c, compact }) => {
  const ratio = Math.round((c.rent / c.income) * 100);
  const ok = ratio <= 33;
  return (
    <div className={cx("grid gap-3", compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4")}>
      {[
        ["Score", <span key="s" className="flex items-center gap-2"><span>{c.score}</span><span className="flex-1" style={{ minWidth: 40 }}><Bar pct={c.score} h={5} color={c.score >= 85 ? T.sage : c.score >= 75 ? T.jac : T.lightDk} /></span></span>],
        ["Rent to income", <span key="r" style={{ color: ok ? T.sage : T.murram }}>{ratio}%{ok ? "" : ", over 33%"}</span>],
        ["Monthly income", short(c.income)],
        ["Employer", c.employer],
      ].map(([k, v]) => (
        <div key={k} className="min-w-0"><div style={t(11.5, 500, T.dim)}>{k}</div><div style={{ ...t(13, 600, T.ink), ...num }} className="mt-0.5 truncate">{v}</div></div>
      ))}
    </div>
  );
};

/** The approval gate: the office's decision, written down. */
const Decision = ({ c }) => {
  const { toast } = useApp();
  const [mode, setMode] = useState(null);
  const [note, setNote] = useState("");
  if (c.decision) {
    const ok = c.decision.ok;
    return (
      <div className="flex items-start gap-3 p-3.5" style={{ background: ok ? T.sageSoft : T.murramSoft, borderRadius: 16 }}>
        {ok ? <UserCheck size={18} color={T.sage} /> : <UserX size={18} color={T.murram} />}
        <div className="flex-1">
          <div style={t(13, 600, ok ? T.sage : T.murram)}>{ok ? (c.type === "tenant" && c.owner ? "Recommended by the office" : "Approved") : "Declined"} on {day(c.decision.at)}</div>
          <div style={t(12.5, 400, T.ink2)}>{c.decision.note} <span style={{ color: T.dim }}>· {c.decision.by}</span></div>
          {c.ownerPending && <div style={t(12.5, 500, T.lightDk)} className="mt-1">Waiting on {c.owner}, the owner, to approve.</div>}
        </div>
      </div>
    );
  }
  const go = (ok) => {
    onboard.decide(c.id, ok, note.trim() || (ok ? "All checks passed." : "Did not meet the criteria."));
    toast(ok ? (c.type === "tenant" && c.owner ? `Recommended to ${c.owner}` : `${c.name} approved`) : `${c.name} declined, and told why`);
    setMode(null); setNote("");
  };
  const left = c.phases.find((p) => p.gate).tasks.filter((x) => x.s !== "done" && x.s !== "na").length;
  return (
    <div className="p-4" style={{ background: T.sunk, borderRadius: 16 }}>
      <div className="flex items-center gap-2 flex-wrap">
        <ShieldCheck size={16} color={T.jac} />
        <span style={t(13.5, 600, T.ink)}>Approval gate</span>
        <span style={t(12, 400, T.dim)}>{c.vettingDone ? "Every check is in." : `${plural(left, "check", "checks")} still open.`} Nothing past this point happens, and no money is taken, until a decision is recorded.</span>
      </div>
      {mode ? (
        <div className="mt-3 space-y-3 k-rise">
          <Field label={mode === "ok" ? "What made this a yes?" : "Why not? The applicant is told this reason."} area value={note} onChange={setNote}
            placeholder={mode === "ok" ? "Income verified, clean CRB, good reference." : c.type === "tenant" ? "Rent would be 42% of income. We can offer D-12 instead." : "Source of funds could not be evidenced."} />
          <div className="flex gap-2 flex-wrap">
            <Btn sm disabled={mode === "no" && note.trim().length < 5} onClick={() => go(mode === "ok")}>{mode === "ok" ? (c.type === "tenant" && c.owner ? "Recommend to the owner" : "Approve") : "Decline"}</Btn>
            <Btn sm kind="line" onClick={() => setMode(null)}>Cancel</Btn>
          </div>
        </div>
      ) : (
        <div className="flex gap-2 flex-wrap mt-3">
          <Btn sm icon={UserCheck} disabled={!c.vettingDone} onClick={() => setMode("ok")}>{c.type === "tenant" && c.owner ? "Recommend to the owner" : "Approve"}</Btn>
          <Btn sm kind="line" icon={UserX} onClick={() => setMode("no")}>Decline</Btn>
          {!c.vettingDone && <span style={t(12, 500, T.dim)} className="self-center">Approve unlocks once every check is done or resolved.</span>}
        </div>
      )}
    </div>
  );
};

/* ================================================== the office: one board */
const CaseBoard = ({ type }) => {
  const S = useOnboarding();
  const { open } = useApp();
  const list = S.cases.filter((c) => c.type === type).map(derive);
  const [filter, setFilter] = useState("active");
  const [openId, setOpenId] = useState(null);
  const F = {
    active: (c) => c.st !== "done" && c.st !== "declined",
    decide: (c) => c.st === "decide" || c.st === "flagged" || c.st === "owner",
    done: (c) => c.st === "done",
    declined: (c) => c.st === "declined",
    all: () => true,
  };
  const shown = list.filter(F[filter]).sort((a, b) => (a.st === "decide" ? -1 : 0) - (b.st === "decide" ? -1 : 0) || a.pct - b.pct);
  const sel = shown.find((c) => c.id === openId) ?? shown[0];
  const buyer = type === "buyer";

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {[["active", "In progress"], ["decide", "Needs you"], ["done", "Onboarded"], ["declined", "Declined"], ["all", "Everyone"]].map(([k, l]) => {
          const on = filter === k;
          return (
            <button key={k} onClick={() => { setFilter(k); setOpenId(null); }} aria-pressed={on}
              className="k-btn text-left px-3 py-2.5" style={{ borderRadius: 14, background: on ? T.night : T.paper, transition: "background-color .3s" }}>
              <div style={t(11.5, 500, on ? T.nightDim : T.dim)}>{l}</div>
              <div style={{ ...display(18, on ? "#fff" : T.ink), ...num }}>{list.filter(F[k]).length}</div>
            </button>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <Panel pad={0} className="lg:col-span-5" style={{ overflow: "hidden" }}>
          <div key={filter} className="k-stag">
            {shown.length === 0 && <p className="px-5 py-5" style={t(13.5, 400, T.dim)}>Nobody here.</p>}
            {shown.map((c) => {
              const on = sel?.id === c.id;
              return (
                <button key={c.id} onClick={() => setOpenId(c.id)} aria-pressed={on}
                  className="k-btn k-rowh w-full text-left px-4 py-3 relative block" style={{ borderTop: `1px solid ${T.line}`, background: on ? T.sunk : "transparent" }}>
                  <span aria-hidden="true" style={{ position: "absolute", left: 0, top: 10, bottom: 10, width: 3, borderRadius: 3, background: T.night, transform: on ? "scaleY(1)" : "scaleY(0)", transition: "transform .3s" }} />
                  <span className="flex items-start gap-3">
                    <Lead icon={buyer ? Landmark : KeyRound} tone={c.st === "done" ? "ok" : c.st === "declined" ? "neutral" : c.flags.length ? "bad" : c.st === "decide" || c.st === "owner" ? "due" : "info"} />
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center justify-between gap-2">
                        <span style={t(13.5, 600, T.ink)} className="truncate">{c.name}</span>
                        <span style={{ ...t(12.5, 600, c.pct === 100 ? T.sage : T.ink), ...num }}>{c.pct}%</span>
                      </span>
                      <span style={t(12, 400, T.dim)} className="block truncate">{c.property.name} · {STATUS[c.st][1]}</span>
                      <span className="block mt-2"><Bar pct={c.pct} h={5} color={c.st === "declined" ? T.faint : c.pct === 100 ? T.sage : c.flags.length ? T.murram : T.night} /></span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </Panel>

        <div className="lg:col-span-7 lg:sticky" style={{ top: 20 }}>
          {sel ? (
            <Panel pad={22} key={sel.id} className="k-page space-y-5">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <SChip c={sel} />
                  {buyer && <Chip tone={sel.risk === "low" ? "ok" : sel.risk === "medium" ? "due" : "bad"}>{sel.risk} risk</Chip>}
                  {buyer && <Chip tone="neutral">{sel.financing === "mortgage" ? `Mortgage, ${sel.lender}` : "Cash buyer"}</Chip>}
                  {!buyer && sel.owner && <Chip tone="info">Owner: {sel.owner}</Chip>}
                  <span style={t(11.5, 500, T.faint)}>{sel.ref}</span>
                </div>
                <h2 style={display(21)} className="mt-3">
                  {buyer ? `${sel.name} is buying ${sel.property.name}.` : `${sel.name} is moving into ${sel.property.name}.`}
                </h2>
                <p style={t(13, 400, T.dim)} className="mt-1">
                  {buyer
                    ? `${fmt(sel.price)} · advocate ${sel.advocate}${sel.target ? ` · completion by ${day(sel.target)}` : ""}`
                    : `${fmt(sel.rent)} a month · ${sel.moveIn ? `moving in ${day(sel.moveIn)}` : "no move-in date yet"}`}
                </p>
              </div>

              <Overall c={sel} />
              <PhaseTrack c={sel} />
              {!buyer && <div className="p-3.5" style={{ border: `1px solid ${T.line}`, borderRadius: 16 }}><Affordability c={sel} /></div>}
              {sel.flags.length > 0 && (
                <div className="space-y-2">
                  {sel.flags.map((f) => (
                    <div key={f.key} className="flex gap-2.5 p-3" style={{ background: T.murramSoft, borderRadius: 14 }}>
                      <CircleAlert size={16} color={T.murram} className="shrink-0 mt-0.5" />
                      <div><div style={t(13, 600, T.murram)}>{f.label}</div><div style={t(12.5, 400, T.ink2)}>{f.note}</div></div>
                    </div>
                  ))}
                </div>
              )}
              <Decision c={sel} />
              <PhaseList c={sel} as="office" key={sel.id + sel.current} />
              <Documents c={sel} />
              <div>
                <h3 style={t(13, 600, T.ink)} className="mb-3">What has happened</h3>
                <Timeline items={sel.events} />
              </div>
            </Panel>
          ) : (
            <Panel pad={24}><p style={t(14, 600, T.ink)}>Nothing selected.</p></Panel>
          )}
        </div>
      </div>
    </div>
  );
};

/** Sales: buyers from vetting through to the keys. */
export const BuyerOnboarding = () => {
  const S = useOnboarding();
  const list = S.cases.filter((c) => c.type === "buyer").map(derive);
  const avg = list.length ? Math.round(list.reduce((s, c) => s + c.pct, 0) / list.length) : 0;
  return (
    <div className="space-y-5">
      <Ticker items={[
        ["In vetting", String(list.filter((c) => c.needsDecision && c.st !== "declined").length), "KYC"],
        ["Flags", String(list.reduce((s, c) => s + c.flags.length, 0)), list.some((c) => c.flags.length) ? "look at these" : "none", list.some((c) => c.flags.length) ? "bad" : "ok"],
        ["Approved", String(list.filter((c) => c.approved && c.pct < 100).length), "in progress"],
        ["Awaiting title", String(list.filter((c) => c.phases.find((p) => p.key === "completion").tasks.find((x) => x.k === "registered").s === "waiting").length), "at Lands"],
        ["Average progress", `${avg}%`, "across buyers"],
      ]} />
      <CaseBoard type="buyer" />
    </div>
  );
};

/** Leasing: applicants from the form through to the 30-day check-in. */
export const TenantOnboarding = () => {
  const S = useOnboarding();
  const list = S.cases.filter((c) => c.type === "tenant").map(derive);
  const moving = list.filter((c) => c.approved && c.pct < 100 && c.moveIn && c.moveIn.slice(0, 7) === TODAY.slice(0, 7));
  const scored = list.filter((c) => c.st !== "declined");
  return (
    <div className="space-y-5">
      <Ticker items={[
        ["Applicants", String(list.filter((c) => c.needsDecision && c.st !== "declined").length), "in vetting"],
        ["Ready to decide", String(list.filter((c) => c.st === "decide").length), "all checks in", list.some((c) => c.st === "decide") ? "bad" : "ok"],
        ["With owners", String(list.filter((c) => c.ownerPending).length), "awaiting approval"],
        ["Moving in", String(moving.length), "this month"],
        ["Average score", String(Math.round(scored.reduce((s, c) => s + c.score, 0) / (scored.length || 1))), "out of 100"],
      ]} />
      <CaseBoard type="tenant" />
      <Panel pad={22}>
        <PanelHead title="The written criteria" note="The same for every applicant, decided before the first file is opened" />
        <div className="grid sm:grid-cols-2 gap-x-6">
          {[
            [ShieldCheck, "Identity", "ID verified against IPRS and a KRA PIN on iTax. Consent comes first, under the Data Protection Act."],
            [Receipt, "Affordability", "Rent no more than a third of verified income: payslips, or six months of bank or M-Pesa statements."],
            [BadgeCheck, "Credit", "A CRB report from Metropol or TransUnion. Settled or old listings don't count against anyone."],
            [Home, "History", "A reference from the last landlord. No reply after two requests is recorded, not held against the applicant."],
          ].map(([I, a, b], i) => <Item key={a} lead={<Lead icon={I} tone="info" />} title={a} detail={b} last={i >= 2} />)}
        </div>
      </Panel>
    </div>
  );
};

/** Shown on a deal in the sales pipeline: where its buyer is in onboarding. */
export const DealVetting = ({ dealId, onOpen }) => {
  const S = useOnboarding();
  const raw = S.cases.find((c) => c.dealId === dealId);
  if (!raw) return null;
  const c = derive(raw);
  return (
    <button onClick={onOpen} className="k-btn w-full text-left p-3.5" style={{ background: T.sunk, borderRadius: 16 }}>
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2"><ShieldCheck size={15} color={T.jac} /><span style={t(13, 600, T.ink)}>Onboarding</span><SChip c={c} /></span>
        <span style={{ ...t(12.5, 600, T.ink), ...num }}>{c.pct}%</span>
      </div>
      <div className="mt-2"><Bar pct={c.pct} h={5} color={c.pct === 100 ? T.sage : c.flags.length ? T.murram : T.night} track={T.line} /></div>
      <div style={t(12, 400, T.dim)} className="mt-1.5">{c.next ? `Next: ${c.next.label}` : "Complete"} · open the onboarding file</div>
    </button>
  );
};

/* ======================================================= the buyer's own page */
export const OwnerPurchase = () => {
  const S = useOnboarding();
  const mine = S.cases.filter((c) => c.type === "buyer" && c.mine === "homeowner").map(derive);
  const [id, setId] = useState(mine[0]?.id);
  const c = mine.find((x) => x.id === id) ?? mine[0];
  if (!c) return <Panel pad={24}><p style={t(13.5, 400, T.dim)}>You aren't buying anything through the estate right now.</p></Panel>;
  const paid = c.bills.filter((b) => b.status === "paid").reduce((s, b) => s + b.amount, 0);
  return (
    <div className="space-y-6">
      <Scene>
        <div className="grid lg:grid-cols-5 gap-6 items-center">
          <div className="lg:col-span-3">
            <p style={t(13.5, 500, T.nightDim)}>Your purchase · {c.ref}</p>
            <h1 style={display(32, "#fff")} className="mt-2">
              {c.pct === 100 ? `${c.property.name} is yours, and everything is done.` : `${c.property.name} is yours. ${plural(c.total - c.done, "step", "steps")} left to wrap up.`}
            </h1>
            <p style={t(13.5, 400, T.nightDim)} className="mt-2">
              {c.next ? `Waiting on: ${c.next.label.toLowerCase()} (${OWNER_LABEL[c.next.who].toLowerCase()}).` : "Your title is registered."}
            </p>
          </div>
          <div className="lg:col-span-2"><Overall c={c} dark self /></div>
        </div>
      </Scene>
      {mine.length > 1 && <Seg label="Purchase" value={c.id} onChange={setId} options={mine.map((x) => [x.id, x.property.code])} />}
      <PhaseTrack c={c} wide />
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          <Panel pad={22}>
            <PanelHead title="Every step of your purchase" note="Who does what, from vetting to the title in your name" />
            <PhaseList c={c} as="buyer" />
          </Panel>
        </div>
        <div className="lg:col-span-5 space-y-6">
          <Panel pad={22}>
            <PanelHead title="What you've paid" note={`Price ${fmt(c.price)}, plus service charge set-up`} />
            <div style={{ ...display(26), ...num }}>{fmt(paid)}</div>
            <div className="mt-3"><Bar pct={Math.min(100, (paid / c.price) * 100)} color={T.sage} /></div>
            <p style={t(12.5, 400, T.dim)} className="mt-2">Stamp duty is paid to KRA directly, so it isn't on these invoices.</p>
          </Panel>
          <Panel pad={22}><Documents c={c} title="Your letters and invoices" /></Panel>
          <Panel pad={22}>
            <PanelHead title="Your file" />
            <Timeline items={c.events} />
          </Panel>
        </div>
      </div>
    </div>
  );
};

/* ================================================ the owner approves tenants */
export const OwnerIncoming = ({ owner = "Grace Njoroge" }) => {
  const S = useOnboarding();
  const { toast, open } = useApp();
  const list = S.cases.filter((c) => c.type === "tenant" && c.owner === owner).map(derive);
  const [declining, setDeclining] = useState(null);
  const [reason, setReason] = useState("");
  if (!list.length) return null;
  return (
    <Panel pad={22}>
      <PanelHead title="Tenants moving into your homes" note="Vetted by the estate office. You see the result of each check, not the CRB report itself." />
      <div className="space-y-4">
        {list.map((c) => {
          const vet = c.phases.find((p) => p.key === "vetting");
          return (
            <div key={c.id} className="p-4" style={{ background: T.sunk, borderRadius: 18 }}>
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <div className="flex items-center gap-2 flex-wrap"><span style={t(14, 600, T.ink)}>{c.name}</span><SChip c={c} /></div>
                  <div style={t(12.5, 400, T.dim)}>{c.property.name} · {fmt(c.rent)} a month{c.moveIn ? ` · moving in ${day(c.moveIn)}` : ""}</div>
                </div>
                <span style={{ ...t(13, 600, T.ink), ...num }}>{c.pct}%</span>
              </div>
              <div className="mt-2.5"><Bar pct={c.pct} h={6} color={c.pct === 100 ? T.sage : T.night} track={T.line} /></div>
              <div className="mt-3 p-3" style={{ background: T.paper, borderRadius: 14 }}><Affordability c={c} compact /></div>
              <div className="grid sm:grid-cols-2 gap-x-4 mt-3">
                {vet.tasks.map((x) => (
                  <div key={x.key} className="flex items-center gap-2 py-1"><Status s={x.s} /><span style={t(12.5, 500, T.ink2)}>{x.label}</span></div>
                ))}
              </div>
              {c.decision && <p style={t(12.5, 400, T.ink2)} className="mt-3">The office: “{c.decision.note}”</p>}
              {c.ownerPending && (
                declining === c.id ? (
                  <div className="mt-3 space-y-2 k-rise">
                    <Field label="Why not? The office passes this on." area value={reason} onChange={setReason} placeholder="I'd prefer a tenant who can stay for two years." />
                    <div className="flex gap-2">
                      <Btn sm disabled={reason.trim().length < 5} onClick={() => { onboard.ownerDecide(c.id, false, reason.trim()); setDeclining(null); setReason(""); toast("Declined. The office will offer the next applicant."); }}>Decline</Btn>
                      <Btn sm kind="line" onClick={() => setDeclining(null)}>Cancel</Btn>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-2 flex-wrap mt-3">
                    <Btn sm icon={UserCheck} onClick={() => { onboard.ownerDecide(c.id, true); toast(`${c.name} approved. The office will send the lease.`); }}>Approve {c.name.split(" ")[0]}</Btn>
                    <Btn sm kind="line" icon={UserX} onClick={() => setDeclining(c.id)}>Decline</Btn>
                  </div>
                )
              )}
              {docsOf(c).length > 0 && (
                <div className="flex gap-2 flex-wrap mt-3">
                  {docsOf(c).filter((d) => d.type === "letter" || d.title === BILL_LABEL.move_in).map((d) => (
                    <Btn key={d.id} sm kind="line" icon={FileText} onClick={() => open("pdf", { doc: d })}>{d.title}</Btn>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Panel>
  );
};

/* =================================================== the tenant's own page */
export const TenantMoveIn = () => {
  const S = useOnboarding();
  const raw = S.cases.find((c) => c.type === "tenant" && c.mine === "tenant");
  if (!raw) return <Panel pad={24}><p style={t(13.5, 400, T.dim)}>No tenancy file yet.</p></Panel>;
  const c = derive(raw);
  const deposit = c.rent * 2 + 3_000;
  return (
    <div className="space-y-6">
      <Scene>
        <div className="grid lg:grid-cols-5 gap-6 items-center">
          <div className="lg:col-span-3">
            <p style={t(13.5, 500, T.nightDim)}>{c.property.name} · tenancy {c.ref}</p>
            <h1 style={display(32, "#fff")} className="mt-2">
              {c.pct === 100 ? "You're fully moved in. Every step is done." : `${plural(c.total - c.done, "step", "steps")} left before you're fully moved in.`}
            </h1>
            <p style={t(13.5, 400, T.nightDim)} className="mt-2">Moved in {day(c.moveIn)}. Your deposit of {fmt(deposit)} is held in a separate account and comes back against your move-in inventory.</p>
          </div>
          <div className="lg:col-span-2"><Overall c={c} dark self /></div>
        </div>
      </Scene>
      <PhaseTrack c={c} wide />
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <Panel pad={22}>
            <PanelHead title="From application to keys" note="Every step of your move-in, and who did it" />
            <PhaseList c={c} as="tenant" />
          </Panel>
        </div>
        <div className="lg:col-span-5 space-y-6">
          <Panel pad={22}><Documents c={c} title="Your letters and invoices" /></Panel>
          <Panel pad={22}>
            <PanelHead title="What was checked, and why" />
            <Insight>Your ID, KRA PIN, income and CRB report were checked once, with your consent, and only the result is kept on file.</Insight>
            <Insight last>The inventory you signed on move-in day is what your deposit is measured against when you leave. Ask the caretaker for a copy any time.</Insight>
          </Panel>
          <Panel pad={22}>
            <PanelHead title="Your file" />
            <Timeline items={c.events} />
          </Panel>
        </div>
      </div>
    </div>
  );
};

/* ===================================================== the caretaker's list */
export const CaretakerMoveIns = ({ estate = "Kilimani Heights" }) => {
  const S = useOnboarding();
  const cases = S.cases.map(derive).filter((c) => c.property.estate === estate && c.approved && c.st !== "declined");
  const jobs = cases.flatMap((c) => c.phases.flatMap((p) => p.tasks.filter((x) => x.who === "caretaker" && x.s !== "na").map((x) => ({ ...x, c }))));
  const todo = jobs.filter((j) => j.s !== "done");
  const byCase = cases.filter((c) => todo.some((j) => j.c.id === c.id));
  return (
    <div className="space-y-6">
      <Title sub={`New residents at ${estate}: inspections, inventories, meter readings and keys. Each tick shows up on their own page.`}>
        {todo.length ? `${plural(todo.length, "handover job", "handover jobs")} for ${plural(byCase.length, "new resident", "new residents")}.` : "Nobody is moving in right now."}
      </Title>
      <Figures items={[
        ["Moving in", String(byCase.length), "approved"],
        ["Jobs open", String(todo.length), todo.length ? "for you" : "none", todo.length ? "due" : "ok"],
        ["Done this year", String(jobs.length - todo.length), "handovers"],
        ["Waiting on lease", String(byCase.filter((c) => c.phases.find((p) => p.key === "lease" || p.key === "completion")?.pct < 100).length), "keys not yet due"],
      ]} />
      {byCase.map((c) => (
        <Panel key={c.id} pad={22}>
          <div className="flex items-start justify-between gap-3 flex-wrap mb-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap"><span style={t(15, 600, T.ink)}>{c.name}</span><Chip tone={c.type === "buyer" ? "ai" : "info"}>{c.type === "buyer" ? "New owner" : "New tenant"}</Chip></div>
              <div style={t(12.5, 400, T.dim)}>{c.property.name}{c.moveIn ? ` · moving in ${day(c.moveIn)}` : c.target ? ` · completion by ${day(c.target)}` : ""}{c.phone ? ` · ${c.phone}` : ""}</div>
            </div>
            <span style={{ ...t(13, 600, T.ink), ...num }}>{c.pct}% onboarded</span>
          </div>
          <Bar pct={c.pct} h={6} />
          <div className="mt-4"><PhaseList c={c} as="caretaker" /></div>
        </Panel>
      ))}
      {byCase.length === 0 && <Panel pad={22}><p style={t(13.5, 400, T.dim)}>When the office approves someone for a home on your estate, their handover jobs appear here.</p></Panel>}
    </div>
  );
};
