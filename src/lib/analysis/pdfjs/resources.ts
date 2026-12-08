/**
 * Suivi des documents PDF.js ouverts. Chaque ouverture enregistre une libération à appeler une seule
 * fois ; les tests vérifient qu'aucun document (ni son worker) ne reste ouvert après une analyse.
 */
let openCount = 0;

export function trackOpenDocument(): () => void {
  openCount++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    openCount--;
  };
}

export function openDocumentCount(): number {
  return openCount;
}
