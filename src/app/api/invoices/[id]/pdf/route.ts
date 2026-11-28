import { documentPdfResponse } from "@/lib/pdf/document-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return documentPdfResponse("invoice", request, id);
}
