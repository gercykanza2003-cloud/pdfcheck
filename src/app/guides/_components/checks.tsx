import { CHECKS } from '@/lib/analysis/checks/registry';
import { getCategory } from '@/lib/analysis/catalog';

function findCheck(id: string) {
  const check = CHECKS.find((item) => item.id === id);
  // Échec au build si un guide cite un contrôle qui n'existe plus : les guides restent exacts.
  if (!check) throw new Error(`Contrôle inconnu cité dans un guide : ${id}`);
  return check;
}

/** Nom d'un contrôle de PDFCheck, tel qu'il apparaît dans le rapport. */
export function CheckName({ id }: { id: string }) {
  return <strong>« {findCheck(id).label} »</strong>;
}

/** Liste de contrôles de PDFCheck avec leur domaine, générée depuis le registre du moteur. */
export function CheckList({ ids }: { ids: readonly string[] }) {
  return (
    <ul>
      {ids.map((id) => {
        const check = findCheck(id);
        return (
          <li key={id}>
            <strong>{check.label}</strong>{' '}
            <span className="text-ink-500">({getCategory(check.category).label})</span>
          </li>
        );
      })}
    </ul>
  );
}
