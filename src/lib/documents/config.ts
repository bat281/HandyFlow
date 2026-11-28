import type { DocumentKind, InvoiceStatus, QuoteStatus } from "@/lib/types";

/** Labels and routes per document kind (French UI). */
export const DOC = {
  quote: {
    table: "quotes",
    itemsTable: "quote_items",
    path: "/devis",
    noun: "devis",
    title: "Devis",
    plural: "Devis",
    newLabel: "Nouveau devis",
    endDateLabel: "Valable jusqu'au",
    pdfName: "devis",
  },
  invoice: {
    table: "invoices",
    itemsTable: "invoice_items",
    path: "/factures",
    noun: "facture",
    title: "Facture",
    plural: "Factures",
    newLabel: "Nouvelle facture",
    endDateLabel: "Payable jusqu'au",
    pdfName: "facture",
  },
} as const satisfies Record<DocumentKind, Record<string, string>>;

export type DisplayStatus = QuoteStatus | InvoiceStatus;

export const STATUS_LABELS: Record<DocumentKind, Partial<Record<DisplayStatus, string>>> = {
  quote: { draft: "Brouillon", sent: "Envoyé", approved: "Accepté", rejected: "Refusé", expired: "Expiré" },
  invoice: { draft: "Brouillon", sent: "Envoyée", paid: "Payée", overdue: "En retard", cancelled: "Annulée" },
};

/** Overdue / expired are not stored: they are derived from the dates. */
export function displayStatus(
  kind: DocumentKind,
  doc: { status: string; valid_until?: string | null; due_date?: string | null },
  today: string,
): DisplayStatus {
  if (kind === "quote" && doc.status === "sent" && doc.valid_until && doc.valid_until < today) return "expired";
  if (kind === "invoice" && doc.status === "sent" && doc.due_date && doc.due_date < today) return "overdue";
  return doc.status as DisplayStatus;
}
