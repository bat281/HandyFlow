import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AlertTriangle, ChevronRight, Download, Eye, FileText, Pencil, Plus, Receipt, UserPlus } from "lucide-react";
import { getSession } from "@/lib/session";
import { formatAddress, formatCHF, formatDate, formatDateTime, formatNumber, formatQuantity, fullName, todayISO } from "@/lib/format";
import { computeTotals } from "@/lib/documents/totals";
import { DOC, displayStatus, STATUS_LABELS } from "@/lib/documents/config";
import { qrBillProblem, quoteDeposit } from "@/lib/documents/qr-reference";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Flash } from "@/components/flash";
import { ListSkeleton } from "@/components/list-skeleton";
import { DocumentStatusBadge } from "@/components/status-badge";
import { DocumentForm, type DocumentFormValues } from "./document-form";
import { DocumentSecondaryActions, DocumentStatusActions } from "./document-actions";
import type { Customer, DocumentItem, DocumentKind, Invoice, Quote } from "@/lib/types";

type AnyDoc = (Quote | Invoice) & { valid_until?: string | null; due_date?: string | null; paid_at?: string | null; quote_id?: string | null };
const endDate = (d: AnyDoc) => d.valid_until ?? d.due_date ?? null;

// ---------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------
const FILTERS: Record<DocumentKind, { key: string; label: string }[]> = {
  quote: [
    { key: "", label: "Tous" },
    { key: "draft", label: "Brouillons" },
    { key: "sent", label: "En attente" },
    { key: "approved", label: "Acceptés" },
  ],
  invoice: [
    { key: "", label: "Toutes" },
    { key: "draft", label: "Brouillons" },
    { key: "unpaid", label: "Impayées" },
    { key: "paid", label: "Payées" },
  ],
};

export function DocumentsTabs({ active }: { active: DocumentKind }) {
  return (
    <div className="mb-4 flex gap-1 border-b">
      {(["quote", "invoice"] as const).map((k) => (
        <Link
          key={k}
          href={DOC[k].path}
          aria-current={active === k ? "page" : undefined}
          className={cn("-mb-px border-b-2 border-transparent px-4 py-2 text-sm font-medium text-muted-foreground", active === k && "border-brand text-foreground")}
        >
          {DOC[k].plural}
        </Link>
      ))}
    </div>
  );
}

export function DocumentsIndex({ kind, statut }: { kind: DocumentKind; statut: string }) {
  const cfg = DOC[kind];
  return (
    <>
      <Flash messages={{ supprime: kind === "quote" ? "Devis supprimé" : "Facture supprimée" }} />
      <PageHeader
        title="Devis et factures"
        actions={<Button asChild variant="brand"><Link href={`${cfg.path}/${kind === "quote" ? "nouveau" : "nouvelle"}`}><Plus /> {cfg.newLabel}</Link></Button>}
      />
      <DocumentsTabs active={kind} />
      <div className="mb-4 flex gap-1 rounded-lg bg-muted p-1 sm:w-fit" role="tablist">
        {FILTERS[kind].map((f) => (
          <Link
            key={f.key}
            href={f.key ? `${cfg.path}?statut=${f.key}` : cfg.path}
            role="tab"
            aria-selected={statut === f.key}
            className={cn("flex-1 rounded-md px-3 py-1.5 text-center text-sm font-medium text-muted-foreground sm:flex-none", statut === f.key && "bg-card text-foreground shadow-xs")}
          >
            {f.label}
          </Link>
        ))}
      </div>
      <Suspense key={statut} fallback={<ListSkeleton />}>
        <DocumentList kind={kind} statut={statut} />
      </Suspense>
    </>
  );
}

type ListRow = {
  id: string; number: string | null; title: string | null; status: string; issue_date: string; total: number;
  valid_until?: string | null; due_date?: string | null;
  customers: { first_name: string; last_name: string; company_name: string | null } | null;
};

async function DocumentList({ kind, statut }: { kind: DocumentKind; statut: string }) {
  const { supabase } = await getSession();
  const cfg = DOC[kind];
  const dateCol = kind === "quote" ? "valid_until" : "due_date";
  let q = supabase
    .from(cfg.table)
    .select(`id, number, title, status, issue_date, total, ${dateCol}, customers(first_name, last_name, company_name)`)
    .order("issue_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(300);
  if (statut === "unpaid") q = q.in("status", ["sent", "overdue"]);
  else if (statut && /^[a-z]+$/.test(statut)) q = q.eq("status", statut);
  const { data, error } = await q.returns<ListRow[]>();
  if (error) throw error;
  const today = todayISO();

  if (data.length === 0) {
    return (
      <EmptyState
        icon={kind === "quote" ? FileText : Receipt}
        title={statut ? `Aucun ${cfg.noun} dans cette catégorie` : kind === "quote" ? "Aucun devis" : "Aucune facture"}
        description="Créez-le ici ou directement depuis une intervention : le temps passé et le matériel sont repris automatiquement."
        action={<Button asChild variant="brand"><Link href={`${cfg.path}/${kind === "quote" ? "nouveau" : "nouvelle"}`}><Plus /> {cfg.newLabel}</Link></Button>}
      />
    );
  }
  return (
    <Card className="divide-y overflow-hidden">
      {data.map((d) => (
        <Link key={d.id} href={`${cfg.path}/${d.id}`} className="flex items-center gap-4 px-4 py-3.5 hover:bg-muted/60">
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">
              {d.customers ? fullName(d.customers) : "—"}
              {d.customers?.company_name ? <span className="font-normal text-muted-foreground"> · {d.customers.company_name}</span> : null}
            </p>
            <p className="truncate text-sm text-muted-foreground">
              <span className="tabular-nums">{d.number ?? "Brouillon"}</span> · {formatDate(d.issue_date)}{d.title ? ` · ${d.title}` : ""}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="font-medium tabular-nums">{formatCHF(d.total)}</span>
            <DocumentStatusBadge kind={kind} status={displayStatus(kind, d, today)} />
          </div>
          <ChevronRight className="hidden size-4 shrink-0 text-muted-foreground sm:block" />
        </Link>
      ))}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// New / edit
// ---------------------------------------------------------------------------
async function loadCustomers() {
  const { supabase } = await getSession();
  const { data } = await supabase.from("customers").select("id, first_name, last_name, company_name, city").order("last_name").limit(1000);
  return data ?? [];
}

export async function NewDocumentPage({ kind, client }: { kind: DocumentKind; client?: string }) {
  const { company } = await getSession();
  const customers = await loadCustomers();
  const cfg = DOC[kind];
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={cfg.newLabel} backHref={cfg.path} description="Astuce : depuis une intervention, le temps passé et le matériel sont repris automatiquement." />
      {customers.length === 0 ? (
        <EmptyState
          icon={UserPlus}
          title="Commencez par ajouter un client"
          description={`Chaque ${cfg.noun} est adressé à un client.`}
          action={<Button asChild><Link href="/clients/nouveau"><UserPlus /> Ajouter un client</Link></Button>}
        />
      ) : (
        <DocumentForm kind={kind} company={company} customers={customers} today={todayISO()} initial={{ customer_id: client, items: [] }} />
      )}
    </div>
  );
}

export async function EditDocumentPage({ kind, id }: { kind: DocumentKind; id: string }) {
  const { supabase, company } = await getSession();
  const cfg = DOC[kind];
  const [{ data: doc }, { data: items }, customers] = await Promise.all([
    supabase.from(cfg.table).select("*").eq("id", id).maybeSingle<AnyDoc>(),
    supabase.from(cfg.itemsTable).select("kind, description, quantity, unit, unit_price, tax_rate").eq(kind === "quote" ? "quote_id" : "invoice_id", id).order("position").returns<DocumentItem[]>(),
    loadCustomers(),
  ]);
  if (!doc) notFound();
  if (doc.status !== "draft") redirect(`${cfg.path}/${id}`);
  const initial: DocumentFormValues = {
    id: doc.id,
    customer_id: doc.customer_id,
    title: doc.title,
    issue_date: doc.issue_date,
    end_date: endDate(doc),
    notes: doc.notes,
    intervention_id: doc.intervention_id,
    quote_id: doc.quote_id ?? null,
    items: items ?? [],
  };
  return (
    <div className="mx-auto max-w-5xl">
      <Flash messages={{ nouveau: "Brouillon créé : vérifiez les prix puis enregistrez" }} />
      <PageHeader title={`Modifier le brouillon de ${kind === "quote" ? "devis" : "facture"}`} backHref={`${cfg.path}/${id}`} />
      <DocumentForm kind={kind} company={company} customers={customers} today={todayISO()} initial={initial} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Detail
// ---------------------------------------------------------------------------
export async function DocumentDetailPage({ kind, id }: { kind: DocumentKind; id: string }) {
  const { supabase, company } = await getSession();
  const cfg = DOC[kind];
  const [{ data: doc }, { data: items }] = await Promise.all([
    supabase.from(cfg.table).select("*, customers(*)").eq("id", id).maybeSingle<AnyDoc & { customers: Customer }>(),
    supabase.from(cfg.itemsTable).select("*").eq(kind === "quote" ? "quote_id" : "invoice_id", id).order("position").returns<DocumentItem[]>(),
  ]);
  if (!doc) notFound();
  const lines = items ?? [];
  const c = doc.customers;
  const today = todayISO();
  const status = displayStatus(kind, doc, today);
  const vatShown = lines.some((l) => Number(l.tax_rate) > 0) || Number(doc.tax_total) > 0;
  const totals = computeTotals(lines.map((l) => ({ quantity: Number(l.quantity), unit_price: Number(l.unit_price), tax_rate: Number(l.tax_rate) })), vatShown);

  // Linked documents
  const [{ data: linkedInvoices }, { data: sourceQuote }, { data: intervention }] = await Promise.all([
    kind === "quote"
      ? supabase.from("invoices").select("id, number, status").eq("quote_id", id)
      : Promise.resolve({ data: null }),
    kind === "invoice" && doc.quote_id
      ? supabase.from("quotes").select("id, number").eq("id", doc.quote_id).maybeSingle()
      : Promise.resolve({ data: null }),
    doc.intervention_id
      ? supabase.from("interventions").select("id, work_type, intervention_date").eq("id", doc.intervention_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const wantsDeposit = kind === "quote" && Number(company.quote_deposit_percent ?? 0) > 0;
  const qrProblem = kind === "invoice" || wantsDeposit ? qrBillProblem(company) : null;
  const deposit = kind === "quote" ? quoteDeposit(company, { ...doc, total: Number(doc.total) }, today) : null;
  const heading = `${cfg.title} ${doc.number ?? "(brouillon)"}`;

  return (
    <>
      <Flash messages={{ enregistre: kind === "quote" ? "Devis enregistré" : "Facture enregistrée" }} />
      <PageHeader
        title={heading}
        backHref={cfg.path}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Link href={`/clients/${c.id}`} className="hover:underline">{fullName(c)}</Link> · {formatDate(doc.issue_date)}
            <DocumentStatusBadge kind={kind} status={status} />
          </span>
        }
        actions={
          <>
            {doc.status === "draft" && <Button asChild variant="outline"><Link href={`${cfg.path}/${id}/modifier`}><Pencil /> Modifier</Link></Button>}
            <DocumentStatusActions kind={kind} id={id} status={status} />
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="grid h-fit gap-6">
          {qrProblem && !["cancelled", "rejected"].includes(doc.status) && (
            <div className="flex items-start gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <p>
                {kind === "quote" ? "Sans QR-facture d'acompte" : "Sans QR-facture"} pour l&apos;instant : {qrProblem}{" "}
                <Link href="/parametres#documents" className="font-medium underline">Compléter les paramètres</Link>
              </p>
            </div>
          )}
          <Card>
            <CardHeader><CardTitle className="text-base">{doc.title || "Lignes"}</CardTitle></CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full min-w-[32rem] text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="pb-2 font-medium">Désignation</th>
                    <th className="pb-2 text-right font-medium">Qté</th>
                    <th className="pb-2 text-right font-medium">Prix unit.</th>
                    {vatShown && <th className="pb-2 text-right font-medium">TVA</th>}
                    <th className="pb-2 text-right font-medium">Montant</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {lines.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2 pr-2 whitespace-pre-wrap">{l.description}</td>
                      <td className="py-2 text-right tabular-nums whitespace-nowrap">{formatQuantity(Number(l.quantity))} {l.unit ?? ""}</td>
                      <td className="py-2 text-right tabular-nums">{formatNumber(Number(l.unit_price))}</td>
                      {vatShown && <td className="py-2 text-right tabular-nums">{Number(l.tax_rate)} %</td>}
                      <td className="py-2 text-right tabular-nums">{formatNumber(Number(l.line_total))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <dl className="ml-auto mt-4 grid max-w-xs gap-1.5 text-sm">
                <Row label={vatShown ? "Sous-total HT" : "Sous-total"} value={formatCHF(Number(doc.subtotal))} />
                {totals.vat.map((g) => <Row key={g.rate} label={`TVA ${g.rate} % sur ${formatNumber(g.base)}`} value={formatCHF(g.amount)} />)}
                {totals.rounding !== 0 && <Row label="Arrondi" value={formatCHF(totals.rounding)} />}
                <div className="mt-1 border-t pt-2"><Row strong label={vatShown ? "Total TTC" : "Total"} value={formatCHF(Number(doc.total))} /></div>
              </dl>
            </CardContent>
          </Card>
          {doc.notes && (
            <Card>
              <CardHeader><CardTitle className="text-base">Remarques</CardTitle></CardHeader>
              <CardContent><p className="whitespace-pre-wrap text-sm">{doc.notes}</p></CardContent>
            </Card>
          )}
        </div>

        <div className="grid h-fit gap-6">
          <Card className="border-brand/30 bg-accent/40">
            <CardHeader><CardTitle className="text-base">PDF</CardTitle></CardHeader>
            <CardContent className="grid gap-2">
              <Button asChild variant="brand"><a href={`/api/${kind === "quote" ? "quotes" : "invoices"}/${id}/pdf?download=1`}><Download /> Télécharger le PDF</a></Button>
              <Button asChild variant="outline"><a href={`/api/${kind === "quote" ? "quotes" : "invoices"}/${id}/pdf`} target="_blank" rel="noopener"><Eye /> Aperçu</a></Button>
              <p className="text-xs text-muted-foreground">
                {doc.status === "draft"
                  ? `Le PDF porte la mention « Brouillon » tant que le ${cfg.noun} n'est pas émis.`
                  : kind === "invoice" && !qrProblem
                    ? "Avec QR-facture : votre client peut payer en la scannant avec TWINT ou son app bancaire."
                    : deposit
                      ? `Avec QR-facture d'acompte de ${formatNumber(deposit.percent, 0)} % (${formatCHF(deposit.amount, doc.currency)}), payable avec TWINT ou une app bancaire.`
                      : `Émis le ${formatDateTime(doc.sent_at)}.`}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">Détails</CardTitle></CardHeader>
            <CardContent className="grid gap-3 text-sm">
              <Detail label="Client">
                {fullName(c)}{c.company_name ? `, ${c.company_name}` : ""}
                {formatAddress(c) && <span className="block text-muted-foreground">{formatAddress(c)}</span>}
              </Detail>
              <Detail label={cfg.endDateLabel}>{formatDate(endDate(doc))}</Detail>
              {kind === "invoice" && doc.paid_at && <Detail label="Payée le">{formatDate(doc.paid_at)}</Detail>}
              {intervention && <Detail label="Intervention"><Link className="hover:underline" href={`/interventions/${intervention.id}`}>{intervention.work_type} du {formatDate(intervention.intervention_date)}</Link></Detail>}
              {sourceQuote && <Detail label="Devis"><Link className="hover:underline" href={`/devis/${sourceQuote.id}`}>{sourceQuote.number ?? "Brouillon"}</Link></Detail>}
              {linkedInvoices && linkedInvoices.length > 0 && (
                <Detail label="Factures">
                  {linkedInvoices.map((inv) => (
                    <Link key={inv.id} className="block hover:underline" href={`/factures/${inv.id}`}>
                      {inv.number ?? "Brouillon"} · {STATUS_LABELS.invoice[inv.status as keyof (typeof STATUS_LABELS)["invoice"]]}
                    </Link>
                  ))}
                </Detail>
              )}
            </CardContent>
          </Card>
          <DocumentSecondaryActions kind={kind} id={id} status={status} />
        </div>
      </div>
    </>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4", strong && "text-base font-semibold")}>
      <dt className={cn(!strong && "text-muted-foreground")}>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div>{children}</div>
    </div>
  );
}
