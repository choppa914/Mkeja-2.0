import { handler, ok, readJson, HttpError } from "@/lib/http";
import { limit } from "@/lib/rate-limit";
import { askInput } from "@/lib/validation";
import { loadBootstrap } from "@/lib/bootstrap";
import { askKeja } from "@/lib/keja";

/**
 * Keja answers from the person's own data, loaded under their permissions, so it can never
 * see another household's information.
 */
export const POST = handler(async (req) => {
  const { message, role } = await readJson(req, askInput);
  const data = await loadBootstrap();
  limit(`keja:${data.me.id}`, 20, 60_000);
  if (!data.roles.includes(role)) throw new HttpError(403, "Switch to that view first.");
  const context = {
    today: new Date().toISOString().slice(0, 10),
    person: data.me.name,
    view: role,
    ...(role === "tenant" && { home: data.tenant }),
    ...(role === "homeowner" && { rentals: data.homeowner }),
    ...(role === "ihs" && { operations: data.ops && { summary: data.ops.summary, queue: data.ops.queue.map((q) => ({ type: q.type, title: q.title, sub: q.sub })), unmatchedPayments: data.ops.unmatched.length, applications: data.ops.applications } }),
    ...(role === "caretaker" && { estate: data.caretaker }),
    ...(role === "buyer" && { listings: data.listings.filter((l) => !l.mine).slice(0, 40), orders: data.orders }),
  };
  try {
    return ok(await askKeja(role, message, context));
  } catch (e) {
    console.error("[keja]", e);
    throw new HttpError(503, "Keja isn't available right now. Try again in a minute.");
  }
});
