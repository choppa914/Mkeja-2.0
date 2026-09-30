import { handler, ok } from "@/lib/http";
import { loadInvoice } from "@/lib/invoice";

export const dynamic = "force-dynamic";

/** One bill with its lines, its penalties and the evidence behind each of them. */
export const GET = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  return ok(await loadInvoice(id));
});
