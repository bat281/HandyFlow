import "server-only";
import { cache } from "react";
import { getSession } from "@/lib/session";
import { TRIAL_FEATURES, type Plan, type PlanFeatures, type SubscriptionRow } from "./plans";

export type Billing = {
  subscription: SubscriptionRow | null;
  plan: Plan | null;
  plans: Plan[];
  features: PlanFeatures;
  /** Can use the app at all. */
  hasAccess: boolean;
  /** On the free trial, without a paid plan yet. */
  onTrial: boolean;
  trialDaysLeft: number | null;
  /** Paid plan with a failed payment: still works, with a warning. */
  paymentIssue: boolean;
  /** Owners and admins manage the subscription. */
  canManage: boolean;
};

const PAID = new Set(["active", "trialing", "past_due"]);

/** Subscription state of the active company. Fails open if the billing tables can't be read. */
export const getBilling = cache(async (): Promise<Billing> => {
  const { supabase, user, company } = await getSession();
  const [sub, plans, member] = await Promise.all([
    supabase
      .from("subscriptions")
      .select("company_id, plan_id, status, trial_ends_at, current_period_end, cancel_at_period_end, stripe_customer_id, stripe_subscription_id")
      .eq("company_id", company.id)
      .maybeSingle<SubscriptionRow>(),
    supabase.from("plans").select("id, name, price_monthly, currency, features, sort_order").order("sort_order").returns<Plan[]>(),
    supabase.from("company_members").select("role").eq("company_id", company.id).eq("user_id", user.id).maybeSingle<{ role: string }>(),
  ]);
  const canManage = member.data?.role === "owner" || member.data?.role === "admin";
  const allPlans = plans.data ?? [];

  if (sub.error || !sub.data) {
    // Database not migrated yet or row missing: never lock craftsmen out because of a setup problem.
    if (sub.error) console.error("[billing] subscription query failed", sub.error);
    else console.error("[billing] no subscription row for company", company.id);
    return {
      subscription: null, plan: null, plans: allPlans, features: TRIAL_FEATURES,
      hasAccess: true, onTrial: false, trialDaysLeft: null, paymentIssue: false, canManage,
    };
  }

  const s = sub.data;
  const plan = allPlans.find((p) => p.id === s.plan_id) ?? null;
  const now = Date.now();
  const trialEnd = s.trial_ends_at ? new Date(s.trial_ends_at).getTime() : null;
  const trialRunning = trialEnd !== null && trialEnd > now;
  const paid = Boolean(s.stripe_subscription_id) && PAID.has(s.status) && plan !== null;
  const onTrial = !paid && trialRunning;

  return {
    subscription: s,
    plan: paid ? plan : null,
    plans: allPlans,
    features: paid && plan ? { ...TRIAL_FEATURES, ...plan.features } : TRIAL_FEATURES,
    hasAccess: paid || trialRunning,
    onTrial,
    trialDaysLeft: onTrial && trialEnd ? Math.max(0, Math.ceil((trialEnd - now) / 86_400_000)) : null,
    paymentIssue: paid && (s.status === "past_due"),
    canManage,
  };
});

/** Message when a feature is not part of the plan, or null when allowed. */
export async function featureBlocked(feature: "voice_to_report" | "quotes_invoices"): Promise<string | null> {
  const b = await getBilling();
  if (!b.hasAccess) return "Votre essai gratuit est terminé. Choisissez un abonnement pour continuer (menu Abonnement).";
  if (b.features[feature]) return null;
  const what = feature === "voice_to_report" ? "Les rapports dictés à la voix" : "Les devis et factures";
  return `${what} ne sont pas inclus dans le plan ${b.plan?.name ?? ""}. Passez au plan Pro (menu Abonnement).`;
}
