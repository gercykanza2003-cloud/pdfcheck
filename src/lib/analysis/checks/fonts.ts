import { plural } from '@/lib/utils/format';
import { FONT_COUNT_THRESHOLD } from '../constants';
import type { Check, FontFacts } from '../types';
import {
  analyzedPages,
  coverageNote,
  failedPagesFinding,
  info,
  pass,
  truncateList,
  unique,
} from './helpers';

const STANDARD_14 = new Set([
  'Courier',
  'Courier-Bold',
  'Courier-BoldOblique',
  'Courier-Oblique',
  'Helvetica',
  'Helvetica-Bold',
  'Helvetica-BoldOblique',
  'Helvetica-Oblique',
  'Times-Roman',
  'Times-Bold',
  'Times-BoldItalic',
  'Times-Italic',
  'Symbol',
  'ZapfDingbats',
]);

function pagesOf(fonts: readonly FontFacts[]): number[] {
  return unique(fonts.flatMap((font) => font.pages)).sort((a, b) => a - b);
}

export const fontChecks: Check[] = [
  {
    id: 'fonts.embedding',
    category: 'fonts',
    label: 'Incorporation des polices',
    weight: 3,
    requires: ['content'],
    run(facts) {
      const { fonts } = facts;
      const note = coverageNote(facts, analyzedPages(facts, 'content').length);
      const failures = failedPagesFinding(facts, 'content', 'Polices');
      if (fonts.length === 0) return failures;
      const missing = fonts.filter((font) => !font.embedded && !font.isType3);
      if (missing.length === 0) {
        return [
          pass(
            'Toutes les polices sont incorporées',
            `${plural(fonts.length, 'police détectée', 'polices détectées')}${note}, toutes incorporées au fichier.`,
          ),
          ...failures,
        ];
      }
      const names = unique(missing.map((font) => font.name));
      const onlyStandard = names.every((name) => STANDARD_14.has(name));
      return [
        {
          severity: 'warning',
          title: plural(names.length, 'police non incorporée', 'polices non incorporées'),
          message: onlyStandard
            ? 'Il s’agit de polices standard du format PDF : les lecteurs les remplacent par des équivalents, avec de légères différences de rendu. L’incorporation reste exigée pour l’impression professionnelle et l’archivage PDF/A.'
            : 'Sur les postes qui ne possèdent pas ces polices, elles seront remplacées par des polices de substitution : la mise en page et l’apparence du texte peuvent changer. L’incorporation est exigée pour l’impression professionnelle et l’archivage PDF/A.',
          recommendation:
            'Activez l’incorporation de toutes les polices dans les options d’export de votre logiciel.',
          pages: pagesOf(missing),
          details: truncateList(names),
        },
        ...failures,
      ];
    },
  },
  {
    id: 'fonts.type3',
    category: 'fonts',
    label: 'Polices Type 3',
    weight: 1,
    requires: ['content'],
    run({ fonts }) {
      if (fonts.length === 0) return [];
      const type3 = fonts.filter((font) => font.isType3);
      if (type3.length === 0) {
        return [
          pass('Aucune police Type 3', 'Les polices utilisent des formats vectoriels courants.'),
        ];
      }
      return [
        info(
          plural(type3.length, 'police Type 3', 'polices Type 3'),
          'Ces polices, souvent constituées de glyphes bitmap, s’affichent mal à l’écran et sont mal interprétées par la recherche de texte et les lecteurs d’écran.',
          {
            recommendation:
              'Régénérez le document avec des polices vectorielles (TrueType, OpenType ou Type 1).',
            pages: pagesOf(type3),
            details: truncateList(unique(type3.map((font) => font.name))),
          },
        ),
      ];
    },
  },
  {
    id: 'fonts.count',
    category: 'fonts',
    label: 'Nombre et doublons de polices',
    weight: 0.5,
    requires: ['content'],
    run({ fonts }) {
      if (fonts.length === 0) return [];
      const byName = new Map<string, number>();
      for (const font of fonts) {
        if (font.embedded) byName.set(font.name, (byName.get(font.name) ?? 0) + 1);
      }
      const duplicates = [...byName.entries()].filter(([, count]) => count > 1);
      const distinct = unique(fonts.map((font) => font.name)).length;
      if (duplicates.length > 0) {
        return [
          info(
            'Polices incorporées plusieurs fois',
            'Une même police est incorporée en plusieurs exemplaires, ce qui arrive souvent après une fusion de documents et alourdit le fichier.',
            {
              recommendation:
                'Utilisez la fonction d’optimisation de votre logiciel PDF pour fusionner les polices.',
              details: truncateList(
                duplicates.map(([name, count]) => `${name} : ${count} exemplaires`),
              ),
            },
          ),
        ];
      }
      if (distinct > FONT_COUNT_THRESHOLD) {
        return [
          info(
            `Nombre élevé de polices (${distinct})`,
            'Un grand nombre de polices alourdit le fichier et nuit souvent à la cohérence typographique.',
          ),
        ];
      }
      return [
        pass(
          'Polices maîtrisées',
          `${plural(distinct, 'police distincte', 'polices distinctes')}, sans doublon.`,
        ),
      ];
    },
  },
];
