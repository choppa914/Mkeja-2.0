import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import MKejaApp from "@/components/MKejaApp";
import { isDemo } from "@/lib/env";
import { loadBootstrap } from "@/lib/bootstrap";
import { HttpError } from "@/lib/http";
import { DEMO_COOKIE, PAGE_ROLE, demoPerson, pagePath, type DemoRole } from "@/lib/demo";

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

/**
 * One page per person. The role in the URL decides which screens exist, which
 * keeps the pages genuinely separate: a tenant's page has no sales screen to
 * reach, and a caretaker's has no way to charge anybody.
 *
 * A `?screen=` in the URL opens straight onto one of that role's screens, so a
 * page can be linked to or bookmarked. An unknown screen name is ignored.
 *
 * Nothing here is a permission check on its own. Signed in, the page is filled
 * by loadBootstrap, which reads only what row-level security allows, and any
 * action goes back through the API. This just refuses to draw a page that isn't
 * yours and sends you to your own.
 */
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

  if (isDemo) {
    const person = demoPerson((await cookies()).get(DEMO_COOKIE)?.value);
    if (!person) redirect(`/demo?next=${encodeURIComponent(page)}`);
    if (person.role !== role) redirect(pagePath(person.role));
    return (
      <MKejaApp
        initial={{ demo: true }}
        lockRole={role}
        initialScreen={initialScreen}
        person={{ name: person.name, where: person.where, roleName: person.roleName }}
      />
    );
  }

  try {
    const initial = await loadBootstrap();
    if (!initial.roles.includes(role)) redirect(pagePath(initial.role as DemoRole));
    return <MKejaApp initial={initial} lockRole={role} initialScreen={initialScreen} person={{ name: initial.me.name }} />;
  } catch (e) {
    if (e instanceof HttpError && e.status === 401) redirect(`/login?next=/app/${page}`);
    throw e;
  }
}
