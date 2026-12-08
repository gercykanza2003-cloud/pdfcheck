import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { HydrationMarker } from '@/components/HydrationMarker';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { siteConfig } from '@/config/site';
import { resolveSiteVerification } from '@/config/site-verification';
import { fr } from '@/lib/i18n/fr';
import { cn } from '@/lib/utils/cn';
import { AnalysisSessionProvider } from '@/state/AnalysisSession';
import { fontDisplay, fontSans } from './fonts';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: { default: fr.meta.title, template: '%s · PDFCheck' },
  description: fr.meta.description,
  applicationName: siteConfig.name,
  openGraph: {
    type: 'website',
    locale: siteConfig.locale,
    siteName: siteConfig.name,
    title: fr.meta.title,
    description: fr.meta.description,
    url: '/',
  },
  twitter: { card: 'summary_large_image', title: fr.meta.title, description: fr.meta.description },
  formatDetection: { telephone: false },
  verification: resolveSiteVerification(process.env),
};

export const viewport: Viewport = {
  themeColor: '#ffffff',
  colorScheme: 'light',
};

const PREVENT_FILE_NAVIGATION =
  "(function(){function f(e){var t=e.dataTransfer&&e.dataTransfer.types;if(t&&Array.prototype.indexOf.call(t,'Files')!==-1)e.preventDefault()}addEventListener('dragover',f);addEventListener('drop',f)})();";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="fr"
      data-scroll-behavior="smooth"
      className={cn(fontSans.variable, fontDisplay.variable)}
    >
      <head>
        {/* Avant même le chargement de React : un fichier lâché hors de la zone de dépôt ne doit pas
            être ouvert par le navigateur à la place du site. */}
        <script dangerouslySetInnerHTML={{ __html: PREVENT_FILE_NAVIGATION }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <HydrationMarker />
        <a
          href="#contenu"
          className="sr-only z-50 rounded-lg bg-white px-4 py-2 font-semibold text-accent-700 shadow-lift focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          {fr.a11y.skipToContent}
        </a>
        <AnalysisSessionProvider>
          <SiteHeader />
          <main id="contenu" className="flex-1">
            {children}
          </main>
          <SiteFooter />
        </AnalysisSessionProvider>
      </body>
    </html>
  );
}
