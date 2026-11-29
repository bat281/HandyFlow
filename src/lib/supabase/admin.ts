import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "./env";

/**
 * Service-role client: bypasses RLS. Server-only, used for the few writes users
 * must not be able to make themselves (subscription state from Stripe).
 * Accepts the new "secret" key (sb_secret_…) or the legacy service_role key.
 */
export function createAdminClient() {
  const { url } = getSupabaseEnv();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error("Variable manquante : SUPABASE_SERVICE_ROLE_KEY (clé secrète Supabase, voir .env.example).");
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
