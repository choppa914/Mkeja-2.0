import "server-only";

/**
 * Outbound messages. Plug in your SMS provider here (for example Africa's Talking or
 * Safaricom's bulk SMS). Until then messages are written to the server log.
 */
export async function sendSms(phone: string | null | undefined, text: string): Promise<void> {
  if (!phone) return;
  console.info(`[sms] to ${phone.replace(/\d(?=\d{3})/g, "•")}: ${text}`);
}
