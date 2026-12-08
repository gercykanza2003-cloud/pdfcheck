import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const noFrameworkInLib = {
  group: ['react', 'react-dom', 'next', 'next/*'],
  message: 'src/lib est du TypeScript pur : aucune dépendance à React ou Next.',
};
const noUiInLib = {
  group: ['@/app/*', '@/components/*', '@/features/*'],
  message: 'src/lib ne dépend jamais de l’interface.',
};
const noPdfjsOutsideBoundary = {
  group: ['pdfjs-dist', 'pdfjs-dist/*'],
  message: 'Seuls src/lib/analysis/pdfjs et src/lib/analysis/collect importent pdfjs-dist.',
};
// Offre Pro (docs/MONETISATION.md) : tout échange avec un service en ligne passe par src/lib/cloud, seul
// dossier autorisé à importer un SDK de compte ou de paiement, à utiliser le réseau et le stockage local.
const noCloudSdkOutsideBoundary = {
  group: ['@supabase/*', 'stripe', '@stripe/*'],
  message:
    'Seul src/lib/cloud importe un SDK de compte ou de paiement (voir docs/MONETISATION.md).',
};
const NETWORK_MESSAGE =
  'Aucun échange réseau hors de src/lib/cloud : les fichiers et rapports restent dans le navigateur (CLAUDE.md, règle 1).';
const STORAGE_MESSAGE =
  'Aucune persistance dans le navigateur hors de src/lib/cloud : ni PDF ni rapport (CLAUDE.md, règle 4).';
const restrictedGlobals = [
  ...['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'].map((name) => ({
    name,
    message: NETWORK_MESSAGE,
  })),
  ...['localStorage', 'sessionStorage', 'indexedDB', 'caches'].map((name) => ({
    name,
    message: STORAGE_MESSAGE,
  })),
];
const restrictedProperties = [
  { object: 'navigator', property: 'sendBeacon', message: NETWORK_MESSAGE },
  { object: 'navigator', property: 'serviceWorker', message: STORAGE_MESSAGE },
  { object: 'document', property: 'cookie', message: STORAGE_MESSAGE },
  ...['window', 'globalThis', 'self'].flatMap((object) =>
    restrictedGlobals.map(({ name, message }) => ({ object, property: name, message })),
  ),
];

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    '.next/**',
    'out/**',
    'public/pdfjs/**',
    'next-env.d.ts',
    'playwright-report/**',
    'test-results/**',
  ]),
  {
    rules: {
      'no-console': ['error', { allow: ['warn', 'error'] }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    // Scripts Node en ligne de commande : la sortie console est leur interface.
    files: ['scripts/**/*.mjs'],
    rules: { 'no-console': 'off' },
  },
  {
    files: ['src/lib/**/*.ts'],
    ignores: ['src/lib/analysis/pdfjs/**', 'src/lib/analysis/collect/**', 'src/lib/cloud/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            noFrameworkInLib,
            noUiInLib,
            noPdfjsOutsideBoundary,
            noCloudSdkOutsideBoundary,
          ],
        },
      ],
    },
  },
  {
    files: ['src/lib/analysis/pdfjs/**/*.ts', 'src/lib/analysis/collect/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [noFrameworkInLib, noUiInLib, noCloudSdkOutsideBoundary] },
      ],
    },
  },
  {
    files: ['src/lib/cloud/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [noFrameworkInLib, noUiInLib, noPdfjsOutsideBoundary] },
      ],
    },
  },
  {
    // Réseau et stockage du navigateur : interdits partout, sauf dans src/lib/cloud (comptes, offre Pro).
    // Une exception ponctuelle se justifie en ligne (eslint-disable-next-line … -- raison).
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/lib/cloud/**'],
    rules: {
      'no-restricted-globals': ['error', ...restrictedGlobals],
      'no-restricted-properties': ['error', ...restrictedProperties],
    },
  },
  {
    // Interface : pdf.js et le moteur ne sont chargés qu'à la demande (loadEngine), jamais statiquement.
    files: [
      'src/app/**/*.{ts,tsx}',
      'src/components/**/*.{ts,tsx}',
      'src/features/**/*.{ts,tsx}',
      'src/state/**/*.{ts,tsx}',
    ],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@/lib/analysis',
              allowTypeImports: true,
              message:
                'Charger le moteur avec loadEngine() pour ne pas embarquer pdf.js dans le bundle initial.',
            },
          ],
          patterns: [
            noPdfjsOutsideBoundary,
            noCloudSdkOutsideBoundary,
            {
              group: ['@/lib/cloud', '@/lib/cloud/*'],
              allowTypeImports: true,
              message:
                'Charger src/lib/cloud à la demande (import()) : un visiteur sans compte ne le télécharge jamais.',
            },
          ],
        },
      ],
    },
  },
]);
