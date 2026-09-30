import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { isDemo } from "@/lib/env";
import { env } from "@/lib/env";
import { DEMO_COOKIE, demoPerson, pagePath } from "@/lib/demo";

export const dynamic = "force-dynamic";

/**
 * /demo/faith opens the app as that person, so a demonstration can be linked to
 * rather than clicked through. It only works while the app is running on sample
 * data: with a back end connected it sends you to the sign-in page instead,
 * because a link is not a password.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const person = demoPerson(key);
  const to = (path: string) => NextResponse.redirect(new URL(path, env.siteUrl));
  if (!person) return to("/demo");
  if (!isDemo) return to(`/demo?next=${encodeURIComponent(person.role)}`);

  const jar = await cookies();
  jar.set(DEMO_COOKIE, person.key, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 8,
  });
  return to(pagePath(person.role) + "?screen=rent&modal=invoice");
}
