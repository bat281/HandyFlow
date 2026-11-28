import type { Metadata } from "next";
import { DocumentsIndex } from "@/components/documents/pages";

export const metadata: Metadata = { title: "Factures" };

export default async function Page({ searchParams }: { searchParams: Promise<{ statut?: string }> }) {
  const { statut = "" } = await searchParams;
  return <DocumentsIndex kind="invoice" statut={statut} />;
}
