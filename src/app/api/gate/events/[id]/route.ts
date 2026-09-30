import { handler, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { gateDecision } from "@/lib/validation";

/** The resident lets a waiting visitor in or turns them away. */
export const PATCH = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { sb } = await requireUser();
  const { admit } = await readJson(req, gateDecision);
  const { data, error } = await sb.rpc("decide_gate_event", { p_event: id, p_admit: admit });
  if (error) throw error;
  return ok({ id: data.id, status: data.status });
});
