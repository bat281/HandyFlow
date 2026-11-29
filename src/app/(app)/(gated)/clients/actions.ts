"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { getBilling } from "@/lib/billing/entitlements";
import { customerSchema, fieldErrors, formToObject } from "@/lib/validation";
import type { ActionState } from "@/lib/types";

export async function saveCustomer(_: ActionState, formData: FormData): Promise<ActionState> {
  const raw = formToObject(formData);
  const customerId = raw._id || null;
  if (customerId && !/^[0-9a-f-]{36}$/i.test(customerId)) return { message: "Identifiant invalide." };
  const parsed = customerSchema.safeParse(raw);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values: raw, message: "Veuillez corriger les champs indiqués." };

  const { supabase, user, company } = await getSession();
  let id = customerId;
  if (customerId) {
    const { error } = await supabase.from("customers").update(parsed.data).eq("id", customerId);
    if (error) return { message: "Impossible d'enregistrer le client.", values: raw };
  } else {
    const billing = await getBilling();
    if (!billing.hasAccess) return { message: "Votre essai gratuit est terminé. Choisissez un abonnement pour ajouter des clients.", values: raw };
    const limit = billing.features.customers_limit;
    if (limit) {
      const { count } = await supabase.from("customers").select("id", { count: "exact", head: true }).eq("company_id", company.id);
      if ((count ?? 0) >= limit) {
        return { message: `Votre plan ${billing.plan?.name ?? ""} est limité à ${limit} clients. Passez au plan Pro pour en ajouter (menu Abonnement).`, values: raw };
      }
    }
    const { data, error } = await supabase
      .from("customers")
      .insert({ ...parsed.data, company_id: company.id, created_by: user.id })
      .select("id")
      .single();
    if (error || !data) return { message: "Impossible de créer le client.", values: raw };
    id = data.id;
  }
  revalidatePath("/clients");
  revalidatePath("/tableau-de-bord");
  const returnTo = raw.return_to;
  if (returnTo === "intervention") return { ok: true, values: raw, redirectTo: `/interventions/nouvelle?client=${id}` };
  return { ok: true, values: raw, redirectTo: `/clients/${id}?enregistre=1` };
}

export async function deleteCustomer(customerId: string): Promise<ActionState> {
  const { supabase } = await getSession();
  const { count } = await supabase
    .from("interventions")
    .select("id", { count: "exact", head: true })
    .eq("customer_id", customerId);
  if ((count ?? 0) > 0) {
    return {
      message: `Ce client a ${count} intervention(s) enregistrée(s). Supprimez-les d'abord pour conserver un historique cohérent.`,
    };
  }
  const { error } = await supabase.from("customers").delete().eq("id", customerId);
  if (error) {
    return {
      message: error.code === "23503"
        ? "Ce client a des devis ou des factures. Il ne peut pas être supprimé pour conserver votre comptabilité."
        : "Impossible de supprimer le client.",
    };
  }
  revalidatePath("/clients");
  return { ok: true, redirectTo: "/clients?supprime=1" };
}
