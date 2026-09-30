import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env, serverEnv } from "@/lib/env";

/**
 * Service-role client. It bypasses row-level security, so use it only for work the
 * server does on its own authority: recording verified M-Pesa results, cron jobs, seeding.
 */
export function supabaseAdmin() {
  return createClient(env.supabaseUrl, serverEnv("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
