import { handler, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { limit } from "@/lib/rate-limit";
import { listingInput } from "@/lib/validation";
import { supabaseServer } from "@/lib/supabase/server";
import { isDemo } from "@/lib/env";

export const dynamic = "force-dynamic";

/** Public: anyone can browse live listings, signed in or not. */
export const GET = handler(async (req) => {
  if (isDemo) return ok([]);
  const sb = await supabaseServer();
  const url = new URL(req.url);
  let q = sb.from("listings").select("id, seller_name, title, price_kes, category, condition, area").eq("status", "live").order("created_at", { ascending: false }).limit(60);
  const cat = url.searchParams.get("category");
  const max = Number(url.searchParams.get("max"));
  if (cat) q = q.eq("category", cat);
  if (max > 0) q = q.lte("price_kes", max);
  const { data, error } = await q;
  if (error) throw error;
  return ok(data);
});

export const POST = handler(async (req) => {
  const { sb, user, profile } = await requireUser();
  limit(`listing:${user.id}`, 10, 60_000);
  const b = await readJson(req, listingInput);
  const [first, ...rest] = profile.full_name.trim().split(/\s+/);
  const sellerName = rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first || "Seller";
  const { data: home } = await sb.from("leases").select("units(estate_name)").eq("tenant_id", user.id).eq("active", true).maybeSingle();
  const area = (home?.units as { estate_name?: string } | null)?.estate_name ?? "";
  const { data: l, error } = await sb.from("listings")
    .insert({ seller_id: user.id, seller_name: sellerName, title: b.title, price_kes: b.priceKes, category: b.category, condition: b.condition, area })
    .select("id, title, price_kes, condition, seller_name, area, category").single();
  if (error) throw error;
  return ok({ id: l.id, t: l.title, p: l.price_kes, c: l.condition, seller: l.seller_name, area: l.area, cat: l.category, views: 0, saves: 0, mine: true }, 201);
});
