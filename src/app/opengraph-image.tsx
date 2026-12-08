import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import { CATEGORIES } from '@/lib/analysis/catalog';

/** Image de partage (Open Graph, réseaux sociaux), générée au build : aucune image externe. */
export const dynamic = 'force-static';
export const alt =
  'PDFCheck — Analysez vos PDF en quelques secondes, directement dans votre navigateur';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const INTER = path.join(process.cwd(), 'node_modules/@expo-google-fonts/inter');
const SHOWN_CATEGORIES = 4;

export default async function OpenGraphImage() {
  const [regular, bold] = await Promise.all([
    readFile(path.join(INTER, '400Regular/Inter_400Regular.ttf')),
    readFile(path.join(INTER, '700Bold/Inter_700Bold.ttf')),
  ]);
  const chips = CATEGORIES.slice(0, SHOWN_CATEGORIES).map((category) => category.label);
  const others = CATEGORIES.length - SHOWN_CATEGORIES;

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '64px 72px',
        background: 'linear-gradient(135deg, #ffffff 0%, #fafbfd 55%, #f5f2ff 100%)',
        fontFamily: 'Inter',
        color: '#0b1433',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
        <svg width="64" height="64" viewBox="0 0 32 32">
          <rect x="2" y="2" width="28" height="28" rx="8" fill="#6d44ec" />
          <path
            d="M10.5 8.5h7.2l4.8 4.8v9.2a1.5 1.5 0 0 1-1.5 1.5h-10.5A1.5 1.5 0 0 1 9 22.5v-12.5a1.5 1.5 0 0 1 1.5-1.5Z"
            fill="#ffffff"
          />
          <path
            d="M17.7 8.5v3.3a1.5 1.5 0 0 0 1.5 1.5h3.3"
            fill="none"
            stroke="#dad0ff"
            strokeWidth="1.2"
          />
          <path
            d="m12.6 17.6 2.4 2.4 4.6-4.8"
            fill="none"
            stroke="#6d44ec"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <div style={{ display: 'flex', fontSize: 44, fontWeight: 700, letterSpacing: -1 }}>
          <span>PDF</span>
          <span style={{ color: '#6d44ec' }}>Check</span>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            fontSize: 72,
            fontWeight: 700,
            lineHeight: 1.08,
            letterSpacing: -2,
          }}
        >
          <span>Analysez vos PDF</span>
          <span style={{ color: '#6d44ec' }}>en quelques secondes</span>
        </div>
        <div
          style={{
            display: 'flex',
            marginTop: 28,
            fontSize: 30,
            lineHeight: 1.4,
            color: '#434f7a',
            maxWidth: 980,
          }}
        >
          Diagnostic technique 100 % local : vos fichiers ne quittent jamais votre navigateur.
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
        {[...chips, `+ ${others} domaines`].map((label) => (
          <div
            key={label}
            style={{
              display: 'flex',
              padding: '10px 20px',
              borderRadius: 999,
              border: '2px solid #ece6ff',
              background: '#ffffff',
              fontSize: 24,
              color: '#29345f',
            }}
          >
            {label}
          </div>
        ))}
      </div>
    </div>,
    {
      ...size,
      fonts: [
        { name: 'Inter', data: regular, weight: 400, style: 'normal' },
        { name: 'Inter', data: bold, weight: 700, style: 'normal' },
      ],
    },
  );
}
