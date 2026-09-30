import { handler, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { incidentPatch } from "@/lib/validation";

/** Estate staff move a report along. The database decides who may do what. */
export const PATCH = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { sb } = await requireUser();
  const b = await readJson(req, incidentPatch);
  const { data, error } = await sb.rpc("set_incident_status", {
    p_incident: id, p_status: b.status, p_note: b.note ?? null, p_assign: b.assignTo ?? null,
  });
  if (error) throw error;
  return ok({ id: data.id, status: data.status });
});
