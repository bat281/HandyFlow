import Link from "next/link";
import type { Metadata } from "next";
import { COMPANY, COMPANY_ADDRESS } from "@/lib/legal";
import { TRIAL_DAYS } from "@/lib/billing/plans";
import { LegalPage, List, Section } from "@/components/legal/prose";

export const metadata: Metadata = { title: "Conditions générales" };

export default function ConditionsGeneralesPage() {
  return (
    <LegalPage title="Conditions générales d'utilisation et de vente">
      <Section title="1. Objet et champ d'application">
        <p>
          Les présentes conditions générales (« CG ») régissent l&apos;utilisation du logiciel en ligne HandyFlow (le
          « Service ») édité par {COMPANY.legalName}, {COMPANY_ADDRESS} (« nous »), ainsi que la souscription des
          abonnements payants.
        </p>
        <p>
          Le Service s&apos;adresse exclusivement aux professionnels (artisans, entreprises, indépendants) agissant dans le
          cadre de leur activité. Il n&apos;est pas destiné aux consommateurs. En créant un compte, vous (le « Client »)
          déclarez agir à titre professionnel et acceptez les présentes CG.
        </p>
      </Section>

      <Section title="2. Description du Service">
        <p>HandyFlow permet notamment de :</p>
        <List>
          <li>gérer vos clients et vos interventions ;</li>
          <li>générer des rapports d&apos;intervention, y compris à partir d&apos;une dictée vocale traitée par intelligence artificielle ;</li>
          <li>établir des devis et des factures avec QR-facture suisse ;</li>
          <li>stocker les photos et documents liés à vos interventions.</li>
        </List>
        <p>
          Les fonctionnalités disponibles dépendent de l&apos;abonnement choisi. Nous pouvons faire évoluer le Service, à
          condition de ne pas supprimer sans préavis une fonctionnalité essentielle de votre abonnement en cours.
        </p>
      </Section>

      <Section title="3. Compte utilisateur">
        <p>
          Vous êtes responsable de l&apos;exactitude des informations fournies, de la confidentialité de votre mot de passe
          et de toute activité réalisée depuis votre compte. Signalez-nous sans délai toute utilisation non autorisée à{" "}
          {COMPANY.email}.
        </p>
      </Section>

      <Section title="4. Essai gratuit">
        <p>
          Chaque nouvelle entreprise bénéficie d&apos;un essai gratuit de {TRIAL_DAYS} jours, sans carte bancaire. À la fin de
          l&apos;essai, l&apos;accès aux fonctionnalités est suspendu jusqu&apos;à la souscription d&apos;un abonnement. Vos
          données sont conservées conformément à l&apos;article 10.
        </p>
      </Section>

      <Section title="5. Abonnements, prix et paiement">
        <List>
          <li>
            Les abonnements sont mensuels. Les prix en vigueur sont affichés en francs suisses (CHF) sur la page
            Abonnement de l&apos;application. {COMPANY.legalName} n&apos;étant pas assujetti à la TVA, aucune TVA n&apos;est facturée sur les abonnements.
          </li>
          <li>
            Le paiement s&apos;effectue d&apos;avance, par carte ou autre moyen proposé, via notre prestataire de paiement
            Stripe. Nous n&apos;avons jamais accès à vos données de carte complètes.
          </li>
          <li>L&apos;abonnement est renouvelé automatiquement chaque mois, sauf résiliation.</li>
          <li>
            En cas d&apos;échec de paiement, nous pouvons suspendre l&apos;accès après un rappel. L&apos;accès est rétabli dès
            le paiement reçu.
          </li>
          <li>
            Nous pouvons modifier nos prix moyennant un préavis d&apos;au moins 30 jours par e-mail. Le nouveau prix
            s&apos;applique à la période suivante ; vous pouvez résilier avant son entrée en vigueur.
          </li>
        </List>
      </Section>

      <Section title="6. Durée et résiliation">
        <p>
          Vous pouvez résilier à tout moment depuis la page Abonnement. La résiliation prend effet à la fin de la période
          mensuelle en cours ; les montants déjà payés ne sont pas remboursés, sauf disposition légale contraire.
        </p>
        <p>
          Nous pouvons résilier ou suspendre un compte en cas de violation grave des présentes CG, notamment en cas
          d&apos;usage illicite, après mise en demeure lorsque cela est raisonnable.
        </p>
      </Section>

      <Section title="7. Utilisation acceptable">
        <p>Vous vous engagez à ne pas :</p>
        <List>
          <li>utiliser le Service à des fins illicites ou pour stocker des contenus illicites ;</li>
          <li>tenter d&apos;accéder aux données d&apos;autres utilisateurs ou de perturber le Service ;</li>
          <li>revendre ou mettre le Service à disposition de tiers sans notre accord écrit.</li>
        </List>
      </Section>

      <Section title="8. Intelligence artificielle et documents générés">
        <p>
          Les rapports produits à partir d&apos;une dictée sont générés automatiquement et peuvent contenir des erreurs.
          Vous devez relire et, si nécessaire, corriger chaque rapport, devis ou facture avant de l&apos;envoyer.
        </p>
        <p>
          Vous restez seul responsable du contenu de vos documents, en particulier des prix, des taux de TVA, des
          coordonnées bancaires (IBAN, QR-IBAN) et de la conformité de vos factures à vos obligations fiscales et
          comptables.
        </p>
        <p>
          Les QR-factures et les QR-codes d&apos;acompte générés par HandyFlow (payables par e-banking ou TWINT) sont
          réglés directement par vos clients sur votre compte bancaire. Nous ne recevons, ne détenons et ne
          transférons aucun de ces paiements, et ne sommes pas partie à la relation entre vous et vos clients. Le
          suivi des encaissements vous incombe.
        </p>
      </Section>

      <Section title="9. Vos données et celles de vos clients">
        <p>
          Les données que vous saisissez (clients, interventions, photos, documents) restent votre propriété. Pour les
          données personnelles de vos propres clients, vous êtes le responsable du traitement et nous agissons comme
          sous-traitant au sens de la loi fédérale sur la protection des données (LPD). À ce titre, nous nous
          engageons à :
        </p>
        <List>
          <li>traiter ces données uniquement pour fournir le Service et selon vos instructions ;</li>
          <li>garantir leur confidentialité et mettre en œuvre des mesures de sécurité appropriées ;</li>
          <li>
            ne faire appel qu&apos;aux sous-traitants listés dans notre{" "}
            <Link href="/confidentialite" className="text-brand hover:underline">politique de confidentialité</Link>,
            et vous informer de tout changement ;
          </li>
          <li>vous aider à répondre aux demandes des personnes concernées ;</li>
          <li>vous informer sans délai de toute violation de la sécurité des données vous concernant ;</li>
          <li>supprimer ou vous restituer les données à la fin du contrat.</li>
        </List>
        <p>
          Il vous appartient d&apos;informer vos clients de ce traitement. Un contrat de sous-traitance distinct peut être
          conclu sur demande.
        </p>
      </Section>

      <Section title="10. Fin du contrat et conservation des données">
        <p>
          Après la fin de l&apos;essai ou de l&apos;abonnement, vos données sont conservées pendant 90 jours. Pendant ce
          délai, vous pouvez les retrouver en souscrivant un abonnement, ou nous demander par e-mail une copie de vos
          documents PDF. Elles sont ensuite supprimées, sous réserve des obligations légales de conservation. Vous êtes responsable de conserver vos factures et pièces comptables pendant la durée légale
          (10 ans, art. 958f CO).
        </p>
      </Section>

      <Section title="11. Disponibilité et support">
        <p>
          Nous mettons tout en œuvre pour que le Service soit disponible en permanence, sans toutefois pouvoir le
          garantir. Des interruptions pour maintenance ou en raison de nos prestataires peuvent survenir. Le support est
          assuré par e-mail à {COMPANY.email}, en principe les jours ouvrables.
        </p>
      </Section>

      <Section title="12. Responsabilité">
        <p>
          Dans les limites autorisées par la loi, notre responsabilité est exclue pour la négligence légère ainsi que
          pour les dommages indirects, le manque à gagner et la perte de données. Pour le reste, elle est limitée au
          montant payé par le Client au cours des 12 derniers mois. Les exclusions ne s&apos;appliquent pas en cas de dol
          ou de faute grave (art. 100 CO).
        </p>
      </Section>

      <Section title="13. Modification des conditions">
        <p>
          Nous pouvons modifier les présentes CG. Les modifications importantes vous sont communiquées au moins 30 jours
          à l&apos;avance par e-mail ou dans l&apos;application. Si vous continuez d&apos;utiliser le Service après leur entrée
          en vigueur, elles sont réputées acceptées ; sinon, vous pouvez résilier.
        </p>
      </Section>

      <Section title="14. Droit applicable et for">
        <p>
          Les présentes CG sont soumises au droit suisse, à l&apos;exclusion de la Convention de Vienne sur la vente
          internationale de marchandises. Le for exclusif est à {COMPANY.jurisdiction}, canton de {COMPANY.canton}.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          {COMPANY.legalName}, {COMPANY_ADDRESS} · {COMPANY.email}
        </p>
      </Section>
    </LegalPage>
  );
}
