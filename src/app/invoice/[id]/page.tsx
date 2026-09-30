import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { InvoiceDocument } from "@/components/mkeja/billing";
import { isDemo } from "@/lib/env";
import { HttpError } from "@/lib/http";
import { demoInvoice, invoiceNumber, loadInvoice } from "@/lib/invoice";
import type { InvoiceDoc } from "@/lib/invoice-types";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: `Invoice ${invoiceNumber(id === "demo" ? "demo0000" : id)} · MKeja`, robots: { index: false } };
}

/**
 * The invoice as a document: one page, printable, with every penalty's rule and
 * facts printed underneath the line it belongs to. This is the thing a tenant
 * can hand to anyone — a landlord, a lawyer, a rent tribunal — and have the
 * charge make sense without the app.
 *
 * Row-level security decides whether the caller may read it, so an id that
 * isn't theirs reads as "not found" rather than telling them it exists.
 */
export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let doc: InvoiceDoc;
  if (isDemo || id === "demo") {
    doc = demoInvoice();
  } else {
    try {
      doc = await loadInvoice(id);
    } catch (e) {
      if (e instanceof HttpError && e.status === 401) redirect(`/login?next=/invoice/${id}`);
      if (e instanceof HttpError && e.status === 404) return <NotFound />;
      throw e;
    }
  }

  return (
    <main style={{ minHeight: "100vh", background: "#E9EAE4", padding: "clamp(12px, 3vw, 40px) clamp(12px, 3vw, 24px)", fontFamily: "Poppins, system-ui, sans-serif" }}>
      <div style={{ width: "100%", maxWidth: 860, margin: "0 auto" }}>
        <p className="k-noprint" style={{ margin: "0 0 14px", fontSize: 13, color: "#7C7F8B" }}>
          <a href="/app" style={{ color: "#474956", fontWeight: 600, textDecoration: "none" }}>← Back to MKeja</a>
          <span style={{ marginLeft: 12 }}>Use your browser&apos;s print or save-as-PDF to keep a copy.</span>
        </p>
        <InvoiceDocument doc={doc} standalone />
      </div>
    </main>
  );
}

function NotFound() {
  return (
    <main style={{ minHeight: "100vh", background: "#E9EAE4", display: "grid", placeItems: "center", padding: 24, fontFamily: "Poppins, system-ui, sans-serif" }}>
      <div style={{ background: "#fff", borderRadius: 24, padding: 28, maxWidth: 420, textAlign: "center" }}>
        <h1 style={{ margin: 0, fontSize: 20, fontWeight: 600, color: "#1A1B24" }}>We couldn&apos;t find that invoice</h1>
        <p style={{ margin: "8px 0 18px", fontSize: 14, color: "#7C7F8B", lineHeight: 1.6 }}>
          It may belong to another account, or it may have been cancelled. Your bills are all listed under Rent.
        </p>
        <a href="/app" style={{ display: "inline-block", background: "#1E2038", color: "#fff", borderRadius: 999, padding: "11px 20px", fontSize: 14, fontWeight: 600, textDecoration: "none" }}>
          Back to MKeja
        </a>
      </div>
    </main>
  );
}
