import { handler, ok, readJson } from "@/lib/http";
import { requireRole, requireUser } from "@/lib/auth";
import { limit } from "@/lib/rate-limit";
import { gateVerify } from "@/lib/validation";

/**
 * For the guard's gate app: checks a 4-digit code or a scanned QR token. Four digits are
 * guessable, so this is limited to operator staff and rate-limited per guard.
 */
export const POST = handler(async (req) => {
  const { sb, user, profile } = await requireUser();
  requireRole(profile, "operator");
  limit(`gate:${user.id}`, 30, 60_000);
  const b = await readJson(req, gateVerify);
  const { data, error } = await sb.rpc("verify_gate_pass", { p_estate: b.estateId, p_code: b.code ?? null, p_qr: b.qr ?? null });
  if (error) throw error;
  return ok(data);
});
