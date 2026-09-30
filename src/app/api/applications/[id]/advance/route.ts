import { handler, ok } from "@/lib/http";
import { requireRole, requireUser } from "@/lib/auth";

export const POST = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { sb, profile } = await requireUser();
  requireRole(profile, "operator");
  const { data, error } = await sb.rpc("advance_application", { p_app: id });
  if (error) throw error;
  return ok({ id: data.id, stage: data.stage });
});
