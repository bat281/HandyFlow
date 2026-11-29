-- HandyFlow — deposit QR-bill on quotes
-- Adds the deposit percentage asked on quotes. When it is above 0, issued quotes carry a
-- Swiss QR-bill for the deposit, which customers can pay with TWINT or their banking app.
-- Default 30 %, set to 0 in Paramètres to turn it off. Safe to run more than once.

alter table public.companies
  add column if not exists quote_deposit_percent integer not null default 30
    check (quote_deposit_percent between 0 and 100);
