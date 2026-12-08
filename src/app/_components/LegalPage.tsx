import { TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Container } from '@/components/ui/Container';
import { siteConfig } from '@/config/site';
import { formatDate } from '@/lib/utils/format';

/** Gabarit commun aux pages légales (typographie de lecture confortable). */
export function LegalPage({
  title,
  intro,
  incomplete = false,
  children,
}: {
  title: string;
  intro?: string;
  incomplete?: boolean;
  children: ReactNode;
}) {
  return (
    <article className="pb-20">
      <header className="border-b border-ink-150 bg-hero">
        <Container className="max-w-3xl py-12 sm:py-16">
          <p className="text-sm font-semibold tracking-wide text-accent-700 uppercase">
            Informations légales
          </p>
          <h1 className="mt-3 text-3xl font-bold sm:text-4xl">{title}</h1>
          {intro ? <p className="mt-4 text-lg leading-relaxed text-ink-600">{intro}</p> : null}
          <p className="mt-4 text-sm text-ink-500">
            Dernière mise à jour : {formatDate(`${siteConfig.legal.lastUpdate}T12:00:00Z`)}
          </p>
        </Container>
      </header>
      <Container className="max-w-3xl pt-10">
        {incomplete ? (
          <p className="mb-8 flex gap-3 rounded-xl border border-warning-200 bg-warning-50 p-4 text-sm leading-relaxed text-warning-700">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Certaines informations de l’éditeur restent à compléter avant la mise en ligne (fichier
            src/config/site.ts).
          </p>
        ) : null}
        <div className="space-y-8 leading-relaxed text-ink-700 [&_a]:font-medium [&_a]:text-accent-700 [&_a]:underline [&_a]:underline-offset-2 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:mt-1.5 [&_p+p]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
          {children}
        </div>
      </Container>
    </article>
  );
}

/** Valeur légale ou mention explicite « à compléter ». */
export function LegalValue({ value }: { value: string | null }) {
  return value ? (
    <>{value}</>
  ) : (
    <span className="rounded bg-warning-50 px-1.5 py-0.5 text-warning-700 ring-1 ring-warning-200">
      à compléter
    </span>
  );
}
