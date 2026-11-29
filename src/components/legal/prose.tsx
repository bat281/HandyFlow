import { LAST_UPDATED, LEGAL_DRAFT } from "@/lib/legal";

/** Small building blocks for the legal pages (no typography plugin in this project). */
export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <article className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">Dernière mise à jour : {LAST_UPDATED}</p>
      </header>
      {LEGAL_DRAFT && (
        <div role="note" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <strong>Brouillon.</strong> Ce texte est un modèle à faire relire par un juriste avant toute utilisation
          commerciale. Les informations entre crochets doivent être complétées.
        </div>
      )}
      {children}
    </article>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-foreground/90">{children}</div>
    </section>
  );
}

export function List({ children }: { children: React.ReactNode }) {
  return <ul className="list-disc space-y-1.5 pl-5">{children}</ul>;
}
