"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { featureBlocked } from "@/lib/billing/entitlements";
import { addDaysISO, todayISO } from "@/lib/format";
import { documentSchema, fieldErrors, formToObject } from "@/lib/validation";
import { computeTotals, parseAmount } from "./totals";
import { DOC } from "./config";
import type { ActionState, Company, DocumentItem, DocumentKind, Intervention, InvoiceStatus, QuoteStatus } from "@/lib/types";

const UUID = /^[0-9a-f-]{36}$/i;

type RawItem = { kind?: unknown; description?: unknown; quantity?: unknown; unit?: unknown; unit_price?: unknown; tax_rate?: unknown };

function parseItems(json: string | undefined, company: Company) {
  let arr: RawItem[] = [];
  try {
    const parsed = JSON.parse(json || "[]");
    arr = Array.isArray(parsed) ? parsed : [];
  } catch {
    arr = [];
  }
  return arr
    .map((i) => ({
      kind: (["service", "material", "labour"].includes(String(i.kind)) ? String(i.kind) : "service") as DocumentItem["kind"],
      description: String(i.description ?? "").trim(),
      quantity: i.quantity === "" || i.quantity == null ? 1 : parseAmount(String(i.quantity)),
      unit: String(i.unit ?? "").trim() || null,
      unit_price: i.unit_price === "" || i.unit_price == null ? 0 : parseAmount(String(i.unit_price)),
      tax_rate: company.vat_registered ? parseAmount(String(i.tax_rate ?? company.default_vat_rate)) : 0,
    }))
    .filter((i) => i.description !== "" || (Number.isFinite(i.unit_price) && i.unit_price !== 0));
}

/** Rows for save_document(): items with their line totals, plus the document totals. */
function withTotals<T extends { quantity: number; unit_price: number; tax_rate: number }>(items: T[], vatRegistered: boolean) {
  const totals = computeTotals(items, vatRegistered);
  return {
    items: items.map((i, k) => ({ ...i, tax_rate: vatRegistered ? i.tax_rate : 0, line_total: totals.lines[k] })),
    totals: { subtotal: totals.subtotal, tax_total: totals.tax_total, total: totals.total },
  };
}

function revalidateDocs(kind: DocumentKind, id?: string) {
  const base = DOC[kind].path;
  revalidatePath(base);
  if (id) revalidatePath(`${base}/${id}`);
  revalidatePath("/tableau-de-bord");
}

async function saveDocument(kind: DocumentKind, formData: FormData): Promise<ActionState> {
  const raw = formToObject(formData);
  const id = raw._id || null;
  if (id && !UUID.test(id)) return { message: "Identifiant invalide." };
  const blocked = await featureBlocked("quotes_invoices");
  if (blocked) return { message: blocked, values: raw };
  const { supabase, company } = await getSession();

  const items = parseItems(raw.items_json, company);
  const parsed = documentSchema.safeParse({ ...raw, items });
  if (!parsed.success) {
    const errs = fieldErrors(parsed.error);
    const itemIssue = parsed.error.issues.find((i) => i.path[0] === "items");
    if (itemIssue) {
      const row = typeof itemIssue.path[1] === "number" ? ` (ligne ${itemIssue.path[1] + 1})` : "";
      errs.items = [`${itemIssue.message}${row}`];
    }
    return { fieldErrors: errs, values: raw, message: "Veuillez corriger les champs indiqués." };
  }

  const d = parsed.data;
  if (d.end_date && d.end_date < d.issue_date) {
    return { fieldErrors: { end_date: ["Doit être après la date du document"] }, values: raw, message: "Veuillez corriger les champs indiqués." };
  }
  const { items: rows, totals } = withTotals(d.items, company.vat_registered);
  if (kind === "invoice" && totals.total < 0) return { message: "Le total d'une facture ne peut pas être négatif.", values: raw };

  const doc = {
    company_id: company.id,
    customer_id: d.customer_id,
    title: d.title ?? "",
    issue_date: d.issue_date,
    [kind === "quote" ? "valid_until" : "due_date"]: d.end_date ?? "",
    notes: d.notes ?? "",
    intervention_id: raw.intervention_id && UUID.test(raw.intervention_id) ? raw.intervention_id : "",
    quote_id: raw.quote_id && UUID.test(raw.quote_id) ? raw.quote_id : "",
    ...totals,
  };
  const { data, error } = await supabase.rpc("save_document", { p_kind: kind, p_id: id, p_doc: doc, p_items: rows });
  if (error || !data) {
    console.error("[documents] save failed", error);
    const message =
      error?.code === "P0002" ? `Ce ${DOC[kind].noun} n'est plus un brouillon : il ne peut plus être modifié.`
      : error?.code === "23503" ? "Client, intervention ou devis introuvable."
      : `Impossible d'enregistrer le ${DOC[kind].noun}.`;
    return { message, values: raw };
  }
  revalidateDocs(kind, data as string);
  return { ok: true, values: raw, redirectTo: `${DOC[kind].path}/${data}?enregistre=1` };
}

export async function saveQuote(_: ActionState, formData: FormData) {
  return saveDocument("quote", formData);
}
export async function saveInvoice(_: ActionState, formData: FormData) {
  return saveDocument("invoice", formData);
}

const QUOTE_TARGETS: QuoteStatus[] = ["draft", "sent", "approved", "rejected"];
const INVOICE_TARGETS: InvoiceStatus[] = ["sent", "paid", "cancelled"];

export async function setDocumentStatus(kind: DocumentKind, id: string, status: QuoteStatus | InvoiceStatus): Promise<ActionState> {
  if (!UUID.test(id)) return { message: "Identifiant invalide." };
  const { supabase } = await getSession();
  let patch: Record<string, unknown>;
  if (kind === "quote") {
    if (!QUOTE_TARGETS.includes(status as QuoteStatus)) return { message: "Statut invalide." };
    patch = { status };
  } else {
    if (!INVOICE_TARGETS.includes(status as InvoiceStatus)) return { message: "Statut invalide." };
    patch = { status, paid_at: status === "paid" ? new Date().toISOString() : null };
    if (status === "sent") {
      const { count } = await supabase.from("invoice_items").select("id", { count: "exact", head: true }).eq("invoice_id", id);
      if (!count) return { message: "Ajoutez au moins une ligne avant d'émettre la facture." };
    }
  }
  const { data, error } = await supabase.from(DOC[kind].table).update(patch).eq("id", id).select("id");
  if (error || !data?.length) {
    console.error("[documents] status change failed", error);
    return { message: error?.code === "P0001" ? error.message : "Impossible de modifier le statut." };
  }
  revalidateDocs(kind, id);
  return { ok: true };
}

export async function deleteDocument(kind: DocumentKind, id: string): Promise<ActionState> {
  if (!UUID.test(id)) return { message: "Identifiant invalide." };
  const { supabase } = await getSession();
  const { data, error } = await supabase.from(DOC[kind].table).delete().eq("id", id).select("id");
  if (error || !data?.length) {
    return { message: error?.code === "P0001" ? error.message : `Impossible de supprimer le ${DOC[kind].noun}.` };
  }
  revalidateDocs(kind);
  return { ok: true, redirectTo: `${DOC[kind].path}?supprime=1` };
}

/** Draft quote or invoice prefilled from an intervention: labour from the time spent, one line per material. */
export async function createFromIntervention(kind: DocumentKind, interventionId: string): Promise<ActionState> {
  const blocked = await featureBlocked("quotes_invoices");
  if (blocked) return { message: blocked };
  if (!UUID.test(interventionId)) return { message: "Identifiant invalide." };
  const { supabase, company } = await getSession();
  const { data: i } = await supabase.from("interventions").select("*").eq("id", interventionId).maybeSingle<Intervention>();
  if (!i) return { message: "Intervention introuvable." };

  const rate = company.vat_registered ? Number(company.default_vat_rate) : 0;
  const lines: Omit<DocumentItem, "line_total" | "position">[] = [];
  if (i.duration_minutes && i.duration_minutes > 0) {
    lines.push({
      kind: "labour",
      description: `Main-d'œuvre : ${i.work_type}`,
      quantity: Math.round((i.duration_minutes / 60) * 100) / 100,
      unit: "h",
      unit_price: Number(company.default_hourly_rate ?? 0),
      tax_rate: rate,
    });
  }
  for (const m of i.materials ?? []) {
    lines.push({ kind: "material", description: m.name, quantity: m.quantity ?? 1, unit: m.unit, unit_price: 0, tax_rate: rate });
  }
  if (!lines.length) lines.push({ kind: "service", description: i.work_type, quantity: 1, unit: null, unit_price: 0, tax_rate: rate });

  const { items, totals } = withTotals(lines, company.vat_registered);
  const today = todayISO();
  const doc = {
    company_id: company.id,
    customer_id: i.customer_id,
    intervention_id: i.id,
    title: i.work_type,
    issue_date: today,
    ...(kind === "quote"
      ? { valid_until: addDaysISO(today, company.quote_validity_days) }
      : { due_date: addDaysISO(today, company.default_payment_terms_days) }),
    notes: "",
    ...totals,
  };
  const { data, error } = await supabase.rpc("save_document", { p_kind: kind, p_id: null, p_doc: doc, p_items: items });
  if (error || !data) {
    console.error("[documents] create from intervention failed", error);
    return { message: `Impossible de créer le ${DOC[kind].noun}.` };
  }
  revalidateDocs(kind);
  revalidatePath(`/interventions/${i.id}`);
  return { ok: true, redirectTo: `${DOC[kind].path}/${data}/modifier?nouveau=1` };
}

/** Invoice from a quote (same lines). The quote is marked as accepted. */
export async function convertQuoteToInvoice(quoteId: string): Promise<ActionState> {
  const blocked = await featureBlocked("quotes_invoices");
  if (blocked) return { message: blocked };
  if (!UUID.test(quoteId)) return { message: "Identifiant invalide." };
  const { supabase, company } = await getSession();

  const { data: existing } = await supabase.from("invoices").select("id").eq("quote_id", quoteId).neq("status", "cancelled").limit(1).maybeSingle();
  if (existing) return { ok: true, redirectTo: `/factures/${existing.id}` };

  const [{ data: q }, { data: qItems }] = await Promise.all([
    supabase.from("quotes").select("*").eq("id", quoteId).maybeSingle(),
    supabase.from("quote_items").select("kind, description, quantity, unit, unit_price, tax_rate").eq("quote_id", quoteId).order("position"),
  ]);
  if (!q) return { message: "Devis introuvable." };
  if (q.status === "draft" || q.status === "rejected") return { message: "Émettez le devis (ou marquez-le accepté) avant de le facturer." };

  const lines = (qItems ?? []).map((x) => ({ ...x, quantity: Number(x.quantity), unit_price: Number(x.unit_price), tax_rate: Number(x.tax_rate) }));
  const { items, totals } = withTotals(lines, company.vat_registered);
  const today = todayISO();
  const doc = {
    company_id: company.id,
    customer_id: q.customer_id,
    intervention_id: q.intervention_id ?? "",
    quote_id: q.id,
    title: q.title ?? "",
    issue_date: today,
    due_date: addDaysISO(today, company.default_payment_terms_days),
    notes: q.number ? `Selon notre devis N° ${q.number}.` : "",
    ...totals,
  };
  const { data, error } = await supabase.rpc("save_document", { p_kind: "invoice", p_id: null, p_doc: doc, p_items: items });
  if (error || !data) {
    console.error("[documents] convert quote failed", error);
    return { message: "Impossible de créer la facture." };
  }
  if (q.status !== "approved") await supabase.from("quotes").update({ status: "approved" }).eq("id", q.id);
  revalidateDocs("quote", q.id);
  revalidateDocs("invoice");
  return { ok: true, redirectTo: `/factures/${data}/modifier?nouveau=1` };
}
