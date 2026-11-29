import { getBilling } from "@/lib/billing/entitlements";
import { Paywall } from "@/components/billing/paywall";

/** Everything here needs a running trial or subscription. */
export default async function GatedLayout({ children }: { children: React.ReactNode }) {
  const billing = await getBilling();
  return billing.hasAccess ? children : <Paywall reason="expired" />;
}
