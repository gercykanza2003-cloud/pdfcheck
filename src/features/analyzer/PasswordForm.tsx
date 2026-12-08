'use client';

import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import type { PasswordReason } from '@/lib/analysis/types';
import { fr } from '@/lib/i18n/fr';
import { cn } from '@/lib/utils/cn';

interface PasswordFormProps {
  reason: PasswordReason;
  onSubmit: (password: string) => void;
  /** Poursuivre sans mot de passe (rapport limité au format et à la structure). */
  onSkip: () => void;
}

export function PasswordForm({ reason, onSubmit, onSkip }: PasswordFormProps) {
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const inputId = useId();
  const messageId = useId();
  const incorrect = reason === 'incorrect';

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (password.length > 0) onSubmit(password);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-4 animate-scale-in rounded-xl border border-accent-100 bg-white p-4 text-left shadow-soft"
    >
      <div className="flex items-start gap-3">
        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-50 text-accent-700">
          <KeyRound className="size-4.5" aria-hidden="true" />
        </span>
        <div>
          <p
            id={messageId}
            className={cn('font-semibold', incorrect ? 'text-critical-700' : 'text-ink-900')}
          >
            {incorrect ? fr.password.incorrect : fr.password.required}
          </p>
          <p className="mt-0.5 text-sm text-ink-500">{fr.password.note}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <label htmlFor={inputId} className="sr-only">
          {fr.password.label}
        </label>
        <div className="relative flex-1">
          <input
            id={inputId}
            type={visible ? 'text' : 'password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="off"
            autoFocus
            aria-invalid={incorrect}
            aria-describedby={messageId}
            placeholder={fr.password.label}
            className={cn(
              // 16 px sur mobile : en dessous, Safari iOS zoome sur le champ à la saisie.
              'h-11 w-full rounded-lg border bg-white pr-11 pl-3.5 text-base text-ink-900 shadow-soft transition-[border-color,box-shadow] outline-none placeholder:text-ink-500 sm:text-[0.9375rem]',
              'focus:border-accent-500 focus:ring-4 focus:ring-accent-100',
              incorrect ? 'border-critical-200' : 'border-ink-200',
            )}
          />
          <button
            type="button"
            onClick={() => setVisible((current) => !current)}
            aria-label={visible ? fr.password.hide : fr.password.show}
            aria-pressed={visible}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-ink-500 hover:text-ink-900"
          >
            {visible ? (
              <EyeOff className="size-4.5" aria-hidden="true" />
            ) : (
              <Eye className="size-4.5" aria-hidden="true" />
            )}
          </button>
        </div>
        <Button type="submit" disabled={password.length === 0}>
          {fr.password.submit}
        </Button>
        <Button variant="ghost" onClick={onSkip}>
          {fr.password.skip}
        </Button>
      </div>
    </form>
  );
}
