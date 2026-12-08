import path from 'node:path';
import { buildTextPdf } from '../src/test/pdf-fixtures';
import {
  pdfFile,
  dropFiles,
  dropZone,
  openPage,
  selectPdf,
  test,
  startAnalysis,
  expect,
  expectNoWorkers,
} from './helpers';

const fixture = (name: string) => path.join(import.meta.dirname, 'fixtures', name);

test.describe('dépôt par glisser-déposer', () => {
  test('signale le survol, accepte le fichier déposé puis l’analyse', async ({ page }) => {
    await openPage(page, '/');
    const zone = dropZone(page);
    const file = pdfFile('glisse.pdf', await buildTextPdf(2));

    await dropFiles(zone, [file], ['dragenter', 'dragover']);
    await expect(zone).toContainText('Déposez le fichier pour l’ajouter');
    await dropFiles(zone, [file], ['drop']);
    await expect(zone).toContainText('glisse.pdf');
    await expect(zone).toContainText('Prêt pour l’analyse');

    await startAnalysis(page);
    await page.waitForURL('**/rapport');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('glisse.pdf');
    await expectNoWorkers(page);
  });

  test('revient à l’état normal quand le fichier quitte la zone sans être déposé', async ({
    page,
  }) => {
    await openPage(page, '/');
    const zone = dropZone(page);
    const file = pdfFile('survol.pdf', await buildTextPdf(1));
    await dropFiles(zone, [file], ['dragenter', 'dragover']);
    await expect(zone).toContainText('Déposez le fichier pour l’ajouter');
    await dropFiles(zone, [file], ['dragleave']);
    await expect(zone).not.toContainText('Déposez le fichier pour l’ajouter');
    await expect(zone).not.toContainText('survol.pdf');
  });

  test('refuse le dépôt de plusieurs fichiers à la fois', async ({ page }) => {
    await openPage(page, '/');
    const bytes = await buildTextPdf(1);
    await dropFiles(dropZone(page), [pdfFile('a.pdf', bytes), pdfFile('b.pdf', bytes)]);
    await expect(
      page.getByRole('alert').filter({ hasText: 'Un seul fichier à la fois' }),
    ).toBeVisible();
    await expect(dropZone(page)).not.toContainText('a.pdf');
  });

  test('un fichier lâché hors de la zone n’est ni ouvert par le navigateur ni pris en compte', async ({
    page,
  }) => {
    await openPage(page, '/');
    await expect(page.getByRole('button', { name: 'Parcourir mes fichiers' })).toBeVisible();
    const prevented = await page.evaluate(() => {
      const transfer = new DataTransfer();
      transfer.items.add(new File(['%PDF-1.7'], 'a-cote.pdf', { type: 'application/pdf' }));
      const results: boolean[] = [];
      for (const type of ['dragover', 'drop']) {
        const event = new DragEvent(type, {
          bubbles: true,
          cancelable: true,
          dataTransfer: transfer,
        });
        document.querySelector('footer')?.dispatchEvent(event);
        results.push(event.defaultPrevented);
      }
      return results;
    });
    // L'action par défaut (ouvrir le PDF à la place du site) est empêchée.
    expect(prevented).toEqual([true, true]);
    await expect(page).toHaveURL(/\/$/);
    await expect(dropZone(page)).not.toContainText('a-cote.pdf');
  });

  test('un nouveau dépôt remplace le fichier déjà sélectionné', async ({ page }) => {
    await openPage(page, '/');
    const bytes = await buildTextPdf(1);
    await selectPdf(page, pdfFile('premier.pdf', bytes));
    await expect(dropZone(page)).toContainText('premier.pdf');
    await dropFiles(dropZone(page), [pdfFile('second.pdf', bytes)]);
    await expect(dropZone(page)).toContainText('second.pdf');
    await expect(dropZone(page)).not.toContainText('premier.pdf');
  });
});

test.describe('sélection depuis l’explorateur de fichiers', () => {
  test('« Parcourir mes fichiers » ouvre un sélecteur limité à un seul PDF', async ({ page }) => {
    // Attente démarrée tôt : Playwright active l'interception du sélecteur de façon asynchrone.
    const chooserPromise = page.waitForEvent('filechooser');
    await openPage(page, '/');
    await page.getByRole('button', { name: 'Parcourir mes fichiers' }).click();
    const chooser = await chooserPromise;
    expect(chooser.isMultiple()).toBe(false);
    await expect(page.locator('input[type="file"]')).toHaveAttribute(
      'accept',
      'application/pdf,.pdf',
    );
    await chooser.setFiles(pdfFile('choisi.pdf', await buildTextPdf(1)));
    await expect(dropZone(page)).toContainText('choisi.pdf');
    await expect(dropZone(page)).toContainText('Prêt pour l’analyse');
  });

  test('« Analyser mon PDF » sans fichier ouvre le sélecteur puis lance l’analyse', async ({
    page,
  }) => {
    const chooserPromise = page.waitForEvent('filechooser');
    await openPage(page, '/');
    await startAnalysis(page);
    const chooser = await chooserPromise;
    await chooser.setFiles(pdfFile('direct.pdf', await buildTextPdf(1)));
    await page.waitForURL('**/rapport');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('direct.pdf');
  });

  test('le même fichier peut être choisi de nouveau après avoir été retiré', async ({ page }) => {
    await openPage(page, '/');
    const file = pdfFile('identique.pdf', await buildTextPdf(1));
    await selectPdf(page, file);
    await expect(dropZone(page)).toContainText('identique.pdf');
    await page.getByRole('button', { name: 'Retirer le fichier' }).click();
    await expect(dropZone(page)).not.toContainText('identique.pdf');
    await selectPdf(page, file);
    await expect(dropZone(page)).toContainText('identique.pdf');
  });

  test('le sélecteur s’ouvre au clavier, dans l’ordre de tabulation', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Navigation au clavier testée sur ordinateur');
    const chooserPromise = page.waitForEvent('filechooser');
    await openPage(page, '/');
    const browse = page.getByRole('button', { name: 'Parcourir mes fichiers' });
    let reached = false;
    for (let press = 0; press < 20 && !reached; press++) {
      await page.keyboard.press('Tab');
      reached = await browse.evaluate((element) => element === document.activeElement);
    }
    expect(reached, 'bouton atteint par la touche Tab').toBe(true);
    await page.keyboard.press('Enter');
    const chooser = await chooserPromise;
    expect(chooser.isMultiple()).toBe(false);
  });
});

test.describe('pilotage de l’analyse', () => {
  test('un double clic sur « Analyser mon PDF » ne lance qu’une seule analyse', async ({
    page,
  }) => {
    const workers: string[] = [];
    page.on('worker', (worker) => workers.push(worker.url()));
    await openPage(page, '/');
    await selectPdf(page, pdfFile('double.pdf', await buildTextPdf(2)));
    await page.getByRole('button', { name: 'Analyser mon PDF' }).dblclick();
    await page.waitForURL('**/rapport');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('double.pdf');
    expect(workers.filter((url) => url.includes('pdf.worker')).length).toBe(1);
  });

  test('annule une analyse en cours, libère le moteur, puis la relance', async ({ page }) => {
    await openPage(page, '/');
    await selectPdf(page, fixture('protege-aes256.pdf'));
    await startAnalysis(page);
    // L'analyse est suspendue sur la demande de mot de passe : moment déterministe pour annuler.
    await expect(page.getByPlaceholder('Mot de passe du document')).toBeVisible();
    await page.getByRole('button', { name: 'Annuler l’analyse' }).click();
    await expect(dropZone(page)).toContainText('Prêt pour l’analyse');
    await expect(page.getByPlaceholder('Mot de passe du document')).toBeHidden();
    await expectNoWorkers(page);

    await startAnalysis(page);
    await page.getByPlaceholder('Mot de passe du document').fill('pdfcheck');
    await page.getByRole('button', { name: 'Déverrouiller' }).click();
    await page.waitForURL('**/rapport');
    await expect(page.getByText('Protégé par un mot de passe d’ouverture')).toBeVisible();
    await expectNoWorkers(page);
  });
});
