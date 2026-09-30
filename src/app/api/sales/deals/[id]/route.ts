import { handler, ok, readJson } from "@/lib/http";
import { requireRole, requireUser } from "@/lib/auth";
import { dealAction } from "@/lib/validation";

/**
 * Moves a deal on, or drops it. The paid stages are never a button: the database
 * refuses to mark a booking fee or deposit received until the money is in.
 */
export const PATCH = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { sb, profile } = await requireUser();
  requireRole(profile, "operator");
  const b = await readJson(req, dealAction);
  const fn = b.action === "cancel" ? "cancel_deal" : "advance_deal";
  const args = b.action === "cancel" ? { p_deal: id, p_reason: b.reason } : { p_deal: id, p_note: b.note ?? null };
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw error;
  return ok({ id: data.id, stage: data.stage });
});
