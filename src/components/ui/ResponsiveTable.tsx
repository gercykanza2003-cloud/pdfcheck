import type { ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';

export interface TableColumn<Key extends string> {
  key: Key;
  label: string;
  /** Cellules d'en-tête de ligne (`th scope="row"`). En première colonne, elles titrent le bloc sur mobile. */
  rowHeader?: boolean;
  align?: 'left' | 'right';
}

export interface TableRow<Key extends string> {
  id: string;
  cells: Readonly<Record<Key, ReactNode>>;
}

interface ResponsiveTableProps<Key extends string> {
  /** Légende lue par les technologies d'assistance. */
  caption: string;
  columns: ReadonlyArray<TableColumn<Key>>;
  rows: ReadonlyArray<TableRow<Key>>;
  className?: string;
}

/**
 * Tableau lisible sans défilement horizontal : tableau classique à partir de 640 px ; en dessous, chaque ligne
 * devient un bloc où chaque cellule est précédée du nom de sa colonne. Les rôles ARIA explicites conservent la
 * sémantique de tableau, que `display: block` retire dans certains navigateurs.
 */
export function ResponsiveTable<Key extends string>({
  caption,
  columns,
  rows,
  className,
}: ResponsiveTableProps<Key>) {
  return (
    <table
      role="table"
      className={cn('block w-full border-collapse text-left text-[0.9375rem] sm:table', className)}
    >
      <caption className="sr-only">{caption}</caption>
      <thead role="rowgroup" className="sr-only sm:not-sr-only sm:table-header-group">
        <tr role="row" className="border-b border-ink-200 text-sm text-ink-500">
          {columns.map((column) => (
            <th
              key={column.key}
              role="columnheader"
              scope="col"
              className={cn(
                'py-2 pr-4 font-semibold last:pr-0',
                column.align === 'right' && 'text-right',
              )}
            >
              {column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup" className="block divide-y divide-ink-100 sm:table-row-group">
        {rows.map((row) => (
          <tr key={row.id} role="row" className="block space-y-1.5 py-4 sm:table-row sm:space-y-0">
            {columns.map((column, index) => {
              const titled = column.rowHeader && index === 0;
              const label = titled ? null : (
                <span aria-hidden="true" className="font-semibold text-ink-500 sm:hidden">
                  {column.label} :{' '}
                </span>
              );
              const cellClass = cn(
                'block align-top sm:table-cell sm:py-3 sm:pr-4 sm:last:pr-0',
                column.align === 'right' && 'sm:text-right',
              );
              return column.rowHeader ? (
                <th
                  key={column.key}
                  role="rowheader"
                  scope="row"
                  className={cn(cellClass, 'font-semibold text-ink-900')}
                >
                  {label}
                  {row.cells[column.key]}
                </th>
              ) : (
                <td key={column.key} role="cell" className={cellClass}>
                  {label}
                  {row.cells[column.key]}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
