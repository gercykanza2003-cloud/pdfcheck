import { formatNumber, formatPages, plural, urlDomain } from '@/lib/utils/format';
import {
  IMAGE_PAGE_COVERAGE,
  MIN_CHARS_FOR_ENCODING_CHECK,
  UNMAPPED_TEXT_RATIO,
} from '../constants';
import type { Check, FindingDraft, PageFacts } from '../types';
import {
  analyzedPages,
  coverageNote,
  failedPagesFinding,
  info,
  pass,
  truncateList,
  unique,
} from './helpers';

const EXECUTABLE_TARGET =
  /\.(exe|bat|cmd|com|scr|ps1|vbs|vbe|js|jse|jar|sh|app|msi|lnk|hta)(\?|$)/i;

type TextlessKind = 'image' | 'graphics' | 'blank' | 'unknown';

const TEXTLESS_LABELS: Record<TextlessKind, string> = {
  image: 'Image pleine page, probablement numérisée',
  graphics: 'Contenu graphique sans texte (dessin, illustration)',
  blank: 'Page vide',
  unknown: 'Nature non déterminée (contenu graphique non analysé)',
};

/** Nature d'une page sans texte extractible, d'après son contenu graphique quand il a été analysé. */
export function classifyTextlessPage(page: PageFacts): TextlessKind {
  const content = page.content;
  if (!content) return 'unknown';
  const pageArea = page.width * page.height;
  const imageArea = content.images.reduce(
    (total, image) => total + image.displayWidth * image.displayHeight,
    0,
  );
  if (pageArea > 0 && imageArea / pageArea >= IMAGE_PAGE_COVERAGE) return 'image';
  if (
    content.images.length > 0 ||
    content.vectorPaintCount > 0 ||
    (page.annotations?.total ?? 0) > 0
  ) {
    return 'graphics';
  }
  return 'blank';
}

/** Forme canonique d'une URL pour comparer texte et liens (« www.exemple.fr/a/ » ≈ « https://exemple.fr/a »). */
function canonicalUrl(url: string): string {
  return url
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/+$/, '');
}

export const contentChecks: Check[] = [
  {
    id: 'content.text-extraction',
    category: 'content',
    label: 'Extraction du texte',
    weight: 2,
    requires: ['text'],
    run(facts) {
      const pages = analyzedPages(facts, 'text');
      const characters = pages.reduce((sum, page) => sum + page.text.charCount, 0);
      const words = pages.reduce((sum, page) => sum + page.text.wordCount, 0);
      const unmapped = pages.reduce((sum, page) => sum + page.text.unmappedCharCount, 0);
      const withText = pages.filter((page) => page.text.charCount > 0);
      const note = coverageNote(facts, pages.length);
      const failures = failedPagesFinding(facts, 'text', 'Extraction du texte');

      if (characters === 0) {
        return [
          info(
            'Aucun texte extrait',
            `Aucun caractère n’a pu être extrait ${pages.length > 1 ? `des ${formatNumber(pages.length)} pages analysées` : 'de la page analysée'}${note}. La nature de ces pages est précisée par le contrôle « Pages sans texte extractible ».`,
          ),
          ...failures,
        ];
      }

      const excerpt = facts.textSample
        ? { pageNumber: facts.textSample.pageNumber, text: facts.textSample.excerpt }
        : undefined;
      const ratio = unmapped / characters;
      if (characters >= MIN_CHARS_FOR_ENCODING_CHECK && ratio > UNMAPPED_TEXT_RATIO) {
        const affected = withText
          .filter((page) => page.text.unmappedCharCount / page.text.charCount > UNMAPPED_TEXT_RATIO)
          .map((page) => page.pageNumber);
        return [
          {
            severity: 'warning',
            title: 'Texte extrait partiellement inexploitable',
            message: `${Math.round(ratio * 100)} % des caractères extraits n’ont pas de correspondance Unicode : copier-coller, recherche et lecteurs d’écran produiront des caractères erronés.`,
            recommendation:
              'Régénérez le document depuis sa source en incorporant complètement les polices, ou réexportez-le avec un autre logiciel.',
            pages: affected,
            excerpt,
          },
          ...failures,
        ];
      }

      return [
        {
          ...pass(
            'Texte extractible',
            `${plural(words, 'mot extrait', 'mots extraits')} de ${plural(withText.length, 'page')}${note}. Les caractères extraits correspondent à des caractères Unicode exploitables.`,
          ),
          excerpt,
        },
        ...failures,
      ];
    },
  },
  {
    id: 'content.pages-without-text',
    category: 'content',
    label: 'Pages sans texte extractible',
    weight: 2,
    requires: ['text'],
    run(facts) {
      const pages = analyzedPages(facts, 'text');
      const textless = pages.filter((page) => page.text.charCount === 0);
      const note = coverageNote(facts, pages.length);
      if (textless.length === 0) {
        return [
          pass(
            'Texte présent sur chaque page',
            pages.length > 1
              ? `Les ${formatNumber(pages.length)} pages analysées contiennent du texte extractible${note}.`
              : 'La page analysée contient du texte extractible.',
          ),
        ];
      }

      const groups = new Map<TextlessKind, number[]>();
      for (const page of textless) {
        const kind = classifyTextlessPage(page);
        groups.set(kind, [...(groups.get(kind) ?? []), page.pageNumber]);
      }
      const details = (['image', 'graphics', 'blank', 'unknown'] as const)
        .filter((kind) => groups.has(kind))
        .map((kind) => `${TEXTLESS_LABELS[kind]} : ${formatPages(groups.get(kind) ?? [])}`);
      const pageNumbers = textless.map((page) => page.pageNumber);
      const imagePages = groups.get('image')?.length ?? 0;

      // Un document entièrement constitué d'images est un point d'attention ; une page isolée sans
      // texte (couverture, illustration, page blanche volontaire) ne l'est pas.
      if (textless.length === pages.length && imagePages > 0) {
        return [
          {
            severity: 'warning',
            title: 'Aucun texte extractible : document probablement numérisé',
            message: `Ce PDF est valide et lisible, mais aucune des pages analysées${note} ne contient de texte extractible : ses pages sont des images. Sans reconnaissance de caractères (OCR), son contenu ne peut être ni recherché, ni copié, ni lu par un lecteur d’écran.`,
            recommendation:
              'Appliquez une reconnaissance optique de caractères (OCR), par exemple avec votre logiciel PDF ou l’outil libre OCRmyPDF.',
            pages: pageNumbers,
            details,
          },
        ];
      }

      return [
        info(
          plural(textless.length, 'page sans texte extractible', 'pages sans texte extractible'),
          `${textless.length > 1 ? 'Ces pages ne contiennent' : 'Cette page ne contient'} aucun texte extractible${note}. Ce n’est pas une anomalie en soi (couverture, illustration, page blanche volontaire) ; si une page image contient du texte, une reconnaissance de caractères (OCR) le rendra exploitable.`,
          { pages: pageNumbers, details },
        ),
      ];
    },
  },
  {
    id: 'content.links',
    category: 'content',
    label: 'Détection des liens',
    weight: 1,
    requires: ['annotations'],
    run(facts) {
      const pages = analyzedPages(facts, 'annotations');
      const note = coverageNote(facts, pages.length);
      const web = unique(pages.flatMap((page) => page.annotations.links.web));
      const email = unique(pages.flatMap((page) => page.annotations.links.email));
      const phone = unique(pages.flatMap((page) => page.annotations.links.phone));
      const allUnsafe = unique(pages.flatMap((page) => page.annotations.links.unsafe));
      // Les lancements d'application sont signalés par le contrôle de sécurité dédié.
      const unsafe = allUnsafe.filter((target) => !EXECUTABLE_TARGET.test(target));
      const internal = pages.reduce((sum, page) => sum + page.annotations.links.internal, 0);
      const untargetedPages = pages.filter((page) => page.annotations.links.withoutTarget > 0);
      const untargeted = untargetedPages.reduce(
        (sum, page) => sum + page.annotations.links.withoutTarget,
        0,
      );
      const linkPages = pages
        .filter((page) => {
          const links = page.annotations.links;
          return (
            links.web.length +
              links.email.length +
              links.phone.length +
              links.internal +
              links.unsafe.length >
            0
          );
        })
        .map((page) => page.pageNumber);

      // Adresses web écrites dans le texte sans lien cliquable sur la même page.
      const plainUrls = unique(
        pages.flatMap((page) => {
          const linked = new Set(page.annotations.links.web.map(canonicalUrl));
          return (page.text?.urls ?? []).filter((url) => !linked.has(canonicalUrl(url)));
        }),
      );

      const findings: FindingDraft[] = [];
      if (unsafe.length > 0) {
        findings.push({
          severity: 'warning',
          title: 'Liens vers des cibles non standard',
          message: `${plural(unsafe.length, 'lien pointe', 'liens pointent')} vers des fichiers locaux ou des protocoles inhabituels, que les lecteurs bloquent ou signalent.`,
          recommendation: 'Remplacez ces liens par des adresses web (https://) ou supprimez-les.',
          details: truncateList(unsafe),
        });
      }
      if (untargeted > 0) {
        findings.push({
          severity: 'warning',
          title: plural(untargeted, 'lien sans destination', 'liens sans destination'),
          message: `${untargeted > 1 ? 'Ces zones cliquables ne mènent' : 'Cette zone cliquable ne mène'} nulle part : un clic ne produit aucun effet.`,
          recommendation:
            'Corrigez la destination de ces liens dans le document source, ou supprimez-les.',
          pages: untargetedPages.map((page) => page.pageNumber),
        });
      }

      const total = web.length + email.length + phone.length + internal + allUnsafe.length;
      if (total === 0) {
        findings.push(
          info('Aucun lien cliquable', `Aucun lien n’a été détecté${note || ' dans le document'}.`),
        );
      } else {
        const domains = unique(web.map((url) => urlDomain(url) ?? url));
        const parts = [
          web.length > 0 &&
            `${plural(web.length, 'lien web')} vers ${plural(domains.length, 'domaine')}`,
          internal > 0 && plural(internal, 'lien interne', 'liens internes'),
          email.length > 0 && plural(email.length, 'adresse e-mail', 'adresses e-mail'),
          phone.length > 0 && plural(phone.length, 'numéro de téléphone', 'numéros de téléphone'),
          allUnsafe.length > 0 &&
            plural(allUnsafe.length, 'cible non standard', 'cibles non standard'),
        ].filter(Boolean);
        findings.push(
          info(
            `${plural(total, 'lien détecté', 'liens détectés')}`,
            `${parts.join(', ')}${note}. Vérifiez que ces liens sont attendus et toujours valides.`,
            {
              pages: linkPages,
              details: truncateList([...domains, ...email], 15),
            },
          ),
        );
      }

      if (plainUrls.length > 0) {
        findings.push(
          info(
            plural(plainUrls.length, 'adresse web non cliquable', 'adresses web non cliquables'),
            `${plainUrls.length > 1 ? 'Ces adresses figurent' : 'Cette adresse figure'} dans le texte sans lien actif : le lecteur doit la recopier.`,
            {
              recommendation:
                'Activez la conversion automatique des adresses en liens lors de l’export.',
              details: truncateList(plainUrls),
            },
          ),
        );
      }
      findings.push(...failedPagesFinding(facts, 'annotations', 'Détection des liens'));
      return findings;
    },
  },
];
