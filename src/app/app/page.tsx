import { redirect } from "next/navigation";
import MKejaApp from "@/components/MKejaApp";
import { isDemo } from "@/lib/env";
import { loadBootstrap } from "@/lib/bootstrap";
import { HttpError } from "@/lib/http";

export const dynamic = "force-dynamic";

export default async function AppPage() {
  if (isDemo) return <MKejaApp initial={{ demo: true }} />;
  try {
    const initial = await loadBootstrap();
    return <MKejaApp initial={initial} />;
  } catch (e) {
    if (e instanceof HttpError && e.status === 401) redirect("/login?next=/app");
    throw e;
  }
}
