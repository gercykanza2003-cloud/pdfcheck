import { ArrowRight } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';

export function FinalCta() {
  return (
    <section aria-labelledby="cta-title" className="py-20 sm:py-24">
      <Container>
        <div className="reveal">
          <div className="relative isolate overflow-hidden rounded-xl bg-ink-900 px-6 py-14 text-center shadow-lift sm:px-12 sm:py-16">
            <div
              aria-hidden="true"
              className="absolute -top-32 left-1/2 -z-10 size-[32rem] -translate-x-1/2 rounded-full bg-accent-600/35 blur-3xl"
            />
            <h2 id="cta-title" className="text-3xl font-bold text-white sm:text-4xl">
              Prêt à analyser votre PDF ?
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-lg leading-relaxed text-ink-200">
              Sans inscription, en quelques secondes, et sans que votre fichier ne quitte votre
              appareil.
            </p>
            <ButtonLink href="/#analyser" size="lg" className="mt-8">
              Analyser mon PDF
              <ArrowRight aria-hidden="true" />
            </ButtonLink>
          </div>
        </div>
      </Container>
    </section>
  );
}
