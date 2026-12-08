import { LineCapStyle, type PDFPage } from 'pdf-lib';
import { getCategory } from '@/lib/analysis/catalog';
import {
  batchUnverified,
  checksByDomain,
  groupCheckResults,
  RESULT_GROUPS,
  type UnverifiedBatch,
} from '@/lib/analysis/report/grouping';
import type { CheckResult, CheckStatus, Finding, Report, ResultGroup } from '@/lib/analysis/types';
import { fr } from '@/lib/i18n/fr';
import {
  formatPenalty,
  reportVerdict,
  SCORE_METHOD,
  scoreFormula,
  scoreStatement,
} from '@/lib/i18n/report-text';
import {
  formatBytes,
  formatDateTime,
  formatNumber,
  formatPageList,
  plural,
} from '@/lib/utils/format';
import { COLORS, SEVERITY_TONES, STATUS_TONES } from './theme';
import {
  CONTENT_WIDTH,
  createTicker,
  MARGIN,
  PAGE,
  type ParagraphOptions,
  type PdfWriter,
  type TextStyle,
} from './writer';

const BODY: ParagraphOptions = { size: 9.5, color: COLORS.ink700 };
const SMALL: ParagraphOptions = { size: 8.5, color: COLORS.ink600 };
const MUTED: ParagraphOptions = { size: 8, color: COLORS.ink500 };
const USABLE_HEIGHT = PAGE.height - MARGIN.top - MARGIN.bottom;

// --- Éléments communs ----------------------------------------------------------------------------

function drawLogo(page: PDFPage, x: number, top: number): void {
  const scale = 0.78;
  page.drawSvgPath('M10 2 H22 Q30 2 30 10 V22 Q30 30 22 30 H10 Q2 30 2 22 V10 Q2 2 10 2 Z', {
    x,
    y: top,
    scale,
    color: COLORS.accent600,
  });
  page.drawSvgPath(
    'M10.5 8.5h7.2l4.8 4.8v9.2a1.5 1.5 0 0 1-1.5 1.5h-10.5A1.5 1.5 0 0 1 9 22.5v-12.5a1.5 1.5 0 0 1 1.5-1.5Z',
    { x, y: top, scale, color: COLORS.white },
  );
  page.drawSvgPath('M17.7 8.5v3.3a1.5 1.5 0 0 0 1.5 1.5h3.3', {
    x,
    y: top,
    scale,
    borderColor: COLORS.accent200,
    borderWidth: 1.2,
  });
  page.drawSvgPath('M12.6 17.6 L15 20 L19.6 15.2', {
    x,
    y: top,
    scale,
    borderColor: COLORS.accent600,
    borderWidth: 2,
    borderLineCap: LineCapStyle.Round,
  });
}

/** Titre de section ; `keep` : hauteur minimale à garder sur la même page que le titre. */
function sectionTitle(w: PdfWriter, title: string, keep = 90): void {
  if (w.y < PAGE.height - MARGIN.top) w.space(24);
  w.ensure(Math.min(keep, USABLE_HEIGHT));
  w.bookmark(title);
  w.paragraph(title, { type: 'H2', weight: 'bold', size: 14, color: COLORS.ink900, leading: 1.3 });
  w.rule(w.y - 2, COLORS.ink150);
  w.space(12);
}

/** Pastille de statut alignée à droite ; renvoie sa largeur. */
function statusChip(w: PdfWriter, status: CheckStatus, right: number, top: number): number {
  const tone = STATUS_TONES[status];
  const label = fr.checkStatuses[status].label;
  const style: TextStyle = { weight: 'semibold', size: 7.5, color: tone.text, leading: 1.6 };
  const width = w.measure(label, 'semibold', 7.5) + 14;
  const height = w.lineHeight(style);
  w.box(right - width, top, width, height, {
    color: tone.background,
    border: tone.border,
    radius: 4,
  });
  w.element('P', () => w.drawLine(label, right - width + 7, top, style));
  return width;
}

/** Bloc de recommandation sur fond teinté, gardé d'un seul tenant. */
function advice(w: PdfWriter, text: string, indent = 0): void {
  const width = CONTENT_WIDTH - indent;
  const label: TextStyle = { weight: 'semibold', size: 7.5, color: COLORS.accent700, leading: 1.4 };
  const body: ParagraphOptions = { size: 9, color: COLORS.ink700, leading: 1.45 };
  const lines = w.wrap(w.clean(text), 'regular', 9, width - 22);
  const height = 8 + w.lineHeight(label) + lines.length * w.lineHeight(body) + 8;
  w.ensure(Math.min(height, USABLE_HEIGHT));
  const x = MARGIN.left + indent;
  if (height <= w.available) {
    w.box(x, w.y, width, height, { color: COLORS.accent50, border: COLORS.accent100, radius: 5 });
  }
  w.space(8);
  w.element('P', () => {
    w.drawLine('RECOMMANDATION', x + 11, w.y, label);
    w.space(w.lineHeight(label));
    for (const line of lines) {
      w.ensure(w.lineHeight(body));
      w.drawLine(line, x + 11, w.y, body);
      w.space(w.lineHeight(body));
    }
  });
  w.space(8);
}

function findingBody(w: PdfWriter, finding: Finding, indent = 0): void {
  const x = MARGIN.left + indent;
  const width = CONTENT_WIDTH - indent;
  w.space(2);
  w.paragraph(finding.message, { ...BODY, x, width });
  if (finding.pages && finding.pages.length > 0) {
    w.space(3);
    w.paragraph(
      `${finding.pages.length > 1 ? 'Pages concernées' : 'Page concernée'} : ${formatPageList(finding.pages, 20)}`,
      { ...SMALL, x, width },
    );
  }
  for (const detail of finding.details ?? []) {
    w.space(2);
    w.paragraph(`• ${detail}`, { ...SMALL, x: x + 6, width: width - 6 });
  }
  if (finding.recommendation) {
    w.space(6);
    advice(w, finding.recommendation, indent);
  }
}

/** Hauteur approximative d'un bloc de contrôle, pour éviter de le couper inutilement. */
function estimateCheckHeight(w: PdfWriter, check: CheckResult): number {
  const [primary] = check.findings;
  if (!primary) return 0;
  return (
    36 +
    w.measureParagraph(primary.title, { weight: 'semibold', size: 10 }) +
    w.measureParagraph(primary.message, BODY) +
    (primary.recommendation ? 30 + w.measureParagraph(primary.recommendation, { size: 9 }) : 0)
  );
}

function checkHeader(w: PdfWriter, check: CheckResult, meta: string, compact: boolean): void {
  const top = w.y;
  const chipWidth = statusChipWidth(w, check.status);
  const nameStyle: ParagraphOptions = {
    type: 'H3',
    weight: 'semibold',
    size: compact ? 9.5 : 11,
    color: COLORS.ink900,
    leading: 1.35,
    width: CONTENT_WIDTH - chipWidth - 12,
  };
  w.paragraph(check.label, nameStyle);
  const afterName = w.y;
  statusChip(w, check.status, MARGIN.left + CONTENT_WIDTH, top);
  w.y = Math.min(afterName, top - 14);
  w.paragraph(meta, { ...MUTED, width: CONTENT_WIDTH - chipWidth - 12 });
}

function statusChipWidth(w: PdfWriter, status: CheckStatus): number {
  return w.measure(fr.checkStatuses[status].label, 'semibold', 7.5) + 14;
}

function checkBlock(w: PdfWriter, check: CheckResult, showPenalty: boolean): void {
  const [primary, ...others] = check.findings;
  if (!primary) return;
  w.ensure(Math.min(estimateCheckHeight(w, check), USABLE_HEIGHT));
  const meta = [
    getCategory(check.category).label,
    `poids ${check.weight.toLocaleString('fr-FR')}`,
    ...(showPenalty && check.penalty > 0
      ? [`${formatPenalty(check.penalty)} points au score`]
      : []),
    ...(check.findings.some((finding) => finding.heuristic) ? ['détection heuristique'] : []),
  ].join(' · ');
  checkHeader(w, check, meta, false);
  w.space(5);
  w.paragraph(primary.title, {
    weight: 'semibold',
    size: 10,
    color: COLORS.ink900,
    keepWithNext: 20,
  });
  findingBody(w, primary);

  for (const finding of others) {
    w.space(8);
    const tone = SEVERITY_TONES[finding.severity];
    w.paragraph(`${fr.severities[finding.severity].label} · ${finding.title}`, {
      weight: 'semibold',
      size: 9.5,
      color: tone.text,
      x: MARGIN.left + 10,
      width: CONTENT_WIDTH - 10,
      keepWithNext: 20,
    });
    findingBody(w, finding, 10);
  }
  w.space(10);
  w.rule(w.y, COLORS.ink150);
  w.space(12);
}

function unverifiedBatchBlock(w: PdfWriter, batch: UnverifiedBatch): void {
  const names = `Contrôles concernés : ${batch.checks.map((check) => check.label).join(', ')}.`;
  w.ensure(
    Math.min(
      60 + w.measureParagraph(batch.finding.message, BODY) + w.measureParagraph(names, SMALL),
      USABLE_HEIGHT,
    ),
  );
  const top = w.y;
  const chipWidth = statusChipWidth(w, 'unverified');
  w.paragraph(
    `${plural(batch.checks.length, 'contrôle non vérifié', 'contrôles non vérifiés')} pour la même raison`,
    {
      type: 'H3',
      weight: 'semibold',
      size: 11,
      color: COLORS.ink900,
      leading: 1.35,
      width: CONTENT_WIDTH - chipWidth - 12,
    },
  );
  const afterTitle = w.y;
  statusChip(w, 'unverified', MARGIN.left + CONTENT_WIDTH, top);
  w.y = Math.min(afterTitle, top - 14);
  w.space(4);
  w.paragraph(batch.finding.message, BODY);
  w.space(4);
  w.paragraph(names, SMALL);
  if (batch.finding.recommendation) {
    w.space(6);
    advice(w, batch.finding.recommendation);
  }
  w.space(10);
  w.rule(w.y, COLORS.ink150);
  w.space(12);
}

function passedBlock(w: PdfWriter, check: CheckResult): void {
  w.ensure(44);
  checkHeader(w, check, getCategory(check.category).label, true);
  for (const finding of check.findings) {
    w.space(2);
    w.paragraph(finding.message ? `${finding.title} — ${finding.message}` : finding.title, SMALL);
    if (finding.details && finding.details.length > 0) {
      w.paragraph(finding.details.join(' · '), MUTED);
    }
  }
  const recommendations = [
    ...new Set(
      check.findings.flatMap((finding) => (finding.recommendation ? [finding.recommendation] : [])),
    ),
  ];
  w.space(2);
  w.paragraph(
    `Recommandation : ${recommendations.length > 0 ? recommendations.join(' ') : 'aucune correction nécessaire.'}`,
    MUTED,
  );
  w.space(7);
  w.rule(w.y, COLORS.ink150, MARGIN.left, CONTENT_WIDTH, 0.5);
  w.space(8);
}

interface Column {
  label: string;
  width: number;
  align?: 'left' | 'right';
}

interface Cell {
  text: string;
  weight?: 'regular' | 'semibold';
  color?: TextStyle['color'];
}

/** Tableau balisé (Table, TR, TH, TD) ; l'en-tête est répété en artefact sur les pages suivantes. */
async function table(
  w: PdfWriter,
  columns: readonly Column[],
  rows: readonly Cell[][],
  caption: string,
  tick: () => Promise<void>,
): Promise<void> {
  const size = 8.5;
  const style: TextStyle = { size, leading: 1.35 };
  const lineHeight = w.lineHeight(style);
  const padX = 5;
  const padY = 4;
  const headStyle: TextStyle = {
    weight: 'semibold',
    size: 7.5,
    color: COLORS.ink600,
    leading: 1.35,
  };
  const headHeight = w.lineHeight(headStyle) + padY * 2;

  const header = (tagged: boolean) => {
    const top = w.y;
    w.box(MARGIN.left, top, CONTENT_WIDTH, headHeight, { color: COLORS.ink50 });
    const drawCells = () => {
      let x = MARGIN.left;
      for (const column of columns) {
        const label = w.clean(column.label.toUpperCase());
        const textX =
          column.align === 'right'
            ? x + column.width - padX - w.measure(label, 'semibold', 7.5)
            : x + padX;
        if (tagged) {
          w.element('TH', () => w.drawLine(label, textX, top - padY, headStyle), {
            O: 'Table',
            Scope: 'Column',
          });
        } else {
          w.decorText(label, textX, top - padY, headStyle);
        }
        x += column.width;
      }
    };
    if (tagged) w.element('TR', drawCells);
    else drawCells();
    w.y = top - headHeight;
  };

  w.paragraph(caption, { weight: 'semibold', size: 9.5, color: COLORS.ink900, keepWithNext: 60 });
  w.space(4);
  await w.elementAsync('Table', async () => {
    w.ensure(headHeight + lineHeight + padY * 2);
    header(true);
    for (const [rowIndex, row] of rows.entries()) {
      const lines = row.map((cell, index) =>
        w.wrap(
          w.clean(cell.text),
          cell.weight ?? 'regular',
          size,
          (columns[index]?.width ?? 0) - padX * 2,
        ),
      );
      const height =
        Math.max(...lines.map((cellLines) => cellLines.length)) * lineHeight + padY * 2;
      if (w.available < height) {
        w.addPage();
        header(false);
      }
      const top = w.y;
      if (rowIndex % 2 === 1)
        w.box(MARGIN.left, top, CONTENT_WIDTH, height, { color: COLORS.ink25 });
      w.element('TR', () => {
        let x = MARGIN.left;
        row.forEach((cell, index) => {
          const column = columns[index];
          if (!column) return;
          const cellStyle: TextStyle = {
            ...style,
            weight: cell.weight ?? 'regular',
            color: cell.color ?? COLORS.ink700,
          };
          w.element('TD', () => {
            (lines[index] ?? []).forEach((line, lineIndex) => {
              const textX =
                column.align === 'right'
                  ? x + column.width - padX - w.measure(line, cellStyle.weight ?? 'regular', size)
                  : x + padX;
              if (line) w.drawLine(line, textX, top - padY - lineIndex * lineHeight, cellStyle);
            });
          });
          x += column.width;
        });
      });
      w.y = top - height;
      w.rule(w.y, COLORS.ink150, MARGIN.left, CONTENT_WIDTH, 0.5);
      await tick();
    }
  });
}

// --- Sections ------------------------------------------------------------------------------------

function header(w: PdfWriter, report: Report, generatedAt: Date): void {
  const top = w.y + 8;
  w.artifact(() => drawLogo(w.page, MARGIN.left, top));
  const brand: TextStyle = { weight: 'bold', size: 15, leading: 1.2 };
  w.element('P', () => {
    w.drawLine('PDF', MARGIN.left + 32, top - 2, { ...brand, color: COLORS.ink900 });
    w.drawLine('Check', MARGIN.left + 32 + w.measure('PDF', 'bold', 15), top - 2, {
      ...brand,
      color: COLORS.accent600,
    });
  });
  const generated = `Généré le ${formatDateTime(generatedAt.toISOString()) ?? '—'}`;
  w.y = top;
  w.paragraph('Rapport de diagnostic PDF', {
    weight: 'semibold',
    size: 9,
    color: COLORS.ink700,
    align: 'right',
    leading: 1.4,
  });
  w.paragraph(generated, { ...MUTED, align: 'right' });
  w.y = top - 46;
  w.rule(w.y, COLORS.ink150);
  w.space(22);
  w.paragraph('Rapport de diagnostic', {
    type: 'H1',
    weight: 'bold',
    size: 22,
    color: COLORS.ink900,
    leading: 1.2,
  });
  w.space(4);
  w.paragraph(report.file.name, {
    weight: 'semibold',
    size: 12.5,
    color: COLORS.accent700,
    leading: 1.35,
  });
  w.space(6);
  w.paragraph(
    'Diagnostic technique réalisé localement, dans le navigateur, par PDFCheck. Ce rapport distingue les problèmes détectés, les avertissements et les informations, puis précise les limites du diagnostic.',
    { size: 9, color: COLORS.ink600 },
  );
}

function documentSection(w: PdfWriter, report: Report): void {
  sectionTitle(w, 'Document analysé');
  const { facts } = report;
  const version = facts.document?.pdfVersion ?? facts.raw.headerVersion;
  const access: Record<Report['access'], string> = {
    opened: 'Ouvert et analysé',
    'password-required': 'Protégé par un mot de passe : contenu non analysé',
    unreadable: 'Illisible : le document n’a pas pu être ouvert',
  };
  const rows: Array<[string, string]> = [
    ['Nom du fichier', report.file.name],
    ['Taille', `${formatBytes(report.file.size)} (${formatNumber(report.file.size)} octets)`],
    ['Nombre de pages', facts.document ? formatNumber(facts.document.pageCount) : 'Non vérifié'],
    ['Version PDF', version ?? 'Non déterminée'],
    ['Accès au contenu', access[report.access]],
    ['Date de l’analyse', formatDateTime(report.generatedAt) ?? '—'],
    ['Empreinte SHA-256', report.file.sha256 ?? 'Non calculée'],
    ['Moteur d’analyse', `PDFCheck ${report.engineVersion}, PDF.js`],
  ];
  const labelWidth = 128;
  const labelStyle: TextStyle = { size: 8.5, color: COLORS.ink500, leading: 1.4 };
  const valueStyle: TextStyle = { weight: 'semibold', size: 9, color: COLORS.ink900, leading: 1.4 };
  w.element('Table', () => {
    for (const [label, value] of rows) {
      const valueLines = w.wrap(w.clean(value), 'semibold', 9, CONTENT_WIDTH - labelWidth - 4);
      const height = valueLines.length * w.lineHeight(valueStyle) + 9;
      w.ensure(height);
      const top = w.y;
      w.element('TR', () => {
        w.element('TH', () => w.drawLine(w.clean(label), MARGIN.left, top - 4.5, labelStyle), {
          O: 'Table',
          Scope: 'Row',
        });
        w.element('TD', () =>
          valueLines.forEach((line, index) =>
            w.drawLine(
              line,
              MARGIN.left + labelWidth,
              top - 4.5 - index * w.lineHeight(valueStyle),
              valueStyle,
            ),
          ),
        );
      });
      w.y = top - height;
      w.rule(w.y, COLORS.ink150, MARGIN.left, CONTENT_WIDTH, 0.5);
    }
  });
}

function summarySection(w: PdfWriter, report: Report): void {
  sectionTitle(w, 'Synthèse');
  const { score, grade, checks, executed } = report.summary;

  const scoreWidth = 150;
  const textX = MARGIN.left + scoreWidth + 18;
  const textWidth = CONTENT_WIDTH - scoreWidth - 36;
  const verdictStyle: TextStyle = {
    weight: 'semibold',
    size: 11.5,
    color: COLORS.ink900,
    leading: 1.35,
  };
  const statementStyle: TextStyle = { size: 8.5, color: COLORS.ink600, leading: 1.45 };
  const verdictLines = w.wrap(w.clean(reportVerdict(report)), 'semibold', 11.5, textWidth);
  const statementLines = w.wrap(w.clean(scoreStatement(report)), 'regular', 8.5, textWidth);
  const textHeight =
    verdictLines.length * w.lineHeight(verdictStyle) +
    6 +
    statementLines.length * w.lineHeight(statementStyle);
  const height = Math.max(104, textHeight + 32);
  w.ensure(height);
  const top = w.y;
  w.box(MARGIN.left, top, CONTENT_WIDTH, height, {
    color: COLORS.accent50,
    border: COLORS.accent100,
    radius: 8,
  });

  const x = MARGIN.left + 18;
  const label: TextStyle = { weight: 'semibold', size: 7.5, color: COLORS.ink500, leading: 1.4 };
  w.element('P', () => {
    w.drawLine('SCORE DE DIAGNOSTIC', x, top - 16, label);
    if (score !== null && grade !== null) {
      const big: TextStyle = { weight: 'bold', size: 34, color: COLORS.ink900, leading: 1.1 };
      const value = String(score);
      w.drawLine(value, x, top - 30, big);
      w.drawLine('/100', x + w.measure(value, 'bold', 34) + 3, top - 46, {
        weight: 'semibold',
        size: 12,
        color: COLORS.ink500,
        leading: 1.2,
      });
      const tone =
        score >= 75
          ? STATUS_TONES.passed
          : score >= 60
            ? STATUS_TONES.warning
            : STATUS_TONES.problem;
      w.drawLine(`Note ${grade} · ${fr.grades[grade]}`, x, top - 74, {
        weight: 'semibold',
        size: 9.5,
        color: tone.text,
        leading: 1.4,
      });
    } else {
      w.drawLine('Non calculé', x, top - 32, {
        weight: 'bold',
        size: 17,
        color: COLORS.ink700,
        leading: 1.2,
      });
      w.drawLine('Analyse partielle', x, top - 58, {
        weight: 'semibold',
        size: 9.5,
        color: COLORS.ink600,
      });
    }
  });

  const textTop = top - (height - textHeight) / 2;
  w.element('P', () =>
    verdictLines.forEach((line, index) =>
      w.drawLine(line, textX, textTop - index * w.lineHeight(verdictStyle), verdictStyle),
    ),
  );
  const statementTop = textTop - verdictLines.length * w.lineHeight(verdictStyle) - 6;
  w.element('P', () =>
    statementLines.forEach((line, index) =>
      w.drawLine(line, textX, statementTop - index * w.lineHeight(statementStyle), statementStyle),
    ),
  );
  w.y = top - height - 12;

  // Compteurs par statut.
  const statuses: readonly CheckStatus[] = [
    'passed',
    'warning',
    'problem',
    'unverified',
    'not-applicable',
  ];
  const gap = 7;
  const boxWidth = (CONTENT_WIDTH - gap * (statuses.length - 1)) / statuses.length;
  const labelStyle: TextStyle = { weight: 'semibold', size: 7.5, leading: 1.3 };
  const boxHeight = 58;
  w.ensure(boxHeight);
  const countersTop = w.y;
  statuses.forEach((status, index) => {
    const tone = STATUS_TONES[status];
    const boxX = MARGIN.left + index * (boxWidth + gap);
    w.box(boxX, countersTop, boxWidth, boxHeight, {
      color: tone.background,
      border: tone.border,
      radius: 6,
    });
    const labelLines = w.wrap(
      w.clean(fr.checkStatuses[status].counter),
      'semibold',
      7.5,
      boxWidth - 18,
    );
    w.element('P', () => {
      w.drawLine(formatNumber(checks[status]), boxX + 9, countersTop - 7, {
        weight: 'bold',
        size: 17,
        color: COLORS.ink900,
        leading: 1.2,
      });
      labelLines.forEach((line, lineIndex) =>
        w.drawLine(line, boxX + 9, countersTop - 30 - lineIndex * w.lineHeight(labelStyle), {
          ...labelStyle,
          color: tone.text,
        }),
      );
    });
  });
  w.y = countersTop - boxHeight - 10;
  w.paragraph(
    `${plural(executed, 'contrôle exécuté', 'contrôles exécutés')} sur ${formatNumber(report.checks.length)}. Les contrôles non applicables (aucun élément concerné dans ce document) ne comptent pas dans le score.`,
    SMALL,
  );
}

async function groupSection(
  w: PdfWriter,
  group: ResultGroup,
  checks: readonly CheckResult[],
  showPenalty: boolean,
  tick: () => Promise<void>,
): Promise<void> {
  sectionTitle(w, `${fr.resultGroups[group].label} (${formatNumber(checks.length)})`);
  w.paragraph(fr.resultGroups[group].description, { size: 9, color: COLORS.ink600 });
  w.space(12);
  if (checks.length === 0) {
    w.paragraph(fr.resultGroups[group].empty, { ...BODY, color: COLORS.ink600 });
    return;
  }
  if (group !== 'information') {
    for (const check of checks) {
      checkBlock(w, check, showPenalty);
      await tick();
    }
    return;
  }
  const unverified = checks.filter((check) => check.status === 'unverified');
  const passed = checks.filter((check) => check.status === 'passed');
  if (unverified.length > 0) {
    w.paragraph(`${fr.checkStatuses.unverified.counter} (${formatNumber(unverified.length)})`, {
      type: 'H3',
      weight: 'semibold',
      size: 10.5,
      color: COLORS.ink900,
      keepWithNext: 60,
    });
    w.space(8);
    const { batches, others } = batchUnverified(unverified);
    for (const batch of batches) unverifiedBatchBlock(w, batch);
    for (const check of others) {
      checkBlock(w, check, showPenalty);
      await tick();
    }
  }
  if (passed.length > 0) {
    w.space(4);
    w.paragraph(`${fr.checkStatuses.passed.counter} (${formatNumber(passed.length)})`, {
      type: 'H3',
      weight: 'semibold',
      size: 10.5,
      color: COLORS.ink900,
      keepWithNext: 60,
    });
    w.space(8);
    for (const check of passed) {
      passedBlock(w, check);
      await tick();
    }
  }
}

async function checksSection(
  w: PdfWriter,
  report: Report,
  tick: () => Promise<void>,
): Promise<void> {
  sectionTitle(w, 'Contrôles effectués et grille de calcul');
  const scored = report.summary.score !== null;
  w.paragraph(SCORE_METHOD, { size: 9, color: COLORS.ink600 });
  w.space(12);
  const columns: Column[] = scored
    ? [
        { label: 'Contrôle', width: 168 },
        { label: 'Domaine', width: 104 },
        { label: 'Poids', width: 42, align: 'right' },
        { label: 'Statut', width: 103 },
        { label: 'Points retirés', width: CONTENT_WIDTH - 417, align: 'right' },
      ]
    : [
        { label: 'Contrôle', width: 205 },
        { label: 'Domaine', width: 130 },
        { label: 'Poids', width: 50, align: 'right' },
        { label: 'Statut', width: CONTENT_WIDTH - 385 },
      ];
  const rows = checksByDomain(report.checks).map((check): Cell[] => {
    const tone = STATUS_TONES[check.status];
    const cells: Cell[] = [
      { text: check.label, weight: 'semibold', color: COLORS.ink900 },
      { text: getCategory(check.category).label },
      { text: check.weight.toLocaleString('fr-FR') },
      { text: fr.checkStatuses[check.status].label, weight: 'semibold', color: tone.text },
    ];
    if (scored) {
      cells.push({
        text: check.status === 'not-applicable' ? '—' : formatPenalty(check.penalty),
        weight: 'semibold',
        color: COLORS.ink900,
      });
    }
    return cells;
  });
  await table(
    w,
    columns,
    rows,
    `Les ${formatNumber(report.checks.length)} contrôles de PDFCheck et leur résultat`,
    tick,
  );
  w.space(10);
  w.paragraph(scoreFormula(report), { weight: 'semibold', size: 9.5, color: COLORS.ink900 });
}

async function limitsSection(
  w: PdfWriter,
  report: Report,
  tick: () => Promise<void>,
): Promise<void> {
  sectionTitle(w, 'Limites du diagnostic');
  w.paragraph('Ce que ce rapport ne couvre pas. Aucune conclusion n’est tirée sur ces points.', {
    size: 9,
    color: COLORS.ink600,
  });
  for (const kind of ['coverage', 'error', 'scope'] as const) {
    const items = report.limits.filter((limit) => limit.kind === kind);
    if (items.length === 0) continue;
    w.space(12);
    w.paragraph(fr.limitKinds[kind], {
      type: 'H3',
      weight: 'semibold',
      size: 10.5,
      color: COLORS.ink900,
      keepWithNext: 50,
    });
    for (const limit of items) {
      w.space(6);
      w.paragraph(limit.title, {
        weight: 'semibold',
        size: 9.5,
        color: COLORS.ink900,
        keepWithNext: 26,
      });
      w.paragraph(limit.description, { size: 9, color: COLORS.ink700 });
      if (limit.pages && limit.pages.length > 0) {
        w.paragraph(`Pages : ${formatPageList(limit.pages, 15)}`, MUTED);
      }
      await tick();
    }
  }
}

function aboutSection(w: PdfWriter, report: Report, generatedAt: Date): void {
  const paragraphs = [
    `Rapport généré le ${formatDateTime(generatedAt.toISOString()) ?? '—'} par PDFCheck, à partir de l’analyse du ${formatDateTime(report.generatedAt) ?? '—'}. L’analyse et la génération de ce rapport ont eu lieu dans le navigateur de l’utilisateur : le document n’a été transmis à aucun serveur.`,
    'Par confidentialité, ce rapport ne reproduit aucun extrait du contenu du document : seuls le nom du fichier, ses propriétés techniques et les résultats des contrôles y figurent.',
    'PDFCheck relève des indices techniques à l’aide de PDF.js. Ses résultats ne remplacent ni une vérification humaine, ni un audit de conformité ou d’accessibilité (WCAG, RGAA, PDF/UA, PDF/A).',
  ];
  const style: ParagraphOptions = { size: 9, color: COLORS.ink700 };
  // Section courte, gardée d'un seul tenant plutôt que d'isoler un paragraphe sur une dernière page.
  const height =
    40 + paragraphs.reduce((total, text) => total + w.measureParagraph(text, style) + 6, 0);
  sectionTitle(w, 'À propos de ce rapport', height);
  paragraphs.forEach((text, index) => {
    if (index > 0) w.space(6);
    w.paragraph(text, style);
  });
}

/**
 * Compose l'ensemble du rapport. Le rapport reçu doit déjà être expurgé (sanitizeReportForExport).
 * Le travail est découpé en tranches courtes : l'interface reste réactive pendant la génération.
 */
export async function composeReport(
  w: PdfWriter,
  report: Report,
  generatedAt: Date,
): Promise<void> {
  const tick = createTicker();
  const groups = groupCheckResults(report.checks);
  const showPenalty = report.summary.score !== null;
  header(w, report, generatedAt);
  await tick();
  documentSection(w, report);
  await tick();
  summarySection(w, report);
  await tick();
  for (const group of RESULT_GROUPS) {
    await groupSection(w, group, groups[group], showPenalty, tick);
  }
  await checksSection(w, report, tick);
  await limitsSection(w, report, tick);
  aboutSection(w, report, generatedAt);
}
