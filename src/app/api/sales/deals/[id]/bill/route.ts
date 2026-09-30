import { handler, ok, readJson } from "@/lib/http";
import { requireRole, requireUser } from "@/lib/auth";
import { dealBillInput } from "@/lib/validation";
import { sendSms } from "@/lib/notify";
import { fmtKes } from "@/lib/format";

/**
 * Bills a stage of a sale: the booking fee that reserves it, the deposit, or the
 * balance. Each one is a plain invoice, so M-Pesa, eTIMS and payment matching
 * work exactly as they do for rent.
 */
export const POST = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { sb, profile } = await requireUser();
  requireRole(profile, "operator");
  const b = await readJson(req, dealBillInput);
  const { data, error } = await sb.rpc("raise_deal_invoice", {
    p_deal: id, p_kind: b.kind, p_amount: b.amountKes ?? null, p_due: b.dueOn ?? null,
  });
  if (error) throw error;

  const { data: deal } = await sb.from("deals").select("buyer_name, buyer_phone").eq("id", id).maybeSingle();
  await sendSms(deal?.buyer_phone, `MKeja: your ${String(b.kind).replace("_", " ")} of ${fmtKes(data.amount_kes)} is ready to pay. Open the app or pay by paybill.`);
  return ok({ invoiceId: data.invoice_id, amountKes: data.amount_kes, kind: data.kind }, 201);
});
