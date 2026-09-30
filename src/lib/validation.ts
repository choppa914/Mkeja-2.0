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
export const askInput = z.object({ message: z.string().trim().min(1).max(500), role: z.enum(["tenant", "homeowner", "ihs", "buyer"]) });
export const uploadInput = z.object({
  bucket: z.enum(["documents", "listing-photos"]),
  kind: z.string().regex(/^[a-z-]{2,30}$/),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf", "video/mp4"]),
});
