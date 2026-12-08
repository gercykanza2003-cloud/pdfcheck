'use client';

import { RotateCcw, TriangleAlert } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';

/**
 * Erreur inattendue de l'interface. Aucun détail technique n'est affiché ni journalisé : il pourrait
 * reprendre des données du document en cours d'analyse.
 */
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="bg-hero">
      <Container className="max-w-2xl py-20 text-center sm:py-28">
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-critical-50 text-critical-700 ring-1 ring-critical-200">
          <TriangleAlert className="size-7" aria-hidden="true" />
        </span>
        <h1 className="mt-6 text-3xl font-bold sm:text-4xl">Une erreur inattendue est survenue</h1>
        <p className="mt-4 text-lg leading-relaxed text-ink-600">
          L’affichage n’a pas pu se poursuivre. Aucun fichier n’a été envoyé : tout reste dans votre
          navigateur. Réessayez ; si le problème persiste, rechargez la page.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button onClick={reset}>
            <RotateCcw aria-hidden="true" />
            Réessayer
          </Button>
          <ButtonLink href="/" variant="secondary">
            Retour à l’accueil
          </ButtonLink>
        </div>
      </Container>
    </section>
  );
}
