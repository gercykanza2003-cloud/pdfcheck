import type { Check, CategoryId } from '../types';
import { accessibilityChecks } from './accessibility';
import { contentChecks } from './content';
import { fontChecks } from './fonts';
import { formChecks } from './forms';
import { imageChecks } from './images';
import { metadataChecks } from './metadata';
import { optimizationChecks } from './optimization';
import { pageChecks } from './pages';
import { securityChecks } from './security';
import { structureChecks } from './structure';

/** Liste ordonnée de tous les contrôles. Ajouter un contrôle = l'ajouter à son fichier de catégorie. */
export const CHECKS: readonly Check[] = [
  ...structureChecks,
  ...contentChecks,
  ...metadataChecks,
  ...securityChecks,
  ...accessibilityChecks,
  ...pageChecks,
  ...fontChecks,
  ...imageChecks,
  ...formChecks,
  ...optimizationChecks,
];

export function checksByCategory(category: CategoryId): Check[] {
  return CHECKS.filter((check) => check.category === category);
}
