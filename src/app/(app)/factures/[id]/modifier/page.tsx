import type { Metadata } from "next";
import { EditDocumentPage } from "@/components/documents/pages";

export const metadata: Metadata = { title: "Modifier le brouillon" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditDocumentPage kind="invoice" id={id} />;
}
