-- Phase 4 — HandyFlow subscriptions (Stripe)
-- The plans and subscriptions tables exist since the initial schema. This migration adds:
--   1. Trial end, cancellation flag and Stripe price on the subscription, plus every Stripe status
--   2. A 14-day free trial for every new company (signup trigger) and for existing companies
--   3. Grants for the service role, used only by the server (Stripe webhook and billing actions)
-- Members can still only READ their company's subscription: all writes come from the server.
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Subscription columns
-- ---------------------------------------------------------------------------
alter table public.subscriptions
  add column if not exists trial_ends_at timestamptz,
  add column if not exists cancel_at_period_end boolean not null default false,
  add column if not exists stripe_price_id text;

alter table public.subscriptions drop constraint if exists subscriptions_status_check;
alter table public.subscriptions add constraint subscriptions_status_check
  check (status in ('trialing', 'active', 'past_due', 'canceled', 'incomplete', 'incomplete_expired', 'unpaid', 'paused'));

create unique index if not exists subscriptions_stripe_subscription_idx
  on public.subscriptions(stripe_subscription_id) where stripe_subscription_id is not null;
create index if not exists subscriptions_stripe_customer_idx
  on public.subscriptions(stripe_customer_id) where stripe_customer_id is not null;

-- ---------------------------------------------------------------------------
-- 2. Free trial: new companies get one at signup, existing companies get one now
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  cid uuid;
  cname text;
begin
  cname := coalesce(nullif(trim(new.raw_user_meta_data ->> 'company_name'), ''), 'Mon entreprise');
  insert into public.companies (name, email) values (left(cname, 200), new.email) returning id into cid;
  insert into public.profiles (id, first_name, last_name, current_company_id)
    values (
      new.id,
      nullif(trim(new.raw_user_meta_data ->> 'first_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'last_name'), ''),
      cid
    );
  insert into public.company_members (company_id, user_id, role) values (cid, new.id, 'owner');
  insert into public.subscriptions (company_id, status, trial_ends_at)
    values (cid, 'trialing', now() + interval '14 days')
    on conflict (company_id) do nothing;
  return new;
end;
$$;

insert into public.subscriptions (company_id, status, trial_ends_at)
select c.id, 'trialing', now() + interval '14 days'
from public.companies c
on conflict (company_id) do nothing;

-- Rows created before this migration (if any) without a trial end get one.
update public.subscriptions
  set trial_ends_at = now() + interval '14 days'
  where status = 'trialing' and trial_ends_at is null and stripe_subscription_id is null;

-- ---------------------------------------------------------------------------
-- 3. Grants. Newer Supabase projects do not grant table access to API roles
-- automatically, not even to service_role (which bypasses RLS but still needs grants).
-- ---------------------------------------------------------------------------
grant usage on schema public to service_role;
grant select, insert, update on public.subscriptions to service_role;
grant select on public.plans, public.companies, public.company_members, public.customers to service_role;
