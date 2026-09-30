import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { parseStkCallback, secretMatches, stkStatus } from "@/lib/mpesa";
import { settlePayment } from "@/lib/payments";

export const dynamic = "force-dynamic";

// Safaricom expects this exact acknowledgement. Anything else makes it retry.
const accepted = () => NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });

/**
 * Daraja STK callback. Daraja doesn't sign callbacks, so:
 *   1. the URL carries a long secret, compared in constant time;
 *   2. we only act on a CheckoutRequestID we created;
 *   3. a success is re-confirmed with Safaricom's status API before money is recorded;
 *   4. settlePayment() is idempotent and receipts are unique, so replays do nothing.
 */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!secretMatches(token, process.env.MPESA_CALLBACK_SECRET ?? "")) return new NextResponse(null, { status: 404 });

  let body: unknown;
  try { body = await req.json(); } catch { return accepted(); }
  const cb = parseStkCallback(body);
  if (!cb) return accepted();

  const admin = supabaseAdmin();
  const { data: payment } = await admin.from("payments").select("id, invoice_id, amount_kes, status, phone").eq("checkout_request_id", cb.checkoutRequestId).maybeSingle();
  if (!payment || payment.status !== "pending") return accepted();

  if (cb.resultCode === 0) {
    const confirmed = await stkStatus(cb.checkoutRequestId);
    if (confirmed.state !== "success") {
      console.warn("[stk-result] callback said success but status check did not confirm", cb.checkoutRequestId, confirmed);
      return accepted(); // leave pending; the status poll or the daily job resolves it
    }
    await settlePayment(admin, payment, { success: true, receipt: cb.receipt, amount: cb.amount, raw: body });
  } else {
    await settlePayment(admin, payment, { success: false, resultCode: cb.resultCode, resultDesc: cb.resultDesc, raw: body });
  }
  return accepted();
}
