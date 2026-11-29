/** Plan catalogue types and feature helpers (shared by server code and UI). */

export type PlanId = "starter" | "pro" | "business";

export type PlanFeatures = {
  customers_limit: number | null;
  ai_reports_per_month: number | null;
  voice_to_report: boolean;
  quotes_invoices: boolean;
  photos: boolean;
  seats: number;
  shared_customers?: boolean;
};

export type Plan = {
  id: PlanId;
  name: string;
  price_monthly: number;
  currency: string;
  features: PlanFeatures;
  sort_order: number;
};

export type SubscriptionStatus =
  | "trialing" | "active" | "past_due" | "canceled" | "incomplete" | "incomplete_expired" | "unpaid" | "paused";

export type SubscriptionRow = {
  company_id: string;
  plan_id: PlanId | null;
  status: SubscriptionStatus;
  trial_ends_at: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
};

export const TRIAL_DAYS = 14;

/** During the free trial a company gets everything Pro offers. */
export const TRIAL_FEATURES: PlanFeatures = {
  customers_limit: null,
  ai_reports_per_month: null,
  voice_to_report: true,
  quotes_invoices: true,
  photos: true,
  seats: 1,
};

/** Bullet points shown on the plan cards. */
export function planHighlights(f: PlanFeatures): string[] {
  return [
    "Interventions et rapports PDF illimités",
    f.customers_limit ? `Jusqu'à ${f.customers_limit} clients` : "Clients illimités",
    f.voice_to_report ? "Rapports dictés à la voix (IA)" : null,
    f.quotes_invoices ? "Devis et factures avec QR-facture" : null,
    f.photos ? "Photos des interventions" : null,
    f.seats > 1 ? `Jusqu'à ${f.seats} utilisateurs` : "1 utilisateur",
  ].filter((s): s is string => s !== null);
}

export const STATUS_LABELS: Record<SubscriptionStatus, string> = {
  trialing: "Essai gratuit",
  active: "Actif",
  past_due: "Paiement en retard",
  canceled: "Résilié",
  incomplete: "Paiement en attente",
  incomplete_expired: "Paiement non abouti",
  unpaid: "Impayé",
  paused: "En pause",
};
