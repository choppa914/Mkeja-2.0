import type { Evidence, InvoiceDoc } from "@/lib/invoice-types";

/**
 * The bill the demonstration mode shows: an October rent invoice carrying a
 * late-rent penalty worked out by the nightly job, and a noise penalty the
 * tenant has disputed. Each one quotes the estate rule it came from and the
 * facts the office checked.
 *
 * It lives in its own module because both the server (the printable invoice
 * page) and the browser (the tenant's Rent screen) render it.
 */

const LATE_RULE = {
  label: "Late rent charge",
  detail: "Rent is due on the 5th. After a 3-day grace period, KES 500 a day applies, capped at KES 5,000.",
  mode: "per_day",
  graceDays: 3,
  amountKes: 500,
  percent: null,
  capKes: 5000,
};

const LATE: Evidence = {
  rule: LATE_RULE,
  facts: [
    { label: "Bill", value: "September rent" },
    { label: "Amount", value: "KES 45,000" },
    { label: "Was due on", value: "05 Sep 2026" },
    { label: "Grace period", value: "3 days" },
    { label: "Paid on", value: "13 Sep 2026" },
    { label: "Days late", value: "8" },
  ],
  computed: "5 days past the 3-day grace period × KES 500 a day",
  sources: [{ kind: "invoice", id: "demo-sep", label: "September rent, MK-7F21C088" }],
  raisedBy: "Automatic, from the estate late-payment rule",
  raisedOn: "14 Sep 2026",
};

const NOISE: Evidence = {
  rule: {
    label: "Quiet hours breach",
    detail: "Quiet hours run from 10 PM to 6 AM. A confirmed breach is KES 2,000, after one written warning.",
    mode: "flat",
    graceDays: 0,
    amountKes: 2000,
    percent: null,
    capKes: null,
  },
  facts: [
    { label: "Reported by", value: "2 neighbours, B-02 and B-06" },
    { label: "Night", value: "20 Sep 2026, 11:40 PM to 1:20 AM" },
    { label: "Checked by", value: "Night guard log, gate B" },
    { label: "Warning given", value: "21 Sep 2026, first written warning" },
    { label: "Second breach", value: "27 Sep 2026, 12:10 AM" },
  ],
  computed: "Quiet hours breach, a flat charge, after one written warning",
  sources: [{ kind: "incident", id: "demo-inc-1", label: "Noise report INC-4B21, block B" }],
  raisedBy: "The estate office",
  raisedOn: "28 Sep 2026",
};

const DISPUTED_NOISE: Evidence = {
  ...NOISE,
  dispute: {
    at: "29 Sep 2026",
    reason: "We had a family gathering that ended at 11 PM. The noise after that was from the flat above, not ours.",
    paths: [],
  },
};

export const DEMO_INVOICE: InvoiceDoc = {
  id: "demo",
  number: "MK-4A9E2210",
  kind: "rent",
  description: "October rent",
  period: "2026-10-01",
  dueOn: "2026-10-05",
  status: "unpaid",
  paidAt: null,
  etimsReceipt: null,
  totalKes: 49_500,
  chargesKes: 45_000,
  penaltyKes: 4_500,
  creditKes: 0,
  lines: [
    { id: "l1", kind: "rent", description: "October rent", amountKes: 45_000, evidence: null, penaltyId: null },
    { id: "l2", kind: "penalty", description: "Late rent charge (8 days late)", amountKes: 2_500, evidence: LATE, penaltyId: "p1" },
    { id: "l3", kind: "penalty", description: "Quiet hours breach, 27 September", amountKes: 2_000, evidence: DISPUTED_NOISE, penaltyId: "p2" },
  ],
  penalties: [
    {
      id: "p1", reason: "late_rent", status: "charged", amountKes: 2_500, daysLate: 8, baseKes: 45_000,
      note: "Late rent charge, 8 days late", resolution: null, createdAt: "2026-09-14T09:00:00+03:00",
      evidence: LATE, evidencePaths: [],
    },
    {
      id: "p2", reason: "noise", status: "disputed", amountKes: 2_000, daysLate: null, baseKes: null,
      note: "Quiet hours breach, 27 September", resolution: null, createdAt: "2026-09-28T09:00:00+03:00",
      evidence: DISPUTED_NOISE, evidencePaths: [],
    },
  ],
  payer: { name: "Faith Adhiambo", phone: "0712 345 678" },
  unit: { code: "B-04", estate: "Kilimani Heights" },
  issuer: { name: "IHS Estate Management", kraPin: "P051234567M" },
  payments: [],
  demo: true,
};

/** The bills the tenant's history shows while the app runs on sample data. */
export const DEMO_BILLS = [
  { id: "demo", number: "MK-4A9E2210", kind: "rent", what: "October rent", period: "2026-10-01", amount: 49_500, dueOn: "2026-10-05", status: "unpaid", paidAt: null, etims: null, penaltyKes: 4_500, creditKes: 0, lines: [] },
  { id: "demo-sep", number: "MK-7F21C088", kind: "rent", what: "September rent", period: "2026-09-01", amount: 45_000, dueOn: "2026-09-05", status: "paid", paidAt: "2026-09-13", etims: "0060012345", penaltyKes: 0, creditKes: 0, lines: [] },
  { id: "demo-aug", number: "MK-2C08A441", kind: "rent", what: "August rent", period: "2026-08-01", amount: 45_000, dueOn: "2026-08-05", status: "paid", paidAt: "2026-08-03", etims: "0060011902", penaltyKes: 0, creditKes: 0, lines: [] },
  { id: "demo-water", number: "MK-91B4D220", kind: "utility", what: "Water, August", period: "2026-08-01", amount: 1_800, dueOn: "2026-08-28", status: "paid", paidAt: "2026-08-28", etims: "0060011880", penaltyKes: 0, creditKes: 0, lines: [] },
  { id: "demo-jun", number: "MK-55A1E700", kind: "rent", what: "June rent", period: "2026-06-01", amount: 46_500, dueOn: "2026-06-05", status: "paid", paidAt: "2026-06-14", etims: "0060011455", penaltyKes: 1_500, creditKes: 0, lines: [] },
];
