import { handler, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { limit } from "@/lib/rate-limit";
import { penaltyAction } from "@/lib/validation";

/**
 * The three things that can happen to a penalty after it is charged. Each one
 * checks the caller in the database: only the person charged can dispute, only
 * the operator can waive or uphold.
 */
export const PATCH = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { sb, user } = await requireUser();
  limit(`penalty-action:${user.id}`, 30, 60_000);
  const b = await readJson(req, penaltyAction);

  if (b.action === "dispute") {
    const { data, error } = await sb.rpc("dispute_penalty", { p_penalty: id, p_reason: b.reason, p_paths: b.evidencePaths });
    if (error) throw error;
    return ok({ id: data.id, status: data.status });
  }
  if (b.action === "uphold") {
    const { data, error } = await sb.rpc("uphold_penalty", { p_penalty: id, p_reason: b.reason });
    if (error) throw error;
    return ok({ id: data.id, status: data.status });
  }
  const { data, error } = await sb.rpc("waive_penalty", { p_penalty: id, p_reason: b.reason });
  if (error) throw error;
  return ok({ id: data.penalty_id, status: "waived", credited: data.credited, invoiceTotalKes: data.invoice_total_kes });
});
