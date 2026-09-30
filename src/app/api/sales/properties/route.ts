import { handler, ok, readJson } from "@/lib/http";
import { requireRole, requireUser } from "@/lib/auth";
import { propertyInput } from "@/lib/validation";

/** Puts a home on the operator's sales book. */
export const POST = handler(async (req) => {
  const { sb, profile } = await requireUser();
  requireRole(profile, "operator");
  const b = await readJson(req, propertyInput);
  const { data, error } = await sb.rpc("add_sale_property", {
    p_name: b.name, p_kind: b.kind, p_beds: b.beds, p_price: b.priceKes,
    p_booking_fee: b.bookingFeeKes, p_deposit_pct: b.depositPct, p_area: b.area,
    p_estate: b.estateId ?? null, p_size_sqm: b.sizeSqm ?? null, p_handover: b.handoverOn ?? null,
  });
  if (error) throw error;
  return ok({ id: data.id, name: data.name, price: data.price_kes, status: data.status }, 201);
});
