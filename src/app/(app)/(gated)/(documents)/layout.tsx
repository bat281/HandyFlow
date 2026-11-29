import { getBilling } from "@/lib/billing/entitlements";
import { Paywall } from "@/components/billing/paywall";

/** Quotes and invoices are part of the Pro and Business plans (and the trial). */
export default async function DocumentsLayout({ children }: { children: React.ReactNode }) {
  const billing = await getBilling();
  return billing.features.quotes_invoices ? children : <Paywall reason="quotes_invoices" />;
}
