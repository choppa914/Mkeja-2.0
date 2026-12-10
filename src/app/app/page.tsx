import { redirect } from "next/navigation";
import { loadBootstrap } from "@/lib/bootstrap";
import { HttpError } from "@/lib/http";
import { pagePath, type DemoRole } from "@/lib/demo";

export const dynamic = "force-dynamic";

/**
 * /app is a signpost, not a screen. Everyone has their own page, so this works
 * out whose you are and sends you there.
 */
export default async function AppPage() {
  try {
    const initial = await loadBootstrap();
    redirect(pagePath(initial.role as DemoRole));
  } catch (e) {
    if (e instanceof HttpError && e.status === 401) redirect("/login?next=/app");
    throw e;
  }
}