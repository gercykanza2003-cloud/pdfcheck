'use client';

import { useEffect } from 'react';

/**
 * Signale la fin de l'hydratation par l'attribut `data-hydrated` sur <html> : avant ce moment, les
 * boutons sont visibles mais inactifs. Point de synchronisation des tests de bout en bout.
 */
export function HydrationMarker() {
  useEffect(() => {
    document.documentElement.dataset.hydrated = 'true';
  }, []);
  return null;
}
