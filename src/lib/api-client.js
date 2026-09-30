/**
 * Browser-side calls to the MKeja API. Each function throws an Error whose message is
 * written for the person using the app, so the UI can show it as-is.
 */
async function call(path, { method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("You seem to be offline. Check your connection and try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    throw new Error("Please sign in again.");
  }
  if (!res.ok) throw new Error(data.error || "Something went wrong. Try again.");
  return data;
}

export const api = {
  stk: (invoiceId, phone) => call("/api/payments/stk", { method: "POST", body: { invoiceId, phone } }),
  payment: (id) => call(`/api/payments/${id}`),
  matchPayment: (paymentId, invoiceId) => call("/api/payments/match", { method: "POST", body: { paymentId, invoiceId } }),
  createPass: (pass) => call("/api/visitors", { method: "POST", body: pass }),
  cancelPass: (id) => call(`/api/visitors/${id}`, { method: "DELETE" }),
  gateDecision: (id, admit) => call(`/api/gate/events/${id}`, { method: "PATCH", body: { admit } }),
  triage: (description) => call("/api/repairs/triage", { method: "POST", body: { description } }),
  createRepair: (repair) => call("/api/repairs", { method: "POST", body: repair }),
  advanceRepair: (id) => call(`/api/repairs/${id}/advance`, { method: "POST" }),
  addUnit: (unit) => call("/api/units", { method: "POST", body: unit }),
  listUnit: (id) => call(`/api/units/${id}/list`, { method: "POST" }),
  createListing: (listing) => call("/api/listings", { method: "POST", body: listing }),
  createOrder: (listingId, delivery) => call("/api/orders", { method: "POST", body: { listingId, delivery } }),
  advanceApplication: (id) => call(`/api/applications/${id}/advance`, { method: "POST" }),
  ask: (message, role) => call("/api/keja", { method: "POST", body: { message, role } }),
  /** Runs an action the server attached to a work-queue item. */
  run: (spec) => call(spec.path, { method: spec.method || "POST", body: spec.body }),
};
