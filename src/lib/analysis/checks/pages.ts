import { formatNumber, formatPages, plural } from '@/lib/utils/format';
import { formatKey, formatName, orientationOf } from '../page-formats';
import type { Check, DocumentFacts } from '../types';
import { info, pass, readablePages } from './helpers';

function doc(document: DocumentFacts | null): DocumentFacts {
  if (!document) throw new Error('Document non ouvert');
  return document;
}

export const pageChecks: Check[] = [
  {
    id: 'pages.count',
    category: 'pages',
    label: 'Nombre total de pages',
    weight: 1,
    requires: ['opened'],
    run(facts) {
      const count = doc(facts.document).pageCount;
      return [
        info(
          plural(count, 'page'),
          `Le document compte ${plural(count, 'page')}, d’après son arborescence de pages lue par PDF.js.`,
        ),
      ];
    },
  },
  {
    id: 'pages.sizes',
    category: 'pages',
    label: 'Homogénéité des formats',
    weight: 1,
    requires: ['opened'],
    run(facts) {
      const pages = readablePages(facts);
      if (pages.length === 0) return [];
      const groups = new Map<string, { name: string; pages: number[] }>();
      for (const page of pages) {
        const key = formatKey(page.width, page.height);
        const group = groups.get(key) ?? { name: formatName(page.width, page.height), pages: [] };
        group.pages.push(page.pageNumber);
        groups.set(key, group);
      }
      const formats = [...groups.values()].sort((a, b) => b.pages.length - a.pages.length);
      if (formats.length === 1) {
        return [
          pass('Format homogène', `Toutes les pages lues sont au format ${formats[0]?.name}.`),
        ];
      }
      return [
        info(
          `${formatNumber(formats.length)} formats de page différents`,
          'Les formats mixtes peuvent poser problème à l’impression : mise à l’échelle automatique, changement de bac, marges inattendues.',
          {
            recommendation: 'Harmonisez le format des pages si le document doit être imprimé.',
            details: formats.map((format) => `${format.name} : ${formatPages(format.pages)}`),
          },
        ),
      ];
    },
  },
  {
    id: 'pages.orientation',
    category: 'pages',
    label: 'Orientation des pages',
    weight: 0.5,
    requires: ['opened'],
    run(facts) {
      const pages = readablePages(facts);
      if (pages.length < 2) return [];
      const landscape = pages
        .filter((page) => orientationOf(page.width, page.height, page.rotation) === 'landscape')
        .map((page) => page.pageNumber);
      if (landscape.length === 0 || landscape.length === pages.length) {
        return [
          pass(
            'Orientation homogène',
            landscape.length === 0
              ? 'Toutes les pages sont en portrait.'
              : 'Toutes les pages sont en paysage.',
          ),
        ];
      }
      return [
        info(
          'Orientations mixtes',
          `Le document alterne portrait et paysage (paysage : ${formatPages(landscape)}). C’est souvent voulu pour des tableaux ou des schémas.`,
          { pages: landscape },
        ),
      ];
    },
  },
  {
    id: 'pages.rotation',
    category: 'pages',
    label: 'Pages pivotées',
    weight: 0.5,
    requires: ['opened'],
    run(facts) {
      const rotated = readablePages(facts).filter((page) => page.rotation !== 0);
      if (rotated.length === 0) return [];
      return [
        info(
          `${plural(rotated.length, 'page pivotée', 'pages pivotées')} à l’affichage`,
          'Ces pages sont enregistrées dans un sens puis pivotées par le lecteur (attribut /Rotate). Certains outils d’impression ou d’extraction ignorent cette rotation.',
          {
            recommendation:
              'Si l’orientation pose problème, réenregistrez le document pour appliquer définitivement la rotation.',
            pages: rotated.map((page) => page.pageNumber),
          },
        ),
      ];
    },
  },
];
