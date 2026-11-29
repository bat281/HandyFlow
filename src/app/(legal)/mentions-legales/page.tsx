import type { Metadata } from "next";
import { COMPANY } from "@/lib/legal";
import { LegalPage, Section } from "@/components/legal/prose";

export const metadata: Metadata = { title: "Mentions légales" };

export default function MentionsLegalesPage() {
  return (
    <LegalPage title="Mentions légales">
      <Section title="Éditeur du service">
        <p>
          {COMPANY.legalName} ({COMPANY.legalForm})
          <br />
          {COMPANY.address}
          <br />
          {COMPANY.postalCity}, {COMPANY.country}
        </p>
        <p>
          {COMPANY.uid && (
            <>
              Numéro IDE : {COMPANY.uid}
              <br />
            </>
          )}
          TVA : {COMPANY.vatNumber}
          <br />
          Responsable : {COMPANY.representative}
        </p>
        <p>
          E-mail : {COMPANY.email}
          <br />
          Téléphone : {COMPANY.phone}
        </p>
      </Section>

      <Section title="Hébergement">
        <p>
          Application hébergée par Vercel Inc. (États-Unis), avec exécution des traitements à Francfort (Allemagne). Base de données et
          fichiers hébergés par Supabase Inc. dans un centre de données situé à Zurich (Suisse).
        </p>
      </Section>

      <Section title="Propriété intellectuelle">
        <p>
          Le logiciel HandyFlow, sa marque, ses textes et ses éléments graphiques appartiennent à {COMPANY.legalName}. Les
          données et documents saisis par les utilisateurs restent leur propriété.
        </p>
      </Section>
    </LegalPage>
  );
}
