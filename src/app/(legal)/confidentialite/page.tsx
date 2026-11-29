import Link from "next/link";
import type { Metadata } from "next";
import { COMPANY, COMPANY_ADDRESS } from "@/lib/legal";
import { LegalPage, List, Section } from "@/components/legal/prose";

export const metadata: Metadata = { title: "Politique de confidentialité" };

/**
 * Sub-processors. Keep this list in sync with the services actually configured in Vercel
 * (for example, remove Groq once dictation moves to an EU provider).
 */
const PROCESSORS = [
  {
    name: "Supabase Inc.",
    role: "Base de données, fichiers (photos, logos) et authentification",
    location: "Données stockées à Zurich (Suisse)",
  },
  {
    name: "Vercel Inc.",
    role: "Hébergement et exécution de l'application",
    location: "États-Unis ; exécution des traitements en Europe (Francfort)",
  },
  {
    name: "Stripe Payments Europe Ltd.",
    role: "Paiement des abonnements",
    location: "Irlande (UE), avec transferts possibles vers les États-Unis",
  },
  {
    name: "Groq Inc.",
    role: "Transcription de la dictée vocale et rédaction du rapport par IA",
    location: "États-Unis (pas de conservation par défaut ; journaux d'incident 30 jours au maximum)",
  },
] as const;

export default function ConfidentialitePage() {
  return (
    <LegalPage title="Politique de confidentialité">
      <Section title="1. Qui sommes-nous ?">
        <p>
          Le responsable du traitement des données décrites ici est {COMPANY.legalName}, {COMPANY_ADDRESS} (« nous »).
          Pour toute question relative à la protection des données : {COMPANY.privacyEmail}.
        </p>
        <p>
          Cette politique respecte la loi fédérale suisse sur la protection des données (LPD, en vigueur depuis le
          1er septembre 2023) et son ordonnance (OPDo).
        </p>
      </Section>

      <Section title="2. Deux rôles différents">
        <List>
          <li>
            <strong>Vos données de compte</strong> (vous, l&apos;artisan ou l&apos;entreprise qui utilise HandyFlow) : nous
            sommes responsables du traitement.
          </li>
          <li>
            <strong>Les données de vos propres clients</strong> que vous saisissez dans HandyFlow (noms, adresses,
            interventions, photos, devis, factures) : vous en êtes responsable et nous agissons comme sous-traitant, selon
            l&apos;article 9 de nos{" "}
            <Link href="/conditions-generales" className="text-brand hover:underline">conditions générales</Link>.
          </li>
        </List>
      </Section>

      <Section title="3. Données que nous traitons">
        <List>
          <li>Données de compte : prénom, nom, e-mail, mot de passe (stocké chiffré), téléphone.</li>
          <li>
            Données d&apos;entreprise : raison sociale, adresse, numéros IDE et TVA, IBAN ou QR-IBAN, logo. L&apos;IBAN sert
            uniquement à générer les QR-factures et QR-codes d&apos;acompte ; les paiements de vos clients (e-banking,
            TWINT) vont directement sur votre compte et ne transitent pas par HandyFlow.
          </li>
          <li>Données d&apos;abonnement : formule, statut, historique de paiement. Les données de carte sont traitées par Stripe uniquement.</li>
          <li>
            Contenus saisis : clients, interventions, photos, devis, factures. Les enregistrements vocaux sont supprimés
            dès qu&apos;ils ont été transcrits ; seule la transcription écrite est conservée.
          </li>
          <li>Données techniques : adresse IP, type de navigateur, journaux de connexion et d&apos;erreur.</li>
        </List>
      </Section>

      <Section title="4. Pourquoi nous les traitons">
        <List>
          <li>fournir le Service et ses fonctionnalités (y compris la génération de rapports par IA) ;</li>
          <li>gérer votre compte, votre abonnement et la facturation ;</li>
          <li>assurer la sécurité du Service, prévenir les abus et corriger les erreurs ;</li>
          <li>vous contacter au sujet du Service (support, changements importants) ;</li>
          <li>respecter nos obligations légales, notamment comptables.</li>
        </List>
        <p>
          Nous ne vendons pas vos données et ne les utilisons pas pour de la publicité. Nous n&apos;utilisons pas vos contenus pour
          entraîner des modèles d&apos;intelligence artificielle. Notre prestataire d&apos;IA s&apos;engage par contrat à ne
          traiter vos dictées que pour fournir le service et ne les conserve pas par défaut.
        </p>
      </Section>

      <Section title="5. Sous-traitants et transferts à l'étranger">
        <p>Nous faisons appel aux prestataires suivants, liés par contrat et tenus à la confidentialité :</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="border-b text-muted-foreground">
              <tr>
                <th className="py-2 pr-4 font-medium">Prestataire</th>
                <th className="py-2 pr-4 font-medium">Usage</th>
                <th className="py-2 font-medium">Lieu</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {PROCESSORS.map((p) => (
                <tr key={p.name}>
                  <td className="py-2 pr-4 align-top font-medium">{p.name}</td>
                  <td className="py-2 pr-4 align-top">{p.role}</td>
                  <td className="py-2 align-top">{p.location}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Les États-Unis ne figurent pas sur la liste des pays offrant un niveau de protection adéquat. Les
          transferts vers ce pays reposent sur les clauses contractuelles types de la Commission européenne, adaptées au
          droit suisse et reconnues par le Préposé fédéral à la protection des données et à la transparence (PFPDT), qui
          font partie des contrats de traitement de ces prestataires, ou sur le Swiss-U.S. Data Privacy Framework
          lorsque le prestataire y est certifié.
        </p>
      </Section>

      <Section title="6. Durée de conservation">
        <List>
          <li>Données de compte et contenus : pendant toute la durée du contrat, puis 90 jours après sa fin (pour vous permettre de reprendre un abonnement ou de demander une copie), avant suppression.</li>
          <li>Enregistrements vocaux : supprimés immédiatement après la transcription.</li>
          <li>Pièces comptables liées à votre abonnement : 10 ans (art. 958f CO).</li>
          <li>Journaux techniques : 30 jours au maximum.</li>
        </List>
      </Section>

      <Section title="7. Sécurité">
        <p>
          Les échanges sont chiffrés (HTTPS). Les données de chaque entreprise sont isolées par des règles d&apos;accès en
          base de données, les fichiers sont stockés dans des espaces privés et les mots de passe ne sont jamais stockés
          en clair. Aucune mesure n&apos;offre toutefois une sécurité absolue.
        </p>
      </Section>

      <Section title="8. Cookies">
        <p>
          HandyFlow utilise uniquement des cookies strictement nécessaires à la connexion à votre compte. Nous
          n&apos;utilisons ni cookies publicitaires ni outils de suivi.
        </p>
      </Section>

      <Section title="9. Vos droits">
        <p>Conformément à la LPD, vous pouvez à tout moment :</p>
        <List>
          <li>demander l&apos;accès à vos données personnelles et des informations sur leur traitement ;</li>
          <li>faire rectifier des données inexactes ;</li>
          <li>demander leur suppression ou vous opposer à un traitement ;</li>
          <li>recevoir vos données dans un format électronique courant (portabilité).</li>
        </List>
        <p>
          Écrivez-nous à {COMPANY.privacyEmail}. Nous pouvons vous demander une preuve d&apos;identité et répondons en
          principe dans les 30 jours. Si vous estimez que vos droits ne sont pas respectés, vous pouvez vous adresser au
          Préposé fédéral à la protection des données et à la transparence (PFPDT,{" "}
          <a href="https://www.edoeb.admin.ch" className="text-brand hover:underline" rel="noreferrer" target="_blank">
            www.edoeb.admin.ch
          </a>
          ).
        </p>
        <p>
          Si vous êtes le client d&apos;un artisan qui utilise HandyFlow, adressez d&apos;abord votre demande à cet artisan, qui
          est responsable de vos données. Nous l&apos;aiderons à y répondre.
        </p>
      </Section>

      <Section title="10. Décisions automatisées">
        <p>
          Nous ne prenons aucune décision individuelle automatisée au sens de l&apos;article 21 LPD. L&apos;IA sert uniquement
          à proposer un texte de rapport que vous relisez et validez.
        </p>
      </Section>

      <Section title="11. Modifications">
        <p>
          Nous pouvons adapter cette politique. La version en vigueur est toujours disponible sur cette page ; les
          changements importants vous sont signalés par e-mail ou dans l&apos;application.
        </p>
      </Section>
    </LegalPage>
  );
}
