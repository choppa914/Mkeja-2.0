import "server-only";
import { requireUser } from "@/lib/auth";
import { HttpError } from "@/lib/http";
import { DEMO_INVOICE } from "@/lib/demo-bill";
import type { Evidence, Fact, InvoiceDoc, InvoiceLine, PenaltyRow } from "@/lib/invoice-types";

export type { Evidence, Fact, InvoiceDoc, InvoiceLine, PenaltyRow };

/* eslint-disable @typescript-eslint/no-explicit-any */
// Rows come from an untyped Supabase client, as in lib/bootstrap.ts.

const one = <T,>(x: T | T[] | null | undefined): T | undefined => (Array.isArray(x) ? x[0] : x ?? undefined);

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
  return DEMO_INVOICE;
}
