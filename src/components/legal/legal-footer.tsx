import Link from "next/link";
import { cn } from "@/lib/utils";

export const LEGAL_LINKS = [
  { href: "/conditions-generales", label: "Conditions générales" },
  { href: "/confidentialite", label: "Confidentialité" },
  { href: "/mentions-legales", label: "Mentions légales" },
] as const;

export function LegalFooter({ className }: { className?: string }) {
  return (
    <footer className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground", className)}>
      <span>© {new Date().getFullYear()} HandyFlow</span>
      {LEGAL_LINKS.map((l) => (
        <Link key={l.href} href={l.href} className="hover:text-foreground hover:underline">
          {l.label}
        </Link>
      ))}
    </footer>
  );
}
