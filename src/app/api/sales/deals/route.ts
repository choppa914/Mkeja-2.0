import { handler, ok, readJson } from "@/lib/http";
import { requireRole, requireUser } from "@/lib/auth";
import { limit } from "@/lib/rate-limit";
import { dealInput } from "@/lib/validation";

/**
 * Opens a deal on a property. Price, booking fee and deposit are copied from the
 * property, so the pipeline and the paperwork cannot drift apart.
 */
export const POST = handler(async (req) => {
  const { sb, user, profile } = await requireUser();
  requireRole(profile, "operator");
  limit(`deal:${user.id}`, 30, 60_000);
  const b = await readJson(req, dealInput);
  const { data, error } = await sb.rpc("create_deal", {
    p_property: b.propertyId, p_buyer_name: b.buyerName, p_phone: b.buyerPhone ?? null,
    p_email: b.buyerEmail ?? null, p_source: b.source, p_note: b.note ?? null,
    p_expected_close: b.expectedClose ?? null,
  });
  if (error) throw error;
  return ok({ id: data.id, stage: data.stage, price: data.price_kes, bookingFee: data.booking_fee_kes, deposit: data.deposit_kes }, 201);
});
