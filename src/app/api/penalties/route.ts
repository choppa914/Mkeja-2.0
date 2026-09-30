import { handler, ok, readJson } from "@/lib/http";
import { requireRole, requireUser } from "@/lib/auth";
import { limit } from "@/lib/rate-limit";
import { penaltyInput } from "@/lib/validation";

/**
 * Charges a penalty against a home. The database works out the amount from the
 * estate's own rule when none is given, saves the facts the office checked, and
 * puts the charge on the home's open bill so the tenant pays once.
 */
export const POST = handler(async (req) => {
  const { sb, user, profile } = await requireUser();
  requireRole(profile, "operator");
  limit(`penalty:${user.id}`, 30, 60_000);
  const b = await readJson(req, penaltyInput);
  const { data, error } = await sb.rpc("raise_penalty", {
    p_unit: b.unitId,
    p_reason: b.reason,
    p_amount: b.amountKes ?? null,
    p_note: b.note ?? null,
    p_facts: b.facts,
    p_paths: b.evidencePaths,
    p_source_invoice: b.sourceInvoiceId ?? null,
    p_incident: b.incidentId ?? null,
  });
  if (error) throw error;
  return ok(
    { penaltyId: data.penalty_id, invoiceId: data.invoice_id, amountKes: data.amount_kes, invoiceTotalKes: data.invoice_total_kes },
    201,
  );
});
