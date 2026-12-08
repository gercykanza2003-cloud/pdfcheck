import {
  CircleCheck,
  CircleHelp,
  Minus,
  OctagonAlert,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import type { CheckStatus } from '@/lib/analysis/types';
import { fr } from '@/lib/i18n/fr';
import { cn } from '@/lib/utils/cn';

export const CHECK_STATUS_STYLES: Record<
  CheckStatus,
  { icon: LucideIcon; text: string; iconColor: string; soft: string; ring: string; border: string }
> = {
  problem: {
    icon: OctagonAlert,
    text: 'text-critical-700',
    iconColor: 'text-critical-500',
    soft: 'bg-critical-50',
    ring: 'ring-critical-200',
    border: 'border-l-critical-500',
  },
  warning: {
    icon: TriangleAlert,
    text: 'text-warning-700',
    iconColor: 'text-warning-500',
    soft: 'bg-warning-50',
    ring: 'ring-warning-200',
    border: 'border-l-warning-500',
  },
  unverified: {
    icon: CircleHelp,
    text: 'text-ink-700',
    iconColor: 'text-ink-500',
    soft: 'bg-ink-50',
    ring: 'ring-ink-200',
    border: 'border-l-ink-300',
  },
  passed: {
    icon: CircleCheck,
    text: 'text-pass-700',
    iconColor: 'text-pass-500',
    soft: 'bg-pass-50',
    ring: 'ring-pass-200',
    border: 'border-l-pass-500',
  },
  'not-applicable': {
    icon: Minus,
    text: 'text-ink-500',
    iconColor: 'text-ink-400',
    soft: 'bg-ink-25',
    ring: 'ring-ink-150',
    border: 'border-l-ink-200',
  },
};

/** Statut d'un contrôle : icône et libellé, jamais la couleur seule. */
export function CheckStatusBadge({
  status,
  className,
}: {
  status: CheckStatus;
  className?: string;
}) {
  const style = CHECK_STATUS_STYLES[status];
  const Icon = style.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset',
        style.soft,
        style.text,
        style.ring,
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {fr.checkStatuses[status].label}
    </span>
  );
}
