import { handler, ok, readJson, HttpError } from "@/lib/http";
import { requireRole, requireUser } from "@/lib/auth";
import { limit } from "@/lib/rate-limit";
import { remindInput } from "@/lib/validation";
import { sendSms } from "@/lib/notify";
import { fmtKes } from "@/lib/format";

/** Operator sends a polite rent reminder. RLS ensures the invoice is in one of their estates. */
export const POST = handler(async (req) => {
  const { sb, user, profile } = await requireUser();
  requireRole(profile, "operator");
  limit(`remind:${user.id}`, 30, 60_000);
  const { invoiceId } = await readJson(req, remindInput);
  const { data: inv } = await sb.from("invoices").select("id, amount_kes, due_on, status, description, profiles(full_name, phone)").eq("id", invoiceId).maybeSingle();
  if (!inv) throw new HttpError(404, "Bill not found.");
  if (inv.status === "paid") throw new HttpError(409, "This bill is already paid.");
  const payer = (Array.isArray(inv.profiles) ? inv.profiles[0] : inv.profiles) as { full_name?: string; phone?: string } | null;
  await sendSms(payer?.phone, `Hi ${payer?.full_name?.split(" ")[0] ?? ""}, a reminder that ${inv.description} of ${fmtKes(inv.amount_kes)} was due on ${inv.due_on}. Pay in the MKeja app or by paybill.`);
  return ok({ sent: true });
});
