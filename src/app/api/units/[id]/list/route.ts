import { handler, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth";

/** Owner hands an empty unit to IHS leasing. */
export const POST = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { sb } = await requireUser();
  const { data, error } = await sb.rpc("list_unit_for_leasing", { p_unit: id });
  if (error) throw error;
  return ok({ id: data.id, status: data.status });
});
