import { handler, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { orderInput } from "@/lib/validation";

/** Reserves the item and creates the bill the buyer then pays by M-Pesa. */
export const POST = handler(async (req) => {
  const { sb } = await requireUser();
  const { listingId, delivery } = await readJson(req, orderInput);
  const { data, error } = await sb.rpc("create_order", { p_listing: listingId, p_delivery: delivery });
  if (error) throw error;
  return ok({ orderId: data.order_id, invoiceId: data.invoice_id, amount: data.amount_kes }, 201);
});
