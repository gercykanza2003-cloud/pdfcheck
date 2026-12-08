import { cn } from '@/lib/utils/cn';

interface ProgressBarProps {
  /** Avancement entre 0 et 1. */
  value: number;
  label: string;
  valueText?: string;
  className?: string;
}

export function ProgressBar({ value, label, valueText, className }: ProgressBarProps) {
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={valueText ?? `${percent} %`}
      className={cn('relative h-2 w-full overflow-hidden rounded-full bg-ink-100', className)}
    >
      <div
        className="relative h-full overflow-hidden rounded-full bg-linear-to-r from-accent-600 to-accent-400 transition-[width] duration-300 ease-out"
        style={{ width: `${Math.max(percent, 2)}%` }}
      >
        <span className="absolute inset-0 animate-shimmer bg-linear-to-r from-transparent via-white/35 to-transparent" />
      </div>
    </div>
  );
}
