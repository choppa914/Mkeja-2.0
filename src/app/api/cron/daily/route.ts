import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { secretMatches, stkStatus } from "@/lib/mpesa";
import { issueAndStore, settlePayment } from "@/lib/payments";
import { sendSms } from "@/lib/notify";
import { fmtKes, todayIso } from "@/lib/format";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily housekeeping, called by Vercel Cron (see vercel.json) with Authorization: Bearer CRON_SECRET.
 *   1. Settles payments whose callback never arrived, by asking Safaricom.
 *   2. Releases marketplace items held more than 30 minutes without payment.
 *   3. Retries eTIMS for paid bills that are still missing a receipt.
 *   4. Charges late-payment penalties once the estate's grace period has passed.
 *   5. Reminds people about bills due in three days.
 */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  if (!secretMatches(auth, `Bearer ${process.env.CRON_SECRET ?? ""}`) || !process.env.CRON_SECRET) {
    return new NextResponse(null, { status: 401 });
  }
  const admin = supabaseAdmin();
  const report = { settled: 0, released: 0, etims: 0, penalties: 0, penaltyKes: 0, reminded: 0 };

  const { data: stale } = await admin.from("payments").select("id, invoice_id, amount_kes, status, phone, checkout_request_id")
    .eq("status", "pending").not("checkout_request_id", "is", null).lt("created_at", new Date(Date.now() - 5 * 60_000).toISOString()).limit(50);
  for (const p of stale ?? []) {
    const s = await stkStatus(p.checkout_request_id!);
    if (s.state !== "pending") { await settlePayment(admin, p, { success: s.state === "success", resultCode: s.resultCode, resultDesc: s.resultDesc }); report.settled++; }
  }

  const { data: holds } = await admin.from("orders").select("id, listing_id").eq("status", "awaiting_payment").lt("created_at", new Date(Date.now() - 30 * 60_000).toISOString());
  for (const o of holds ?? []) {
    await admin.from("orders").update({ status: "cancelled" }).eq("id", o.id).eq("status", "awaiting_payment");
    await admin.from("listings").update({ status: "live" }).eq("id", o.listing_id).eq("status", "reserved");
    report.released++;
  }

  const { data: noReceipt } = await admin.from("invoices").select("id, kind, description, amount_kes, paid_at").eq("status", "paid").eq("etims_required", true).is("etims_receipt", null).limit(50);
  for (const i of noReceipt ?? []) { await issueAndStore(admin, { ...i, paidAt: i.paid_at! }); report.etims++; }

  // Penalties are worked out in the database, from the estate's own rules, so
  // the evidence saved with each one matches what the tenant is shown.
  const { data: charged, error: penErr } = await admin.rpc("apply_late_penalties");
  if (penErr) console.error("[penalties]", penErr);
  else if (charged) { report.penalties = charged.charged ?? 0; report.penaltyKes = charged.total_kes ?? 0; }

  const inThree = todayIso(new Date(Date.now() + 3 * 864e5));
  const { data: due } = await admin.from("invoices").select("id, description, amount_kes, profiles(phone)").eq("status", "unpaid").eq("due_on", inThree);
  for (const i of due ?? []) {
    const phone = (Array.isArray(i.profiles) ? i.profiles[0] : i.profiles as { phone?: string } | null)?.phone;
    await sendSms(phone, `MKeja: ${i.description} of ${fmtKes(i.amount_kes)} is due in 3 days.`);
    report.reminded++;
  }
  return NextResponse.json(report);
}
