"use client";
import { useActionState } from "react";
import Link from "next/link";
import { saveInvoice, saveQuote } from "@/lib/documents/actions";
import { DOC } from "@/lib/documents/config";
import { addDaysISO } from "@/lib/format";
import { FormField } from "@/components/form-field";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { useRedirectOnSuccess } from "@/hooks/use-redirect-on-success";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { ItemsEditor, type EditorItem } from "./items-editor";
import type { ActionState, Company, Customer, DocumentKind } from "@/lib/types";

type CustomerOption = Pick<Customer, "id" | "first_name" | "last_name" | "company_name" | "city">;

export type DocumentFormValues = {
  id?: string;
  customer_id?: string;
  title?: string | null;
  issue_date?: string;
  end_date?: string | null;
  notes?: string | null;
  intervention_id?: string | null;
  quote_id?: string | null;
  items: EditorItem[];
};

export function DocumentForm({
  kind, company, customers, initial, today,
}: {
  kind: DocumentKind;
  company: Pick<Company, "vat_registered" | "default_vat_rate" | "default_hourly_rate" | "quote_validity_days" | "default_payment_terms_days">;
  customers: CustomerOption[];
  initial: DocumentFormValues;
  today: string;
}) {
  const [state, action] = useActionState<ActionState, FormData>(kind === "quote" ? saveQuote : saveInvoice, {});
  useRedirectOnSuccess(state);
  const e = state.fieldErrors ?? {};
  const v = state.values;
  const cfg = DOC[kind];
  const val = (k: keyof DocumentFormValues, fallback = "") => v?.[k] ?? (initial[k] as string | null | undefined) ?? fallback;
  const issue = val("issue_date", today);
  const defaultEnd = addDaysISO(issue, kind === "quote" ? company.quote_validity_days : company.default_payment_terms_days);

  let items = initial.items;
  if (v?.items_json) {
    try {
      items = JSON.parse(v.items_json);
    } catch {
      /* keep initial */
    }
  }

  return (
    <form action={action} noValidate className="grid gap-6">
      <input type="hidden" name="_id" value={initial.id ?? ""} />
      <input type="hidden" name="intervention_id" value={initial.intervention_id ?? ""} />
      <input type="hidden" name="quote_id" value={initial.quote_id ?? ""} />
      <FormMessage message={state.message} />

      <Card>
        <CardHeader><CardTitle className="text-base">Client et dates</CardTitle></CardHeader>
        <CardContent className="grid gap-4">
          <FormField id="customer_id" label="Client" error={e.customer_id}>
            <NativeSelect id="customer_id" name="customer_id" required defaultValue={val("customer_id")} aria-invalid={!!e.customer_id}>
              <option value="" disabled>Choisir un client…</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.last_name} {c.first_name}{c.company_name ? ` — ${c.company_name}` : ""}{c.city ? ` (${c.city})` : ""}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField id="title" label="Objet" optional error={e.title} hint="ex. Remplacement du chauffe-eau, Rue du Lac 12">
            <Input id="title" name="title" defaultValue={val("title")} maxLength={200} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="issue_date" label={kind === "quote" ? "Date du devis" : "Date de la facture"} error={e.issue_date}>
              <Input id="issue_date" name="issue_date" type="date" required defaultValue={issue} aria-invalid={!!e.issue_date} />
            </FormField>
            <FormField
              id="end_date"
              label={cfg.endDateLabel}
              optional
              error={e.end_date}
              hint={kind === "quote" ? `Par défaut ${company.quote_validity_days} jours` : `Délai de paiement : ${company.default_payment_terms_days} jours`}
            >
              <Input id="end_date" name="end_date" type="date" defaultValue={val("end_date", initial.id ? "" : defaultEnd)} aria-invalid={!!e.end_date} />
            </FormField>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Lignes</CardTitle>
          <CardDescription>Prix hors TVA. Les montants sont calculés automatiquement, total arrondi à 5 centimes.</CardDescription>
        </CardHeader>
        <CardContent>
          <ItemsEditor
            initial={items}
            vatRegistered={company.vat_registered}
            defaultRate={Number(company.default_vat_rate)}
            hourlyRate={company.default_hourly_rate}
            error={e.items}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Remarques</CardTitle>
          <CardDescription>Imprimées sous le total (conditions, délais d&apos;exécution, garantie…).</CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea id="notes" name="notes" aria-label="Remarques" rows={3} defaultValue={val("notes")} />
        </CardContent>
        <CardFooter className="justify-end">
          <Button asChild variant="ghost"><Link href={initial.id ? `${cfg.path}/${initial.id}` : cfg.path}>Annuler</Link></Button>
          <SubmitButton size="lg" pendingLabel="Enregistrement…">{initial.id ? "Enregistrer" : "Créer le brouillon"}</SubmitButton>
        </CardFooter>
      </Card>
    </form>
  );
}
