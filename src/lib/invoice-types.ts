/**
 * The shape of a bill, shared by the server that loads it and the browser that
 * draws it. `Evidence` is the important one: the rule a charge came from, the
 * facts the office checked and the arithmetic, travelling with the charge so
 * the person paying can follow it.
 */

/** One checked fact behind a line: "Was due on, 5 September 2026". */
export type Fact = { label: string; value: string };
export type Evidence = {
  rule?: { label: string; detail?: string | null; mode: string; graceDays: number; amountKes?: number | null; percent?: number | null; capKes?: number | null } | null;
  facts?: Fact[];
  computed?: string;
  sources?: { kind: string; id: string; label: string }[];
  raisedBy?: string;
  raisedOn?: string;
  dispute?: { at: string; reason: string; paths?: string[] };
  waiver?: { at: string; reason: string; credited?: boolean };
  answer?: { at: string; outcome: string; reason: string };
};

export type InvoiceLine = {
  id: string;
  kind: string;
  description: string;
  amountKes: number;
  evidence: Evidence | null;
  penaltyId: string | null;
};

export type PenaltyRow = {
  id: string;
  reason: string;
  status: "charged" | "disputed" | "waived" | "upheld";
  amountKes: number;
  daysLate: number | null;
  baseKes: number | null;
  note: string | null;
  resolution: string | null;
  createdAt: string;
  evidence: Evidence;
  evidencePaths: string[];
};

export type InvoiceDoc = {
  id: string;
  number: string;
  kind: string;
  description: string;
  period: string | null;
  dueOn: string | null;
  status: string;
  paidAt: string | null;
  etimsReceipt: string | null;
  totalKes: number;
  chargesKes: number;
  penaltyKes: number;
  creditKes: number;
  lines: InvoiceLine[];
  penalties: PenaltyRow[];
  payer: { name: string; phone: string | null } | null;
  unit: { code: string; estate: string } | null;
  issuer: { name: string; kraPin: string | null } | null;
  payments: { receipt: string | null; amountKes: number; method: string; at: string | null; status: string }[];
  demo?: boolean;
};
