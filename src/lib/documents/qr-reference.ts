import { calculateQRReferenceChecksum, calculateSCORReferenceChecksum, isIBANValid, isQRIBAN } from "swissqrbill/utils";
import type { Data } from "swissqrbill/types";
import { fullName } from "@/lib/format";
import type { Company, Customer } from "@/lib/types";

const compactIban = (iban: string | null | undefined) => (iban ?? "").replace(/\s+/g, "").toUpperCase();

/** Why the company can't print a QR-bill yet (French, for the UI), or null when it can. */
export function qrBillProblem(company: Pick<Company, "iban" | "address_line" | "postal_code" | "city" | "name">): string | null {
  const iban = compactIban(company.iban);
  if (!iban) return "ajoutez l'IBAN de votre entreprise.";
  if (!/^(CH|LI)\d{19}$/.test(iban) || !isIBANValid(iban)) return "l'IBAN de votre entreprise n'est pas valide (IBAN suisse ou liechtensteinois attendu).";
  if (!company.address_line || !company.postal_code || !company.city) return "ajoutez l'adresse complète de votre entreprise (rue, NPA, localité).";
  return null;
}

/**
 * Payment reference derived from the invoice number, so it never changes:
 * - QR-IBAN (IID 30000–31999): 27-digit QR reference (QRR), required by banks;
 * - normal IBAN: ISO 11649 creditor reference (RF…), lets the craftsman's bank match the payment.
 */
export function paymentReference(invoiceNumber: string, iban: string, purpose: "invoice" | "deposit" = "invoice"): string {
  if (isQRIBAN(compactIban(iban))) {
    // Quote and invoice numbers share the same digits (D-2026-0001 / F-2026-0001): a leading 1
    // keeps deposit references distinct from invoice references (which start with zeros).
    const raw = invoiceNumber.replace(/\D/g, "");
    const digits = purpose === "deposit" ? `1${raw.slice(-25).padStart(25, "0")}` : raw.slice(-26).padStart(26, "0");
    return digits + calculateQRReferenceChecksum(digits);
  }
  const clean = invoiceNumber.toUpperCase().replace(/[^0-9A-Z]/g, "");
  const body = (purpose === "deposit" ? `AC${clean.slice(-19)}` : clean.slice(-21)) || "0";
  return `RF${calculateSCORReferenceChecksum(body)}${body}`;
}

/**
 * Deposit asked on an issued quote, or null when there is none (no % set, draft, refused,
 * expired, or QR-bill impossible). Amount rounded to 5 centimes, as is customary in CHF.
 */
export function quoteDeposit(
  company: Company,
  quote: { number: string | null; status: string; total: number; valid_until?: string | null; currency: string },
  today: string,
): { percent: number; amount: number } | null {
  const percent = Number(company.quote_deposit_percent ?? 0);
  if (!(percent > 0) || !quote.number || !["sent", "approved"].includes(quote.status)) return null;
  if (quote.status === "sent" && quote.valid_until && quote.valid_until < today) return null;
  if (qrBillProblem(company)) return null;
  const raw = (Number(quote.total) * percent) / 100;
  const amount = quote.currency === "CHF" ? Math.round(raw * 20) / 20 : Math.round(raw * 100) / 100;
  return amount > 0 ? { percent, amount } : null;
}

const cut = (s: string, n: number) => s.trim().slice(0, n);

export function buildQrBillData(
  company: Company,
  customer: Customer,
  invoice: { number: string; total: number; currency: string },
  purpose: "invoice" | "deposit" = "invoice",
): Data {
  const iban = compactIban(company.iban);
  const debtorName = customer.company_name?.trim() || fullName(customer);
  const hasDebtorAddress = !!(customer.address_line && customer.postal_code && customer.city);
  return {
    currency: invoice.currency === "EUR" ? "EUR" : "CHF",
    amount: Math.round(invoice.total * 100) / 100,
    reference: paymentReference(invoice.number, iban, purpose),
    message: cut(purpose === "deposit" ? `Acompte devis ${invoice.number}` : `Facture ${invoice.number}`, 140),
    creditor: {
      account: iban,
      name: cut(company.name, 70),
      address: cut(company.address_line ?? "", 70),
      zip: cut(company.postal_code ?? "", 16),
      city: cut(company.city ?? "", 35),
      country: "CH",
    },
    ...(hasDebtorAddress
      ? {
          debtor: {
            name: cut(debtorName, 70),
            address: cut(customer.address_line ?? "", 70),
            zip: cut(customer.postal_code ?? "", 16),
            city: cut(customer.city ?? "", 35),
            country: "CH",
          },
        }
      : {}),
  };
}
