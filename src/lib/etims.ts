import "server-only";
import { serverEnv } from "@/lib/env";

/**
 * KRA eTIMS adapter.
 *
 * Going live needs a registered OSCU or VSCU device (TIN, branch ID, device serial) and sign-off
 * from KRA or a KRA-certified integrator. The request below is a starting shape; map every
 * field to the technical specification KRA issues with your device before enabling it.
 *
 * With ETIMS_ENABLED unset the adapter returns a local reference so the rest of the payment
 * flow works in development. Local references are not tax invoices.
 */

/** eTIMS tax types: A exempt, B 16% VAT, C zero-rated, D non-VAT, E 8%. Confirm each with your tax adviser. */
export type TaxType = "A" | "B" | "C" | "D" | "E";

export const TAX_BY_KIND: Record<string, TaxType> = {
  rent: "A",            // residential rent is VAT-exempt; commercial rent is B
  service_charge: "B",
  management_fee: "B",
  utility: "B",
  order: "D",           // person-to-person marketplace sales
};

const RATE: Record<TaxType, number> = { A: 0, B: 0.16, C: 0, D: 0, E: 0.08 };

/** Splits a VAT-inclusive amount into taxable value and VAT, rounded to the cent. */
export function vatSplit(amountKes: number, tax: TaxType) {
  const rate = RATE[tax];
  const taxable = Math.round((amountKes / (1 + rate)) * 100) / 100;
  return { taxable, vat: Math.round((amountKes - taxable) * 100) / 100, rate };
}

export type EtimsInvoice = { id: string; kind: string; description: string; amountKes: number; paidAt: string; buyerPhone?: string | null };

export async function issueEtimsInvoice(inv: EtimsInvoice): Promise<{ receipt: string; local: boolean }> {
  if (process.env.ETIMS_ENABLED !== "true") {
    return { receipt: `LOCAL-${inv.id.slice(0, 8).toUpperCase()}`, local: true };
  }
  const tax = TAX_BY_KIND[inv.kind] ?? "B";
  const { taxable, vat } = vatSplit(inv.amountKes, tax);
  const res = await fetch(serverEnv("ETIMS_BASE_URL") + serverEnv("ETIMS_SALES_PATH"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      tin: serverEnv("ETIMS_TIN"),
      bhfId: process.env.ETIMS_BRANCH_ID || "00",
    },
    body: JSON.stringify({
      // Map to the KRA spec for your device before going live.
      invcNo: inv.id,
      salesDt: inv.paidAt.slice(0, 10).replace(/-/g, ""),
      custTin: null,
      totAmt: inv.amountKes,
      totTaxblAmt: taxable,
      totTaxAmt: vat,
      itemList: [{ itemNm: inv.description.slice(0, 200), qty: 1, prc: inv.amountKes, taxTyCd: tax, taxblAmt: taxable, taxAmt: vat, totAmt: inv.amountKes }],
    }),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(`eTIMS rejected invoice ${inv.id}: ${JSON.stringify(json).slice(0, 300)}`);
  const receipt = String((json.data as Record<string, unknown> | undefined)?.rcptNo ?? json.rcptNo ?? "");
  if (!receipt) throw new Error(`eTIMS returned no receipt number for invoice ${inv.id}`);
  return { receipt, local: false };
}
