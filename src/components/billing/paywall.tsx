import Link from "next/link";
import { Lock, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Replaces a page when the trial is over, or when the plan doesn't include the feature. */
export function Paywall({ reason }: { reason: "expired" | "quotes_invoices" }) {
  const expired = reason === "expired";
  return (
    <div className="mx-auto mt-8 max-w-lg space-y-5 rounded-xl border bg-card p-6 text-center shadow-xs">
      {expired ? <Lock className="mx-auto size-8 text-muted-foreground" /> : <Sparkles className="mx-auto size-8 text-brand" />}
      <div className="space-y-2">
        <h1 className="text-xl font-semibold">{expired ? "Votre essai gratuit est terminé" : "Devis et factures : plan Pro"}</h1>
        <p className="text-sm text-muted-foreground">
          {expired
            ? "Vos clients, interventions et documents sont conservés. Choisissez un abonnement pour continuer à utiliser HandyFlow."
            : "Les devis, les factures et la QR-facture sont inclus dans les plans Pro et Business."}
        </p>
      </div>
      <Button asChild variant="brand"><Link href="/abonnement">{expired ? "Choisir un abonnement" : "Voir les plans"}</Link></Button>
    </div>
  );
}

/** Thin bar above every page during the trial, or when a payment failed. */
export function BillingBanner({ trialDaysLeft, paymentIssue }: { trialDaysLeft: number | null; paymentIssue: boolean }) {
  if (paymentIssue) {
    return (
      <div className="border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-center text-sm text-destructive lg:px-8">
        Le dernier paiement de votre abonnement a échoué. <Link href="/abonnement" className="font-medium underline">Mettre à jour la carte</Link>
      </div>
    );
  }
  if (trialDaysLeft === null) return null;
  return (
    <div className="border-b bg-brand/10 px-4 py-2 text-center text-sm lg:px-8">
      Essai gratuit : {trialDaysLeft === 0 ? "dernier jour" : `${trialDaysLeft} jour${trialDaysLeft > 1 ? "s" : ""} restant${trialDaysLeft > 1 ? "s" : ""}`}.{" "}
      <Link href="/abonnement" className="font-medium text-brand underline-offset-4 hover:underline">Choisir un plan</Link>
    </div>
  );
}
