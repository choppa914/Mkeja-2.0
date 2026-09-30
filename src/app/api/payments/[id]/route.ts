import { handler, ok, HttpError } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { stkStatus, describeResult } from "@/lib/mpesa";
import { settlePayment } from "@/lib/payments";

export const dynamic = "force-dynamic";

/**
 * The app polls this while the "Check your phone" screen is up. If no callback has arrived
 * after 30 seconds, it asks Safaricom directly, so a lost callback never leaves someone stuck.
 */
export const GET = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { sb } = await requireUser();
  const { data: p } = await sb.from("payments").select("id, invoice_id, amount_kes, status, phone, result_desc, mpesa_receipt, checkout_request_id, created_at").eq("id", id).maybeSingle();
  if (!p) throw new HttpError(404, "Payment not found.");

  if (p.status === "pending" && p.checkout_request_id && Date.now() - new Date(p.created_at).getTime() > 30_000) {
    const s = await stkStatus(p.checkout_request_id);
    if (s.state !== "pending") {
      const r = await settlePayment(supabaseAdmin(), p, { success: s.state === "success", resultCode: s.resultCode, resultDesc: s.resultDesc });
      if (r.status === "success") return ok({ status: "success", receipt: null, message: "Payment received." });
      if (r.status === "failed") return ok({ status: "failed", message: describeResult(s.resultCode, s.resultDesc) });
    }
  }
  return ok({ status: p.status, receipt: p.mpesa_receipt, message: p.result_desc });
});
