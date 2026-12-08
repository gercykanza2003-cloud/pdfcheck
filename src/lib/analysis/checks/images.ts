import { formatNumber, plural, pointsToMillimeters } from '@/lib/utils/format';
import { IMAGE_PPI } from '../constants';
import type { Check, ImageUse, PdfFacts } from '../types';
import { analyzedPages, coverageNote, pass, truncateList } from './helpers';

interface PlacedImage extends ImageUse {
  pageNumber: number;
}

/** Images assez grandes pour que leur résolution compte (les pictogrammes sont ignorés). */
function significantImages(facts: PdfFacts): PlacedImage[] {
  return analyzedPages(facts, 'content').flatMap((page) =>
    page.content.images
      .filter(
        (image) =>
          image.displayWidth >= IMAGE_PPI.minDisplaySide &&
          image.displayHeight >= IMAGE_PPI.minDisplaySide,
      )
      .map((image) => ({ ...image, pageNumber: page.pageNumber })),
  );
}

function describe(image: PlacedImage): string {
  const width = (pointsToMillimeters(image.displayWidth) / 10).toLocaleString('fr-FR');
  const height = (pointsToMillimeters(image.displayHeight) / 10).toLocaleString('fr-FR');
  return `Page ${image.pageNumber} : ${formatNumber(image.pixelWidth)} × ${formatNumber(image.pixelHeight)} px affichés en ${width} × ${height} cm, soit ${formatNumber(image.effectivePpi)} ppp`;
}

function pagesOf(images: readonly PlacedImage[]): number[] {
  return [...new Set(images.map((image) => image.pageNumber))];
}

export const imageChecks: Check[] = [
  {
    id: 'images.resolution',
    category: 'images',
    label: 'Résolution effective des images',
    weight: 2,
    requires: ['content'],
    run(facts) {
      const images = significantImages(facts);
      if (images.length === 0) return [];
      const note = coverageNote(facts, analyzedPages(facts, 'content').length);
      const low = images
        .filter((image) => image.effectivePpi < IMAGE_PPI.low)
        .sort((a, b) => a.effectivePpi - b.effectivePpi);
      if (low.length === 0) {
        const minimum = Math.min(...images.map((image) => image.effectivePpi));
        return [
          pass(
            'Résolution des images suffisante',
            `${plural(images.length, 'image analysée', 'images analysées')}${note} ; résolution effective minimale : ${formatNumber(minimum)} ppp.`,
          ),
        ];
      }
      return [
        {
          severity: 'warning',
          title: plural(low.length, 'image en basse résolution', 'images en basse résolution'),
          message: `En dessous de ${IMAGE_PPI.low} ppp à leur taille d’affichage, les images apparaissent floues ou pixelisées à l’impression. Résolution la plus faible : ${formatNumber(low[0]?.effectivePpi ?? 0)} ppp.`,
          recommendation:
            'Remplacez ces images par des versions mieux définies : 300 ppp pour l’impression, 150 ppp pour un usage bureautique.',
          pages: pagesOf(low),
          details: truncateList(low.map(describe), 8),
        },
      ];
    },
  },
  {
    id: 'images.oversized',
    category: 'images',
    label: 'Images surdimensionnées',
    weight: 0.5,
    requires: ['content'],
    run(facts) {
      const images = significantImages(facts);
      if (images.length === 0) return [];
      const oversized = images
        .filter((image) => image.effectivePpi > IMAGE_PPI.excessive)
        .sort((a, b) => b.effectivePpi - a.effectivePpi);
      if (oversized.length === 0) {
        return [
          pass('Aucune image surdimensionnée', 'Les images ne dépassent pas la résolution utile.'),
        ];
      }
      return [
        {
          severity: 'info',
          title: plural(oversized.length, 'image surdimensionnée', 'images surdimensionnées'),
          message: `Au-delà de ${IMAGE_PPI.excessive} ppp à leur taille d’affichage, ces images alourdissent le fichier sans amélioration visible.`,
          recommendation: 'Sous-échantillonnez les images à 300 ppp lors de l’export.',
          pages: pagesOf(oversized),
          details: truncateList(oversized.map(describe), 8),
        },
      ];
    },
  },
];
