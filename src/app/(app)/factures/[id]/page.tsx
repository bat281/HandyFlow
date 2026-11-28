import type { Metadata } from "next";
import { DocumentDetailPage } from "@/components/documents/pages";

export const metadata: Metadata = { title: "Facture" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DocumentDetailPage kind="invoice" id={id} />;
}
