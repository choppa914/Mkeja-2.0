import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { HttpError } from "@/lib/http";
import { isDemo } from "@/lib/env";

export type Role = "tenant" | "homeowner" | "operator" | "caretaker" | "shopper";
export type Profile = { id: string; full_name: string; phone: string | null; roles: Role[]; org_id: string | null };

export async function requireUser() {
  if (isDemo) throw new HttpError(503, "The back end isn't connected yet. Add your Supabase keys to .env.local.");
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) throw new HttpError(401, "Sign in to continue.");
  const { data: profile } = await sb.from("profiles").select("id, full_name, phone, roles, org_id").eq("id", user.id).single();
  if (!profile) throw new HttpError(403, "Your account isn't set up yet. Contact support.");
  return { sb, user, profile: profile as Profile };
}

export function requireRole(profile: Profile, role: Role) {
  if (!profile.roles.includes(role)) throw new HttpError(403, "Your account doesn't have access to this.");
}
