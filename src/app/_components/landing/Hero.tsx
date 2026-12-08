import { Check, ShieldCheck } from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Uploader } from '@/features/analyzer/Uploader';
import { fr } from '@/lib/i18n/fr';

export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="relative isolate overflow-hidden bg-hero">
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-grid" />
      <Container className="pt-10 pb-20 sm:pt-14 sm:pb-24">
        <div className="mx-auto max-w-3xl text-center">
          <p className="inline-flex animate-fade-up items-center gap-2 rounded-full border border-accent-100 bg-white/80 px-3.5 py-1.5 text-[0.8125rem] font-medium text-accent-800 shadow-soft backdrop-blur sm:text-sm">
            <ShieldCheck className="size-4 shrink-0 text-accent-600" aria-hidden="true" />
            <span>
              {fr.hero.badge}
              <span className="hidden sm:inline">{fr.hero.badgeDetail}</span>
            </span>
          </p>
          <h1
            id="hero-title"
            className="mt-6 animate-fade-up text-[2.5rem] leading-[1.08] font-extrabold [animation-delay:80ms] sm:text-6xl lg:text-[4rem]"
          >
            {fr.hero.title} <span className="text-gradient sm:block">{fr.hero.titleAccent}</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl animate-fade-up text-lg leading-relaxed text-ink-600 [animation-delay:160ms]">
            {fr.hero.subtitle}
          </p>
        </div>

        <div
          id="analyser"
          className="mt-9 animate-fade-up scroll-mt-24 [animation-delay:240ms] sm:mt-10"
        >
          <Uploader />
        </div>

        <ul className="mt-8 flex animate-fade-in flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm font-medium text-ink-600 [animation-delay:420ms]">
          {fr.hero.trust.map((item) => (
            <li key={item} className="inline-flex items-center gap-1.5">
              <Check className="size-4 text-accent-600" aria-hidden="true" />
              {item}
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
