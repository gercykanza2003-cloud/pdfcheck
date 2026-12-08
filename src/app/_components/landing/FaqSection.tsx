import { ChevronDown } from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { FAQ } from '@/content/faq';

export function FaqSection() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-title"
      className="border-t border-ink-150 bg-ink-25 py-20 sm:py-28"
    >
      <Container className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:gap-16">
        <SectionHeading
          id="faq-title"
          eyebrow="FAQ"
          align="left"
          title="Questions fréquentes"
          description="Tout ce qu’il faut savoir sur l’analyse, la confidentialité et le rapport."
          className="lg:sticky lg:top-28 lg:self-start"
        />
        <div className="divide-y divide-ink-150 rounded-xl border border-ink-150 bg-white shadow-soft">
          {FAQ.map((item) => (
            <details key={item.question} className="group px-5 sm:px-6">
              <summary className="flex list-none items-center justify-between gap-4 py-5 text-left font-semibold text-ink-900 outline-offset-4 transition-colors hover:text-accent-700">
                {item.question}
                <ChevronDown
                  className="size-5 shrink-0 text-ink-400 transition-transform duration-300 group-open:rotate-180 group-open:text-accent-600"
                  aria-hidden="true"
                />
              </summary>
              <p className="pb-5 leading-relaxed text-ink-600">{item.answer}</p>
            </details>
          ))}
        </div>
      </Container>
    </section>
  );
}
