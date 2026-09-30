import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isDemo } from "@/lib/env";
import { loadBootstrap } from "@/lib/bootstrap";
import { HttpError } from "@/lib/http";
import { DEMO_COOKIE, demoPerson, pagePath, type DemoRole } from "@/lib/demo";

export const dynamic = "force-dynamic";

/**
 * /app is a signpost, not a screen. Everyone has their own page, so this works
 * out whose you are and sends you there.
 */
export default async function AppPage() {
  if (isDemo) {
    const person = demoPerson((await cookies()).get(DEMO_COOKIE)?.value);
    redirect(person ? pagePath(person.role) : "/demo");
  }
  try {
    const initial = await loadBootstrap();
    redirect(pagePath(initial.role as DemoRole));
  } catch (e) {
    if (e instanceof HttpError && e.status === 401) redirect("/login?next=/app");
    throw e;
  }
}
