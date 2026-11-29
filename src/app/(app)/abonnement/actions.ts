"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import Stripe from "stripe";
import { getSession } from "@/lib/session";
import { getBilling } from "@/lib/billing/entitlements";
import { BillingConfigError, ensurePrice, getStripe, siteUrl, syncSubscription } from "@/lib/billing/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ActionState } from "@/lib/types";

const LIVE = new Set(["active", "trialing", "past_due", "incomplete", "unpaid", "paused"]);

function failure(err: unknown, fallback: string): ActionState {
  if (err instanceof BillingConfigError) return { message: err.message };
  if (err instanceof Error && err.message.includes("SUPABASE_SERVICE_ROLE_KEY")) return { message: err.message };
  if (err instanceof Stripe.errors.StripeAuthenticationError) {
    return { message: "Clé Stripe refusée : vérifiez STRIPE_SECRET_KEY dans Vercel (clé secrète sk_test_…)." };
  }
  console.error("[billing]", err);
  return { message: fallback };
}

/** Stripe customer of the company, created (and saved) on first use. */
async function ensureCustomer(stripe: Stripe, existing: string | null) {
  const { user, company } = await getSession();
  if (existing) {
    try {
      const c = await stripe.customers.retrieve(existing);
      if (!("deleted" in c && c.deleted)) return existing;
    } catch (err) {
      // e.g. a test-mode customer id after switching to live keys: create a new one.
      if (!(err instanceof Stripe.errors.StripeError) || err.code !== "resource_missing") throw err;
    }
  }
  const customer = await stripe.customers.create({
    name: company.name,
    email: company.email ?? user.email ?? undefined,
    preferred_locales: ["fr"],
    metadata: { company_id: company.id },
  });
  const { error } = await createAdminClient()
    .from("subscriptions")
    .upsert({ company_id: company.id, stripe_customer_id: customer.id }, { onConflict: "company_id" });
  if (error) throw new Error(`customer id not saved: ${error.message}`);
  return customer.id;
}

/** Subscribe to a plan (Stripe Checkout) or switch plan when already subscribed. */
export async function choosePlan(_: ActionState, formData: FormData): Promise<ActionState> {
  const planId = String(formData.get("plan") ?? "");
  const billing = await getBilling();
  if (!billing.canManage) return { message: "Seul le propriétaire du compte peut gérer l'abonnement." };
  const plan = billing.plans.find((p) => p.id === planId);
  if (!plan) return { message: "Plan inconnu." };
  const { company } = await getSession();
  const sub = billing.subscription;

  let checkoutUrl: string | null = null;
  try {
    const stripe = getStripe();
    const priceId = await ensurePrice(plan);

    // Already subscribed: change the plan in place (prorated on the next invoice).
    if (sub?.stripe_subscription_id && LIVE.has(sub.status)) {
      const current = await stripe.subscriptions.retrieve(sub.stripe_subscription_id);
      if (current.status !== "canceled" && current.status !== "incomplete_expired") {
        const item = current.items.data[0];
        if (item?.price.id === priceId) return { ok: true, message: "Vous êtes déjà sur ce plan." };
        await stripe.subscriptions.update(current.id, {
          items: [{ id: item.id, price: priceId }],
          proration_behavior: "create_prorations",
          metadata: { ...current.metadata, company_id: company.id, plan_id: plan.id },
        });
        await syncSubscription(current.id);
        revalidatePath("/", "layout");
        return { ok: true, message: `Plan modifié : vous êtes maintenant sur ${plan.name}.` };
      }
    }

    const customer = await ensureCustomer(stripe, sub?.stripe_customer_id ?? null);
    const base = await siteUrl();
    // Subscribing during the free trial keeps the remaining trial days (Stripe needs at least 2 days).
    const trialEnd = sub?.trial_ends_at ? Math.floor(new Date(sub.trial_ends_at).getTime() / 1000) : 0;
    const keepTrial = !sub?.stripe_subscription_id && trialEnd > Date.now() / 1000 + 2 * 86_400;

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer,
      client_reference_id: company.id,
      line_items: [{ price: priceId, quantity: 1 }],
      locale: "fr",
      allow_promotion_codes: true,
      billing_address_collection: "auto",
      customer_update: { address: "auto", name: "auto" },
      metadata: { company_id: company.id, plan_id: plan.id },
      subscription_data: {
        metadata: { company_id: company.id, plan_id: plan.id },
        ...(keepTrial ? { trial_end: trialEnd } : {}),
      },
      success_url: `${base}/abonnement?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/abonnement?annule=1`,
    });
    checkoutUrl = session.url;
  } catch (err) {
    return failure(err, "Impossible d'ouvrir la page de paiement. Réessayez.");
  }
  if (!checkoutUrl) return { message: "Impossible d'ouvrir la page de paiement. Réessayez." };
  redirect(checkoutUrl);
}

/** Stripe customer portal: card, invoices, cancellation. */
export async function openPortal(): Promise<ActionState> {
  const billing = await getBilling();
  if (!billing.canManage) return { message: "Seul le propriétaire du compte peut gérer l'abonnement." };
  const customer = billing.subscription?.stripe_customer_id;
  if (!customer) return { message: "Aucun abonnement Stripe pour le moment." };

  let url: string;
  try {
    const stripe = getStripe();
    const params = { customer, locale: "fr" as const, return_url: `${await siteUrl()}/abonnement` };
    try {
      url = (await stripe.billingPortal.sessions.create(params)).url;
    } catch (err) {
      // A fresh Stripe account has no saved portal settings yet: create them once.
      if (!(err instanceof Stripe.errors.StripeInvalidRequestError) || !/configuration/i.test(err.message)) throw err;
      const configuration = await stripe.billingPortal.configurations.create({
        business_profile: { headline: "HandyFlow : gérez votre abonnement" },
        features: {
          invoice_history: { enabled: true },
          payment_method_update: { enabled: true },
          customer_update: { enabled: true, allowed_updates: ["email", "address", "name"] },
          subscription_cancel: { enabled: true, mode: "at_period_end" },
        },
      });
      url = (await stripe.billingPortal.sessions.create({ ...params, configuration: configuration.id })).url;
    }
  } catch (err) {
    return failure(err, "Impossible d'ouvrir l'espace de facturation Stripe. Réessayez.");
  }
  redirect(url);
}
