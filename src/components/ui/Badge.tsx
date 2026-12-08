import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils/cn';

type Tone = 'neutral' | 'accent' | 'critical' | 'warning' | 'info' | 'pass';

const TONES: Record<Tone, string> = {
  neutral: 'bg-ink-50 text-ink-700 ring-ink-150',
  accent: 'bg-accent-50 text-accent-700 ring-accent-100',
  critical: 'bg-critical-50 text-critical-700 ring-critical-200',
  warning: 'bg-warning-50 text-warning-700 ring-warning-200',
  info: 'bg-info-50 text-info-700 ring-info-200',
  pass: 'bg-pass-50 text-pass-700 ring-pass-200',
};

export function Badge({
  tone = 'neutral',
  className,
  ...props
}: ComponentProps<'span'> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset',
        TONES[tone],
        className,
      )}
      {...props}
    />
  );
}
