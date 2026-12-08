import {
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFOperator,
  PDFOperatorNames,
  type PDFDocument,
  type PDFFont,
  type PDFPage,
  type PDFRef,
  type RGB,
} from 'pdf-lib';

/** Format A4 en points. */
export const PAGE = { width: 595.28, height: 841.89 } as const;
export const MARGIN = { top: 56, bottom: 64, left: 50, right: 50 } as const;
export const CONTENT_WIDTH = PAGE.width - MARGIN.left - MARGIN.right;

/** Métriques verticales d'Inter (hhea) en fraction du corps. */
const ASCENT = 0.97;
const DESCENT = 0.24;

export type FontWeight = 'regular' | 'semibold' | 'bold';

/** Rôles de structure utilisés (PDF 1.7, structure standard). */
export type StructType = 'Document' | 'H1' | 'H2' | 'H3' | 'P' | 'Table' | 'TR' | 'TH' | 'TD';

export interface TextStyle {
  weight?: FontWeight;
  size?: number;
  color?: RGB;
  /** Interligne en multiple du corps. */
  leading?: number;
}

export interface ParagraphOptions extends TextStyle {
  type?: StructType;
  x?: number;
  width?: number;
  /** Espace à réserver sous le paragraphe pour ne pas l'isoler en bas de page (titres). */
  keepWithNext?: number;
  align?: 'left' | 'right';
}

interface MarkedContent {
  page: PDFPage;
  mcid: number;
}

interface StructNode {
  type: StructType;
  ref: PDFRef;
  kids: Array<StructNode | MarkedContent>;
  attributes?: Record<string, string>;
}

const isMarked = (kid: StructNode | MarkedContent): kid is MarkedContent => 'mcid' in kid;

type OperatorArg = NonNullable<Parameters<typeof PDFOperator.of>[1]>[number];

/**
 * Mise en page d'un document balisé : texte avec retour à la ligne et sauts de page automatiques,
 * arbre de structure (titres, paragraphes, tableaux), décors marqués comme artefacts, signets.
 */
export class PdfWriter {
  page: PDFPage;
  /** Haut de la prochaine ligne. */
  y: number;
  private readonly pages: PDFPage[] = [];
  private readonly charset: Set<number>;
  private readonly root: StructNode;
  private readonly stack: StructNode[];
  /** Pour chaque page, l'élément de structure de chaque MCID (arbre parent). */
  private readonly owners = new Map<PDFPage, StructNode[]>();
  private readonly bookmarks: Array<{ title: string; page: PDFPage; y: number }> = [];
  private readonly widths = new Map<string, number>();

  constructor(
    readonly doc: PDFDocument,
    private readonly fonts: Record<FontWeight, PDFFont>,
  ) {
    this.charset = new Set(fonts.regular.getCharacterSet());
    this.root = this.node('Document');
    this.stack = [this.root];
    this.page = this.doc.addPage([PAGE.width, PAGE.height]);
    this.pages.push(this.page);
    this.y = PAGE.height - MARGIN.top;
  }

  // --- Pages -------------------------------------------------------------------------------------

  addPage(): void {
    this.page = this.doc.addPage([PAGE.width, PAGE.height]);
    this.pages.push(this.page);
    this.y = PAGE.height - MARGIN.top;
  }

  /** Espace disponible avant la marge basse. */
  get available(): number {
    return this.y - MARGIN.bottom;
  }

  /** Change de page si `height` ne tient pas sur la page courante. */
  ensure(height: number): void {
    if (this.available < height && this.y < PAGE.height - MARGIN.top) this.addPage();
  }

  space(height: number): void {
    this.y -= height;
  }

  get pageCount(): number {
    return this.pages.length;
  }

  // --- Texte -------------------------------------------------------------------------------------

  font(weight: FontWeight = 'regular'): PDFFont {
    return this.fonts[weight];
  }

  /** Remplace les caractères absents de la police et retire les caractères de contrôle. */
  clean(text: string): string {
    let result = '';
    // NFC : les noms de fichiers macOS arrivent souvent décomposés (e + accent combinant).
    for (const char of text.normalize('NFC')) {
      const code = char.codePointAt(0) ?? 0;
      if (code === 0x09 || code === 0x0a || code === 0x0d) result += ' ';
      else if (code < 0x20 || (code >= 0x7f && code < 0xa0) || (code >= 0x200b && code <= 0x200f))
        continue;
      else result += this.charset.has(code) ? char : '?';
    }
    return result;
  }

  /**
   * Largeur d'un texte. La mise en forme fontkit est coûteuse et les mêmes mots reviennent sans cesse :
   * les largeurs sont mémorisées au corps 1 (elles sont proportionnelles au corps).
   */
  measure(text: string, weight: FontWeight, size: number): number {
    const key = `${weight}\u0000${text}`;
    let unit = this.widths.get(key);
    if (unit === undefined) {
      unit = this.font(weight).widthOfTextAtSize(text, 1);
      this.widths.set(key, unit);
    }
    return unit * size;
  }

  /** Découpe un texte (déjà nettoyé) en lignes de largeur maximale `width`. */
  wrap(text: string, weight: FontWeight, size: number, width: number): string[] {
    const spaceWidth = this.measure(' ', weight, size);
    const lines: string[] = [];
    let line = '';
    let lineWidth = 0;
    for (const word of text.split(' ')) {
      if (word === '') continue;
      const wordWidth = this.measure(word, weight, size);
      if (line && lineWidth + spaceWidth + wordWidth <= width) {
        line += ` ${word}`;
        lineWidth += spaceWidth + wordWidth;
        continue;
      }
      if (line) lines.push(line);
      if (wordWidth <= width) {
        line = word;
        lineWidth = wordWidth;
        continue;
      }
      // Mot plus long que la ligne (URL, empreinte, nom de fichier) : coupure par caractère.
      let chunk = '';
      let chunkWidth = 0;
      for (const char of word) {
        const charWidth = this.measure(char, weight, size);
        if (chunk && chunkWidth + charWidth > width) {
          lines.push(chunk);
          chunk = char;
          chunkWidth = charWidth;
        } else {
          chunk += char;
          chunkWidth += charWidth;
        }
      }
      line = chunk;
      lineWidth = chunkWidth;
    }
    if (line || lines.length === 0) lines.push(line);
    return lines;
  }

  lineHeight(style: TextStyle): number {
    return (style.size ?? 10) * (style.leading ?? 1.45);
  }

  /** Hauteur qu'occupera un paragraphe. */
  measureParagraph(text: string, options: ParagraphOptions = {}): number {
    const lines = this.wrap(
      this.clean(text),
      options.weight ?? 'regular',
      options.size ?? 10,
      options.width ?? CONTENT_WIDTH,
    );
    return lines.length * this.lineHeight(options);
  }

  private placeText(text: string, x: number, top: number, style: TextStyle): void {
    const size = style.size ?? 10;
    const lineHeight = this.lineHeight(style);
    const baseline = top - (lineHeight - (ASCENT + DESCENT) * size) / 2 - ASCENT * size;
    this.page.drawText(text, {
      x,
      y: baseline,
      size,
      font: this.font(style.weight),
      color: style.color,
    });
  }

  /** Dessine une ligne (texte déjà nettoyé) dont le haut de boîte est `top`, dans l'élément courant. */
  drawLine(text: string, x: number, top: number, style: TextStyle): void {
    this.marked(() => this.placeText(text, x, top, style));
  }

  /** Texte répété à des fins de mise en page (en-tête de tableau répété) : artefact. */
  decorText(text: string, x: number, top: number, style: TextStyle): void {
    this.artifact(() => this.placeText(text, x, top, style));
  }

  /** Paragraphe balisé avec retour à la ligne et saut de page entre les lignes si nécessaire. */
  paragraph(text: string, options: ParagraphOptions = {}): void {
    const width = options.width ?? CONTENT_WIDTH;
    const x = options.x ?? MARGIN.left;
    const weight = options.weight ?? 'regular';
    const size = options.size ?? 10;
    const lines = this.wrap(this.clean(text), weight, size, width);
    const lineHeight = this.lineHeight(options);
    if (options.keepWithNext !== undefined) {
      this.ensure(lines.length * lineHeight + options.keepWithNext);
    }
    this.element(options.type ?? 'P', () => {
      for (const line of lines) {
        this.ensure(lineHeight);
        const lineX = options.align === 'right' ? x + width - this.measure(line, weight, size) : x;
        if (line) this.drawLine(line, lineX, this.y, options);
        this.y -= lineHeight;
      }
    });
  }

  // --- Structure ---------------------------------------------------------------------------------

  private node(type: StructType, attributes?: Record<string, string>): StructNode {
    return { type, ref: this.doc.context.nextRef(), kids: [], attributes };
  }

  /** Ouvre un élément de structure le temps de `draw`. Un élément vide n'est pas conservé. */
  element(type: StructType, draw: () => void, attributes?: Record<string, string>): void {
    const node = this.node(type, attributes);
    const parent = this.stack.at(-1) ?? this.root;
    this.stack.push(node);
    try {
      draw();
    } finally {
      this.stack.pop();
    }
    if (node.kids.length > 0) parent.kids.push(node);
  }

  /** Variante asynchrone d'`element`, pour les longues séquences qui rendent la main au navigateur. */
  async elementAsync(
    type: StructType,
    draw: () => Promise<void>,
    attributes?: Record<string, string>,
  ): Promise<void> {
    const node = this.node(type, attributes);
    const parent = this.stack.at(-1) ?? this.root;
    this.stack.push(node);
    try {
      await draw();
    } finally {
      this.stack.pop();
    }
    if (node.kids.length > 0) parent.kids.push(node);
  }

  /** Contenu marqué rattaché à l'élément de structure courant. */
  private marked(draw: () => void): void {
    const node = this.stack.at(-1) ?? this.root;
    const owners = this.owners.get(this.page) ?? [];
    this.owners.set(this.page, owners);
    const mcid = owners.length;
    owners.push(node);
    node.kids.push({ page: this.page, mcid });
    this.page.pushOperators(
      PDFOperator.of(PDFOperatorNames.BeginMarkedContentSequence, [
        PDFName.of(node.type),
        // Le dictionnaire de propriétés est un opérande valide de BDC ; pdf-lib le sérialise
        // correctement mais ne le prévoit pas dans ses types.
        this.doc.context.obj({ MCID: mcid }) as unknown as OperatorArg,
      ]),
    );
    draw();
    this.page.pushOperators(PDFOperator.of(PDFOperatorNames.EndMarkedContent));
  }

  /** Décor (fonds, filets, logo, pied de page) : marqué comme artefact, ignoré par les aides techniques. */
  artifact(draw: () => void, page: PDFPage = this.page): void {
    page.pushOperators(
      PDFOperator.of(PDFOperatorNames.BeginMarkedContent, [PDFName.of('Artifact')]),
    );
    draw();
    page.pushOperators(PDFOperator.of(PDFOperatorNames.EndMarkedContent));
  }

  // --- Décors ------------------------------------------------------------------------------------

  /** Rectangle (coins arrondis possibles) dont le coin supérieur gauche est (x, top). */
  box(
    x: number,
    top: number,
    width: number,
    height: number,
    options: { color?: RGB; border?: RGB; radius?: number },
  ): void {
    const r = Math.min(options.radius ?? 0, width / 2, height / 2);
    const path =
      r > 0
        ? `M ${r} 0 H ${width - r} Q ${width} 0 ${width} ${r} V ${height - r} Q ${width} ${height} ${width - r} ${height} H ${r} Q 0 ${height} 0 ${height - r} V ${r} Q 0 0 ${r} 0 Z`
        : `M 0 0 H ${width} V ${height} H 0 Z`;
    this.artifact(() =>
      this.page.drawSvgPath(path, {
        x,
        y: top,
        color: options.color,
        borderColor: options.border,
        borderWidth: options.border ? 0.75 : 0,
      }),
    );
  }

  rule(top: number, color: RGB, x = MARGIN.left, width = CONTENT_WIDTH, thickness = 0.75): void {
    this.artifact(() =>
      this.page.drawLine({
        start: { x, y: top },
        end: { x: x + width, y: top },
        thickness,
        color,
      }),
    );
  }

  // --- Navigation --------------------------------------------------------------------------------

  bookmark(title: string): void {
    this.bookmarks.push({
      title: this.clean(title),
      page: this.page,
      y: Math.min(PAGE.height, this.y + 8),
    });
  }

  // --- Finalisation ------------------------------------------------------------------------------

  /** Pieds de page, arbre de structure, signets. À appeler une seule fois, après tout le contenu. */
  finish(
    footer: (pageNumber: number, pageCount: number) => { left: string; right: string },
    color: RGB,
  ): void {
    const size = 7.5;
    this.pages.forEach((page, index) => {
      const { left, right } = footer(index + 1, this.pages.length);
      const rightText = this.clean(right);
      const rightWidth = this.measure(rightText, 'regular', size);
      const leftText = this.truncate(
        this.clean(left),
        'regular',
        size,
        CONTENT_WIDTH - rightWidth - 24,
      );
      this.artifact(() => {
        page.drawLine({
          start: { x: MARGIN.left, y: 44 },
          end: { x: PAGE.width - MARGIN.right, y: 44 },
          thickness: 0.5,
          color,
        });
        page.drawText(leftText, { x: MARGIN.left, y: 30, size, font: this.font('regular'), color });
        page.drawText(rightText, {
          x: PAGE.width - MARGIN.right - rightWidth,
          y: 30,
          size,
          font: this.font('regular'),
          color,
        });
      }, page);
    });
    this.writeStructure();
    this.writeOutline();
  }

  private truncate(text: string, weight: FontWeight, size: number, width: number): string {
    if (this.measure(text, weight, size) <= width) return text;
    let result = text;
    while (result.length > 1 && this.measure(`${result}…`, weight, size) > width) {
      result = result.slice(0, -1);
    }
    return `${result.trimEnd()}…`;
  }

  private writeStructure(): void {
    const { context, catalog } = this.doc;
    const treeRootRef = context.nextRef();

    const write = (node: StructNode, parent: PDFRef) => {
      const kids = node.kids.map((kid) =>
        isMarked(kid) ? context.obj({ Type: 'MCR', Pg: kid.page.ref, MCID: kid.mcid }) : kid.ref,
      );
      context.assign(
        node.ref,
        context.obj({
          Type: 'StructElem',
          S: node.type,
          P: parent,
          K: kids,
          ...(node.attributes ? { A: context.obj(node.attributes) } : {}),
        }),
      );
      for (const kid of node.kids) if (!isMarked(kid)) write(kid, node.ref);
    };
    write(this.root, treeRootRef);

    const nums: Array<PDFNumber | PDFRef> = [];
    this.pages.forEach((page, index) => {
      page.node.set(PDFName.of('StructParents'), PDFNumber.of(index));
      page.node.set(PDFName.of('Tabs'), PDFName.of('S'));
      const owners = this.owners.get(page) ?? [];
      nums.push(
        PDFNumber.of(index),
        context.register(context.obj(owners.map((owner) => owner.ref))),
      );
    });

    context.assign(
      treeRootRef,
      context.obj({
        Type: 'StructTreeRoot',
        K: [this.root.ref],
        ParentTree: context.obj({ Nums: nums }),
        ParentTreeNextKey: this.pages.length,
      }),
    );
    catalog.set(PDFName.of('StructTreeRoot'), treeRootRef);
    catalog.set(PDFName.of('MarkInfo'), context.obj({ Marked: true }));
  }

  private writeOutline(): void {
    if (this.bookmarks.length === 0) return;
    const { context, catalog } = this.doc;
    const outlineRef = context.nextRef();
    const refs = this.bookmarks.map(() => context.nextRef());
    this.bookmarks.forEach((bookmark, index) => {
      context.assign(
        refs[index] as PDFRef,
        context.obj({
          Title: PDFHexString.fromText(bookmark.title),
          Parent: outlineRef,
          Dest: [bookmark.page.ref, 'XYZ', null, bookmark.y, null],
          ...(index > 0 ? { Prev: refs[index - 1] } : {}),
          ...(index < refs.length - 1 ? { Next: refs[index + 1] } : {}),
        }),
      );
    });
    context.assign(
      outlineRef,
      context.obj({ Type: 'Outlines', First: refs[0], Last: refs.at(-1), Count: refs.length }),
    );
    catalog.set(PDFName.of('Outlines'), outlineRef);
    catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
  }
}

/** Rend la main au navigateur (scheduler.yield si disponible). */
export function yieldToMain(): Promise<void> {
  const scheduler = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  return scheduler?.yield ? scheduler.yield() : new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Découpe un long calcul en tranches : rend la main au navigateur dès qu'une tranche dépasse `budgetMs`,
 * pour que l'interface reste réactive pendant la génération du rapport.
 */
export function createTicker(budgetMs = 16): () => Promise<void> {
  let sliceStart = performance.now();
  return async () => {
    if (performance.now() - sliceStart < budgetMs) return;
    await yieldToMain();
    sliceStart = performance.now();
  };
}
