import { handler, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { limit } from "@/lib/rate-limit";
import { passInput } from "@/lib/validation";
import { passWhen } from "@/lib/format";
import { sendSms } from "@/lib/notify";

/** Creates a gate pass. The database checks the person rents the home and generates the code. */
export const POST = handler(async (req) => {
  const { sb, user } = await requireUser();
  limit(`pass:${user.id}`, 20, 60_000);
  const b = await readJson(req, passInput);
  const { data: p, error } = await sb.rpc("create_visitor_pass", {
    p_unit: b.unitId, p_name: b.name, p_phone: b.phone, p_kind: b.kind, p_from: b.validFrom, p_to: b.validTo,
  });
  if (error) throw error;
  const when = passWhen(new Date(p.valid_from), new Date(p.valid_to));
  await sendSms(p.phone, `You're invited. Show code ${p.code} at the gate. Valid ${when}.`);
  return ok({ id: p.id, name: p.name, kind: p.kind, when, code: p.code, qr: p.qr_token }, 201);
});
