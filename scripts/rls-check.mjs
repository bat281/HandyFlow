// Verifies tenant isolation directly against Supabase (bypassing the Next.js app).
// Usage: start the local stack (npx supabase start), then `node scripts/rls-check.mjs`.
import { createClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra ? ` (${extra})` : ""}`); if (!ok) failed++; };

async function user(tag) {
  const c = createClient(URL, KEY, { auth: { persistSession: false } });
  const email = `rls.${tag}.${Date.now()}@example.ch`;
  const { error } = await c.auth.signUp({ email, password: "Chantier2026!", options: { data: { company_name: `Entreprise ${tag}` } } });
  if (error) throw error;
  const { data: m } = await c.from("company_members").select("company_id").single();
  return { c, companyId: m.company_id };
}

const A = await user("a");
const B = await user("b");
const anon = createClient(URL, KEY, { auth: { persistSession: false } });

const { data: cust } = await A.c.from("customers").insert({ company_id: A.companyId, first_name: "Marie", last_name: "Rochat" }).select().single();
const { data: inter } = await A.c.from("interventions").insert({ company_id: A.companyId, customer_id: cust.id, intervention_date: "2026-11-27", work_type: "Dépannage" }).select().single();
const path = `${A.companyId}/${inter.id}/test.jpg`;
const up = await A.c.storage.from("intervention-photos").upload(path, new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: "image/jpeg" }));
check("A can upload into own folder", !up.error, up.error?.message);

for (const t of ["companies", "customers", "interventions", "intervention_photos", "quotes", "invoices", "subscriptions", "profiles", "company_members"]) {
  const { data } = await B.c.from(t).select("*");
  const leaked = (data ?? []).some((r) => r.company_id === A.companyId || r.id === A.companyId);
  check(`B cannot read A rows in ${t}`, !leaked);
}
const upd = await B.c.from("customers").update({ last_name: "Pirate" }).eq("id", cust.id).select();
check("B cannot update A customer", (upd.data ?? []).length === 0);
const del = await B.c.from("customers").delete().eq("id", cust.id).select();
check("B cannot delete A customer", (del.data ?? []).length === 0);
const ins = await B.c.from("customers").insert({ company_id: A.companyId, first_name: "X", last_name: "Y" });
check("B cannot insert into A company", !!ins.error, ins.error?.code);
const { data: bCust } = await B.c.from("customers").insert({ company_id: B.companyId, first_name: "Own", last_name: "Client" }).select().single();
const cross = await A.c.from("interventions").insert({ company_id: A.companyId, customer_id: bCust.id, intervention_date: "2026-11-27", work_type: "X" });
check("A cannot attach B's customer to an intervention", !!cross.error, cross.error?.code);
const compUpd = await B.c.from("companies").update({ name: "Hijack" }).eq("id", A.companyId).select();
check("B cannot rename A company", (compUpd.data ?? []).length === 0);
const dl = await B.c.storage.from("intervention-photos").download(path);
check("B cannot download A photo", !!dl.error);
const bup = await B.c.storage.from("intervention-photos").upload(`${A.companyId}/${inter.id}/evil.jpg`, new Blob([new Uint8Array([1])], { type: "image/jpeg" }));
check("B cannot upload into A folder", !!bup.error);
const an = await anon.from("customers").select("*");
check("anonymous sees no customers", (an.data ?? []).length === 0);
const plans = await anon.from("plans").select("*");
check("anonymous can read the public plan catalogue", !plans.error);

// --- Phase 3: quotes and invoices ---
const draft = { company_id: A.companyId, customer_id: cust.id, title: "Test", issue_date: "2026-11-28", due_date: "2026-12-28", subtotal: 100, tax_total: 8.1, total: 108.1 };
const line = [{ kind: "service", description: "Forfait", quantity: 1, unit: null, unit_price: 100, tax_rate: 8.1, line_total: 100 }];
const { data: invId, error: saveErr } = await A.c.rpc("save_document", { p_kind: "invoice", p_id: null, p_doc: draft, p_items: line });
check("A can save a draft invoice with its lines", !saveErr && !!invId, saveErr?.message);
const bSave = await B.c.rpc("save_document", { p_kind: "invoice", p_id: invId, p_doc: { ...draft, customer_id: bCust.id }, p_items: line });
check("B cannot overwrite A's invoice", !!bSave.error);
const bLines = await B.c.from("invoice_items").select("*").eq("invoice_id", invId);
check("B cannot read A invoice lines", (bLines.data ?? []).length === 0);
const forged = await A.c.from("invoices").insert({ company_id: A.companyId, customer_id: cust.id, number: "FAC-FAKE", status: "draft" }).select("number").single();
check("client cannot choose an invoice number", forged.data?.number === null, forged.data?.number);
const crossQuote = await A.c.from("invoices").insert({ company_id: A.companyId, customer_id: cust.id, intervention_id: (await B.c.from("interventions").insert({ company_id: B.companyId, customer_id: bCust.id, intervention_date: "2026-11-27", work_type: "B" }).select().single()).data.id });
check("A cannot link B's intervention to an invoice", !!crossQuote.error, crossQuote.error?.code);
const issued = await A.c.from("invoices").update({ status: "sent" }).eq("id", invId).select("number").single();
check("issuing assigns a number", /^FAC-\d{4}-0001$/.test(issued.data?.number ?? ""), issued.data?.number ?? issued.error?.message);
const editIssued = await A.c.from("invoices").update({ total: 1 }).eq("id", invId);
check("issued invoice amounts are locked", !!editIssued.error);
const editLines = await A.c.from("invoice_items").update({ unit_price: 1 }).eq("invoice_id", invId).select();
check("issued invoice lines are locked", !!editLines.error);
const delIssued = await A.c.from("invoices").delete().eq("id", invId).select();
check("issued invoice cannot be deleted", !!delIssued.error);
const resave = await A.c.rpc("save_document", { p_kind: "invoice", p_id: invId, p_doc: draft, p_items: line });
check("issued invoice cannot be re-saved", !!resave.error);
const paid = await A.c.from("invoices").update({ status: "paid", paid_at: new Date().toISOString() }).eq("id", invId).select();
check("issued invoice can be marked paid", !paid.error && paid.data?.length === 1, paid.error?.message);
const back = await A.c.from("invoices").update({ status: "draft" }).eq("id", invId);
check("issued invoice cannot go back to draft", !!back.error);

console.log(failed ? `\n${failed} check(s) failed` : "\nAll RLS checks passed");
process.exit(failed ? 1 : 0);
