'use client';

import { ArrowRight, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Logo } from '@/components/ui/Logo';
import { navigation } from '@/config/site';
import { fr } from '@/lib/i18n/fr';
import { cn } from '@/lib/utils/cn';

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  const [lastPathname, setLastPathname] = useState(pathname);

  // Referme le menu mobile à chaque changement de page.
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setOpen(false);
  }

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header
      className={cn(
        'sticky top-0 z-40 border-b transition-[background-color,border-color,box-shadow] duration-300 print:hidden',
        scrolled || open
          ? 'border-ink-150 bg-white/85 shadow-soft backdrop-blur-lg'
          : 'border-transparent bg-white/0',
      )}
    >
      <Container className="flex h-16 items-center justify-between gap-6">
        <Link href="/" aria-label={fr.a11y.home} className="rounded-lg">
          <Logo />
        </Link>

        <nav aria-label={fr.a11y.mainNavigation} className="hidden items-center gap-1 md:flex">
          {navigation.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-lg px-3 py-2 text-[0.9375rem] font-medium text-ink-600 transition-colors hover:bg-ink-50 hover:text-ink-900"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <ButtonLink href="/#analyser" size="sm" className="hidden sm:inline-flex">
            {fr.header.cta}
            <ArrowRight aria-hidden="true" />
          </ButtonLink>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="menu-mobile"
            aria-label={open ? fr.a11y.closeMenu : fr.a11y.openMenu}
            className="inline-flex size-10 items-center justify-center rounded-lg text-ink-700 transition-colors hover:bg-ink-50 md:hidden"
          >
            {open ? (
              <X className="size-5" aria-hidden="true" />
            ) : (
              <Menu className="size-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </Container>

      <div id="menu-mobile" hidden={!open} className="border-t border-ink-150 bg-white md:hidden">
        <Container className="flex animate-fade-in flex-col gap-1 py-3">
          {navigation.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-3 text-base font-medium text-ink-700 hover:bg-ink-50 hover:text-ink-900"
            >
              {item.label}
            </Link>
          ))}
          <ButtonLink href="/#analyser" onClick={() => setOpen(false)} className="mt-2">
            {fr.header.cta}
            <ArrowRight aria-hidden="true" />
          </ButtonLink>
        </Container>
      </div>
    </header>
  );
}
