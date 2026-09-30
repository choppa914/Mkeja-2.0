import { HttpError } from "@/lib/http";

/**
 * Small sliding-window limiter. It is per server instance, which is enough for one
 * container. On serverless with many instances, swap the Map for Redis (for example Upstash).
 */
const hits = new Map<string, number[]>();

export function limit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) throw new HttpError(429, "Too many requests. Wait a minute and try again.");
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 10_000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
}
