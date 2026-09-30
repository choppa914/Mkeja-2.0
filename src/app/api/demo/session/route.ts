import { cookies } from "next/headers";
import { handler, ok, readJson, HttpError } from "@/lib/http";
import { isDemo } from "@/lib/env";
import { DEMO_COOKIE, demoPerson, pagePath } from "@/lib/demo";
import { z } from "zod";

const body = z.object({ key: z.string().trim().min(1).max(30) });

/**
 * Remembers which demonstration person you are looking at while the app runs on
 * sample data. It only works in demo mode: once Supabase is connected, signing
 * in means signing in, and this route refuses so it can never stand in for that.
 */
export const POST = handler(async (req) => {
  if (!isDemo) throw new HttpError(409, "This deployment has a real back end, so sign in with an email and password.");
  const { key } = await readJson(req, body);
  const person = demoPerson(key);
  if (!person) throw new HttpError(404, "We don't have a demonstration account by that name.");
  const jar = await cookies();
  jar.set(DEMO_COOKIE, person.key, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 8,
  });
  return ok({ key: person.key, role: person.role, path: pagePath(person.role) });
});

export const DELETE = handler(async () => {
  const jar = await cookies();
  jar.delete(DEMO_COOKIE);
  return ok({ signedOut: true });
});
