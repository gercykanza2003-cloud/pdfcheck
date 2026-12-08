import type { Grade } from '@/lib/analysis/types';
import { cn } from '@/lib/utils/cn';

export const GRADE_COLORS: Record<Grade, { stroke: string; text: string; soft: string }> = {
  A: { stroke: 'stroke-pass-500', text: 'text-pass-700', soft: 'bg-pass-50 ring-pass-200' },
  B: { stroke: 'stroke-pass-500', text: 'text-pass-700', soft: 'bg-pass-50 ring-pass-200' },
  C: {
    stroke: 'stroke-warning-500',
    text: 'text-warning-700',
    soft: 'bg-warning-50 ring-warning-200',
  },
  D: {
    stroke: 'stroke-critical-500',
    text: 'text-critical-700',
    soft: 'bg-critical-50 ring-critical-200',
  },
  E: {
    stroke: 'stroke-critical-500',
    text: 'text-critical-700',
    soft: 'bg-critical-50 ring-critical-200',
  },
};

const RADIUS = 52;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function ScoreRing({
  score,
  grade,
  className,
}: {
  score: number;
  grade: Grade;
  className?: string;
}) {
  const offset = CIRCUMFERENCE * (1 - Math.min(100, Math.max(0, score)) / 100);
  return (
    <div className={cn('relative size-36 shrink-0', className)}>
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
        <circle
          cx="60"
          cy="60"
          r={RADIUS}
          fill="none"
          strokeWidth="10"
          className="stroke-ink-100"
        />
        <circle
          cx="60"
          cy="60"
          r={RADIUS}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={offset}
          className={cn(
            'transition-[stroke-dashoffset] duration-1000 ease-out',
            GRADE_COLORS[grade].stroke,
          )}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-4xl leading-none font-extrabold text-ink-900 tabular-nums">
          <span className="sr-only">Score de diagnostic : </span>
          {score}
        </span>
        <span className="mt-1 text-xs font-medium text-ink-500">sur 100</span>
      </div>
    </div>
  );
}
