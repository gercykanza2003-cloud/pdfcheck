import { JsonLd } from '@/components/seo/JsonLd';
import { absoluteUrl, ORGANIZATION, pageMetadata } from '@/config/metadata';
import { siteConfig } from '@/config/site';
import { FAQ } from '@/content/faq';
import { CATEGORIES } from '@/lib/analysis/catalog';
import { fr } from '@/lib/i18n/fr';
import { AdvantagesSection } from './_components/landing/AdvantagesSection';
import { ChecksSection } from './_components/landing/ChecksSection';
import { FaqSection } from './_components/landing/FaqSection';
import { FinalCta } from './_components/landing/FinalCta';
import { GuidesSection } from './_components/landing/GuidesSection';
import { Hero } from './_components/landing/Hero';

export const metadata = pageMetadata({
  title: fr.meta.title,
  description: fr.meta.description,
  path: '/',
  absoluteTitle: true,
});

const structuredData = [
  { '@context': 'https://schema.org', ...ORGANIZATION },
  {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: siteConfig.name,
    url: absoluteUrl('/'),
    inLanguage: 'fr-FR',
    description: fr.meta.description,
    publisher: { '@id': ORGANIZATION['@id'] },
  },
  {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: siteConfig.name,
    url: absoluteUrl('/'),
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Navigateur web récent (Chrome, Edge, Firefox, Safari)',
    browserRequirements: 'Requiert JavaScript',
    inLanguage: 'fr-FR',
    isAccessibleForFree: true,
    description: fr.meta.description,
    featureList: CATEGORIES.map((category) => `${category.label} : ${category.description}`),
  },
  {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  },
];

export default function HomePage() {
  return (
    <>
      <JsonLd data={structuredData} />
      <Hero />
      <ChecksSection />
      <AdvantagesSection />
      <FaqSection />
      <GuidesSection />
      <FinalCta />
    </>
  );
}
