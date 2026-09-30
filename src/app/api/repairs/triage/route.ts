import { handler, ok, readJson, HttpError } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { limit } from "@/lib/rate-limit";
import { triageInput } from "@/lib/validation";
import { triageRepair } from "@/lib/keja";

export const POST = handler(async (req) => {
  const { user } = await requireUser();
  limit(`triage:${user.id}`, 10, 60_000);
  const { description } = await readJson(req, triageInput);
  try {
    return ok(await triageRepair(description));
  } catch (e) {
    console.error("[triage]", e);
    throw new HttpError(503, "Keja couldn't check this right now. You can still report the repair.");
  }
});
