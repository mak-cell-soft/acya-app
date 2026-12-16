import { describe, expect, it } from 'vitest';
import robots from '../robots';
import sitemap from '../sitemap';
import { metadata as privacyMetadata } from '../privacy/page';
import { metadata as mentionsLegalesMetadata } from '../mentions-legales/page';
import { metadata as mobileAppMetadata } from '../mobile-app/layout';

describe('Technical SEO configuration', () => {
  it('generates RFC 9309 compliant robots.txt rules with canonical sitemap', () => {
    const config = robots();

    expect(config.sitemap).toBe('https://acya.site/sitemap.xml');
    expect(config.host).toBeUndefined();

    const rules = Array.isArray(config.rules) ? config.rules : [config.rules];
    expect(rules).toHaveLength(1);
    expect(rules[0].userAgent).toBe('*');
    expect(rules[0].allow).toBe('/');

    const disallow = Array.isArray(rules[0].disallow)
      ? rules[0].disallow
      : rules[0].disallow
        ? [rules[0].disallow]
        : [];

    expect(disallow).toContain('/dashboard');
    expect(disallow).toContain('/login');
    expect(disallow).toContain('/mobile-app');
    expect(disallow).toContain('/api/');
    expect(disallow).toContain('/chatbot-api');
    expect(disallow).not.toContain('/contact');
    expect(disallow).not.toContain('/solutions/');
  });

  it('generates sitemap with only canonical HTTPS public URLs', () => {
    const entries = sitemap();
    const urls = entries.map((entry) => entry.url);

    expect(urls).toEqual([
      'https://acya.site',
      'https://acya.site/solutions/gestion-chantier',
      'https://acya.site/contact',
      'https://acya.site/privacy',
      'https://acya.site/mentions-legales',
    ]);

    for (const entry of entries) {
      expect(entry.url.startsWith('https://acya.site')).toBe(true);
      expect(entry.url).not.toContain('?');
      expect(entry.lastModified).toBeInstanceOf(Date);
    }
  });

  it('sets self-referencing canonicals and clean titles on legal pages', () => {
    expect(privacyMetadata.title).toBe('Politique de Confidentialité');
    expect(privacyMetadata.alternates?.canonical).toBe('https://acya.site/privacy');

    expect(mentionsLegalesMetadata.title).toBe('Mentions Légales');
    expect(mentionsLegalesMetadata.alternates?.canonical).toBe(
      'https://acya.site/mentions-legales'
    );
  });

  it('marks authenticated /mobile-app route as noindex, nofollow', () => {
    expect(mobileAppMetadata.robots).toEqual({ index: false, follow: false });
  });
});
