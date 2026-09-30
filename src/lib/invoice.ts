import "server-only";
import { requireUser } from "@/lib/auth";
import { HttpError } from "@/lib/http";

/* eslint-disable @typescript-eslint/no-explicit-any */
// Rows come from an untyped Supabase client, as in lib/bootstrap.ts.

const one = <T,>(x: T | T[] | null | undefined): T | undefined => (Array.isArray(x) ? x[0] : x ?? undefined);

/** One checked fact behind a line: "Was due on, 5 September 2026". */
export type Fact = { label: string; value: string };
export type Evidence = {
  rule?: { label: string; detail?: string | null; mode: string; graceDays: number; amountKes?: number | null; percent?: number | null; capKes?: number | null } | null;
  facts?: Fact[];
  computed?: string;
  sources?: { kind: string; id: string; label: string }[];
  raisedBy?: string;
  raisedOn?: string;
  dispute?: { at: string; reason: string; paths?: string[] };
  waiver?: { at: string; reason: string; credited?: boolean };
  answer?: { at: string; outcome: string; reason: string };
};

export type InvoiceLine = {
  id: string;
  kind: string;
  description: string;
  amountKes: number;
  evidence: Evidence | null;
  penaltyId: string | null;
};

export type PenaltyRow = {
  id: string;
  reason: string;
  status: "charged" | "disputed" | "waived" | "upheld";
  amountKes: number;
  daysLate: number | null;
  baseKes: number | null;
  note: string | null;
  resolution: string | null;
  createdAt: string;
  evidence: Evidence;
  evidencePaths: string[];
};

export type InvoiceDoc = {
  id: string;
  number: string;
  kind: string;
  description: string;
  period: string | null;
  dueOn: string | null;
  status: string;
  paidAt: string | null;
  etimsReceipt: string | null;
  totalKes: number;
  chargesKes: number;
  penaltyKes: number;
  creditKes: number;
  lines: InvoiceLine[];
  penalties: PenaltyRow[];
  payer: { name: string; phone: string | null } | null;
  unit: { code: string; estate: string } | null;
  issuer: { name: string; kraPin: string | null } | null;
  payments: { receipt: string | null; amountKes: number; method: string; at: string | null; status: string }[];
  demo?: boolean;
};

const LINE_ORDER: Record<string, number> = {
  rent: 0, service_charge: 1, utility: 2, management_fee: 3, order: 4,
  booking_fee: 5, deposit: 6, sale_balance: 7, fee: 8, penalty: 50, credit: 60,
};

/**
 * One bill, with everything it is made of. RLS decides whether the caller may
 * see it, so a wrong id reads as "not found" rather than leaking that it exists.
 */
export async function loadInvoice(id: string): Promise<InvoiceDoc> {
  const { sb } = await requireUser();
  const { data: inv } = await sb
    .from("invoices")
    .select(
      `id, kind, description, period, due_on, status, paid_at, etims_receipt, amount_kes, unit_id, deal_id,
       profiles:payer_id (full_name, phone),
       units:unit_id (code, estate_name, estates:estate_id (name, orgs:org_id (name, kra_pin)))`,
    )
    .eq("id", id)
    .maybeSingle();
  if (!inv) throw new HttpError(404, "We couldn't find that invoice on your account.");

  const [lines, penalties, payments] = await Promise.all([
    sb.from("invoice_lines").select("id, kind, description, amount_kes, evidence, penalty_id, sort").eq("invoice_id", id).order("sort").order("created_at"),
    sb.from("penalties").select("id, reason, status, amount_kes, days_late, base_kes, note, resolution, created_at, evidence, evidence_paths").eq("invoice_id", id).order("created_at"),
    sb.from("payments").select("mpesa_receipt, amount_kes, method, completed_at, created_at, status").eq("invoice_id", id).order("created_at", { ascending: false }),
  ]);

  const row: any = inv;
  const unit: any = one(row.units);
  const estate: any = one(unit?.estates);
  const org: any = one(estate?.orgs);
  const payer: any = one(row.profiles);

  // A bill with no lines is one of the older single-amount invoices. Show it as
  // one line so the document reads the same either way.
  const rawLines: any[] = lines.data?.length
    ? lines.data
    : [{ id: `${row.id}-only`, kind: row.kind, description: row.description, amount_kes: row.amount_kes, evidence: null, penalty_id: null }];

  const list: InvoiceLine[] = rawLines
    .map((l) => ({
      id: l.id as string,
      kind: l.kind as string,
      description: l.description as string,
      amountKes: l.amount_kes as number,
      evidence: (l.evidence ?? null) as Evidence | null,
      penaltyId: (l.penalty_id ?? null) as string | null,
    }))
    .sort((a, b) => (LINE_ORDER[a.kind] ?? 20) - (LINE_ORDER[b.kind] ?? 20));

  const sum = (pick: (l: InvoiceLine) => boolean) => list.filter(pick).reduce((s, l) => s + l.amountKes, 0);

  return {
    id: row.id,
    number: invoiceNumber(row.id),
    kind: row.kind,
    description: row.description,
    period: row.period ?? null,
    dueOn: row.due_on ?? null,
    status: row.status,
    paidAt: row.paid_at ?? null,
    etimsReceipt: row.etims_receipt ?? null,
    totalKes: row.amount_kes,
    chargesKes: sum((l) => l.kind !== "penalty" && l.kind !== "credit"),
    penaltyKes: sum((l) => l.kind === "penalty"),
    creditKes: -sum((l) => l.kind === "credit"),
    lines: list,
    penalties: (penalties.data ?? []).map((p: any) => ({
      id: p.id, reason: p.reason, status: p.status, amountKes: p.amount_kes,
      daysLate: p.days_late, baseKes: p.base_kes, note: p.note, resolution: p.resolution,
      createdAt: p.created_at, evidence: (p.evidence ?? {}) as Evidence, evidencePaths: p.evidence_paths ?? [],
    })),
    payer: payer ? { name: payer.full_name, phone: payer.phone ?? null } : null,
    unit: unit ? { code: unit.code, estate: unit.estate_name } : null,
    issuer: org ? { name: org.name, kraPin: org.kra_pin ?? null } : estate ? { name: estate.name, kraPin: null } : null,
    payments: (payments.data ?? []).map((p: any) => ({
      receipt: p.mpesa_receipt ?? null, amountKes: p.amount_kes, method: p.method,
      at: p.completed_at ?? p.created_at ?? null, status: p.status,
    })),
  };
}

export const invoiceNumber = (id: string) => `MK-${id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;

/** The invoice the demo mode shows: a real October bill with a real penalty on it. */
export function demoInvoice(): InvoiceDoc {
  const rule = {
    label: "Late rent charge",
    detail: "Rent is due on the 5th. After a 3-day grace period, KES 500 a day applies, capped at KES 5,000.",
    mode: "per_day",
    graceDays: 3,
    amountKes: 500,
    percent: null,
    capKes: 5000,
  };
  const evidence: Evidence = {
    rule,
    facts: [
      { label: "Bill", value: "September rent" },
      { label: "Amount", value: "KES 45,000" },
      { label: "Was due on", value: "05 Sep 2026" },
      { label: "Grace period", value: "3 days" },
      { label: "Paid on", value: "13 Sep 2026" },
      { label: "Days late", value: "8" },
    ],
    computed: "5 days past the 3-day grace period x KES 500 a day",
    sources: [{ kind: "invoice", id: "demo-sep", label: "September rent, MK-7F21C088" }],
    raisedBy: "Automatic, from the estate late-payment rule",
    raisedOn: "14 Sep 2026",
  };
  const noise: Evidence = {
    rule: { label: "Quiet hours breach", detail: "Quiet hours run from 10 PM to 6 AM. A confirmed breach is KES 2,000.", mode: "flat", graceDays: 0, amountKes: 2000, percent: null, capKes: null },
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
  return {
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
      { id: "l2", kind: "penalty", description: "Late rent charge (8 days late)", amountKes: 2_500, evidence, penaltyId: "p1" },
      { id: "l3", kind: "penalty", description: "Quiet hours breach, 27 September", amountKes: 2_000, evidence: noise, penaltyId: "p2" },
    ],
    penalties: [
      { id: "p1", reason: "late_rent", status: "charged", amountKes: 2_500, daysLate: 8, baseKes: 45_000, note: "Late rent charge, 8 days late", resolution: null, createdAt: "2026-09-14T09:00:00+03:00", evidence, evidencePaths: [] },
      { id: "p2", reason: "noise", status: "disputed", amountKes: 2_000, daysLate: null, baseKes: null, note: "Quiet hours breach, 27 September", resolution: null, createdAt: "2026-09-28T09:00:00+03:00", evidence: { ...noise, dispute: { at: "29 Sep 2026", reason: "We had a family gathering that ended at 11 PM. The noise after that was from the flat above, not ours.", paths: [] } }, evidencePaths: [] },
    ],
    payer: { name: "Faith Adhiambo", phone: "0712 345 678" },
    unit: { code: "B-04", estate: "Kilimani Heights" },
    issuer: { name: "IHS Estate Management", kraPin: "P051234567M" },
    payments: [],
    demo: true,
  };
}
