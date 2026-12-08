import {
  ArrowRight,
  Cpu,
  FileCheck,
  FileText,
  Lightbulb,
  Network,
  ServerOff,
  UserX,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { IconTile } from '@/components/ui/IconTile';
import { SectionHeading } from '@/components/ui/SectionHeading';

const ADVANTAGES: ReadonlyArray<{ icon: LucideIcon; title: string; description: string }> = [
  {
    icon: Network,
    title: 'Vérifiable par vous-même',
    description:
      'Ouvrez l’onglet Réseau des outils de développement de votre navigateur pendant une analyse : aucune requête ne transporte votre fichier.',
  },
  {
    icon: Zap,
    title: 'Résultat immédiat',
    description:
      'Ni téléversement ni file d’attente : l’analyse démarre dès que vous déposez le fichier et la plupart des documents sont traités en quelques secondes.',
  },
  {
    icon: Lightbulb,
    title: 'Un rapport qui guide la correction',
    description:
      'Chaque point est expliqué, localisé page par page et accompagné d’une recommandation. Téléchargez le rapport au format PDF pour le conserver ou le partager.',
  },
  {
    icon: UserX,
    title: 'Sans compte, sans installation',
    description:
      'Aucune inscription ni adresse e-mail. Un navigateur récent suffit, sur ordinateur comme sur tablette ou mobile.',
  },
];

function PrivacyDiagram() {
  const steps: ReadonlyArray<{ icon: LucideIcon; label: string }> = [
    { icon: FileText, label: 'Votre PDF' },
    { icon: Cpu, label: 'Analyse locale' },
    { icon: FileCheck, label: 'Rapport' },
  ];
  return (
    <div className="mt-8 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-stretch">
      <div className="rounded-xl border border-white/10 bg-white/5 p-3 sm:p-4">
        <p className="text-xs font-semibold tracking-wide text-accent-200 uppercase">
          Votre appareil
        </p>
        <ol className="mt-3 flex items-center justify-between gap-1 sm:gap-2">
          {steps.map((step, index) => (
            <li key={step.label} className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2">
              <span className="flex min-w-0 flex-1 flex-col items-center gap-2 rounded-lg bg-white/10 px-1 py-3 text-center sm:px-2">
                <step.icon className="size-5 text-white" aria-hidden="true" />
                <span className="text-xs leading-tight font-medium text-ink-100">{step.label}</span>
              </span>
              {index < steps.length - 1 ? (
                <ArrowRight className="size-4 shrink-0 text-accent-300" aria-hidden="true" />
              ) : null}
            </li>
          ))}
        </ol>
      </div>
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-white/20 p-4 sm:flex-col sm:justify-center sm:text-center">
        <ServerOff className="size-5 shrink-0 text-ink-300" aria-hidden="true" />
        <p className="text-xs leading-snug text-ink-200">
          <span className="block font-semibold text-white">Serveur</span>
          Aucun fichier reçu
        </p>
      </div>
    </div>
  );
}

export function AdvantagesSection() {
  return (
    <section id="avantages" aria-labelledby="avantages-title" className="py-20 sm:py-28">
      <Container>
        <SectionHeading
          id="avantages-title"
          eyebrow="Avantages"
          title="Un diagnostic professionnel, sans compromis sur la confidentialité"
          description="PDFCheck a été conçu pour les documents sensibles : contrats, factures, dossiers RH ou rapports internes."
        />
        <div className="mt-14 grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="reveal lg:col-span-2">
            <article className="relative h-full overflow-hidden rounded-xl bg-ink-900 p-5 text-white shadow-lift sm:p-8">
              <div
                aria-hidden="true"
                className="absolute -top-24 -right-16 size-72 rounded-full bg-accent-600/40 blur-3xl"
              />
              <div className="relative">
                <IconTile icon={ServerOff} className="bg-white/10 text-white ring-white/15" />
                <h3 className="mt-5 text-2xl font-bold text-white">
                  Vos fichiers ne quittent jamais votre appareil
                </h3>
                <p className="mt-3 max-w-xl leading-relaxed text-ink-200">
                  L’analyse s’exécute entièrement dans votre navigateur. PDFCheck est un site
                  statique : il n’existe aucun serveur applicatif capable de recevoir, stocker ou
                  consulter vos documents.
                </p>
                <PrivacyDiagram />
              </div>
            </article>
          </div>
          {ADVANTAGES.map((advantage) => (
            <div key={advantage.title} className="reveal">
              <article className="h-full rounded-xl border border-ink-150 bg-white p-5 shadow-soft transition-[box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:shadow-card sm:p-7">
                <IconTile icon={advantage.icon} />
                <h3 className="mt-5 text-lg font-semibold">{advantage.title}</h3>
                <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-600">
                  {advantage.description}
                </p>
              </article>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
