import { handler, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { limit } from "@/lib/rate-limit";
import { incidentInput } from "@/lib/validation";
import { sendSms } from "@/lib/notify";

/**
 * A resident reports something: noise from a neighbour, a car in their bay, a
 * broken light in the stairwell. The estate is worked out from their home, so
 * the report always lands with the right office.
 */
export const POST = handler(async (req) => {
  const { sb, user } = await requireUser();
  limit(`incident:${user.id}`, 10, 60_000);
  const b = await readJson(req, incidentInput);
  const { data, error } = await sb.rpc("report_incident", {
    p_unit: b.unitId,
    p_kind: b.kind,
    p_title: b.title,
    p_description: b.description,
    p_severity: b.severity,
    p_location: b.location ?? null,
    p_about_unit: b.aboutUnit ?? null,
    p_happened_at: b.happenedAt ?? new Date().toISOString(),
    p_recurring: b.recurring,
    p_anonymous: b.anonymous,
    p_paths: b.photoPaths,
  });
  if (error) throw error;

  // Anything urgent reaches the caretaker on duty straight away.
  if (b.severity === "high" && data.estate_id) {
    const { data: care } = await sb.from("caretakers").select("phone, name").eq("estate_id", data.estate_id)
      .eq("active", true).order("is_primary", { ascending: false }).limit(1).maybeSingle();
    await sendSms(care?.phone, `MKeja: urgent ${b.kind} report from a resident. "${b.title}". Open the app to see it.`);
  }
  return ok({ id: data.id, status: data.status, ref: `INC-${String(data.id).replace(/-/g, "").slice(0, 4).toUpperCase()}` }, 201);
});
