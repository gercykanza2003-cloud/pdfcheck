import Link from 'next/link';
import { pageMetadata } from '@/config/metadata';
import { siteConfig } from '@/config/site';
import { LegalPage, LegalValue } from '../_components/LegalPage';

export const metadata = pageMetadata({
  title: 'Politique de confidentialité',
  description:
    'Comment PDFCheck protège vos documents : analyse 100 % locale, aucun envoi, aucun cookie, aucun stockage du document ni du rapport.',
  path: '/confidentialite',
});

export default function PrivacyPage() {
  const { legal } = siteConfig;
  return (
    <LegalPage
      title="Politique de confidentialité"
      intro="PDFCheck est conçu pour ne rien savoir de vos documents. Cette page explique précisément ce qui est traité, et où."
      incomplete={legal.email === null}
    >
      <section>
        <h2>Vos documents restent sur votre appareil</h2>
        <p>
          Lorsque vous déposez un PDF, il est lu et analysé par votre navigateur, sur votre
          appareil. Le fichier, son contenu, son nom et le rapport généré ne sont jamais transmis à
          un serveur. PDFCheck est un site statique : aucun serveur applicatif n’existe pour les
          recevoir.
        </p>
        <p>
          La politique de sécurité du site (Content Security Policy) interdit au navigateur toute
          connexion vers un domaine tiers. Vous pouvez le vérifier dans l’onglet Réseau des outils
          de développement de votre navigateur.
        </p>
      </section>
      <section>
        <h2>Mots de passe</h2>
        <p>
          Si un document est protégé, son mot de passe sert uniquement à l’ouvrir dans votre
          navigateur. Il n’est ni enregistré, ni transmis.
        </p>
      </section>
      <section>
        <h2>Cookies, traceurs et mesure d’audience</h2>
        <p>
          PDFCheck ne dépose aucun cookie et n’utilise aucun traceur, ni outil de mesure d’audience,
          ni publicité. Aucun bandeau de consentement n’est donc nécessaire.
        </p>
      </section>
      <section>
        <h2>Stockage local</h2>
        <p>
          Ni le document ni le rapport ne sont enregistrés dans votre navigateur : ils disparaissent
          à la fermeture ou au rechargement de l’onglet. Pour conserver un rapport, téléchargez-le
          au format PDF (ou exportez ses données en JSON) : le fichier est généré dans votre
          navigateur et ne reprend aucun extrait du contenu de votre document.
        </p>
      </section>
      <section>
        <h2>Journaux techniques de l’hébergeur</h2>
        <p>
          Comme pour tout site web, l’hébergeur ({legal.host.name}) peut traiter des données
          techniques de connexion (adresse IP, date, page demandée, navigateur) afin d’assurer la
          sécurité et la disponibilité du service. Ces journaux ne contiennent jamais vos documents.
        </p>
      </section>
      <section>
        <h2>Vos droits</h2>
        <p>
          Conformément au RGPD, vous disposez d’un droit d’accès, de rectification et d’effacement
          des données vous concernant. PDFCheck ne collectant aucune donnée personnelle, aucune
          donnée n’est détenue à votre sujet. Pour toute question :{' '}
          <LegalValue value={legal.email} />. Vous pouvez également saisir la CNIL (
          <a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer">
            cnil.fr
          </a>
          ).
        </p>
        <p>
          Voir aussi les <Link href="/mentions-legales">mentions légales</Link> et les{' '}
          <Link href="/conditions">conditions d’utilisation</Link>.
        </p>
      </section>
    </LegalPage>
  );
}
