import { z } from "zod";

/** Accepts 0712…, 712…, +254712… or 254712… and returns 254712345678, the format Daraja wants. */
export const kenyanPhone = z
  .string()
  .trim()
  .transform((s) => s.replace(/[\s-]/g, ""))
  .transform((s) => (s.startsWith("+") ? s.slice(1) : s))
  .transform((s) => (s.startsWith("0") ? "254" + s.slice(1) : s.length === 9 ? "254" + s : s))
  .refine((s) => /^254(7|1)\d{8}$/.test(s), "Enter a Safaricom number like 0712 345 678.");

export const passKind = z.enum(["Guest", "Delivery", "Rideshare", "Service"]);
export const category = z.enum(["furniture", "electronics", "appliances"]);

export const stkInput = z.object({ invoiceId: z.uuid(), phone: kenyanPhone });

export const passInput = z
  .object({
    unitId: z.uuid(),
    name: z.string().trim().min(1).max(80),
    phone: z.string().trim().max(20).optional().default(""),
    kind: passKind,
    validFrom: z.iso.datetime({ offset: true }),
    validTo: z.iso.datetime({ offset: true }),
  })
  .refine((v) => new Date(v.validTo) > new Date(v.validFrom), { message: "The pass must end after it starts.", path: ["validTo"] });

export const gateDecision = z.object({ admit: z.boolean() });
export const gateVerify = z.object({ estateId: z.uuid(), code: z.string().regex(/^\d{4}$/).optional(), qr: z.string().max(100).optional() })
  .refine((v) => v.code || v.qr, { message: "Send a code or a QR token." });

export const repairInput = z.object({
  unitId: z.uuid(),
  description: z.string().trim().min(3).max(2000),
  photoPaths: z.array(z.string().max(300)).max(5).default([]),
});
export const triageInput = z.object({ description: z.string().trim().min(3).max(2000) });

export const unitInput = z.object({
  code: z.string().trim().min(1).max(12),
  estate: z.string().trim().min(2).max(80),
  beds: z.enum(["1 bed", "2 bed", "3 bed", "4 bed"]),
  rentKes: z.number().int().min(0).max(10_000_000),
  valueKes: z.number().int().min(0).max(10_000_000_000),
});

export const listingInput = z.object({
  title: z.string().trim().min(2).max(80),
  priceKes: z.number().int().min(1).max(10_000_000),
  category,
  condition: z.enum(["Like new", "Good", "Fair"]).default("Good"),
});

export const orderInput = z.object({ listingId: z.uuid(), delivery: z.enum(["pickup", "delivery"]) });
export const matchInput = z.object({ paymentId: z.uuid(), invoiceId: z.uuid() });
export const remindInput = z.object({ invoiceId: z.uuid() });
export const askInput = z.object({ message: z.string().trim().min(1).max(500), role: z.enum(["tenant", "homeowner", "ihs", "caretaker", "buyer"]) });
export const uploadInput = z.object({
  bucket: z.enum(["documents", "listing-photos", "evidence"]),
  kind: z.string().regex(/^[a-z-]{2,30}$/),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf", "video/mp4"]),
});

/* ------------------------------------------------------------------ penalties */
export const penaltyReason = z.enum([
  "late_rent", "late_service_charge", "bounced_payment", "noise", "damage",
  "parking", "waste", "unauthorised_pet", "other",
]);
const evidencePaths = z.array(z.string().max(300)).max(8).default([]);
/** One checked fact behind a charge. These are what the tenant reads on the invoice. */
const factList = z
  .array(z.object({ label: z.string().trim().min(1).max(60), value: z.string().trim().min(1).max(200) }))
  .max(10)
  .default([]);

export const penaltyInput = z.object({
  unitId: z.uuid(),
  reason: penaltyReason,
  amountKes: z.number().int().min(1).max(5_000_000).optional(),
  note: z.string().trim().max(200).optional(),
  facts: factList,
  evidencePaths,
  sourceInvoiceId: z.uuid().optional(),
  incidentId: z.uuid().optional(),
});
export const penaltyAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("waive"), reason: z.string().trim().min(3).max(300) }),
  z.object({ action: z.literal("dispute"), reason: z.string().trim().min(10).max(1000), evidencePaths }),
  z.object({ action: z.literal("uphold"), reason: z.string().trim().min(3).max(300) }),
]);

/* ------------------------------------------------------------------ incidents */
export const incidentKind = z.enum([
  "noise", "parking", "security", "waste", "water", "power", "pets",
  "harassment", "vandalism", "common_area", "other",
]);
export const severity = z.enum(["low", "medium", "high"]);
export const incidentStatus = z.enum(["reported", "acknowledged", "investigating", "resolved", "dismissed"]);

export const incidentInput = z.object({
  unitId: z.uuid(),
  kind: incidentKind,
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(3).max(4000),
  severity: severity.default("low"),
  location: z.string().trim().max(120).optional(),
  aboutUnit: z.string().trim().max(24).optional(),
  happenedAt: z.iso.datetime({ offset: true }).optional(),
  recurring: z.boolean().default(false),
  anonymous: z.boolean().default(false),
  photoPaths: evidencePaths,
});
export const incidentPatch = z.object({
  status: incidentStatus,
  note: z.string().trim().max(1000).optional(),
  assignTo: z.uuid().optional(),
});
export const incidentUpdateInput = z.object({
  body: z.string().trim().min(1).max(2000),
  internal: z.boolean().default(false),
  photoPaths: evidencePaths,
});

/* ------------------------------------------------------------------ caretaker */
export const threadTopic = z.enum(["general", "noise", "water", "power", "security", "waste", "repair", "parking"]);
export const threadInput = z.object({
  unitId: z.uuid(),
  subject: z.string().trim().min(2).max(120),
  body: z.string().trim().min(1).max(2000),
  topic: threadTopic.default("general"),
  urgent: z.boolean().default(false),
});
export const messageInput = z.object({
  body: z.string().trim().min(1).max(2000),
  photoPaths: evidencePaths,
});

/* ---------------------------------------------------------------------- sales */
export const propertyKind = z.enum(["apartment", "maisonette", "townhouse", "bungalow", "plot", "commercial"]);
export const leadSource = z.enum(["walk_in", "referral", "online", "agent", "repeat_buyer"]);
export const saleBillKind = z.enum(["booking_fee", "deposit", "sale_balance"]);

export const propertyInput = z.object({
  name: z.string().trim().min(2).max(120),
  kind: propertyKind.default("apartment"),
  beds: z.string().trim().min(1).max(20).default("2 bed"),
  priceKes: z.number().int().min(1).max(100_000_000_000),
  bookingFeeKes: z.number().int().min(0).max(100_000_000).default(0),
  depositPct: z.number().min(1).max(100).default(10),
  area: z.string().trim().max(80).default(""),
  estateId: z.uuid().optional(),
  sizeSqm: z.number().int().min(1).max(100_000).optional(),
  handoverOn: z.iso.date().optional(),
});
export const dealInput = z.object({
  propertyId: z.uuid(),
  buyerName: z.string().trim().min(2).max(120),
  buyerPhone: z.string().trim().max(20).optional(),
  buyerEmail: z.email().max(120).optional(),
  source: leadSource.default("online"),
  note: z.string().trim().max(500).optional(),
  expectedClose: z.iso.date().optional(),
});
export const dealAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("advance"), note: z.string().trim().max(300).optional() }),
  z.object({ action: z.literal("cancel"), reason: z.string().trim().min(3).max(300) }),
]);
export const dealBillInput = z.object({
  kind: saleBillKind,
  amountKes: z.number().int().min(1).max(100_000_000_000).optional(),
  dueOn: z.iso.date().optional(),
});
