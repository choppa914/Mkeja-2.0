import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";

/** An error whose message is safe to show to the person using the app. */
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const ok = (data: unknown, status = 200) => NextResponse.json(data, { status });

export function fail(e: unknown) {
  if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
  if (e instanceof ZodError) {
    return NextResponse.json(
      { error: "Some details are missing or not valid.", issues: e.issues.map((i) => ({ field: i.path.join("."), message: i.message })) },
      { status: 422 },
    );
  }
  const pg = dbError(e);
  if (pg) return NextResponse.json({ error: pg.message }, { status: pg.status });
  console.error("[api]", e);
  return NextResponse.json({ error: "Something went wrong on our side. Try again in a moment." }, { status: 500 });
}

/**
 * Postgres errors raised by the guarded functions carry a readable message and an errcode.
 * Map the ones we raise on purpose to HTTP statuses; anything else stays a 500.
 */
function dbError(e: unknown): { status: number; message: string } | null {
  if (!e || typeof e !== "object" || !("code" in e) || !("message" in e)) return null;
  const code = String((e as { code: unknown }).code);
  const message = String((e as { message: unknown }).message);
  const map: Record<string, number> = { "42501": 403, "22023": 422, "54000": 429, "55000": 503, "23505": 409 };
  return map[code] ? { status: map[code], message: code === "23505" ? "That already exists." : message } : null;
}

export async function readJson<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpError(400, "The request body must be JSON.");
  }
  return schema.parse(raw);
}

/** Wraps a route handler so every thrown error becomes a consistent JSON response. */
export function handler<C>(fn: (req: Request, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      return fail(e);
    }
  };
}

/** Throws the Supabase error if there is one, otherwise returns the data. */
export function must<T>(res: { data: T; error: unknown }): NonNullable<T> {
  if (res.error) throw res.error;
  if (res.data === null || res.data === undefined) throw new HttpError(404, "Not found.");
  return res.data as NonNullable<T>;
}
