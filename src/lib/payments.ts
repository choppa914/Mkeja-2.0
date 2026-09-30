import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { issueEtimsInvoice } from "@/lib/etims";
import { describeResult } from "@/lib/mpesa";
import { sendSms } from "@/lib/notify";
import { fmtKes } from "@/lib/format";

type Admin = SupabaseClient;
export type PaymentRow = { id: string; invoice_id: string | null; amount_kes: number; status: string; phone: string | null };

/**
 * The only place money is recorded. Callers must already have verified the result with
 * Safaricom. The status guard (`.eq("status", "pending")`) makes this idempotent, so a
 * repeated callback or a racing status poll can't settle a payment twice.
 */
export async function settlePayment(
  admin: Admin,
  payment: PaymentRow,
  result: { success: boolean; resultCode?: number; resultDesc?: string; receipt?: string | null; amount?: number | null; raw?: unknown },
) {
  if (result.success) {
    if (result.amount != null && result.amount < payment.amount_kes) {
      // Paid less than asked. Park it for an operator instead of marking the invoice paid.
      await admin.from("payments").update({ status: "unmatched", mpesa_receipt: result.receipt, result_desc: `Underpaid: ${result.amount}`, raw: result.raw ?? null, completed_at: new Date().toISOString() })
        .eq("id", payment.id).eq("status", "pending");
      return { status: "unmatched" as const };
    }
    const { data: done } = await admin.from("payments")
      .update({ status: "success", mpesa_receipt: result.receipt ?? null, result_desc: "Payment received.", raw: result.raw ?? null, completed_at: new Date().toISOString() })
      .eq("id", payment.id).eq("status", "pending").select("id").maybeSingle();
    if (!done) return { status: "already_settled" as const };

    if (payment.invoice_id) {
      const paidAt = new Date().toISOString();
      const { data: inv } = await admin.from("invoices").update({ status: "paid", paid_at: paidAt })
        .eq("id", payment.invoice_id).select("id, kind, description, amount_kes, etims_required, deal_id").single();
      // A booking fee or deposit landing is what moves a sale on, so the
      // pipeline follows the money rather than someone's memory of it.
      if (inv?.deal_id) {
        const { error } = await admin.rpc("settle_deal_stage", { p_invoice: inv.id });
        if (error) console.error("[deal]", error);
      }
      if (inv?.kind === "order") {
        const { data: order } = await admin.from("orders").update({ status: "paid" }).eq("invoice_id", inv.id).select("listing_id").single();
        if (order) await admin.from("listings").update({ status: "sold" }).eq("id", order.listing_id);
      }
      if (inv?.etims_required) await issueAndStore(admin, { ...inv, paidAt, phone: payment.phone });
      await sendSms(payment.phone, `MKeja: we received ${fmtKes(payment.amount_kes)} for ${inv?.description ?? "your payment"}. Receipt ${result.receipt ?? ""}.`);
    }
    return { status: "success" as const };
  }

  await admin.from("payments")
    .update({ status: "failed", result_desc: describeResult(result.resultCode, result.resultDesc), raw: result.raw ?? null, completed_at: new Date().toISOString() })
    .eq("id", payment.id).eq("status", "pending");
  if (payment.invoice_id) await admin.from("invoices").update({ status: "unpaid" }).eq("id", payment.invoice_id).eq("status", "pending");
  return { status: "failed" as const };
}

/** eTIMS failures never undo a payment. The invoice keeps an empty receipt and the daily job retries it. */
export async function issueAndStore(admin: Admin, inv: { id: string; kind: string; description: string; amount_kes: number; paidAt: string; phone?: string | null }) {
  try {
    const { receipt } = await issueEtimsInvoice({ id: inv.id, kind: inv.kind, description: inv.description, amountKes: inv.amount_kes, paidAt: inv.paidAt, buyerPhone: inv.phone });
    await admin.from("invoices").update({ etims_receipt: receipt }).eq("id", inv.id);
  } catch (e) {
    console.error("[etims]", e);
  }
}
