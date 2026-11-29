import { NextResponse } from "next/server";
import { purgeExpiredCompanies } from "@/lib/retention";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily job (vercel.json > crons). Vercel calls it with "Authorization: Bearer <CRON_SECRET>".
 * Public route for the middleware: the secret is the only protection, so refuse without it.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error("[purge] CRON_SECRET is missing");
    return NextResponse.json({ error: "Not configured" }, { status: 500 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const results = await purgeExpiredCompanies();
    const failed = results.filter((r) => r.error);
    // Ids only in the logs: no names or e-mails.
    console.log(`[purge] ${results.length - failed.length} company(ies) deleted`, results);
    if (failed.length) console.error("[purge] failures", failed);
    return NextResponse.json({ deleted: results.length - failed.length, failed: failed.length });
  } catch (e) {
    console.error("[purge]", e);
    return NextResponse.json({ error: "Purge failed" }, { status: 500 });
  }
}
