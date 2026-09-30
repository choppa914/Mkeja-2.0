import { handler, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { limit } from "@/lib/rate-limit";
import { incidentUpdateInput } from "@/lib/validation";

/** A note on a report, from either side. Staff notes can be marked internal. */
export const POST = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { sb, user } = await requireUser();
  limit(`incident-note:${user.id}`, 40, 60_000);
  const b = await readJson(req, incidentUpdateInput);
  const { data, error } = await sb.rpc("add_incident_update", {
    p_incident: id, p_body: b.body, p_internal: b.internal, p_paths: b.photoPaths,
  });
  if (error) throw error;
  return ok({ id: data.id, body: data.body, role: data.author_role }, 201);
});
