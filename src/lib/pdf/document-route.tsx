import "server-only";
import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { createClient } from "@/lib/supabase/server";
import { DOC } from "@/lib/documents/config";
import { buildQrBillData, paymentReference, qrBillProblem, quoteDeposit } from "@/lib/documents/qr-reference";
import { todayISO } from "@/lib/format";
import { CommercialDocument } from "./commercial-document";
import { loadLogo } from "./assets";
import { appendQrBill } from "./qr-bill";
import type { Company, Customer, DocumentItem, DocumentKind } from "@/lib/types";

type Row = {
  id: string; company_id: string; number: string | null; status: string; title: string | null; issue_date: string;
  valid_until?: string | null; due_date?: string | null; notes: string | null; currency: string;
  subtotal: number; tax_total: number; total: number; quote_id?: string | null; customers: Customer;
};

/** GET handler shared by /api/quotes/[id]/pdf and /api/invoices/[id]/pdf. */
export async function documentPdfResponse(kind: DocumentKind, request: Request, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Identifiant invalide" }, { status: 400 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  const cfg = DOC[kind];
  // RLS guarantees the document belongs to one of the user's companies.
  const { data: doc } = await supabase.from(cfg.table).select("*, customers(*)").eq("id", id).maybeSingle<Row>();
  if (!doc) return NextResponse.json({ error: "Document introuvable" }, { status: 404 });

  const [{ data: company }, { data: items }, quote] = await Promise.all([
    supabase.from("companies").select("*").eq("id", doc.company_id).single<Company>(),
    supabase.from(cfg.itemsTable).select("*").eq(kind === "quote" ? "quote_id" : "invoice_id", id).order("position").returns<DocumentItem[]>(),
    kind === "invoice" && doc.quote_id
      ? supabase.from("quotes").select("number").eq("id", doc.quote_id).maybeSingle<{ number: string | null }>()
      : Promise.resolve({ data: null }),
  ]);
  if (!company) return NextResponse.json({ error: "Entreprise introuvable" }, { status: 404 });

  // QR-bill only on issued invoices (never on a draft the customer could pay by mistake),
  // and a deposit QR-bill on issued quotes when the company asks for a deposit.
  const deposit = kind === "quote" ? quoteDeposit(company, doc, todayISO()) : null;
  const withQr = deposit
    ? true
    : kind === "invoice" && !!doc.number && ["sent", "overdue", "paid"].includes(doc.status) && Number(doc.total) > 0 && !qrBillProblem(company);
  const purpose = deposit ? "deposit" : "invoice";
  const reference = withQr && company.iban ? paymentReference(doc.number!, company.iban, purpose) : null;
  const logo = await loadLogo(supabase, company.logo_path);

  const render = (withLogo: boolean, reserve: boolean) =>
    renderToBuffer(
      <CommercialDocument
        kind={kind}
        company={company}
        customer={doc.customers}
        doc={{ ...doc, end_date: (kind === "quote" ? doc.valid_until : doc.due_date) ?? null }}
        items={items ?? []}
        logo={withLogo ? logo : null}
        reserveQrBill={reserve}
        quoteNumber={quote.data?.number ?? null}
        paymentReference={reference}
        deposit={deposit}
      />,
    );

  let pdf: Buffer;
  try {
    pdf = await render(true, withQr);
    if (withQr) {
      try {
        pdf = await appendQrBill(pdf, buildQrBillData(company, doc.customers, { number: doc.number!, total: deposit ? deposit.amount : Number(doc.total), currency: doc.currency }, purpose));
      } catch (err) {
        // Invalid data for the QR-bill (rare: checked in the UI). Deliver the invoice without it.
        console.error("[pdf] QR-bill failed", { id }, err);
        pdf = await render(true, false);
      }
    }
  } catch (err) {
    console.error("[pdf] document render failed", { id, kind }, err);
    try {
      pdf = await render(false, false);
    } catch (err2) {
      const detail = err2 instanceof Error ? `${err2.name}: ${err2.message}` : String(err2);
      return NextResponse.json({ error: "La génération du PDF a échoué.", detail: detail.slice(0, 300) }, { status: 500 });
    }
  }

  const download = new URL(request.url).searchParams.has("download");
  const slug = (doc.number ?? `brouillon-${doc.issue_date}`).replace(/[^\w.-]+/g, "-");
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${cfg.pdfName}-${slug}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
