import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/** Days a company's data is kept after its trial or subscription ended (see the CG, art. 10). */
export const RETENTION_DAYS = 90;
/** Companies handled per run, so one run stays well within the function time limit. */
const MAX_PER_RUN = 20;

type PurgeResult = { companyId: string; files: number; users: number; error?: string };

/**
 * Deletes companies whose access ended RETENTION_DAYS ago or more: their files in Storage,
 * the company row (customers, interventions, quotes, invoices… follow by cascade) and the
 * accounts of users who belong to no other company.
 */
export async function purgeExpiredCompanies(): Promise<PurgeResult[]> {
  const db = createAdminClient();
  const { data: expired, error } = await db.rpc("retention_expired_companies", {
    days: RETENTION_DAYS,
    max_rows: MAX_PER_RUN,
  });
  if (error) throw new Error(`retention_expired_companies: ${error.message}`);

  const results: PurgeResult[] = [];
  for (const { company_id: companyId } of (expired ?? []) as { company_id: string }[]) {
    const result: PurgeResult = { companyId, files: 0, users: 0 };
    try {
      // 1. Files first: once the company row is gone nothing points to them any more.
      const { data: files, error: filesError } = await db.rpc("retention_company_files", { cid: companyId });
      if (filesError) throw new Error(`files: ${filesError.message}`);
      const byBucket = new Map<string, string[]>();
      for (const f of (files ?? []) as { bucket_id: string; name: string }[]) {
        byBucket.set(f.bucket_id, [...(byBucket.get(f.bucket_id) ?? []), f.name]);
      }
      for (const [bucket, names] of byBucket) {
        for (let i = 0; i < names.length; i += 100) {
          const { error: rmError } = await db.storage.from(bucket).remove(names.slice(i, i + 100));
          if (rmError) throw new Error(`storage ${bucket}: ${rmError.message}`);
        }
        result.files += names.length;
      }

      // 2. Users to delete afterwards (read before the memberships disappear).
      const { data: users, error: usersError } = await db.rpc("retention_company_only_users", { cid: companyId });
      if (usersError) throw new Error(`users: ${usersError.message}`);

      // 3. The company and, by cascade, all of its data.
      const { error: delError } = await db.from("companies").delete().eq("id", companyId);
      if (delError) throw new Error(`company: ${delError.message}`);

      // 4. Accounts (profiles follow by cascade).
      for (const { user_id: userId } of (users ?? []) as { user_id: string }[]) {
        const { error: authError } = await db.auth.admin.deleteUser(userId);
        if (authError) throw new Error(`auth user ${userId}: ${authError.message}`);
        result.users += 1;
      }
    } catch (e) {
      result.error = e instanceof Error ? e.message : String(e);
    }
    results.push(result);
  }
  return results;
}
