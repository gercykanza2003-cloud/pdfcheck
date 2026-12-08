import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { ANALYZER_PAGE } from '@/content/guides';

export const metadata: Metadata = {
  title: 'Page introuvable',
  description: 'La page demandée n’existe pas ou a été déplacée.',
};

export default function NotFound() {
  return (
    <section className="bg-hero">
      <Container className="flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
        <p className="font-display text-6xl font-extrabold text-accent-600">404</p>
        <h1 className="mt-4 text-3xl font-bold">Page introuvable</h1>
        <p className="mt-3 max-w-md text-lg text-ink-600">
          La page demandée n’existe pas ou a été déplacée.
        </p>
        <ButtonLink href="/" className="mt-8">
          <ArrowLeft aria-hidden="true" />
          Retour à l’accueil
        </ButtonLink>
        <p className="mt-6 text-ink-600">
          Vous pouvez aussi{' '}
          <Link
            href={ANALYZER_PAGE.path}
            className="font-semibold text-accent-700 underline underline-offset-2"
          >
            analyser un PDF en ligne
          </Link>{' '}
          ou consulter{' '}
          <Link
            href="/guides"
            className="font-semibold text-accent-700 underline underline-offset-2"
          >
            les guides pratiques
          </Link>
          .
        </p>
      </Container>
    </section>
  );
}
