import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  formatContextForPrompt,
  getKnowledgeBaseStats,
  normalizeText,
  retrieveKnowledge,
  tokenize,
} from '@/lib/chatbot/knowledge-base';
import { checkRateLimit } from '@/lib/chatbot/rate-limit';

const KB_DIR = path.resolve(process.cwd(), 'knowledge-base');

describe('Chatbot Markdown RAG Knowledge Base', () => {
  it('indexes all curated Markdown files in knowledge-base/', () => {
    const stats = getKnowledgeBaseStats(KB_DIR);
    expect(stats.docCount).toBeGreaterThanOrEqual(4);
    expect(stats.chunkCount).toBeGreaterThanOrEqual(8);
  });

  it('normalizes accents and removes stopwords during tokenization', () => {
    expect(normalizeText('Trésorerie & Échéances')).toBe('tresorerie & echeances');
    const tokens = tokenize('Comment fonctionne la trésorerie dans Élancé ?');
    expect(tokens).toContain('tresorerie');
    expect(tokens).toContain('elance');
    expect(tokens).not.toContain('la');
    expect(tokens).not.toContain('dans');
  });

  it('retrieves pricing and platform overview chunks for 450 DT query', () => {
    const result = retrieveKnowledge("Quels modules sont inclus dans l'offre à 450 DT ?", {
      customDir: KB_DIR,
      topK: 3,
    });
    expect(result.chunks.length).toBeGreaterThan(0);
    expect(result.sources[0]?.fileName).toContain('01-plateforme-elance.md');
    const context = formatContextForPrompt(result.chunks);
    expect(context).toContain('450 DT');
  });

  it('retrieves Qwerty accounting integration chunks', () => {
    const result = retrieveKnowledge('Comment connecter Élancé à Qwerty pour mon comptable ?', {
      customDir: KB_DIR,
      topK: 3,
    });
    expect(result.sources.some((s) => s.fileName.includes('02-modules-ventes-achats-facturation.md'))).toBe(
      true
    );
  });

  it('retrieves wood stock M3 and production chunks', () => {
    const result = retrieveKnowledge('calcul volume m3 stock bois et ordre de fabrication', {
      customDir: KB_DIR,
      topK: 3,
    });
    expect(result.sources.some((s) => s.fileName.includes('03-stock-bois-production-chantiers.md'))).toBe(
      true
    );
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
