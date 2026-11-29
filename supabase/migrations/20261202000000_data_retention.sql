-- Data retention: companies whose trial or subscription ended more than N days ago
-- are deleted by the daily job /api/cron/purge (see src/lib/retention.ts).
-- Both functions are for the server only (service role): never callable from the browser.

-- 0. Opt-out, e.g. for your own company: update public.subscriptions set retention_exempt = true where …
--    On subscriptions because users cannot write that table (they can update their company row).
alter table public.subscriptions add column if not exists retention_exempt boolean not null default false;

-- 1. Companies to delete: no paid subscription running, and access ended `days` ago or more.
create or replace function public.retention_expired_companies(days int default 90, max_rows int default 20)
returns table (company_id uuid, ended_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.company_id,
         greatest(coalesce(s.trial_ends_at, '-infinity'), coalesce(s.current_period_end, '-infinity')) as ended_at
  from public.subscriptions s
  where not s.retention_exempt
    and not (s.stripe_subscription_id is not null and s.status in ('active', 'trialing', 'past_due'))
    and greatest(coalesce(s.trial_ends_at, '-infinity'), coalesce(s.current_period_end, '-infinity'))
        < now() - make_interval(days => days)
    -- A company with no end date at all is never deleted automatically.
    and coalesce(s.trial_ends_at, s.current_period_end) is not null
  order by ended_at
  limit max_rows;
$$;

-- 2. Files of a company in the private buckets (first path segment = company id).
create or replace function public.retention_company_files(cid uuid)
returns table (bucket_id text, name text)
language sql stable security definer set search_path = public, storage as $$
  select o.bucket_id, o.name
  from storage.objects o
  where o.bucket_id in ('intervention-photos', 'company-assets', 'intervention-audio')
    and o.name like cid::text || '/%';
$$;

-- 3. Users who belong to this company only: their account is deleted with it.
create or replace function public.retention_company_only_users(cid uuid)
returns table (user_id uuid)
language sql stable security definer set search_path = public as $$
  select m.user_id
  from public.company_members m
  where m.company_id = cid
    and not exists (
      select 1 from public.company_members o where o.user_id = m.user_id and o.company_id <> cid
    );
$$;

revoke all on function public.retention_expired_companies(int, int) from public, anon, authenticated;
revoke all on function public.retention_company_files(uuid) from public, anon, authenticated;
revoke all on function public.retention_company_only_users(uuid) from public, anon, authenticated;
grant execute on function public.retention_expired_companies(int, int) to service_role;
grant execute on function public.retention_company_files(uuid) to service_role;
grant execute on function public.retention_company_only_users(uuid) to service_role;

-- The job deletes the company row itself (everything else follows by cascade).
grant usage on schema public to service_role;
grant select, delete on public.companies to service_role;
