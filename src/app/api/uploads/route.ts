import { randomUUID } from "node:crypto";
import { handler, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { limit } from "@/lib/rate-limit";
import { uploadInput } from "@/lib/validation";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf", "video/mp4": "mp4" };

/**
 * Returns a one-time signed upload URL inside the person's own folder. The browser uploads the
 * file straight to Supabase Storage, so large photos and videos never pass through this server.
 */
export const POST = handler(async (req) => {
  const { sb, user } = await requireUser();
  limit(`upload:${user.id}`, 20, 60_000);
  const { bucket, kind, contentType } = await readJson(req, uploadInput);
  const path = `${user.id}/${kind}/${randomUUID()}.${EXT[contentType]}`;
  const { data, error } = await sb.storage.from(bucket).createSignedUploadUrl(path);
  if (error) throw error;
  return ok({ bucket, path, token: data.token, signedUrl: data.signedUrl });
});
