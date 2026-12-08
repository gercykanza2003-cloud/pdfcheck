import { rgb, type RGB } from 'pdf-lib';
import type { CheckStatus, Severity } from '@/lib/analysis/types';

function hex(value: string): RGB {
  const channel = (offset: number) => Number.parseInt(value.slice(offset, offset + 2), 16) / 255;
  return rgb(channel(1), channel(3), channel(5));
}

/** Couleurs du design system (src/app/globals.css). */
export const COLORS = {
  white: rgb(1, 1, 1),
  ink900: hex('#0b1433'),
  ink700: hex('#29345f'),
  ink600: hex('#434f7a'),
  ink500: hex('#5f6a91'),
  ink300: hex('#b8bed3'),
  ink200: hex('#dce0eb'),
  ink150: hex('#e7eaf2'),
  ink50: hex('#f6f7fb'),
  ink25: hex('#fafbfd'),
  accent50: hex('#f5f2ff'),
  accent100: hex('#ece6ff'),
  accent200: hex('#dad0ff'),
  accent600: hex('#6d44ec'),
  accent700: hex('#5b34d2'),
  critical50: hex('#fef3f2'),
  critical200: hex('#fecdca'),
  critical700: hex('#b42318'),
  warning50: hex('#fffaeb'),
  warning200: hex('#fedf89'),
  warning700: hex('#b54708'),
  info50: hex('#eff8ff'),
  info200: hex('#b2ddff'),
  info700: hex('#175cd3'),
  pass50: hex('#ecfdf3'),
  pass200: hex('#abefc6'),
  pass700: hex('#067647'),
} as const;

export interface Tone {
  text: RGB;
  background: RGB;
  border: RGB;
}

export const STATUS_TONES: Record<CheckStatus, Tone> = {
  problem: { text: COLORS.critical700, background: COLORS.critical50, border: COLORS.critical200 },
  warning: { text: COLORS.warning700, background: COLORS.warning50, border: COLORS.warning200 },
  unverified: { text: COLORS.ink700, background: COLORS.ink50, border: COLORS.ink200 },
  passed: { text: COLORS.pass700, background: COLORS.pass50, border: COLORS.pass200 },
  'not-applicable': { text: COLORS.ink500, background: COLORS.ink25, border: COLORS.ink150 },
};

export const SEVERITY_TONES: Record<Severity, Tone> = {
  critical: STATUS_TONES.problem,
  warning: STATUS_TONES.warning,
  unverified: STATUS_TONES.unverified,
  info: { text: COLORS.info700, background: COLORS.info50, border: COLORS.info200 },
  pass: STATUS_TONES.passed,
};
