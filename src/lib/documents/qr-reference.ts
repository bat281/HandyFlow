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
export function paymentReference(invoiceNumber: string, iban: string): string {
  if (isQRIBAN(compactIban(iban))) {
    const digits = invoiceNumber.replace(/\D/g, "").slice(-26).padStart(26, "0");
    return digits + calculateQRReferenceChecksum(digits);
  }
  const body = invoiceNumber.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(-21) || "0";
  return `RF${calculateSCORReferenceChecksum(body)}${body}`;
}

const cut = (s: string, n: number) => s.trim().slice(0, n);

export function buildQrBillData(
  company: Company,
  customer: Customer,
  invoice: { number: string; total: number; currency: string },
): Data {
  const iban = compactIban(company.iban);
  const debtorName = customer.company_name?.trim() || fullName(customer);
  const hasDebtorAddress = !!(customer.address_line && customer.postal_code && customer.city);
  return {
    currency: invoice.currency === "EUR" ? "EUR" : "CHF",
    amount: Math.round(invoice.total * 100) / 100,
    reference: paymentReference(invoice.number, iban),
    message: cut(`Facture ${invoice.number}`, 140),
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
