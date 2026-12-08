import { cn } from '@/lib/utils/cn';

/** Logo PDFCheck : document à coin replié, coche de validation. */
function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn('size-8', className)}>
      <defs>
        <linearGradient
          id="pdfcheck-mark"
          x1="4"
          y1="2"
          x2="28"
          y2="30"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#8260F6" />
          <stop offset="1" stopColor="#5B34D2" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="28" height="28" rx="8" fill="url(#pdfcheck-mark)" />
      <path
        d="M10.5 8.5h7.2l4.8 4.8v9.2a1.5 1.5 0 0 1-1.5 1.5h-10.5A1.5 1.5 0 0 1 9 22.5v-12.5a1.5 1.5 0 0 1 1.5-1.5Z"
        fill="#fff"
        fillOpacity=".96"
      />
      <path
        d="M17.7 8.5v3.3a1.5 1.5 0 0 0 1.5 1.5h3.3"
        fill="none"
        stroke="#DAD0FF"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="m12.6 17.6 2.4 2.4 4.6-4.8"
        fill="none"
        stroke="#6D44EC"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      <span className="font-display text-lg font-bold tracking-tight text-ink-900">
        PDF<span className="text-accent-600">Check</span>
      </span>
    </span>
  );
}
