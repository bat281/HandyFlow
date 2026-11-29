# HandyFlow

Administrative assistant for Swiss craftsmen (Suisse romande first). Phase 1 covers:
authentication, dashboard, customers, interventions (with photos), manual intervention
reports and server-side PDF export. French UI, CHF, DD.MM.YYYY, Swiss NPA validation.

Stack: Next.js 15 (App Router, Server Actions) · TypeScript · Tailwind CSS 4 · shadcn/ui-style
components (Radix) · Supabase (Postgres + Auth + Storage, RLS everywhere) · `@react-pdf/renderer` + `sharp` for PDFs.

## Run locally

Requirements: Node 20+, Docker (for the local Supabase stack).

```bash
npm install
npx supabase start          # local Postgres/Auth/Storage, applies supabase/migrations
cp .env.example .env.local   # then paste the local URL + publishable key printed by `npx supabase status`
npm run dev                  # http://localhost:3000
```

Auth e-mails (signup confirmation, password reset) are caught by Mailpit at http://127.0.0.1:54324.

Checks:

```bash
npm run lint && npx tsc --noEmit && npm run build
node scripts/rls-check.mjs   # tenant-isolation checks straight against Supabase (local stack)
```

## Connect a hosted Supabase project

1. Create a project (choose an EU region, e.g. Zurich/Frankfurt, for LPD/nLPD data-residency comfort).
2. `npx supabase link --project-ref <ref>` then `npx supabase db push` (creates tables, grants, RLS, buckets, plans). Newer projects do not grant table access to the API roles automatically; the `grants` migration handles it.
3. Auth > URL configuration: Site URL = your app URL; add `https://<your-domain>/**` to redirect URLs.
4. Auth > Providers > Email: keep "Confirm email" on in production.
5. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `NEXT_PUBLIC_SITE_URL` in Vercel.
   No secret/service-role key is used by Phase 1.

## Phase 2 — AI voice reports

On the new/edit intervention form, **Dicter le rapport** records the craftsman (or imports a voice memo),
and the AI fills the report fields (work done, materials, time spent, recommendations, internal notes).
Nothing is saved until the craftsman reviews and clicks *Enregistrer*.

Flow: browser `MediaRecorder` (WebM on Android/Chrome, MP4 on iPhone) → private Storage bucket
`intervention-audio` (uploaded straight from the browser, so no Vercel body-size limit) → `POST /api/voice-report`
→ speech-to-text → Claude (structured JSON output) → fields filled client-side. The audio file is deleted
right after processing; the transcript is kept on the intervention (`voice_transcript`, never printed).

- Speech-to-text: Groq `whisper-large-v3-turbo` by default (free plan, no card). Mistral Voxtral (EU) or OpenAI
  `gpt-4o-transcribe` are used instead when their key is set and Groq's isn't (both paid). Language forced to French.
- Report drafting: Claude (`claude-opus-5-5`) when `ANTHROPIC_API_KEY` is set, else Groq's free open models
  (`openai/gpt-oss-120b`, then `openai/gpt-oss-20b`, then `qwen/qwen3.8-27b`), else Mistral. Output is JSON validated
  against the report schema; on quota errors or retired models the next model is tried.
- Cost guard: `ai_usage` table logs each run; `AI_MONTHLY_LIMIT` (default 200) caps runs per company per month.
  Plan gating (`voice_to_report` feature of the plan) arrives with subscriptions in Phase 4.
- Env vars: only `GROQ_API_KEY` is required (free). `ANTHROPIC_API_KEY`, `MISTRAL_API_KEY`, `OPENAI_API_KEY` are optional. See `.env.example`.
- Note: Mistral's API is no longer free (it answers 402 without billing), and Groq processes data in the US.
- Database: migration `20261128000000_voice_reports.sql`.

## Phase 3 — Quotes (devis) and invoices (factures)

- Pages: `/devis`, `/factures` (list with filters, new, detail, edit draft). Also reachable from an intervention
  (**Créer un devis / une facture**: time spent becomes a labour line at the default hourly rate, each material a line)
  and from a customer page. An issued quote converts to an invoice in one click (**Facturer**).
- Amounts (`src/lib/documents/totals.ts`): prices excl. VAT, VAT per rate (8.1 / 2.6 / 3.8 % or any rate),
  total rounded to 5 centimes with an "Arrondi" line. Companies not registered for VAT show no VAT at all.
- Statuses: quotes draft → sent → accepted/refused (expired is derived from the validity date);
  invoices draft → sent → paid, or cancelled (overdue is derived from the due date).
  Numbers (`DEV-2026-0001`, `FAC-2026-0001`) are assigned by the database when a document is issued.
  Issued invoices are locked by triggers: no edits, no deletion, no return to draft (cancel instead).
- PDF: `/api/quotes/[id]/pdf`, `/api/invoices/[id]/pdf` (react-pdf). Issued invoices get the Swiss **QR-bill**
  payment part (library `swissqrbill`, rendered with pdfkit and merged with `pdf-lib`) at the bottom of the last page.
  Reference: QR reference (QRR) for a QR-IBAN, otherwise an ISO 11649 creditor reference (RF…), derived from the invoice number.
  Requires the company IBAN and full address (Paramètres > Devis et factures).
- Database: migration `20261129000000_quotes_invoices.sql` (VAT settings, numbering, locks, `save_document()` RPC). No new env vars.

## Phase 4 — HandyFlow subscriptions (Stripe)

Craftsmen pay a monthly plan to use HandyFlow. Plans and prices are data (`public.plans`: Starter 29, Pro 49, Business 79 CHF).

- Trial: every company gets 14 days with all Pro features (signup trigger; existing companies get 14 days from the migration).
  After that, everything except `/abonnement` and `/parametres` shows a paywall. Data is never deleted.
- `/abonnement`: plan cards → Stripe Checkout (hosted page, CHF, French). Subscribing during the trial keeps the remaining
  trial days. Already subscribed: plan change in place (prorated). "Carte, factures et résiliation" opens the Stripe customer portal
  (its settings are created automatically on first use).
- Stripe products/prices are created by the app on first checkout (`handyflow_<plan>` products, lookup key with the amount),
  so nothing has to be configured by hand in Stripe. Changing a price in `plans` creates a new Stripe price.
- Webhook `POST /api/stripe/webhook` (signature-checked, public route) re-reads the subscription from Stripe and writes
  `public.subscriptions` with the service role. Events: `checkout.session.completed`, `customer.subscription.created|updated|deleted`,
  `invoice.paid`, `invoice.payment_failed`. Returning from Checkout also syncs immediately.
- Plan limits enforced on the server: quotes/invoices (`quotes_invoices`), voice reports (`voice_to_report`), customer count
  (`customers_limit`). Gates live in the `(gated)` and `(gated)/(documents)` route-group layouts. Photos and seats are not enforced yet.
- If the subscription row can't be read (database not migrated), the app fails open rather than locking craftsmen out.
- Env vars (server-only): `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`. Database: migration `20261130000000_subscriptions.sql`.

## Structure

```
src/app/(auth)/        connexion, inscription, mot-de-passe-oublie + auth server actions
src/app/(app)/         tableau-de-bord, clients, interventions, parametres (protected)
src/app/api/interventions/[id]/pdf   server-side PDF (RLS-scoped, inline or ?download=1)
src/app/auth/          e-mail link handler (confirm) and POST sign-out
src/lib/               supabase clients, session, zod validation, formatting, i18n (fr.ts)
src/lib/pdf/           intervention report document
supabase/migrations/   schema, RLS policies, storage buckets, plan catalogue
```

## Data model and security

Tables: companies, profiles (users), company_members, customers, interventions,
intervention_photos, tax_rates, quotes, quote_items, invoices, invoice_items, plans, subscriptions.

- Every business row has `company_id`; RLS allows access only to members of that company
  (`is_company_member()`), so the model is ready for multi-employee companies (Business plan).
- Composite foreign keys `(id, company_id)` make it impossible to link a record to another company's customer/intervention.
- Signup creates the company, profile and owner membership in a database trigger.
- Storage buckets are private; the first path segment must be a company the user belongs to. Photos are shown via short-lived signed URLs.
- Report numbers (`RAP-YYYY-0001`) are assigned by the database when a report is marked as completed.
- Quotes/invoices tables, VAT rates and plans exist already, with no UI yet (Phases 3–4). Prices live in the `plans` table, not in code.

## Known limits / next steps

- Quotes, invoices, VAT settings and payment tracking: Phase 3. Dashboard tiles for them show 0 with a "bientôt" hint.
- i18n: navigation, statuses and validation messages are in `src/lib/i18n/fr.ts`; page copy is still inline French and should be moved there before adding German/Italian.
- iPhone HEIC photos: browsers usually convert to JPEG on upload; raw HEIC files are rejected.
- Nothing here has been reviewed for legal/accounting compliance (LPD, VAT, archiving) yet.
