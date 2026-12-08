import { pageMetadata } from '@/config/metadata';
import { siteConfig } from '@/config/site';
import { LegalPage, LegalValue } from '../_components/LegalPage';

export const metadata = pageMetadata({
  title: 'Mentions légales',
  description:
    'Mentions légales du service PDFCheck : éditeur, hébergeur et propriété intellectuelle.',
  path: '/mentions-legales',
});

export default function LegalNoticePage() {
  const { legal } = siteConfig;
  const incomplete = [
    legal.publisherName,
    legal.address,
    legal.email,
    legal.publicationDirector,
  ].some((value) => value === null);
  return (
    <LegalPage title="Mentions légales" incomplete={incomplete}>
      <section>
        <h2>Éditeur du site</h2>
        <ul>
          <li>
            Raison sociale : <LegalValue value={legal.publisherName} />
          </li>
          <li>
            Forme juridique et capital : <LegalValue value={legal.publisherStatus} />
          </li>
          <li>
            Siège social : <LegalValue value={legal.address} />
          </li>
          <li>
            Immatriculation : <LegalValue value={legal.registration} />
          </li>
          <li>
            Contact : <LegalValue value={legal.email} />
          </li>
          <li>
            Directeur de la publication : <LegalValue value={legal.publicationDirector} />
          </li>
        </ul>
      </section>
      <section>
        <h2>Hébergement</h2>
        <p>
          Le site est hébergé par {legal.host.name}, {legal.host.address}, téléphone :{' '}
          {legal.host.phone} (
          <a href={legal.host.website} target="_blank" rel="noopener noreferrer">
            {legal.host.website.replace('https://', '')}
          </a>
          ). Il s’agit d’un hébergement de fichiers statiques : aucun document analysé n’est
          transmis à l’hébergeur.
        </p>
      </section>
      <section>
        <h2>Propriété intellectuelle</h2>
        <p>
          La marque PDFCheck, le logo, les textes et l’interface du site sont protégés par le droit
          de la propriété intellectuelle. Toute reproduction sans autorisation préalable est
          interdite.
        </p>
      </section>
      <section>
        <h2>Composants open source</h2>
        <ul>
          <li>PDF.js — Mozilla Foundation, licence Apache 2.0</li>
          <li>Lucide — icônes sous licence ISC</li>
          <li>Inter et Plus Jakarta Sans — polices sous licence SIL Open Font License 1.1</li>
          <li>Next.js et React — licence MIT</li>
        </ul>
      </section>
    </LegalPage>
  );
}
