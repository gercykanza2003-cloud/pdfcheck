import { PAGE_SIZE_TOLERANCE } from './constants';

/** Formats normalisés, en points (portrait). */
const FORMATS: ReadonlyArray<{ name: string; width: number; height: number }> = [
  { name: 'A0', width: 2383.94, height: 3370.39 },
  { name: 'A1', width: 1683.78, height: 2383.94 },
  { name: 'A2', width: 1190.55, height: 1683.78 },
  { name: 'A3', width: 841.89, height: 1190.55 },
  { name: 'A4', width: 595.28, height: 841.89 },
  { name: 'A5', width: 419.53, height: 595.28 },
  { name: 'A6', width: 297.64, height: 419.53 },
  { name: 'B4', width: 708.66, height: 1000.63 },
  { name: 'B5', width: 498.9, height: 708.66 },
  { name: 'US Letter', width: 612, height: 792 },
  { name: 'US Legal', width: 612, height: 1008 },
  { name: 'Tabloid', width: 792, height: 1224 },
];

const POINTS_PER_MM = 72 / 25.4;

export type Orientation = 'portrait' | 'landscape' | 'square';

export function orientationOf(width: number, height: number, rotation = 0): Orientation {
  const [w, h] = rotation % 180 === 0 ? [width, height] : [height, width];
  if (Math.abs(w - h) <= PAGE_SIZE_TOLERANCE) return 'square';
  return w > h ? 'landscape' : 'portrait';
}

/** Nom du format indépendamment de l'orientation (« A4 »), ou dimensions en millimètres. */
export function formatName(width: number, height: number): string {
  const [short, long] = width <= height ? [width, height] : [height, width];
  const match = FORMATS.find(
    (format) =>
      Math.abs(format.width - short) <= PAGE_SIZE_TOLERANCE &&
      Math.abs(format.height - long) <= PAGE_SIZE_TOLERANCE,
  );
  if (match) return match.name;
  return `${Math.round(short / POINTS_PER_MM)} × ${Math.round(long / POINTS_PER_MM)} mm`;
}

/** Clé de regroupement tolérante aux arrondis, indépendante de l'orientation. */
export function formatKey(width: number, height: number): string {
  const [short, long] = width <= height ? [width, height] : [height, width];
  const step = PAGE_SIZE_TOLERANCE * 2;
  return `${Math.round(short / step)}x${Math.round(long / step)}`;
}
