import Link from "next/link";
import { Logo } from "@/components/logo";
import { LegalFooter } from "@/components/legal/legal-footer";

// Public pages: reachable without an account (see PUBLIC_PATHS in the Supabase middleware).
export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between px-4">
          <Link href="/"><Logo /></Link>
          <Link href="/connexion" className="text-sm font-medium text-brand hover:underline">Se connecter</Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">{children}</main>
      <div className="border-t">
        <LegalFooter className="mx-auto w-full max-w-3xl px-4 py-6" />
      </div>
    </div>
  );
}
