import Link from 'next/link';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'subtle';
type Size = 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-accent-600 text-white shadow-button hover:bg-accent-700 active:bg-accent-800 disabled:bg-accent-300',
  secondary:
    'border border-ink-200 bg-white text-ink-900 shadow-soft hover:border-ink-300 hover:bg-ink-25 active:bg-ink-50 disabled:text-ink-400',
  ghost: 'text-ink-700 hover:bg-ink-50 hover:text-ink-900 active:bg-ink-100 disabled:text-ink-400',
  subtle:
    'bg-accent-50 text-accent-700 hover:bg-accent-100 active:bg-accent-200 disabled:text-accent-300',
};

const SIZES: Record<Size, string> = {
  sm: 'h-9 gap-1.5 rounded-lg px-3 text-sm',
  md: 'h-11 gap-2 rounded-lg px-4.5 text-[0.9375rem]',
  lg: 'h-13 gap-2.5 rounded-xl px-6 text-base',
};

function buttonStyles({
  variant = 'primary',
  size = 'md',
  className,
}: { variant?: Variant; size?: Size; className?: string } = {}): string {
  return cn(
    'inline-flex shrink-0 items-center justify-center font-semibold whitespace-nowrap transition-[background-color,border-color,color,box-shadow,transform] duration-200 select-none',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600',
    'active:translate-y-px disabled:cursor-not-allowed disabled:shadow-none disabled:active:translate-y-0',
    '[&_svg]:size-[1.15em] [&_svg]:shrink-0',
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}

type ButtonProps = ComponentProps<'button'> & { variant?: Variant; size?: Size };

export function Button({ variant, size, className, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={buttonStyles({ variant, size, className })} {...props} />;
}

type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: Variant; size?: Size };

export function ButtonLink({ variant, size, className, ...props }: ButtonLinkProps) {
  return <Link className={buttonStyles({ variant, size, className })} {...props} />;
}
