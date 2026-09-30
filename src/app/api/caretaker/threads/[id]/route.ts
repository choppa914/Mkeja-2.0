import { handler, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { limit } from "@/lib/rate-limit";
import { messageInput } from "@/lib/validation";

/** Adds a message to a conversation. Residents and estate staff both post here. */
export const POST = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { sb, user } = await requireUser();
  limit(`message:${user.id}`, 60, 60_000);
  const b = await readJson(req, messageInput);
  const { data, error } = await sb.rpc("post_caretaker_message", { p_thread: id, p_body: b.body, p_paths: b.photoPaths });
  if (error) throw error;
  return ok({ id: data.id, body: data.body, role: data.author_role, who: data.author_name }, 201);
});

export const DELETE = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { sb } = await requireUser();
  const { error } = await sb.rpc("close_caretaker_thread", { p_thread: id });
  if (error) throw error;
  return ok({ closed: true });
});
