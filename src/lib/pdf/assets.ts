import "server-only";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Company logo as a PNG that react-pdf can embed, or null. */
export async function loadLogo(supabase: SupabaseClient, logoPath: string | null): Promise<Buffer | null> {
  if (!logoPath) return null;
  const { data } = await supabase.storage.from("company-assets").download(logoPath);
  if (!data) return null;
  try {
    return await sharp(Buffer.from(await data.arrayBuffer())).resize({ width: 600, withoutEnlargement: true }).png().toBuffer();
  } catch (err) {
    console.error("[pdf] logo conversion failed", err);
    return null;
  }
}
