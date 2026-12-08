import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

// Adresse d'un site déjà publié (ex. https://pdfcheck.pages.dev) : les tests visent ce site tel que
// l'hébergeur le sert (en-têtes, page 404, worker PDF.js) au lieu de l'export local.
const remoteBaseURL = process.env.E2E_BASE_URL?.trim().replace(/\/+$/, '') || undefined;
// Les requêtes faites hors du navigateur (fixture `request`) ignorent HTTPS_PROXY : on le leur transmet
// quand le réseau impose un proxy pour joindre le site distant (conteneurs cloud, réseaux d'entreprise).
const proxyServer = remoteBaseURL
  ? process.env.HTTPS_PROXY?.trim() || process.env.https_proxy?.trim() || undefined
  : undefined;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: remoteBaseURL ?? `http://localhost:${PORT}`,
    ...(proxyServer ? { proxy: { server: proxyServer } } : {}),
    trace: 'off',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
    // Gabarit et interactions tactiles d'une tablette, rendus par Chromium (seul navigateur installé).
    { name: 'tablet', use: { ...devices['iPad (gen 7)'], browserName: 'chromium' } },
  ],
  webServer: remoteBaseURL
    ? undefined
    : {
        // Sert l'export statique (pnpm build au préalable) avec les en-têtes de production (CSP).
        command: `node scripts/serve-out.mjs --port ${PORT}`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: !process.env.CI,
      },
});
