import { cn } from '@/lib/utils/cn';

/** Vignette de document PDF (coin replié + étiquette). */
export function PdfFileIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 48" aria-hidden="true" className={cn('h-12 w-10 shrink-0', className)}>
      <path
        d="M6 1.5h19.5L38.5 14.5V43a3.5 3.5 0 0 1-3.5 3.5H6A3.5 3.5 0 0 1 2.5 43V5A3.5 3.5 0 0 1 6 1.5Z"
        fill="#fff"
        stroke="#DCE0EB"
      />
      <path
        d="M25.5 1.5V11a3.5 3.5 0 0 0 3.5 3.5h9.5"
        fill="#F6F7FB"
        stroke="#DCE0EB"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 21h17M8.5 25.5h21M8.5 30h13"
        stroke="#EEF0F6"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect x="0" y="33" width="24" height="11" rx="3" fill="#6D44EC" />
      <text
        x="12"
        y="41.2"
        textAnchor="middle"
        fontSize="7.5"
        fontWeight="700"
        fill="#fff"
        fontFamily="system-ui, sans-serif"
      >
        PDF
      </text>
    </svg>
  );
}
