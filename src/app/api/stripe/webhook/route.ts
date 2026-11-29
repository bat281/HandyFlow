import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { BillingConfigError, getStripe, syncSubscription } from "@/lib/billing/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Stripe → HandyFlow. Configure in Stripe: Developers > Webhooks, endpoint
 * https://<domain>/api/stripe/webhook with the events below. Public route (see middleware):
 * authenticity comes from the signature, checked with STRIPE_WEBHOOK_SECRET.
 */
const SUBSCRIPTION_EVENTS = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "customer.subscription.trial_will_end",
]);

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    console.error("[stripe-webhook] STRIPE_WEBHOOK_SECRET is missing");
    return NextResponse.json({ error: "Webhook not configured" }, { status: 500 });
  }
  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature" }, { status: 400 });

  let event: Stripe.Event;
  try {
    const body = await request.text(); // raw body: required for the signature check
    event = getStripe().webhooks.constructEvent(body, signature, secret);
  } catch (err) {
    if (err instanceof BillingConfigError) {
      console.error("[stripe-webhook]", err.message);
      return NextResponse.json({ error: "Stripe not configured" }, { status: 500 });
    }
    console.warn("[stripe-webhook] invalid signature", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    let subscriptionId: string | null = null;
    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.mode === "subscription" && session.subscription) {
        subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription.id;
      }
    } else if (SUBSCRIPTION_EVENTS.has(event.type)) {
      subscriptionId = (event.data.object as Stripe.Subscription).id;
    } else if (event.type === "invoice.paid" || event.type === "invoice.payment_failed") {
      const invoice = event.data.object as Stripe.Invoice;
      const sub = invoice.parent?.subscription_details?.subscription;
      subscriptionId = typeof sub === "string" ? sub : sub?.id ?? null;
    }
    if (subscriptionId) await syncSubscription(subscriptionId);
  } catch (err) {
    // 500 makes Stripe retry later (for up to 3 days).
    console.error("[stripe-webhook] handling failed", event.type, err);
    return NextResponse.json({ error: "Handler failed" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
