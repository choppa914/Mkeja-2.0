import { handler, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth";

export const DELETE = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { sb } = await requireUser();
  const { error } = await sb.rpc("cancel_visitor_pass", { p_pass: id });
  if (error) throw error;
  return ok({ cancelled: true });
});
