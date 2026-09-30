import { handler, ok, readJson } from "@/lib/http";
import { requireRole, requireUser } from "@/lib/auth";
import { matchInput } from "@/lib/validation";

/** Operator attaches an unmatched paybill payment to a bill. The database checks the operator runs that estate. */
export const POST = handler(async (req) => {
  const { sb, profile } = await requireUser();
  requireRole(profile, "operator");
  const { paymentId, invoiceId } = await readJson(req, matchInput);
  const { data, error } = await sb.rpc("match_payment", { p_payment: paymentId, p_invoice: invoiceId });
  if (error) throw error;
  return ok(data);
});
