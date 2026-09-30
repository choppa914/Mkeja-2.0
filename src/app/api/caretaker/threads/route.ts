import { handler, ok, readJson } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { limit } from "@/lib/rate-limit";
import { threadInput } from "@/lib/validation";
import { sendSms } from "@/lib/notify";

/** Starts a conversation between a resident and their estate's caretaker. */
export const POST = handler(async (req) => {
  const { sb, user } = await requireUser();
  limit(`thread:${user.id}`, 10, 60_000);
  const b = await readJson(req, threadInput);
  const { data, error } = await sb.rpc("open_caretaker_thread", {
    p_unit: b.unitId, p_subject: b.subject, p_body: b.body, p_topic: b.topic, p_urgent: b.urgent,
  });
  if (error) throw error;

  if (data.caretaker_id) {
    const { data: care } = await sb.from("caretakers").select("phone").eq("id", data.caretaker_id).maybeSingle();
    await sendSms(care?.phone, `MKeja: ${b.urgent ? "URGENT: " : ""}a resident messaged you about "${b.subject}".`);
  }
  return ok({ threadId: data.thread_id }, 201);
});
