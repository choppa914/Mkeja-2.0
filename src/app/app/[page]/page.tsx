import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import MKejaApp from "@/components/MKejaApp";
import { loadBootstrap } from "@/lib/bootstrap";
import { HttpError } from "@/lib/http";
import { PAGE_ROLE, pagePath, type DemoRole } from "@/lib/demo";

export const dynamic = "force-dynamic";

const TITLE: Record<DemoRole, string> = {
  tenant: "Your home",
  homeowner: "Your homes",
  ihs: "Estate operations",
  caretaker: "Your estate",
  buyer: "MKeja marketplace",
};

export async function generateMetadata({ params }: { params: Promise<{ page: string }> }): Promise<Metadata> {
  const role = PAGE_ROLE[(await params).page];
  return { title: role ? `${TITLE[role]} · MKeja` : "MKeja" };
}

export default async function RolePage({
  params, searchParams,
}: {
  params: Promise<{ page: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { page } = await params;
  const screen = (await searchParams).screen;
  const initialScreen = typeof screen === "string" ? screen : null;
  const role = PAGE_ROLE[page];
  if (!role) notFound();

  try {
    const initial = await loadBootstrap();
    if (!initial.roles.includes(role)) redirect(pagePath(initial.role as DemoRole));
    return <MKejaApp initial={initial} lockRole={role} initialScreen={initialScreen} person={{ name: initial.me.name }} />;
  } catch (e) {
    if (e instanceof HttpError && e.status === 401) redirect(`/login?next=/app/${page}`);
    throw e;
  }
}