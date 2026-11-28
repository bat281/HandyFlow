-- Phase 3 — Quotes (devis) and invoices (factures)
-- The tables exist since the initial schema. This migration adds:
--   1. VAT and quote settings on the company
--   2. A title (« Objet ») and an emission timestamp on quotes and invoices
--   3. Composite foreign keys so a document can only link to the same company's quote/intervention
--   4. Numbering when a document leaves the draft state (DEV-2026-0001, FAC-2026-0001)
--   5. Protection of issued invoices (Swiss bookkeeping: an issued invoice is never edited or deleted, it is cancelled)
--   6. save_document(): saves a document and its lines in one transaction
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Company settings
-- ---------------------------------------------------------------------------
alter table public.companies
  add column if not exists vat_registered boolean not null default false,
  add column if not exists default_vat_rate numeric(5,2) not null default 8.1
    check (default_vat_rate >= 0 and default_vat_rate < 100),
  add column if not exists quote_validity_days integer not null default 30
    check (quote_validity_days between 1 and 365);

-- ---------------------------------------------------------------------------
-- 2. Document columns
-- ---------------------------------------------------------------------------
alter table public.quotes
  add column if not exists title text check (title is null or char_length(title) <= 200),
  add column if not exists sent_at timestamptz;
alter table public.invoices
  add column if not exists title text check (title is null or char_length(title) <= 200),
  add column if not exists sent_at timestamptz;

alter table public.quote_items drop constraint if exists quote_items_description_len;
alter table public.quote_items add constraint quote_items_description_len check (char_length(description) between 1 and 2000);
alter table public.invoice_items drop constraint if exists invoice_items_description_len;
alter table public.invoice_items add constraint invoice_items_description_len check (char_length(description) between 1 and 2000);

create index if not exists quotes_company_date_idx on public.quotes(company_id, issue_date desc);
create index if not exists quotes_customer_idx on public.quotes(customer_id);
create index if not exists quotes_intervention_idx on public.quotes(intervention_id);
create index if not exists quote_items_quote_idx on public.quote_items(quote_id, position);
create index if not exists invoices_company_date_idx on public.invoices(company_id, issue_date desc);
create index if not exists invoices_customer_idx on public.invoices(customer_id);
create index if not exists invoices_intervention_idx on public.invoices(intervention_id);
create index if not exists invoices_quote_idx on public.invoices(quote_id);
create index if not exists invoice_items_invoice_idx on public.invoice_items(invoice_id, position);

-- ---------------------------------------------------------------------------
-- 3. Same-company links only (replaces the plain foreign keys)
-- ---------------------------------------------------------------------------
alter table public.quotes drop constraint if exists quotes_intervention_id_fkey;
alter table public.quotes drop constraint if exists quotes_intervention_company_fkey;
alter table public.quotes add constraint quotes_intervention_company_fkey
  foreign key (intervention_id, company_id) references public.interventions(id, company_id) on delete set null (intervention_id);

alter table public.invoices drop constraint if exists invoices_intervention_id_fkey;
alter table public.invoices drop constraint if exists invoices_intervention_company_fkey;
alter table public.invoices add constraint invoices_intervention_company_fkey
  foreign key (intervention_id, company_id) references public.interventions(id, company_id) on delete set null (intervention_id);

alter table public.invoices drop constraint if exists invoices_quote_id_fkey;
alter table public.invoices drop constraint if exists invoices_quote_company_fkey;
alter table public.invoices add constraint invoices_quote_company_fkey
  foreign key (quote_id, company_id) references public.quotes(id, company_id) on delete set null (quote_id);

-- ---------------------------------------------------------------------------
-- 4. Numbering: only the database assigns numbers, when a document is issued
-- ---------------------------------------------------------------------------
create or replace function public.assign_document_number()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  n integer;
  p text;
begin
  -- Numbers can't be chosen or changed by the client.
  if tg_op = 'INSERT' then
    new.number := null;
  elsif new.number is distinct from old.number then
    new.number := old.number;
  end if;

  if new.status::text <> 'draft' and new.number is null then
    if tg_table_name = 'quotes' then
      update public.companies set quote_next_number = quote_next_number + 1
        where id = new.company_id
        returning quote_next_number - 1, quote_prefix into n, p;
    else
      update public.companies set invoice_next_number = invoice_next_number + 1
        where id = new.company_id
        returning invoice_next_number - 1, invoice_prefix into n, p;
    end if;
    new.number := p || to_char(now() at time zone 'Europe/Zurich', 'YYYY') || '-' || lpad(n::text, 4, '0');
    new.sent_at := coalesce(new.sent_at, now());
  end if;
  return new;
end;
$$;

drop trigger if exists quotes_number on public.quotes;
create trigger quotes_number before insert or update on public.quotes
  for each row execute function public.assign_document_number();
drop trigger if exists invoices_number on public.invoices;
create trigger invoices_number before insert or update on public.invoices
  for each row execute function public.assign_document_number();

-- ---------------------------------------------------------------------------
-- 5. Issued invoices are locked
-- ---------------------------------------------------------------------------
create or replace function public.protect_issued_invoice()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    -- Allowed when the whole company is being deleted (cascade).
    if old.status <> 'draft' and exists (select 1 from public.companies where id = old.company_id) then
      raise exception 'Une facture émise ne peut pas être supprimée. Annulez-la plutôt.' using errcode = 'P0001';
    end if;
    return old;
  end if;
  if old.status <> 'draft' then
    if new.status = 'draft' then
      raise exception 'Une facture émise ne peut pas repasser en brouillon.' using errcode = 'P0001';
    end if;
    if (new.customer_id, new.issue_date, new.due_date, new.currency, new.subtotal, new.tax_total, new.total, new.title, new.quote_id)
       is distinct from
       (old.customer_id, old.issue_date, old.due_date, old.currency, old.subtotal, old.tax_total, old.total, old.title, old.quote_id) then
      raise exception 'Une facture émise ne peut plus être modifiée.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists invoices_protect on public.invoices;
create trigger invoices_protect before update or delete on public.invoices
  for each row execute function public.protect_issued_invoice();

create or replace function public.protect_issued_invoice_items()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  st public.invoice_status;
begin
  select status into st from public.invoices where id = coalesce(new.invoice_id, old.invoice_id);
  -- st is null while the invoice itself is being deleted (only drafts, or the whole company).
  if st is not null and st <> 'draft' then
    raise exception 'Les lignes d''une facture émise ne peuvent plus être modifiées.' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and new.invoice_id is distinct from old.invoice_id then
    raise exception 'Ligne de facture invalide.' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists invoice_items_protect on public.invoice_items;
create trigger invoice_items_protect before insert or update or delete on public.invoice_items
  for each row execute function public.protect_issued_invoice_items();

-- ---------------------------------------------------------------------------
-- 6. Save a draft document and replace its lines atomically.
--    Runs with the caller's rights: RLS still applies to every statement.
--    Amounts are computed by the app (src/lib/documents/totals.ts) and stored as given.
-- ---------------------------------------------------------------------------
create or replace function public.save_document(p_kind text, p_id uuid, p_doc jsonb, p_items jsonb)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_id uuid;
  v_company uuid;
begin
  if jsonb_typeof(p_items) <> 'array' then
    raise exception 'items must be an array' using errcode = '22023';
  end if;

  if p_kind = 'quote' then
    if p_id is null then
      insert into public.quotes (company_id, customer_id, intervention_id, title, issue_date, valid_until, notes, currency, subtotal, tax_total, total)
      values (
        (p_doc->>'company_id')::uuid, (p_doc->>'customer_id')::uuid, nullif(p_doc->>'intervention_id', '')::uuid,
        nullif(p_doc->>'title', ''), (p_doc->>'issue_date')::date, nullif(p_doc->>'valid_until', '')::date,
        nullif(p_doc->>'notes', ''), coalesce(nullif(p_doc->>'currency', ''), 'CHF'),
        (p_doc->>'subtotal')::numeric, (p_doc->>'tax_total')::numeric, (p_doc->>'total')::numeric
      )
      returning id, company_id into v_id, v_company;
    else
      update public.quotes set
        customer_id = (p_doc->>'customer_id')::uuid,
        title = nullif(p_doc->>'title', ''),
        issue_date = (p_doc->>'issue_date')::date,
        valid_until = nullif(p_doc->>'valid_until', '')::date,
        notes = nullif(p_doc->>'notes', ''),
        subtotal = (p_doc->>'subtotal')::numeric,
        tax_total = (p_doc->>'tax_total')::numeric,
        total = (p_doc->>'total')::numeric
      where id = p_id and status = 'draft'
      returning id, company_id into v_id, v_company;
      if v_id is null then
        raise exception 'document_not_editable' using errcode = 'P0002';
      end if;
      delete from public.quote_items where quote_id = v_id;
    end if;

    insert into public.quote_items (company_id, quote_id, position, kind, description, quantity, unit, unit_price, tax_rate, line_total)
    select v_company, v_id, (t.ord - 1)::int, coalesce(nullif(t.i->>'kind', ''), 'service'), t.i->>'description',
           (t.i->>'quantity')::numeric, nullif(t.i->>'unit', ''), (t.i->>'unit_price')::numeric,
           (t.i->>'tax_rate')::numeric, (t.i->>'line_total')::numeric
    from jsonb_array_elements(p_items) with ordinality as t(i, ord);

  elsif p_kind = 'invoice' then
    if p_id is null then
      insert into public.invoices (company_id, customer_id, intervention_id, quote_id, title, issue_date, due_date, notes, currency, subtotal, tax_total, total)
      values (
        (p_doc->>'company_id')::uuid, (p_doc->>'customer_id')::uuid, nullif(p_doc->>'intervention_id', '')::uuid,
        nullif(p_doc->>'quote_id', '')::uuid, nullif(p_doc->>'title', ''), (p_doc->>'issue_date')::date,
        nullif(p_doc->>'due_date', '')::date, nullif(p_doc->>'notes', ''), coalesce(nullif(p_doc->>'currency', ''), 'CHF'),
        (p_doc->>'subtotal')::numeric, (p_doc->>'tax_total')::numeric, (p_doc->>'total')::numeric
      )
      returning id, company_id into v_id, v_company;
    else
      update public.invoices set
        customer_id = (p_doc->>'customer_id')::uuid,
        title = nullif(p_doc->>'title', ''),
        issue_date = (p_doc->>'issue_date')::date,
        due_date = nullif(p_doc->>'due_date', '')::date,
        notes = nullif(p_doc->>'notes', ''),
        subtotal = (p_doc->>'subtotal')::numeric,
        tax_total = (p_doc->>'tax_total')::numeric,
        total = (p_doc->>'total')::numeric
      where id = p_id and status = 'draft'
      returning id, company_id into v_id, v_company;
      if v_id is null then
        raise exception 'document_not_editable' using errcode = 'P0002';
      end if;
      delete from public.invoice_items where invoice_id = v_id;
    end if;

    insert into public.invoice_items (company_id, invoice_id, position, kind, description, quantity, unit, unit_price, tax_rate, line_total)
    select v_company, v_id, (t.ord - 1)::int, coalesce(nullif(t.i->>'kind', ''), 'service'), t.i->>'description',
           (t.i->>'quantity')::numeric, nullif(t.i->>'unit', ''), (t.i->>'unit_price')::numeric,
           (t.i->>'tax_rate')::numeric, (t.i->>'line_total')::numeric
    from jsonb_array_elements(p_items) with ordinality as t(i, ord);
  else
    raise exception 'unknown document kind' using errcode = '22023';
  end if;

  return v_id;
end;
$$;

revoke all on function public.save_document(text, uuid, jsonb, jsonb) from public;
revoke all on function public.save_document(text, uuid, jsonb, jsonb) from anon;
grant execute on function public.save_document(text, uuid, jsonb, jsonb) to authenticated;

-- Table grants (already given by the grants migration; repeated so this file works on its own).
grant select, insert, update, delete on public.quotes, public.quote_items, public.invoices, public.invoice_items to authenticated;
