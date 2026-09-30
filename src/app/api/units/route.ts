import { handler, ok, readJson } from "@/lib/http";
import { requireRole, requireUser } from "@/lib/auth";
import { unitInput } from "@/lib/validation";

/** A homeowner adds a unit they manage themselves. It starts empty. */
export const POST = handler(async (req) => {
  const { sb, profile } = await requireUser();
  requireRole(profile, "homeowner");
  const b = await readJson(req, unitInput);
  const { data: u, error } = await sb.rpc("add_owned_unit", { p_code: b.code, p_estate: b.estate, p_beds: b.beds, p_rent: b.rentKes, p_value: b.valueKes });
  if (error) throw error;
  return ok({ uid: u.id, id: u.code, estate: u.estate_name, beds: u.beds, status: u.status, rent: u.rent_kes, value: Number(u.value_kes), bought: Number(u.bought_kes), vacantDays: 0 }, 201);
});
