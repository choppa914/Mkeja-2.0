import "server-only";
import { timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/env";

/**
 * Safaricom Daraja client: STK push (Lipa na M-Pesa Online), STK status query and callback parsing.
 *
 * Callback URLs: Daraja refuses URLs containing words such as "mpesa", "safaricom", "query",
 * "exec" or "sql", which is why the routes are /api/payments/stk-result and /api/payments/c2b.
 * Daraja does not sign callbacks, so every success is re-confirmed with stkQuery() before
 * money is recorded. See lib/payments.ts.
 */

const HOSTS = { sandbox: "https://sandbox.safaricom.co.ke", production: "https://api.safaricom.co.ke" } as const;
const host = () => HOSTS[process.env.MPESA_ENV === "production" ? "production" : "sandbox"];

export class MpesaError extends Error {
  constructor(message: string, public detail?: unknown) {
    super(message);
  }
}

let cached: { token: string; expires: number } | null = null;

async function accessToken(): Promise<string> {
  if (cached && cached.expires > Date.now()) return cached.token;
  const basic = Buffer.from(`${serverEnv("MPESA_CONSUMER_KEY")}:${serverEnv("MPESA_CONSUMER_SECRET")}`).toString("base64");
  const res = await fetch(`${host()}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${basic}` },
    cache: "no-store",
  });
  if (!res.ok) throw new MpesaError(`M-Pesa sign-in failed (${res.status}). Check the consumer key and secret.`);
  const json = (await res.json()) as { access_token: string; expires_in: string | number };
  cached = { token: json.access_token, expires: Date.now() + (Number(json.expires_in) - 60) * 1000 };
  return cached.token;
}

/** Daraja wants East Africa Time as YYYYMMDDHHmmss. */
export function darajaTimestamp(d = new Date()): string {
  const eat = new Date(d.getTime() + 3 * 60 * 60 * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${eat.getUTCFullYear()}${p(eat.getUTCMonth() + 1)}${p(eat.getUTCDate())}${p(eat.getUTCHours())}${p(eat.getUTCMinutes())}${p(eat.getUTCSeconds())}`;
}

export function darajaPassword(shortcode: string, passkey: string, timestamp: string): string {
  return Buffer.from(shortcode + passkey + timestamp).toString("base64");
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${host()}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new MpesaError(String(json.errorMessage ?? `M-Pesa request failed (${res.status})`), json);
  return json as T;
}

export type StkPushResult = { MerchantRequestID: string; CheckoutRequestID: string; ResponseCode: string; ResponseDescription: string; CustomerMessage: string };

export async function stkPush(opts: { phone: string; amount: number; reference: string; description: string; callbackUrl: string }) {
  const shortcode = serverEnv("MPESA_SHORTCODE");
  const ts = darajaTimestamp();
  const res = await post<StkPushResult>("/mpesa/stkpush/v1/processrequest", {
    BusinessShortCode: shortcode,
    Password: darajaPassword(shortcode, serverEnv("MPESA_PASSKEY"), ts),
    Timestamp: ts,
    TransactionType: process.env.MPESA_TRANSACTION_TYPE || "CustomerPayBillOnline",
    Amount: Math.round(opts.amount), // Daraja only takes whole shillings
    PartyA: opts.phone,
    PartyB: process.env.MPESA_PARTY_B || shortcode, // for a till, set MPESA_PARTY_B to the till number
    PhoneNumber: opts.phone,
    CallBackURL: opts.callbackUrl,
    AccountReference: opts.reference.slice(0, 12),
    TransactionDesc: opts.description.slice(0, 13),
  });
  if (res.ResponseCode !== "0") throw new MpesaError(res.ResponseDescription || "M-Pesa did not accept the request.", res);
  return res;
}

export type StkStatus = { state: "success" | "failed" | "pending"; resultCode?: number; resultDesc?: string };

/** Asks Safaricom for the final state of a prompt. Used to confirm callbacks and to recover missed ones. */
export async function stkStatus(checkoutRequestId: string): Promise<StkStatus> {
  const shortcode = serverEnv("MPESA_SHORTCODE");
  const ts = darajaTimestamp();
  try {
    const res = await post<{ ResultCode?: string | number; ResultDesc?: string }>("/mpesa/stkpushquery/v1/query", {
      BusinessShortCode: shortcode,
      Password: darajaPassword(shortcode, serverEnv("MPESA_PASSKEY"), ts),
      Timestamp: ts,
      CheckoutRequestID: checkoutRequestId,
    });
    if (res.ResultCode === undefined) return { state: "pending" };
    const code = Number(res.ResultCode);
    return { state: code === 0 ? "success" : "failed", resultCode: code, resultDesc: res.ResultDesc };
  } catch (e) {
    // While the customer is still entering their PIN, Daraja answers with an error.
    if (e instanceof MpesaError) return { state: "pending", resultDesc: e.message };
    throw e;
  }
}

export type StkCallback = {
  merchantRequestId: string; checkoutRequestId: string; resultCode: number; resultDesc: string;
  amount: number | null; receipt: string | null; phone: string | null;
};

export function parseStkCallback(body: unknown): StkCallback | null {
  const cb = (body as { Body?: { stkCallback?: Record<string, unknown> } })?.Body?.stkCallback;
  if (!cb || typeof cb.CheckoutRequestID !== "string") return null;
  const items = ((cb.CallbackMetadata as { Item?: { Name: string; Value?: unknown }[] })?.Item ?? []).reduce<Record<string, unknown>>(
    (acc, i) => ((acc[i.Name] = i.Value), acc), {},
  );
  return {
    merchantRequestId: String(cb.MerchantRequestID ?? ""),
    checkoutRequestId: cb.CheckoutRequestID,
    resultCode: Number(cb.ResultCode),
    resultDesc: String(cb.ResultDesc ?? ""),
    amount: items.Amount != null ? Number(items.Amount) : null,
    receipt: items.MpesaReceiptNumber != null ? String(items.MpesaReceiptNumber) : null,
    phone: items.PhoneNumber != null ? String(items.PhoneNumber) : null,
  };
}

/** Constant-time comparison for the secret in the callback URL. */
export function secretMatches(given: string, expected: string): boolean {
  const a = Buffer.from(given), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Friendly wording for the result codes people actually hit. */
export function describeResult(code?: number, fallback?: string): string {
  switch (code) {
    case 0: return "Payment received.";
    case 1: return "Your M-Pesa balance is too low for this payment.";
    case 1032: return "The payment was cancelled on your phone.";
    case 1037: return "The prompt timed out. Make sure your phone is on and try again.";
    case 2001: return "The M-Pesa PIN was wrong. Try again.";
    default: return fallback || "M-Pesa could not complete the payment.";
  }
}
