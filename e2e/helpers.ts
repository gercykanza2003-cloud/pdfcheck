import { test as base, expect, type Locator, type Page } from '@playwright/test';

export { expect };

export interface ConsoleGuard {
  /** Tolère les erreurs console attendues par un test (ex. ressource 404 demandée volontairement). */
  allow(pattern: RegExp): void;
}

/**
 * Tous les tests de bout en bout échouent sur une erreur JavaScript non interceptée ou un
 * `console.error`, sauf motif explicitement toléré par le test.
 */
export const test = base.extend<{ consoleGuard: ConsoleGuard }>({
  consoleGuard: [
    async ({ page }, use) => {
      const errors: string[] = [];
      const allowed: RegExp[] = [];
      page.on('pageerror', (error) => errors.push(`Erreur non interceptée : ${error.message}`));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(`console.error : ${message.text()}`);
      });
      await use({ allow: (pattern) => allowed.push(pattern) });
      const unexpected = errors.filter((error) => !allowed.some((pattern) => pattern.test(error)));
      expect(unexpected, 'aucune erreur JavaScript inattendue').toEqual([]);
    },
    { auto: true },
  ],
});

export interface TestFile {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

export const pdfFile = (
  name: string,
  bytes: Uint8Array,
  mimeType = 'application/pdf',
): TestFile => ({
  name,
  mimeType,
  buffer: Buffer.from(bytes),
});

/** Sélection par le champ de fichier (équivalent de l'explorateur de fichiers). */
export async function selectPdf(page: Page, file: string | TestFile): Promise<void> {
  await page.locator('input[type="file"]').setInputFiles(file);
}

/**
 * Glisser-déposer réel du point de vue de la page : événements dragenter, dragover puis drop portant un
 * DataTransfer qui contient de vrais objets File.
 */
export async function dropFiles(
  target: Locator,
  files: readonly TestFile[],
  steps: ReadonlyArray<'dragenter' | 'dragover' | 'dragleave' | 'drop'> = [
    'dragenter',
    'dragover',
    'drop',
  ],
): Promise<void> {
  const dataTransfer = await target.page().evaluateHandle(
    (items) => {
      const transfer = new DataTransfer();
      for (const item of items) {
        const binary = atob(item.base64);
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
        transfer.items.add(new File([bytes], item.name, { type: item.mimeType }));
      }
      return transfer;
    },
    files.map((file) => ({
      name: file.name,
      mimeType: file.mimeType,
      base64: file.buffer.toString('base64'),
    })),
  );
  for (const step of steps) await target.dispatchEvent(step, { dataTransfer });
  await dataTransfer.dispose();
}

/** Zone de dépôt de la page (zone vide ou carte du fichier sélectionné). */
export function dropZone(page: Page): Locator {
  return page.getByTestId('zone-depot');
}

export async function startAnalysis(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Analyser mon PDF' }).click();
}

/** Attend que le worker PDF.js soit terminé : aucune ressource d'analyse ne doit survivre au rapport. */
export async function expectNoWorkers(page: Page): Promise<void> {
  await expect.poll(() => page.workers().length, { timeout: 10_000 }).toBe(0);
}

/**
 * Ouvre une page et attend la fin de l'hydratation (`data-hydrated`, posé par HydrationMarker) :
 * avant, les boutons sont affichés mais leurs gestionnaires ne sont pas encore branchés.
 */
export async function openPage(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
}
