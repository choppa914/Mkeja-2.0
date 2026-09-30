import { handler, ok } from "@/lib/http";
import { loadBootstrap } from "@/lib/bootstrap";

export const dynamic = "force-dynamic";

/** Everything the signed-in person's screens need, shaped for the UI. */
export const GET = handler(async () => ok(await loadBootstrap()));
