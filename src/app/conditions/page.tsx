import Link from 'next/link';
import { pageMetadata } from '@/config/metadata';
import { MAX_FILE_SIZE } from '@/lib/analysis/constants';
import { formatBytes } from '@/lib/utils/format';
import { LegalPage } from '../_components/LegalPage';

export const metadata = pageMetadata({
  title: 'Conditions d’utilisation',
  description:
    'Conditions d’utilisation de PDFCheck : service de diagnostic PDF gratuit, analyse locale, portée et limites des résultats.',
  path: '/conditions',
});

export default function TermsPage() {
  return (
    <LegalPage title="Conditions d’utilisation">
      <section>
        <h2>1. Objet</h2>
        <p>
          Les présentes conditions encadrent l’utilisation de PDFCheck, un service en ligne de
          diagnostic technique de fichiers PDF. Utiliser le service vaut acceptation de ces
          conditions.
        </p>
      </section>
      <section>
        <h2>2. Description du service</h2>
        <p>
          PDFCheck analyse, dans le navigateur de l’utilisateur, des fichiers PDF d’au plus{' '}
          {formatBytes(MAX_FILE_SIZE)} et produit un rapport décrivant leur structure, leurs
          polices, leurs images, leur sécurité, leur accessibilité et leurs métadonnées. Le service
          ne modifie jamais les fichiers analysés. Son utilisation ne nécessite pas de compte.
        </p>
      </section>
      <section>
        <h2>3. Données et confidentialité</h2>
        <p>
          Les documents sont traités exclusivement sur l’appareil de l’utilisateur. Le détail figure
          dans la <Link href="/confidentialite">politique de confidentialité</Link>.
        </p>
      </section>
      <section>
        <h2>4. Responsabilité</h2>
        <p>
          Le rapport est fourni à titre indicatif. Il signale des écarts par rapport aux bonnes
          pratiques et aux normes courantes, mais ne constitue ni une certification de conformité
          (PDF/A, PDF/UA, RGAA), ni une analyse antivirus. L’utilisateur reste seul responsable des
          décisions prises à partir du rapport et des documents qu’il analyse.
        </p>
        <p>
          L’éditeur s’efforce d’assurer la disponibilité du service sans pouvoir la garantir, et se
          réserve le droit de le faire évoluer.
        </p>
      </section>
      <section>
        <h2>5. Propriété intellectuelle</h2>
        <p>
          Le service, son interface et ses contenus sont protégés. L’utilisateur conserve
          l’intégralité des droits sur les documents qu’il analyse et sur les rapports qu’il
          exporte.
        </p>
      </section>
      <section>
        <h2>6. Droit applicable</h2>
        <p>
          Les présentes conditions sont soumises au droit français. Tout litige relève des
          juridictions françaises compétentes.
        </p>
      </section>
    </LegalPage>
  );
}
