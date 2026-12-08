import Link from 'next/link';
import { Container } from '@/components/ui/Container';
import { Logo } from '@/components/ui/Logo';
import { legalNavigation } from '@/config/site';
import { ANALYZER_PAGE, GUIDES, guidePath } from '@/content/guides';

const productLinks = [
  { href: ANALYZER_PAGE.path, label: ANALYZER_PAGE.shortTitle },
  { href: '/#controles', label: 'Contrôles' },
  { href: '/#avantages', label: 'Avantages' },
  { href: '/#faq', label: 'FAQ' },
];

const guideLinks = [
  ...GUIDES.map((guide) => ({ href: guidePath(guide.slug), label: guide.shortTitle })),
  { href: '/guides', label: 'Tous les guides' },
];

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: ReadonlyArray<{ href: string; label: string }>;
}) {
  return (
    <div>
      <h2 className="font-sans text-sm font-semibold text-ink-900">{title}</h2>
      <ul className="mt-4 space-y-3">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="text-sm text-ink-600 transition-colors hover:text-accent-700"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="border-t border-ink-150 bg-ink-25 print:hidden">
      <Container className="py-14">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="max-w-sm">
            <Logo />
            <p className="mt-4 text-sm leading-relaxed text-ink-600">
              Diagnostic technique de vos documents PDF, réalisé entièrement dans votre navigateur.
              Vos fichiers ne quittent jamais votre appareil.
            </p>
          </div>
          <FooterColumn title="Produit" links={productLinks} />
          <FooterColumn title="Guides" links={guideLinks} />
          <FooterColumn title="Informations légales" links={legalNavigation} />
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t border-ink-150 pt-6 text-sm text-ink-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} PDFCheck. Tous droits réservés.</p>
          <p>
            Analyse propulsée par{' '}
            <a
              href="https://mozilla.github.io/pdf.js/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-ink-700 underline decoration-ink-300 underline-offset-2 hover:text-accent-700"
            >
              PDF.js
            </a>{' '}
            (Mozilla, licence Apache 2.0)
          </p>
        </div>
      </Container>
    </footer>
  );
}
