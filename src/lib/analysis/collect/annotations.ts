import type { AnnotationFacts, LinkFacts } from '../types';
import { entriesOf, isRecord, uniqueLimited } from './shared';

const MAX_TARGETS = 100;

/**
 * Classe les annotations d'une page. Pour les liens, PDF.js ne renseigne `url` que pour les protocoles
 * sûrs (http, https, ftp, mailto, tel) ; une cible refusée (fichier local, lancement d'application,
 * protocole inconnu) n'apparaît que dans `unsafeUrl`.
 */
export function readAnnotations(list: readonly unknown[]): AnnotationFacts {
  const web: string[] = [];
  const email: string[] = [];
  const phone: string[] = [];
  const unsafe: string[] = [];
  const links: LinkFacts = {
    web: [],
    email: [],
    phone: [],
    internal: 0,
    unsafe: [],
    withoutTarget: 0,
  };
  const facts: AnnotationFacts = {
    total: 0,
    links,
    widgets: 0,
    fileAttachments: 0,
    javascriptActions: 0,
  };

  for (const annotation of list) {
    if (!isRecord(annotation)) continue;
    facts.total++;
    if (entriesOf(annotation.actions).length > 0) facts.javascriptActions++;

    switch (annotation.subtype) {
      case 'Widget':
        facts.widgets++;
        break;
      case 'FileAttachment':
        facts.fileAttachments++;
        break;
      case 'Link': {
        const { url, unsafeUrl } = annotation;
        if (typeof url === 'string') {
          const protocol = url.slice(0, url.indexOf(':')).toLowerCase();
          if (protocol === 'mailto') email.push(url.replace(/^mailto:/i, ''));
          else if (protocol === 'tel') phone.push(url.replace(/^tel:/i, ''));
          else web.push(url);
        } else if (typeof unsafeUrl === 'string') {
          unsafe.push(unsafeUrl);
        } else if (
          annotation.dest !== undefined ||
          annotation.action !== undefined ||
          annotation.attachment !== undefined ||
          annotation.setOCGState !== undefined ||
          annotation.resetForm !== undefined
        ) {
          links.internal++;
        } else if (entriesOf(annotation.actions).length === 0) {
          // Un lien qui ne déclenche que du JavaScript est compté dans `javascriptActions`.
          links.withoutTarget++;
        }
        break;
      }
    }
  }

  links.web = uniqueLimited(web, MAX_TARGETS);
  links.email = uniqueLimited(email, MAX_TARGETS);
  links.phone = uniqueLimited(phone, MAX_TARGETS);
  links.unsafe = uniqueLimited(unsafe, MAX_TARGETS);
  return facts;
}
