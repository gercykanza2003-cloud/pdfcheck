'use client';

import { FileSearch, LoaderCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Container } from '@/components/ui/Container';
import { Uploader } from '@/features/analyzer/Uploader';
import { ReportView } from '@/features/report/ReportView';
import { useAnalysisSession } from '@/state/AnalysisSession';

/** Affiche le rapport en mémoire ; après un rechargement, il n'existe plus (rien n'est stocké). */
export function ReportRoute() {
  const { state, clear, start } = useAnalysisSession();
  const router = useRouter();

  if (state.report) {
    return (
      <ReportView
        report={state.report}
        onNewAnalysis={() => {
          clear();
          router.push('/#analyser');
        }}
        onRestart={
          state.file
            ? () => {
                window.scrollTo({ top: 0 });
                void start();
              }
            : undefined
        }
      />
    );
  }

  const analyzing = state.status === 'analyzing';
  const Icon = analyzing ? LoaderCircle : FileSearch;
  return (
    <section className="bg-hero">
      <Container className="py-16 sm:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-accent-50 text-accent-600 ring-1 ring-accent-100">
            <Icon className={analyzing ? 'size-7 animate-spin' : 'size-7'} aria-hidden="true" />
          </span>
          <h1 className="mt-6 text-3xl font-bold sm:text-4xl">
            {analyzing ? 'Analyse en cours' : 'Aucun rapport à afficher'}
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-ink-600">
            {analyzing
              ? 'Le rapport s’affichera ici dès la fin de l’analyse, réalisée entièrement dans votre navigateur.'
              : 'Les rapports ne sont jamais enregistrés : ils disparaissent lorsque la page est rechargée ou l’onglet fermé. Analysez un document pour en générer un nouveau.'}
          </p>
        </div>
        <Uploader className="mt-10" />
      </Container>
    </section>
  );
}
