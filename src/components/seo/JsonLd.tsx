/**
 * Données structurées schema.org. Un bloc `application/ld+json` n'est pas exécuté par le navigateur :
 * il n'est pas concerné par la CSP. `<` est échappé pour qu'aucun contenu ne puisse fermer la balise.
 */
export function JsonLd({
  data,
}: {
  data: Record<string, unknown> | ReadonlyArray<Record<string, unknown>>;
}) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  );
}
