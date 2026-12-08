'use client';

/**
 * Dernier recours si la mise en page racine elle-même échoue : page autonome, sans dépendance au
 * reste de l'interface. Aucun détail de l'erreur n'est affiché ni journalisé.
 */
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="fr">
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          fontFamily: 'system-ui, sans-serif',
          color: '#0b1433',
          background: '#fafbfd',
        }}
      >
        <main style={{ maxWidth: '36rem', padding: '2rem', textAlign: 'center' }}>
          <h1 style={{ fontSize: '1.75rem' }}>PDFCheck a rencontré une erreur</h1>
          <p style={{ lineHeight: 1.6, color: '#434f7a' }}>
            Aucun fichier n’a été envoyé : tout reste dans votre navigateur. Réessayez, ou rechargez
            la page.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: '1rem',
              padding: '0.75rem 1.25rem',
              border: 0,
              borderRadius: '0.5rem',
              background: '#6d44ec',
              color: '#fff',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Réessayer
          </button>
        </main>
      </body>
    </html>
  );
}
