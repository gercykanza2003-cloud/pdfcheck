import { describe, expect, it } from 'vitest';
import { readAnnotations } from './annotations';

describe('classification des liens', () => {
  it('distingue liens web, e-mail, internes, cibles non standard et liens vides', () => {
    const facts = readAnnotations([
      { subtype: 'Link', url: 'https://example.org/a', unsafeUrl: 'https://example.org/a' },
      { subtype: 'Link', url: 'mailto:contact@example.org' },
      { subtype: 'Link', url: 'tel:+33100000000' },
      { subtype: 'Link', dest: [{ num: 5, gen: 0 }, { name: 'Fit' }] },
      { subtype: 'Link', action: 'NextPage' },
      { subtype: 'Link', unsafeUrl: 'file:///etc/passwd' },
      { subtype: 'Link' },
      { subtype: 'Link', actions: { Action: ['app.alert(1)'] } },
      { subtype: 'Widget' },
      { subtype: 'FileAttachment' },
    ]);
    expect(facts.total).toBe(10);
    expect(facts.links).toEqual({
      web: ['https://example.org/a'],
      email: ['contact@example.org'],
      phone: ['+33100000000'],
      internal: 2,
      unsafe: ['file:///etc/passwd'],
      withoutTarget: 1,
    });
    expect(facts.widgets).toBe(1);
    expect(facts.fileAttachments).toBe(1);
    expect(facts.javascriptActions).toBe(1);
  });
});
