import { describe, expect, it } from 'vitest';
import { parseXmp } from './xmp';

const packet = (body: string) =>
  `<?xpacket begin=""?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">${body}</rdf:Description></rdf:RDF></x:xmpmeta>`;

describe('lecture des métadonnées XMP', () => {
  it('lit titre, auteurs et langues, y compris en listes', () => {
    const xmp = parseXmp(
      packet(
        '<dc:title><rdf:Alt><rdf:li xml:lang="en">Report</rdf:li><rdf:li xml:lang="x-default">Rapport &amp; annexes</rdf:li></rdf:Alt></dc:title>' +
          '<dc:creator><rdf:Seq><rdf:li>Alice Martin</rdf:li><rdf:li>Bob</rdf:li></rdf:Seq></dc:creator>' +
          '<dc:language><rdf:Bag><rdf:li>fr-FR</rdf:li><rdf:li>en</rdf:li></rdf:Bag></dc:language>',
      ),
    );
    expect(xmp).toEqual({
      present: true,
      title: 'Rapport & annexes',
      creators: ['Alice Martin', 'Bob'],
      languages: ['fr-FR', 'en'],
    });
  });

  it('distingue XMP absent et XMP sans propriété Dublin Core', () => {
    expect(parseXmp(null)).toEqual({ present: false, title: null, creators: [], languages: [] });
    expect(parseXmp(packet(''))).toEqual({
      present: true,
      title: null,
      creators: [],
      languages: [],
    });
  });
});
