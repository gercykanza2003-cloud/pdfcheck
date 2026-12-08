import { OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { ImageUse, PageContentFacts } from '../types';
import { isRecord } from './shared';

type Matrix = [number, number, number, number, number, number];

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
const MAX_IMAGES_PER_PAGE = 500;

function toMatrix(value: unknown): Matrix | null {
  if (!value || typeof value !== 'object' || !('length' in value) || value.length !== 6)
    return null;
  const numbers = Array.from(value as ArrayLike<unknown>, Number);
  return numbers.every(Number.isFinite) ? (numbers as Matrix) : null;
}

/** Produit matriciel selon la convention de PDF.js (Util.transform). */
function multiply(m1: Matrix, m2: Matrix): Matrix {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

/** Taille affichée et résolution effective d'une image placée par la matrice `matrix`. */
export function toImageUse(
  pixelWidth: unknown,
  pixelHeight: unknown,
  matrix: readonly number[],
  userUnit: number,
): ImageUse | null {
  const [a = 0, b = 0, c = 0, d = 0] = matrix;
  const width = Number(pixelWidth);
  const height = Number(pixelHeight);
  const displayWidth = Math.hypot(a, b) * userUnit;
  const displayHeight = Math.hypot(c, d) * userUnit;
  if (!(width > 0 && height > 0 && displayWidth > 0 && displayHeight > 0)) return null;
  const ppi = Math.min(width / (displayWidth / 72), height / (displayHeight / 72));
  return {
    pixelWidth: width,
    pixelHeight: height,
    displayWidth: Math.round(displayWidth * 10) / 10,
    displayHeight: Math.round(displayHeight * 10) / 10,
    effectivePpi: Math.round(ppi),
  };
}

export interface RepeatedImage {
  objectId: string;
  transforms: Matrix[];
}

export interface OperatorSummary extends PageContentFacts {
  /** Images répétées : PDF.js ne transmet pas leurs dimensions, lues ensuite dans les objets de la page. */
  repeatedImages: RepeatedImage[];
}

/**
 * Parcourt la liste d'opérateurs d'une page en suivant la matrice de transformation courante :
 * polices utilisées, images (taille affichée, résolution effective) et dessins vectoriels.
 */
export function summarizeOperators(
  fnArray: readonly number[],
  argsArray: readonly unknown[],
  userUnit: number,
): OperatorSummary {
  const fontIds = new Set<string>();
  const images: ImageUse[] = [];
  const repeatedImages: RepeatedImage[] = [];
  let vectorPaintCount = 0;
  const stack: Matrix[] = [];
  let ctm: Matrix = IDENTITY;

  const addImage = (pixelWidth: unknown, pixelHeight: unknown, matrix: Matrix) => {
    if (images.length >= MAX_IMAGES_PER_PAGE) return;
    const image = toImageUse(pixelWidth, pixelHeight, matrix, userUnit);
    if (image) images.push(image);
  };

  for (let i = 0; i < fnArray.length; i++) {
    const args = argsArray[i] as unknown[] | null | undefined;
    switch (fnArray[i]) {
      case OPS.save:
        stack.push(ctm);
        break;
      case OPS.restore:
        ctm = stack.pop() ?? ctm;
        break;
      case OPS.transform: {
        const matrix = toMatrix(args);
        if (matrix) ctm = multiply(ctm, matrix);
        break;
      }
      case OPS.paintFormXObjectBegin: {
        stack.push(ctm);
        const matrix = toMatrix(args?.[0]);
        if (matrix) ctm = multiply(ctm, matrix);
        break;
      }
      case OPS.paintFormXObjectEnd:
        ctm = stack.pop() ?? ctm;
        break;
      case OPS.setFont:
        if (typeof args?.[0] === 'string') fontIds.add(args[0]);
        break;
      case OPS.paintImageXObject:
        addImage(args?.[1], args?.[2], ctm);
        break;
      case OPS.paintInlineImageXObject: {
        const image = args?.[0];
        if (isRecord(image)) addImage(image.width, image.height, ctm);
        break;
      }
      case OPS.paintImageXObjectRepeat: {
        const [objectId, scaleX, scaleY, positions] = args ?? [];
        if (typeof objectId !== 'string' || !positions || typeof positions !== 'object') break;
        const coordinates = Array.from(positions as ArrayLike<number>);
        const transforms: Matrix[] = [];
        for (let p = 0; p + 1 < coordinates.length; p += 2) {
          transforms.push(
            multiply(ctm, [
              Number(scaleX),
              0,
              0,
              Number(scaleY),
              coordinates[p] ?? 0,
              coordinates[p + 1] ?? 0,
            ]),
          );
        }
        repeatedImages.push({ objectId, transforms });
        break;
      }
      case OPS.constructPath:
        if (args?.[0] !== OPS.endPath) vectorPaintCount++;
        break;
      case OPS.shadingFill:
      case OPS.rawFillPath:
        vectorPaintCount++;
        break;
    }
  }

  return { fontIds: [...fontIds], images, vectorPaintCount, repeatedImages };
}
