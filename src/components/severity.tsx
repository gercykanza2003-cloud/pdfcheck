import {
  CircleCheck,
  CircleHelp,
  Info,
  OctagonAlert,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import type { Severity } from '@/lib/analysis/types';
import { fr } from '@/lib/i18n/fr';
import { cn } from '@/lib/utils/cn';

const SEVERITY_STYLES: Record<
  Severity,
  { icon: LucideIcon; text: string; iconColor: string; soft: string; ring: string; bar: string }
> = {
  critical: {
    icon: OctagonAlert,
    text: 'text-critical-700',
    iconColor: 'text-critical-500',
    soft: 'bg-critical-50',
    ring: 'ring-critical-200',
    bar: 'bg-critical-500',
  },
  warning: {
    icon: TriangleAlert,
    text: 'text-warning-700',
    iconColor: 'text-warning-500',
    soft: 'bg-warning-50',
    ring: 'ring-warning-200',
    bar: 'bg-warning-500',
  },
  unverified: {
    icon: CircleHelp,
    text: 'text-ink-700',
    iconColor: 'text-ink-500',
    soft: 'bg-ink-50',
    ring: 'ring-ink-200',
    bar: 'bg-ink-400',
  },
  info: {
    icon: Info,
    text: 'text-info-700',
    iconColor: 'text-info-500',
    soft: 'bg-info-50',
    ring: 'ring-info-200',
    bar: 'bg-info-500',
  },
  pass: {
    icon: CircleCheck,
    text: 'text-pass-700',
    iconColor: 'text-pass-500',
    soft: 'bg-pass-50',
    ring: 'ring-pass-200',
    bar: 'bg-pass-500',
  },
};

/** Pastille de sévérité : icône + libellé (jamais la couleur seule). */
export function SeverityBadge({ severity, className }: { severity: Severity; className?: string }) {
  const style = SEVERITY_STYLES[severity];
  const Icon = style.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset',
        style.soft,
        style.text,
        style.ring,
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {fr.severities[severity].label}
    </span>
  );
}
