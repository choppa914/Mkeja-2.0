import { handler, ok } from "@/lib/http";
import { requireRole, requireUser } from "@/lib/auth";

export const POST = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { sb, profile } = await requireUser();
  requireRole(profile, "operator");
  const vendor = new URL(req.url).searchParams.get("vendor");
  const { data, error } = await sb.rpc("advance_repair", { p_repair: id, p_vendor: vendor });
  if (error) throw error;
  return ok({ id: data.id, stage: data.stage });
});
