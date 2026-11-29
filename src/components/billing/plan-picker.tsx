"use client";
import { useActionState } from "react";
import { Check, CreditCard } from "lucide-react";
import { choosePlan, openPortal } from "@/app/(app)/abonnement/actions";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatCHF } from "@/lib/format";
import { planHighlights, type Plan } from "@/lib/billing/plans";
import type { ActionState } from "@/lib/types";

export function PlanPicker({
  plans, currentPlanId, subscribed, canManage, recommended = "pro",
}: { plans: Plan[]; currentPlanId: string | null; subscribed: boolean; canManage: boolean; recommended?: string }) {
  const [state, action] = useActionState<ActionState, FormData>(choosePlan, {});
  return (
    <div className="grid gap-4">
      <FormMessage ok={state.ok} message={state.message} />
      <div className="grid gap-4 md:grid-cols-3">
        {plans.map((plan) => {
          const current = plan.id === currentPlanId;
          return (
            <form
              key={plan.id}
              action={action}
              className={cn(
                "flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-xs",
                plan.id === recommended && !currentPlanId && "border-brand ring-1 ring-brand",
                current && "border-success ring-1 ring-success",
              )}
            >
              <input type="hidden" name="plan" value={plan.id} />
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-semibold">{plan.name}</h3>
                {current ? <Badge variant="success">Votre plan</Badge> : plan.id === recommended && <Badge variant="info">Recommandé</Badge>}
              </div>
              <div>
                <span className="text-3xl font-semibold tracking-tight">{formatCHF(Number(plan.price_monthly), plan.currency)}</span>
                <span className="text-sm text-muted-foreground"> / mois</span>
              </div>
              <ul className="grid flex-1 content-start gap-2 text-sm">
                {planHighlights(plan.features).map((h) => (
                  <li key={h} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-success" />{h}</li>
                ))}
              </ul>
              {canManage && (
                <SubmitButton
                  variant={current ? "outline" : plan.id === recommended ? "brand" : "default"}
                  disabled={current}
                  pendingLabel={subscribed ? "Changement…" : "Ouverture du paiement…"}
                >
                  {current ? "Plan actuel" : subscribed ? `Passer à ${plan.name}` : `Choisir ${plan.name}`}
                </SubmitButton>
              )}
            </form>
          );
        })}
      </div>
    </div>
  );
}

export function PortalButton() {
  const [state, action] = useActionState<ActionState, FormData>(() => openPortal(), {});
  return (
    <form action={action} className="grid gap-3">
      <FormMessage ok={state.ok} message={state.message} />
      <SubmitButton variant="outline" pendingLabel="Ouverture…">
        <CreditCard /> Carte, factures et résiliation
      </SubmitButton>
    </form>
  );
}
