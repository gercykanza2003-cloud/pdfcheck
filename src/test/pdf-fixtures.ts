import { randomBytes } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import {
  concatTransformationMatrix,
  drawObject,
  PDFDocument,
  PDFName,
  PDFString,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  StandardFonts,
} from 'pdf-lib';

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of buffer) c = (CRC_TABLE[(c ^ byte) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** PNG RVB uni de la taille demandée, généré sans dépendance. */
export function makePng(width: number, height: number): Uint8Array {
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const typed = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(typed));
    return Buffer.concat([length, typed, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  const raw = Buffer.alloc((width * 3 + 1) * height, 0x80);
  for (let y = 0; y < height; y++) raw[y * (width * 3 + 1)] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const A4: [number, number] = [595.28, 841.89];

/** Document texte « propre » : titre, auteur, langue, N pages de texte. */
export async function buildTextPdf(pages = 2): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Rapport annuel 2026');
  doc.setAuthor('Service qualité');
  doc.setLanguage('fr-FR');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    doc.addPage(A4).drawText(`Page ${i} : contenu de démonstration pour PDFCheck.`, {
      x: 50,
      y: 780,
      size: 12,
      font,
    });
  }
  return doc.save();
}

/** Document sans aucune métadonnée (ni dictionnaire d'informations ni XMP, ni langue). */
export async function buildNoMetadataPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  doc.addPage(A4).drawText('Texte sans métadonnées.', { x: 50, y: 780, size: 12, font });
  return doc.save();
}

/** Métadonnées uniquement en XMP : titre, auteurs et langue. */
export async function buildXmpOnlyPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.addPage(A4).drawText('Métadonnées XMP seulement.', { x: 50, y: 780, size: 12, font });
  const xmp =
    '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">' +
    '<dc:title><rdf:Alt><rdf:li xml:lang="x-default">Titre XMP</rdf:li></rdf:Alt></dc:title>' +
    '<dc:creator><rdf:Seq><rdf:li>Alice Martin</rdf:li></rdf:Seq></dc:creator>' +
    '<dc:language><rdf:Bag><rdf:li>fr-FR</rdf:li></rdf:Bag></dc:language>' +
    '</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>';
  const stream = doc.context.stream(xmp, { Type: 'Metadata', Subtype: 'XML' });
  doc.catalog.set(PDFName.of('Metadata'), doc.context.register(stream));
  return doc.save();
}

/** PDF « numérisé » : pages constituées d'une image pleine page, sans texte. */
export async function buildScannedPdf(pages = 2): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Courrier numérisé');
  const image = await doc.embedPng(makePng(124, 175));
  for (let i = 0; i < pages; i++) {
    doc.addPage(A4).drawImage(image, { x: 0, y: 0, width: A4[0], height: A4[1] });
  }
  return doc.save();
}

/** Texte, page blanche, dessin vectoriel et image pleine page. */
export async function buildMixedPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.addPage(A4).drawText('Une page avec du texte.', { x: 50, y: 780, size: 12, font });
  doc.addPage(A4);
  doc
    .addPage(A4)
    .drawRectangle({ x: 100, y: 300, width: 300, height: 200, color: rgb(0.4, 0.3, 0.9) });
  const image = await doc.embedPng(makePng(124, 175));
  doc.addPage(A4).drawImage(image, { x: 0, y: 0, width: A4[0], height: A4[1] });
  return doc.save();
}

/** Liens de toutes natures, plus une adresse écrite dans le texte sans lien. */
export async function buildLinksPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Liens');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const first = doc.addPage(A4);
  const second = doc.addPage(A4);
  first.drawText('Voir aussi www.exemple-sans-lien.fr pour plus de détails.', {
    x: 50,
    y: 780,
    size: 12,
    font,
  });
  second.drawText('Seconde page.', { x: 50, y: 780, size: 12, font });
  const annotation = (rect: number[], extra: Record<string, unknown>) =>
    doc.context.register(
      doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: rect, Border: [0, 0, 0], ...extra }),
    );
  first.node.set(
    PDFName.of('Annots'),
    doc.context.obj([
      annotation([50, 700, 250, 720], {
        A: { S: 'URI', URI: PDFString.of('https://www.example.org/guide') },
      }),
      annotation([50, 650, 250, 670], {
        A: { S: 'URI', URI: PDFString.of('mailto:contact@example.org') },
      }),
      annotation([50, 600, 250, 620], { Dest: [second.ref, PDFName.of('Fit')] }),
      annotation([50, 550, 250, 570], { A: { S: 'Launch', F: PDFString.of('calc.exe') } }),
      annotation([50, 500, 250, 520], { A: { S: 'URI', URI: PDFString.of('file:///etc/hosts') } }),
      annotation([50, 450, 250, 470], {}),
    ]),
  );
  return doc.save({ useObjectStreams: false });
}

/** Document riche : JavaScript, pièce jointe, image en basse résolution, page pivotée. */
export async function buildRichPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Rapport de test');
  doc.setAuthor('Équipe qualité');
  doc.setLanguage('fr-FR');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const first = doc.addPage(A4);
  first.drawText('Bonjour PDFCheck : ceci est un document de test.', {
    x: 50,
    y: 780,
    size: 14,
    font,
  });
  const image = await doc.embedPng(makePng(100, 100));
  first.drawImage(image, { x: 50, y: 400, width: 144, height: 144 });
  const second = doc.addPage(A4);
  second.drawText('Deuxième page, pivotée.', { x: 50, y: 780, size: 14, font });
  second.setRotation({ type: 'degrees', angle: 90 } as never);
  doc.addPage([612, 792]).drawText('Format US Letter.', { x: 50, y: 700, size: 12, font });
  await doc.attach(new TextEncoder().encode('contenu'), 'notes.txt', { mimeType: 'text/plain' });
  doc.addJavaScript('bienvenue', 'app.alert("Bonjour");');
  return doc.save({ useObjectStreams: false });
}

/** Variantes endommagées d'un PDF valide. */
export async function buildCorruptedPdfs(): Promise<
  Record<'headerOnly' | 'truncated' | 'badStartxref', Uint8Array>
> {
  // Table de références classique : PDF.js sait la reconstruire si le pointeur startxref est faux,
  // ce qui n'est pas le cas avec des flux de références compressés.
  const doc = await PDFDocument.load(await buildTextPdf(2));
  const valid = await doc.save({ useObjectStreams: false });
  const text = new TextDecoder('latin1').decode(valid);
  const encode = (value: string) => Uint8Array.from(value, (char) => char.charCodeAt(0));
  return {
    headerOnly: encode('%PDF-1.7\nceci n’est pas un PDF valide\n'),
    truncated: valid.slice(0, Math.floor(valid.length * 0.5)),
    badStartxref: encode(text.replace(/startxref\s+\d+/, 'startxref\n12')),
  };
}

/**
 * PDF valide de taille exacte, fait de pages image non compressées (octets aléatoires, incompressibles) :
 * reproduit un gros document numérisé, pour tester les limites de taille et la tenue du moteur.
 */
export async function buildSizedPdf(targetBytes: number, pageCount = 4): Promise<Uint8Array> {
  const width = 2000;
  const build = async (imageBytes: number, padding: number) => {
    const doc = await PDFDocument.create();
    doc.setTitle('Document volumineux');
    doc.setLanguage('fr-FR');
    const height = Math.max(1, Math.floor(imageBytes / pageCount / (width * 3)));
    for (let index = 0; index < pageCount; index++) {
      const image = doc.context.register(
        doc.context.stream(randomBytes(width * height * 3), {
          Type: 'XObject',
          Subtype: 'Image',
          Width: width,
          Height: height,
          ColorSpace: 'DeviceRGB',
          BitsPerComponent: 8,
        }),
      );
      const page = doc.addPage(A4);
      const name = page.node.newXObject('Im', image);
      page.pushOperators(
        pushGraphicsState(),
        concatTransformationMatrix(A4[0], 0, 0, A4[1], 0, 0),
        drawObject(name),
        popGraphicsState(),
      );
    }
    // Objet de bourrage non référencé : ajuste la taille à l'octet près sans modifier les pages.
    if (padding > 0) doc.context.register(doc.context.stream(new Uint8Array(padding)));
    return doc.save({ useObjectStreams: false });
  };

  const imageBytes = Math.max(0, targetBytes - 64 * 1024);
  let bytes = await build(imageBytes, 0);
  let padding = targetBytes - bytes.length - 64;
  if (padding < 0) throw new Error(`Taille cible trop faible : ${targetBytes} octets`);
  for (let attempt = 0; attempt < 4 && bytes.length !== targetBytes; attempt++) {
    bytes = await build(imageBytes, padding);
    padding += targetBytes - bytes.length;
  }
  if (bytes.length !== targetBytes) {
    throw new Error(`Taille obtenue ${bytes.length} au lieu de ${targetBytes} octets`);
  }
  return bytes;
}

/** Faux document Word (.docx) : archive ZIP dont le contenu révèle le format. */
export function buildFakeDocx(): Uint8Array {
  return Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.alloc(26),
    Buffer.from('[Content_Types].xml word/document.xml', 'latin1'),
  ]);
}
