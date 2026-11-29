import "server-only";
import Stripe from "stripe";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Plan, PlanId, SubscriptionStatus } from "./plans";

let client: Stripe | null = null;

/** Lazily created so a missing key only breaks billing, not the build or the rest of the app. */
export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new BillingConfigError("Paiements non configurés : la variable STRIPE_SECRET_KEY est manquante.");
  if (!key.startsWith("sk_") && !key.startsWith("rk_")) {
    throw new BillingConfigError("STRIPE_SECRET_KEY doit commencer par sk_test_ (mode test) ou sk_live_. Vérifiez la clé copiée.");
  }
  client ??= new Stripe(key, { appInfo: { name: "HandyFlow" } });
  return client;
}

export class BillingConfigError extends Error {}

const PLAN_IDS: PlanId[] = ["starter", "pro", "business"];
const productId = (plan: PlanId) => `handyflow_${plan}`;

/**
 * Stripe price for a plan, created on first use so nothing has to be set up by hand
 * in the Stripe dashboard. The lookup key contains the amount: changing a plan's price
 * in the database creates a new Stripe price (existing subscribers keep theirs).
 */
export async function ensurePrice(plan: Plan): Promise<string> {
  const stripe = getStripe();
  const currency = plan.currency.toLowerCase();
  const amount = Math.round(Number(plan.price_monthly) * 100);
  const lookupKey = `handyflow_${plan.id}_${currency}_${amount}_month`;

  const existing = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
  if (existing.data[0]) return existing.data[0].id;

  try {
    await stripe.products.retrieve(productId(plan.id));
  } catch (err) {
    if (!(err instanceof Stripe.errors.StripeError) || err.code !== "resource_missing") throw err;
    await stripe.products.create({ id: productId(plan.id), name: `HandyFlow ${plan.name}`, metadata: { plan_id: plan.id } });
  }
  const price = await stripe.prices.create({
    product: productId(plan.id),
    currency,
    unit_amount: amount,
    recurring: { interval: "month" },
    lookup_key: lookupKey,
    metadata: { plan_id: plan.id },
    nickname: `${plan.name} mensuel`,
  });
  return price.id;
}

function planFromSubscription(sub: Stripe.Subscription): PlanId | null {
  const price = sub.items.data[0]?.price;
  const candidates = [
    price?.metadata?.plan_id,
    typeof price?.product === "string" ? price.product.replace(/^handyflow_/, "") : undefined,
    sub.metadata?.plan_id,
  ];
  return (candidates.find((c) => c && PLAN_IDS.includes(c as PlanId)) as PlanId | undefined) ?? null;
}

const STATUSES: SubscriptionStatus[] = ["trialing", "active", "past_due", "canceled", "incomplete", "incomplete_expired", "unpaid", "paused"];
const toIso = (unix: number | null | undefined) => (unix ? new Date(unix * 1000).toISOString() : null);

/**
 * Copies a Stripe subscription into public.subscriptions. Always re-reads it from Stripe,
 * so webhook events arriving out of order or twice do no harm.
 */
export async function syncSubscription(subscriptionId: string): Promise<void> {
  const stripe = getStripe();
  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  const companyId = sub.metadata?.company_id;
  if (!companyId) {
    console.warn("[billing] subscription without company_id metadata, ignored", sub.id);
    return;
  }
  const admin = createAdminClient();

  // A company may start a new subscription after cancelling: an old one's events must not overwrite it.
  const { data: current } = await admin
    .from("subscriptions")
    .select("stripe_subscription_id, status")
    .eq("company_id", companyId)
    .maybeSingle<{ stripe_subscription_id: string | null; status: string }>();
  if (current?.stripe_subscription_id && current.stripe_subscription_id !== sub.id && sub.status === "canceled") {
    console.info("[billing] ignoring update of an older subscription", sub.id);
    return;
  }

  const item = sub.items.data[0];
  const row = {
    company_id: companyId,
    plan_id: planFromSubscription(sub),
    status: STATUSES.includes(sub.status as SubscriptionStatus) ? sub.status : "incomplete",
    stripe_customer_id: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
    stripe_subscription_id: sub.id,
    stripe_price_id: item?.price.id ?? null,
    current_period_end: toIso(item?.current_period_end),
    cancel_at_period_end: sub.cancel_at_period_end || Boolean(sub.cancel_at),
    ...(sub.trial_end ? { trial_ends_at: toIso(sub.trial_end) } : {}),
  };
  const { error } = await admin.from("subscriptions").upsert(row, { onConflict: "company_id" });
  if (error) throw new Error(`[billing] subscription upsert failed: ${error.message}`);
}

/** URL the craftsman is using right now, so Stripe sends them back to the same site. */
export async function siteUrl(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (host) return `${h.get("x-forwarded-proto") ?? "https"}://${host}`;
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

/** After Checkout: sync right away, without waiting for the webhook. */
export async function syncCheckoutSession(sessionId: string, companyId: string): Promise<boolean> {
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return false;
  try {
    const session = await getStripe().checkout.sessions.retrieve(sessionId);
    if (session.metadata?.company_id !== companyId || !session.subscription) return false;
    await syncSubscription(typeof session.subscription === "string" ? session.subscription : session.subscription.id);
    return true;
  } catch (err) {
    console.error("[billing] checkout sync failed", err);
    return false;
  }
}
