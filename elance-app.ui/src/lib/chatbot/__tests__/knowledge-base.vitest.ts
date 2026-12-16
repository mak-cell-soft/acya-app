import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  formatContextForPrompt,
  getKnowledgeBaseStats,
  normalizeText,
  retrieveKnowledge,
  tokenize,
} from '@/lib/chatbot/knowledge-base';
import { verifyWoodVolumeCalculation } from '@/lib/chatbot/math-verifier';
import { checkRateLimit } from '@/lib/chatbot/rate-limit';

const KB_DIR = path.resolve(process.cwd(), 'knowledge-base');

describe('Chatbot Markdown RAG Knowledge Base', () => {
  it('indexes all curated Markdown files in knowledge-base/', () => {
    const stats = getKnowledgeBaseStats(KB_DIR);
    expect(stats.docCount).toBeGreaterThanOrEqual(5);
    expect(stats.chunkCount).toBeGreaterThanOrEqual(15);
  });

  it('normalizes accents and removes stopwords during tokenization', () => {
    expect(normalizeText('Trésorerie & Échéances')).toBe('tresorerie & echeances');
    const tokens = tokenize('Comment fonctionne la trésorerie dans Élancé ?');
    expect(tokens).toContain('tresorerie');
    expect(tokens).toContain('elance');
    expect(tokens).not.toContain('la');
    expect(tokens).not.toContain('dans');
  });

  it('retrieves all three verified pricing tiers (450, 600, 800 DT) and new contact info', () => {
    const result = retrieveKnowledge("Quels sont les tarifs de l'abonnement ?", {
      customDir: KB_DIR,
      topK: 4,
    });
    expect(result.chunks.length).toBeGreaterThan(0);
    expect(result.sources[0]?.fileName).toContain('01-plateforme-elance.md');
    const context = formatContextForPrompt(result.chunks);
    expect(context).toContain('450 DT HT');
    expect(context).toContain('600 DT HT');
    expect(context).toContain('800 DT HT');
  });

  it('retrieves Qwerty accounting and TEJ withholding tax integration chunks', () => {
    const qwerty = retrieveKnowledge('Comment connecter Élancé à Qwerty pour mon comptable ?', {
      customDir: KB_DIR,
      topK: 3,
    });
    expect(qwerty.sources.some((s) => s.fileName.includes('05-integrations-qwerty-tej.md'))).toBe(
      true
    );

    const tej = retrieveKnowledge('Comment fonctionne TEJ pour la retenue à la source ?', {
      customDir: KB_DIR,
      topK: 3,
    });
    expect(tej.sources.some((s) => s.fileName.includes('05-integrations-qwerty-tej.md'))).toBe(
      true
    );
  });

  it('retrieves wood stock M3, negative stock, and production chunks', () => {
    const result = retrieveKnowledge('calcul volume m3 stock bois et ordre de fabrication', {
      customDir: KB_DIR,
      topK: 4,
    });
    expect(result.sources.some((s) => s.fileName.includes('03-stock-bois-production-chantiers.md'))).toBe(
      true
    );

    const neg = retrieveKnowledge('Comment configurer le stock négatif ?', {
      customDir: KB_DIR,
      topK: 3,
    });
    expect(formatContextForPrompt(neg.chunks)).toContain('allowNegativeStock');
  });

  it('retrieves relevant French KB chunks for English and Arabic queries', () => {
    const enResult = retrieveKnowledge('What is the subscription pricing for wood ERP?', {
      customDir: KB_DIR,
      topK: 3,
    });
    expect(enResult.chunks.length).toBeGreaterThan(0);
    expect(formatContextForPrompt(enResult.chunks)).toContain('450 DT');

    const arResult = retrieveKnowledge('قداش سوم الاشتراك في البرنامج؟', {
      customDir: KB_DIR,
      topK: 3,
    });
    expect(arResult.chunks.length).toBeGreaterThan(0);
    expect(formatContextForPrompt(arResult.chunks)).toContain('450 DT');
  });

  it('never contains outdated contact email or phone in knowledge base', () => {
    const contact = retrieveKnowledge('contact telephone email acya', {
      customDir: KB_DIR,
      topK: 5,
    });
    const text = formatContextForPrompt(contact.chunks);
    expect(text).toContain('+216 51 625 352');
    expect(text).toContain('elance@acya.site');
    expect(text).not.toContain('acya.consulting@gmail.com');
    expect(text).not.toContain('99 218 866');
  });
});

describe('Deterministic Wood M³ Math Verifier', () => {
  it('computes exact wood volume for 20 planks 4m x 225mm x 50mm', () => {
    const calc = verifyWoodVolumeCalculation(
      "Calcule le volume en m3 de 20 planches de 4m de long, 225mm de large et 50mm d'épaisseur."
    );
    expect(calc).not.toBeNull();
    expect(calc?.pieces).toBe(20);
    expect(calc?.unitVolumeM3).toBeCloseTo(0.045, 6);
    expect(calc?.totalVolumeM3).toBeCloseTo(0.9, 6);
  });

  it('supports compact section notation like 50x225mm with length in m', () => {
    const calc = verifyWoodVolumeCalculation('10 madriers bois 50x225mm longueur 4,5m');
    expect(calc).not.toBeNull();
    expect(calc?.pieces).toBe(10);
    expect(calc?.totalVolumeM3).toBeCloseTo(0.50625, 5);
  });

  it('returns null for non-calculation queries', () => {
    expect(verifyWoodVolumeCalculation('Quels sont les tarifs ?')).toBeNull();
  });
});

describe('Chatbot Rate Limiter', () => {
  it('allows requests up to the configured limit and blocks excess requests', () => {
    const key = `test-ip-${Date.now()}`;
    const now = 1_700_000_000_000;

    expect(checkRateLimit(key, { limit: 2, windowMs: 60_000, now }).allowed).toBe(true);
    expect(checkRateLimit(key, { limit: 2, windowMs: 60_000, now: now + 1000 }).allowed).toBe(true);

    const blocked = checkRateLimit(key, { limit: 2, windowMs: 60_000, now: now + 2000 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // Allowed again after window expires
    expect(checkRateLimit(key, { limit: 2, windowMs: 60_000, now: now + 61_000 }).allowed).toBe(true);
  });
});
