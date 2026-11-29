import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertTriangle, CalendarClock, FlaskConical } from "lucide-react";
import { getSession } from "@/lib/session";
import { getBilling } from "@/lib/billing/entitlements";
import { STATUS_LABELS } from "@/lib/billing/plans";
import { syncCheckoutSession } from "@/lib/billing/stripe";
import { formatDate } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Flash } from "@/components/flash";
import { PlanPicker, PortalButton } from "@/components/billing/plan-picker";

export const metadata: Metadata = { title: "Abonnement" };
export const dynamic = "force-dynamic";

export default async function SubscriptionPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  if (params.session_id) {
    // Back from Stripe Checkout: record the subscription now (the webhook may arrive a bit later).
    const { company } = await getSession();
    const ok = await syncCheckoutSession(params.session_id, company.id);
    redirect(ok ? "/abonnement?merci=1" : "/abonnement?attente=1");
  }

  const billing = await getBilling();
  const { subscription: sub, plan } = billing;
  const subscribed = Boolean(plan);
  const testMode = process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_") ?? false;

  return (
    <div className="mx-auto grid max-w-5xl gap-6">
      <Flash messages={{ merci: "Merci ! Votre abonnement est actif.", annule: "Paiement annulé. Rien n'a été débité." }} />
      <PageHeader title="Abonnement" description="Choisissez le plan HandyFlow qui correspond à votre activité. Sans engagement, résiliable chaque mois." />

      {testMode && (
        <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2.5 text-sm">
          <FlaskConical className="mt-0.5 size-4 shrink-0" />
          <span>
            Mode test Stripe : aucun vrai paiement. Utilisez la carte <strong>4242 4242 4242 4242</strong>, une date future et n&apos;importe quel code CVC.
          </span>
        </div>
      )}
      {params.attente && (
        <div className="rounded-lg border bg-card px-3 py-2.5 text-sm">
          Paiement reçu, l&apos;activation peut prendre quelques secondes. Rechargez la page dans un instant.
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2 text-base">
            Votre abonnement
            {sub && <Badge variant={billing.hasAccess ? (billing.paymentIssue ? "warning" : "success") : "danger"}>
              {billing.onTrial ? STATUS_LABELS.trialing : billing.hasAccess || sub.stripe_subscription_id ? STATUS_LABELS[sub.status] : "Essai terminé"}
            </Badge>}
          </CardTitle>
          <CardDescription>
            {subscribed && plan
              ? `Plan ${plan.name}.`
              : billing.onTrial
                ? `Essai gratuit avec toutes les fonctions Pro : ${billing.trialDaysLeft} jour${billing.trialDaysLeft === 1 ? "" : "s"} restant${billing.trialDaysLeft === 1 ? "" : "s"}.`
                : billing.hasAccess
                  ? "Aucun abonnement pour le moment."
                  : "Votre essai gratuit est terminé. Vos données sont conservées : choisissez un plan pour continuer."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <div className="grid gap-2 text-sm">
            {billing.onTrial && sub?.trial_ends_at && (
              <p className="flex items-center gap-2"><CalendarClock className="size-4 text-muted-foreground" />Fin de l&apos;essai : {formatDate(sub.trial_ends_at)}</p>
            )}
            {subscribed && sub?.status === "trialing" && sub.trial_ends_at && (
              <p className="flex items-center gap-2"><CalendarClock className="size-4 text-muted-foreground" />Premier prélèvement le {formatDate(sub.trial_ends_at)}</p>
            )}
            {subscribed && sub?.current_period_end && sub.status !== "trialing" && (
              <p className="flex items-center gap-2">
                <CalendarClock className="size-4 text-muted-foreground" />
                {sub.cancel_at_period_end ? `Résilié : accès jusqu'au ${formatDate(sub.current_period_end)}` : `Prochain renouvellement : ${formatDate(sub.current_period_end)}`}
              </p>
            )}
            {billing.paymentIssue && (
              <p className="flex items-center gap-2 text-destructive">
                <AlertTriangle className="size-4" />Le dernier paiement a échoué. Mettez à jour votre carte pour éviter la suspension.
              </p>
            )}
            {!billing.canManage && <p className="text-muted-foreground">Seul le propriétaire du compte peut modifier l&apos;abonnement.</p>}
          </div>
          {billing.canManage && sub?.stripe_customer_id && <PortalButton />}
        </CardContent>
      </Card>

      <PlanPicker plans={billing.plans} currentPlanId={plan?.id ?? null} subscribed={subscribed} canManage={billing.canManage} />
      <p className="text-center text-xs text-muted-foreground">
        Prix mensuels en CHF. Paiement sécurisé par Stripe. Le changement de plan est calculé au prorata sur la facture suivante.
      </p>
    </div>
  );
}
