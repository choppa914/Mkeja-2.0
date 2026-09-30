import { handler, ok, readJson, HttpError } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { limit } from "@/lib/rate-limit";
import { stkInput } from "@/lib/validation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { stkPush, MpesaError } from "@/lib/mpesa";
import { env, serverEnv } from "@/lib/env";

/** What the person sees on the M-Pesa prompt, so they know what they are approving. */
const PROMPT: Record<string, string> = {
  rent: "Rent", service_charge: "Service charge", utility: "Utilities", order: "Purchase",
  penalty: "Estate penalty", booking_fee: "Booking fee", deposit: "Deposit", sale_balance: "Sale balance",
};

/**
 * Starts an M-Pesa prompt for an invoice. The amount always comes from the invoice in the
 * database, never from the browser. The person must be able to see the invoice under RLS.
 */
export const POST = handler(async (req) => {
  const { sb, user } = await requireUser();
  limit(`stk:${user.id}`, 5, 60_000);
  const { invoiceId, phone } = await readJson(req, stkInput);

  const { data: inv } = await sb.from("invoices").select("id, amount_kes, status, description, kind, payer_id").eq("id", invoiceId).maybeSingle();
  if (!inv) throw new HttpError(404, "We couldn't find that bill.");
  if (inv.payer_id !== user.id) throw new HttpError(403, "Only the person billed can pay this.");
  if (inv.status === "paid") throw new HttpError(409, "This bill is already paid.");
  if (inv.status === "void") throw new HttpError(409, "This bill was cancelled.");

  const admin = supabaseAdmin();
  // Don't stack prompts: if one was sent in the last two minutes, reuse it.
  const { data: recent } = await admin.from("payments").select("id").eq("invoice_id", inv.id).eq("status", "pending")
    .gte("created_at", new Date(Date.now() - 120_000).toISOString()).limit(1).maybeSingle();
  if (recent) return ok({ paymentId: recent.id, message: "A prompt is already on its way to your phone." });

  const { data: payment, error } = await admin.from("payments")
    .insert({ invoice_id: inv.id, payer_id: user.id, amount_kes: inv.amount_kes, phone, status: "pending" })
    .select("id").single();
  if (error || !payment) throw error ?? new Error("Could not create payment");

  try {
    const res = await stkPush({
      phone,
      amount: inv.amount_kes,
      reference: inv.id.slice(0, 8).toUpperCase(),
      description: PROMPT[inv.kind] ?? "MKeja bill",
      callbackUrl: `${env.siteUrl}/api/payments/stk-result/${serverEnv("MPESA_CALLBACK_SECRET")}`,
    });
    await admin.from("payments").update({ merchant_request_id: res.MerchantRequestID, checkout_request_id: res.CheckoutRequestID }).eq("id", payment.id);
    await admin.from("invoices").update({ status: "pending" }).eq("id", inv.id).eq("status", "unpaid");
    return ok({ paymentId: payment.id, message: res.CustomerMessage });
  } catch (e) {
    await admin.from("payments").update({ status: "failed", result_desc: e instanceof Error ? e.message : "Prompt failed" }).eq("id", payment.id);
    if (e instanceof MpesaError) throw new HttpError(502, "M-Pesa didn't accept the request. Check the number and try again.");
    throw e;
  }
});
