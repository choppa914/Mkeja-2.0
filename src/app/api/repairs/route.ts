import { handler, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { repairInput } from "@/lib/validation";
import { z } from "zod";

const body = repairInput.extend({ triage: z.record(z.string(), z.unknown()).optional() });

/** Reports a repair. RLS only allows it for a home the person rents or owns. */
export const POST = handler(async (req) => {
  const { sb, user } = await requireUser();
  const b = await readJson(req, body);
  const { data, error } = await sb.from("repairs")
    .insert({ unit_id: b.unitId, reporter_id: user.id, description: b.description, photo_paths: b.photoPaths, triage: b.triage ?? null })
    .select("id, stage, created_at").single();
  if (error) throw error;
  return ok(data, 201);
});
