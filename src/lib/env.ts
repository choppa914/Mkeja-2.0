/** Central place for configuration. Server-only values are read lazily so they never reach the browser bundle. */
export const env = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
};

/** Demo mode: no Supabase keys, so the app runs on built-in sample data and the API answers 503. */
export const isDemo = !env.supabaseUrl || !env.supabaseKey;

export function serverEnv(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === "") throw new Error(`${name} is not set. Add it to .env.local.`);
  return v;
}
