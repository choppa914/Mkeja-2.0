import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { secretMatches } from "@/lib/mpesa";
import { settlePayment } from "@/lib/payments";

export const dynamic = "force-dynamic";

/**
 * Paybill payments made straight from the M-Pesa menu (C2B). Register these URLs with Daraja:
 *   validation:   {SITE_URL}/api/payments/c2b/{MPESA_CALLBACK_SECRET}/validation
 *   confirmation: {SITE_URL}/api/payments/c2b/{MPESA_CALLBACK_SECRET}/confirmation
 * The account number people type (BillRefNumber) should be their unit code, like B-04.
 * If it matches one open rent bill for the right amount it's settled automatically; otherwise
 * the payment lands in the operator's "Payments to match" list.
 */
export async function POST(req: Request, { params }: { params: Promise<{ token: string; step: string }> }) {
  const { token, step } = await params;
  if (!secretMatches(token, process.env.MPESA_CALLBACK_SECRET ?? "")) return new NextResponse(null, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as Record<string, string>;

  if (step === "validation") return NextResponse.json({ ResultCode: "0", ResultDesc: "Accepted" });
  if (step !== "confirmation") return new NextResponse(null, { status: 404 });

  const admin = supabaseAdmin();
  const amount = Math.round(Number(body.TransAmount));
  const receipt = String(body.TransID ?? "");
  const billRef = String(body.BillRefNumber ?? "").trim().toUpperCase();
  if (!receipt || !(amount > 0)) return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });

  const { data: payment, error } = await admin.from("payments")
    .insert({ amount_kes: amount, phone: body.MSISDN ?? null, bill_ref: billRef, mpesa_receipt: receipt, status: "pending", raw: body })
    .select("id, invoice_id, amount_kes, status, phone").single();
  if (error) return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" }); // duplicate receipt: already recorded

  const { data: units } = await admin.from("units").select("id").eq("code", billRef);
  const unitIds = (units ?? []).map((u) => u.id);
  const { data: bills } = unitIds.length
    ? await admin.from("invoices").select("id, amount_kes").in("unit_id", unitIds).eq("kind", "rent").in("status", ["unpaid", "pending"])
    : { data: [] as { id: string; amount_kes: number }[] };

  if (bills && bills.length === 1 && bills[0].amount_kes === amount) {
    await admin.from("payments").update({ invoice_id: bills[0].id }).eq("id", payment.id);
    await settlePayment(admin, { ...payment, invoice_id: bills[0].id }, { success: true, receipt, amount, raw: body });
  } else {
    await admin.from("payments").update({ status: "unmatched", result_desc: "Waiting for an operator to match it" }).eq("id", payment.id);
  }
  return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
}
