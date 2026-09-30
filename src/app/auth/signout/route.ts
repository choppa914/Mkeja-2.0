import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { isDemo } from "@/lib/env";

export async function POST(req: Request) {
  if (!isDemo) {
    const sb = await supabaseServer();
    await sb.auth.signOut();
  }
  return NextResponse.redirect(new URL("/login", req.url), { status: 303 });
}
