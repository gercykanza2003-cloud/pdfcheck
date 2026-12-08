import { Check } from 'lucide-react';
import { CATEGORY_ICONS } from '@/components/category-icons';
import { Container } from '@/components/ui/Container';
import { IconTile } from '@/components/ui/IconTile';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { CATEGORIES } from '@/lib/analysis/catalog';
import { CHECKS, checksByCategory } from '@/lib/analysis/checks/registry';

/** Section générée depuis le registre des contrôles : elle décrit exactement ce que fait le moteur. */
export function ChecksSection() {
  return (
    <section
      id="controles"
      aria-labelledby="controles-title"
      className="border-t border-ink-150 bg-ink-25 py-20 sm:py-28"
    >
      <Container>
        <SectionHeading
          id="controles-title"
          eyebrow="Les contrôles"
          title={`${CHECKS.length} contrôles, ${CATEGORIES.length} familles, un seul rapport`}
          description="Chaque document est inspecté sous tous les angles qui comptent pour l’impression, la diffusion en ligne, l’archivage et l’accessibilité."
        />
        <div className="mt-14 gap-5 sm:columns-2 lg:columns-3">
          {CATEGORIES.map((category) => (
            <div key={category.id} className="reveal mb-5 break-inside-avoid">
              <article className="rounded-xl border border-ink-150 bg-white p-6 shadow-soft transition-[box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:shadow-card">
                <div className="flex items-center gap-3.5">
                  <IconTile icon={CATEGORY_ICONS[category.id]} />
                  <h3 className="text-lg font-semibold">{category.label}</h3>
                </div>
                <p className="mt-4 text-[0.9375rem] leading-relaxed text-ink-600">
                  {category.description}
                </p>
                <ul className="mt-5 space-y-2.5 border-t border-ink-100 pt-5">
                  {checksByCategory(category.id).map((check) => (
                    <li key={check.id} className="flex gap-2.5 text-sm text-ink-700">
                      <Check
                        className="mt-0.5 size-4 shrink-0 text-accent-600"
                        aria-hidden="true"
                      />
                      {check.label}
                    </li>
                  ))}
                </ul>
              </article>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
