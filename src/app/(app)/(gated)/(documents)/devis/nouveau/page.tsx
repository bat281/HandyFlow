import type { Metadata } from "next";
import { NewDocumentPage } from "@/components/documents/pages";

export const metadata: Metadata = { title: "Nouveau devis" };

export default async function Page({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const { client } = await searchParams;
  return <NewDocumentPage kind="quote" client={client} />;
}
