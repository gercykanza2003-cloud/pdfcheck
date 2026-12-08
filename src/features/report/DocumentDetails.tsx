import { CircleCheck, CircleHelp, CircleX } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatName } from '@/lib/analysis/page-formats';
import type { PdfFacts } from '@/lib/analysis/types';
import { formatBytes, formatDateTime, formatNumber } from '@/lib/utils/format';

const FONT_TYPES: Record<string, string> = {
  Type1: 'Type 1',
  Type1C: 'Type 1 (CFF)',
  Type3: 'Type 3',
  TrueType: 'TrueType',
  OpenType: 'OpenType',
  CIDFontType0: 'CID (CFF)',
  CIDFontType0C: 'CID (CFF)',
  CIDFontType2: 'CID TrueType',
};

function YesNo({
  value,
  yes = 'Oui',
  no = 'Non',
}: {
  value: boolean | null;
  yes?: string;
  no?: string;
}) {
  if (value === null) {
    return (
      <span className="inline-flex items-center gap-1.5 font-normal text-ink-500">
        <CircleHelp className="size-4 text-ink-400" aria-hidden="true" />
        Non vérifié
      </span>
    );
  }
  return value ? (
    <span className="inline-flex items-center gap-1.5">
      <CircleCheck className="size-4 text-pass-500" aria-hidden="true" />
      {yes}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5">
      <CircleX className="size-4 text-ink-400" aria-hidden="true" />
      {no}
    </span>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 py-2.5">
      <dt className="text-ink-500">{label}</dt>
      <dd className="min-w-0 font-medium break-words text-ink-900">{children}</dd>
    </div>
  );
}

function pageFormats(facts: PdfFacts): string {
  const counts = new Map<string, number>();
  for (const page of facts.pages) {
    if (page.readable !== true || page.width <= 0) continue;
    const name = formatName(page.width, page.height);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => (counts.size > 1 ? `${name} (${count})` : name))
    .join(', ');
}

function languageName(tag: string | null): string | null {
  if (!tag) return null;
  try {
    return new Intl.DisplayNames(['fr'], { type: 'language' }).of(tag) ?? tag;
  } catch {
    return tag;
  }
}

const UNVERIFIED = <span className="font-normal text-ink-500">Non vérifié</span>;
const MISSING = <span className="font-normal text-ink-500">Non renseigné</span>;

export function DocumentDetails({ facts }: { facts: PdfFacts }) {
  const { document, file, fonts, analysis } = facts;
  const metadataKnown = Boolean(document && !document.unavailable.includes('metadata'));
  const value = (text: string | null | undefined) =>
    !metadataKnown ? UNVERIFIED : (text ?? MISSING);
  const textPages = facts.pages.filter((page) => page.text);
  const words = textPages.reduce((total, page) => total + (page.text?.wordCount ?? 0), 0);
  const linkCount = facts.pages.reduce((total, page) => {
    const links = page.annotations?.links;
    return (
      total +
      (links
        ? links.web.length +
          links.email.length +
          links.phone.length +
          links.internal +
          links.unsafe.length
        : 0)
    );
  }, 0);
  const imageCount = facts.pages.reduce(
    (total, page) => total + (page.content?.images.length ?? 0),
    0,
  );
  const tagged = document
    ? document.marked || facts.pages.some((page) => page.structure !== null)
    : null;
  const protection =
    facts.access === 'password-required'
      ? 'Mot de passe requis (non fourni)'
      : facts.passwordUsed
        ? 'Mot de passe d’ouverture (déverrouillé)'
        : document?.encrypted
          ? `Chiffré, sans mot de passe d’ouverture${document.encryptionFilter ? ` (${document.encryptionFilter})` : ''}`
          : document
            ? 'Aucune'
            : null;

  return (
    <section
      aria-labelledby="details-title"
      className="break-inside-avoid rounded-xl border border-ink-150 bg-white p-5 shadow-soft sm:p-6"
    >
      <h2 id="details-title" className="font-sans text-base font-semibold">
        Informations du document
      </h2>
      <dl className="mt-3 divide-y divide-ink-100 text-sm">
        <Row label="Format réel">
          PDF {facts.raw.headerVersion ?? ''}
          {file.extension && file.extension !== 'pdf' ? (
            <span className="block text-xs font-normal text-ink-500">
              extension « .{file.extension} »
            </span>
          ) : null}
        </Row>
        <Row label="Pages">{document ? formatNumber(document.pageCount) : UNVERIFIED}</Row>
        <Row label="Taille">{formatBytes(file.size)}</Row>
        <Row label="Protection">{protection ?? UNVERIFIED}</Row>
        <Row label="Titre">{value(document?.info.title ?? document?.xmp.title)}</Row>
        <Row label="Auteur">
          {value(document?.info.author ?? document?.xmp.creators.join(', ') ?? null)}
        </Row>
        <Row label="Langue">{value(languageName(document?.language ?? null))}</Row>
        <Row label="Texte extrait">
          {textPages.length > 0 ? `${formatNumber(words)} mots` : UNVERIFIED}
        </Row>
        <Row label="Liens">
          {facts.pages.some((page) => page.annotations) ? formatNumber(linkCount) : UNVERIFIED}
        </Row>
        {document?.info.subject ? <Row label="Sujet">{document.info.subject}</Row> : null}
        <Row label="Application">{value(document?.info.creator)}</Row>
        <Row label="Producteur PDF">{value(document?.info.producer)}</Row>
        <Row label="Créé le">{value(formatDateTime(document?.info.creationDate ?? null))}</Row>
        <Row label="Modifié le">
          {value(formatDateTime(document?.info.modificationDate ?? null))}
        </Row>
        <Row label="Format">{document ? pageFormats(facts) || UNVERIFIED : UNVERIFIED}</Row>
        <Row label="Balisé">
          <YesNo value={tagged} />
        </Row>
        <Row label="Web rapide">
          <YesNo value={metadataKnown ? (document?.linearized ?? null) : null} />
        </Row>
        <Row label="Images analysées">
          {facts.pages.some((page) => page.content) ? formatNumber(imageCount) : UNVERIFIED}
        </Row>
        <Row label="Fichiers joints">
          {document && !document.unavailable.includes('attachments')
            ? formatNumber(document.attachments.length)
            : UNVERIFIED}
        </Row>
      </dl>

      {fonts.length > 0 ? (
        <details className="group mt-3 border-t border-ink-100 pt-3 text-sm">
          <summary className="flex list-none items-center justify-between font-medium text-ink-900 hover:text-accent-700">
            Polices ({fonts.length})
            <span className="text-xs text-accent-700 group-open:hidden">Afficher</span>
            <span className="hidden text-xs text-accent-700 group-open:inline">Masquer</span>
          </summary>
          <ul className="mt-3 space-y-2">
            {fonts.map((font) => (
              <li key={font.id} className="flex items-start justify-between gap-3">
                <span className="min-w-0 break-words text-ink-800">
                  {font.name}
                  <span className="block text-xs text-ink-500">
                    {(font.type && FONT_TYPES[font.type]) ?? font.type ?? 'Type inconnu'}
                    {font.subset ? ' · sous-ensemble' : ''}
                  </span>
                </span>
                <span
                  className={
                    font.embedded || font.isType3
                      ? 'shrink-0 text-xs font-semibold text-pass-700'
                      : 'shrink-0 text-xs font-semibold text-warning-700'
                  }
                >
                  {font.embedded || font.isType3 ? 'Incorporée' : 'Non incorporée'}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <div className="mt-4 border-t border-ink-100 pt-4 text-xs leading-relaxed text-ink-500">
        {file.sha256 ? (
          <p>
            <span className="font-semibold text-ink-700">SHA-256&nbsp;: </span>
            <span className="font-mono break-all">{file.sha256}</span>
          </p>
        ) : null}
        <p className="mt-2">
          Analyse en{' '}
          {Math.max(0.1, analysis.durationMs / 1000).toLocaleString('fr-FR', {
            maximumFractionDigits: 1,
          })}
          &nbsp;s · moteur v{analysis.engineVersion} · PDF.js
        </p>
      </div>
    </section>
  );
}
