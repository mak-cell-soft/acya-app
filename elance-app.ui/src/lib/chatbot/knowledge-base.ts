import fs from 'node:fs';
import path from 'node:path';
import type { ChatSource } from '@/types/chatbot';

export interface KnowledgeChunk {
  id: string;
  fileName: string;
  docTitle: string;
  section: string;
  content: string;
  tokens: string[];
  titleTokens: string[];
}

interface CachedIndex {
  rootDir: string;
  fingerprint: string;
  docCount: number;
  chunks: KnowledgeChunk[];
  idf: Map<string, number>;
  avgDocLength: number;
}

const STOPWORDS = new Set([
  // French stopwords
  'le', 'la', 'les', 'de', 'du', 'des', 'un', 'une', 'et', 'ou', 'en', 'au', 'aux',
  'pour', 'par', 'sur', 'dans', 'avec', 'sans', 'sous', 'vers', 'chez', 'entre',
  'ce', 'cet', 'cette', 'ces', 'mon', 'ton', 'son', 'nos', 'vos', 'leur', 'leurs',
  'je', 'tu', 'il', 'elle', 'on', 'nous', 'vous', 'ils', 'elles', 'qui', 'que',
  'quoi', 'dont', 'est', 'sont', 'etre', 'avoir', 'fait', 'faire', 'plus', 'tout',
  'tous', 'toute', 'toutes', 'mais', 'comme', 'aussi', 'bien', 'tres', 'peut',
  'comment', 'quel', 'quelle', 'quels', 'quelles', 'estce', 'qu', 'd', 'l', 'n', 's', 'c',
  // English stopwords
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were', 'have',
  'has', 'had', 'not', 'but', 'what', 'when', 'where', 'which', 'how', 'can', 'does',
  'you', 'your', 'our', 'about', 'into', 'will', 'would', 'could', 'should',
]);

let cachedIndex: CachedIndex | null = null;

/**
 * Resolves the Markdown knowledge base directory safely.
 * Restricts optional CHATBOT_KB_DIR to a real directory without traversal escapes.
 */
export function resolveKnowledgeBaseDir(): string {
  const defaultDir = path.join(process.cwd(), 'knowledge-base');
  const configured = process.env.CHATBOT_KB_DIR?.trim();
  if (!configured) {
    return defaultDir;
  }

  const safeSubdir = path.basename(configured);
  const candidate = path.join(/*turbopackIgnore: true*/ process.cwd(), safeSubdir);
  const cwdBoundary = process.cwd().endsWith(path.sep)
    ? process.cwd()
    : `${process.cwd()}${path.sep}`;

  if (candidate !== process.cwd() && !candidate.startsWith(cwdBoundary)) {
    return defaultDir;
  }

  return candidate;
}

const CROSS_LINGUAL_SYNONYMS: Record<string, string[]> = {
  // Pricing & subscription (FR / EN / Tunisian Arabic / Arabizi)
  prix: ['tarification', 'abonnement', '450', '600', '800'],
  tarif: ['tarification', 'abonnement', '450', '600', '800'],
  tarifs: ['tarification', 'abonnement', '450', '600', '800'],
  price: ['tarification', 'abonnement', '450', '600', '800'],
  pricing: ['tarification', 'abonnement', '450', '600', '800'],
  cost: ['tarification', 'abonnement', '450', '600', '800'],
  subscription: ['abonnement', 'tarification', 'essai'],
  soum: ['tarification', 'abonnement', '450', '600', '800'],
  as3ar: ['tarification', 'abonnement', '450', '600', '800'],
  'سوم': ['tarification', 'abonnement', '450', '600', '800'],
  'اسعار': ['tarification', 'abonnement', '450', '600', '800'],
  'الاسعار': ['tarification', 'abonnement', '450', '600', '800'],
  'ثمن': ['tarification', 'abonnement', '450', '600', '800'],
  'اشتراك': ['abonnement', 'tarification', 'essai'],
  // Wood & M3
  wood: ['bois', 'm3', 'volume', 'stock', 'colis'],
  timber: ['bois', 'm3', 'volume', 'stock'],
  lumber: ['bois', 'm3', 'volume', 'stock'],
  m3: ['bois', 'volume', 'calcul', 'dimensions'],
  volume: ['m3', 'bois', 'calcul', 'dimensions'],
  khashab: ['bois', 'm3', 'volume', 'stock'],
  'خشب': ['bois', 'm3', 'volume', 'stock'],
  'الخشب': ['bois', 'm3', 'volume', 'stock'],
  'مكعب': ['m3', 'bois', 'volume', 'calcul'],
  // Stock & inventory
  inventory: ['stock', 'inventaire', 'depots', 'unites'],
  warehouse: ['stock', 'depots', 'transferts'],
  negative: ['negatif', 'stock', 'allownegativestock'],
  'مخزون': ['stock', 'inventaire', 'depots'],
  // Construction / BTP
  construction: ['chantiers', 'btp', 'projets', 'depenses'],
  btp: ['chantiers', 'projets', 'depenses', 'rentabilite'],
  chantier: ['chantiers', 'btp', 'phases', 'caisse'],
  'شانتي': ['chantiers', 'btp', 'projets'],
  // Production
  manufacturing: ['production', 'atelier', 'fabrication', 'matieres'],
  factory: ['production', 'atelier', 'fabrication'],
  atelier: ['production', 'fabrication', 'couts'],
  // Commercial / Invoices
  invoice: ['factures', 'ventes', 'facturation'],
  invoices: ['factures', 'ventes', 'facturation'],
  quote: ['devis', 'ventes', 'commande'],
  sales: ['ventes', 'devis', 'factures', 'clients'],
  purchases: ['achats', 'fournisseurs', 'receptions'],
  payment: ['paiements', 'tresorerie', 'cheques', 'traites'],
  'فاتورة': ['factures', 'ventes', 'facturation'],
  // Integrations
  accounting: ['qwerty', 'comptable', 'tresorerie'],
  comptable: ['qwerty', 'comptable', 'journaux'],
  withholding: ['tej', 'retenue', 'source', 'rs'],
  rs: ['tej', 'retenue', 'source', 'qwerty'],
  // Demo & Contact
  demo: ['demonstration', 'contact', 'essai', 'inscription'],
  demonstration: ['contact', 'essai', 'inscription', 'demonstration'],
  contact: ['telephone', 'email', 'elance', '51', '625', '352'],
  phone: ['telephone', 'contact', '51', '625', '352'],
  email: ['contact', 'elance', 'acya'],
  'تواصل': ['contact', 'telephone', 'email'],
  'تجربة': ['essai', 'demonstration', 'contact'],
};

export function normalizeText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    // Normalize Arabic alef/hamza variants for consistent matching
    .replace(/[أإآ]/g, 'ا')
    .toLowerCase();
}

export function tokenize(input: string): string[] {
  const normalized = normalizeText(input);
  const rawTokens = normalized.split(/[^a-z0-9\u0600-\u06ff]+/g);
  const result: string[] = [];

  for (const token of rawTokens) {
    if (token.length < 2) continue;
    if (STOPWORDS.has(token)) continue;
    result.push(token);
  }

  return result;
}

function expandQueryTokens(tokens: string[]): string[] {
  const expanded = new Set<string>(tokens);
  for (const token of tokens) {
    const synonyms = CROSS_LINGUAL_SYNONYMS[token];
    if (synonyms) {
      for (const syn of synonyms) {
        expanded.add(syn);
      }
    }
  }
  return Array.from(expanded);
}

function listMarkdownFiles(rootDir: string): string[] {
  if (!fs.existsSync(rootDir)) {
    return [];
  }

  const boundary = rootDir.endsWith(path.sep) ? rootDir : `${rootDir}${path.sep}`;
  const files: string[] = [];

  const walk = (dir: string) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.resolve(dir, entry.name);
      if (!fullPath.startsWith(boundary)) continue;

      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
        files.push(fullPath);
      }
    }
  };

  walk(rootDir);
  return files.sort();
}

function parseMarkdownToChunks(filePath: string, rootDir: string, raw: string): KnowledgeChunk[] {
  const relativeName = path.relative(rootDir, filePath).replace(/\\/g, '/');
  const lines = raw.split(/\r?\n/);

  let docTitle = path.basename(filePath, '.md').replace(/^\d+-/, '').replace(/[-_]+/g, ' ');
  let currentSection = 'Présentation';
  let buffer: string[] = [];
  const chunks: KnowledgeChunk[] = [];
  let sectionIndex = 0;

  const flush = () => {
    const text = buffer.join('\n').trim();
    buffer = [];
    if (!text || text.length < 20) return;

    sectionIndex += 1;
    const combinedHeading = `${docTitle} ${currentSection}`;
    chunks.push({
      id: `${relativeName}#${sectionIndex}`,
      fileName: relativeName,
      docTitle,
      section: currentSection,
      content: text,
      tokens: tokenize(`${combinedHeading}\n${text}`),
      titleTokens: tokenize(combinedHeading),
    });
  };

  for (const line of lines) {
    const h1 = line.match(/^#\s+(.+)$/);
    if (h1) {
      flush();
      docTitle = h1[1].trim();
      currentSection = docTitle;
      continue;
    }

    const h2OrH3 = line.match(/^#{2,3}\s+(.+)$/);
    if (h2OrH3) {
      flush();
      currentSection = h2OrH3[1].trim();
      continue;
    }

    buffer.push(line);
  }

  flush();
  return chunks;
}

function buildIndex(rootDir: string): CachedIndex {
  const files = listMarkdownFiles(rootDir);
  const fingerprintParts: string[] = [];

  for (const file of files) {
    try {
      const stat = fs.statSync(file);
      fingerprintParts.push(`${file}:${stat.size}:${stat.mtimeMs}`);
    } catch {
      // Ignore transient unreadable file
    }
  }

  const fingerprint = fingerprintParts.join('|');
  if (cachedIndex && cachedIndex.rootDir === rootDir && cachedIndex.fingerprint === fingerprint) {
    return cachedIndex;
  }

  const chunks: KnowledgeChunk[] = [];
  for (const file of files) {
    try {
      const raw = fs.readFileSync(file, 'utf-8');
      chunks.push(...parseMarkdownToChunks(file, rootDir, raw));
    } catch {
      // Skip unreadable file safely
    }
  }

  // Compute IDF and average chunk length for BM25 scoring
  const docFreq = new Map<string, number>();
  let totalLength = 0;

  for (const chunk of chunks) {
    totalLength += chunk.tokens.length;
    const uniqueTokens = new Set(chunk.tokens);
    for (const token of uniqueTokens) {
      docFreq.set(token, (docFreq.get(token) ?? 0) + 1);
    }
  }

  const totalDocs = Math.max(chunks.length, 1);
  const idf = new Map<string, number>();
  for (const [token, df] of docFreq.entries()) {
    idf.set(token, Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5)));
  }

  const index: CachedIndex = {
    rootDir,
    fingerprint,
    docCount: files.length,
    chunks,
    idf,
    avgDocLength: Math.max(totalLength / totalDocs, 1),
  };

  cachedIndex = index;
  return index;
}

export function getKnowledgeBaseStats(customDir?: string): { docCount: number; chunkCount: number } {
  const rootDir = customDir ?? resolveKnowledgeBaseDir();
  const index = buildIndex(rootDir);
  return {
    docCount: index.docCount,
    chunkCount: index.chunks.length,
  };
}

export interface RetrievalResult {
  chunks: KnowledgeChunk[];
  sources: ChatSource[];
}

function buildSnippet(content: string, maxLen = 180): string {
  const cleaned = content
    .replace(/[#*_`>-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen).trimEnd()}…`;
}

/**
 * Retrieves top-K relevant Markdown chunks using BM25 + heading boost + prefix matching.
 */
export function retrieveKnowledge(
  query: string,
  options?: { topK?: number; customDir?: string }
): RetrievalResult {
  const topK = options?.topK ?? 4;
  const rootDir = options?.customDir ?? resolveKnowledgeBaseDir();
  const index = buildIndex(rootDir);

  if (index.chunks.length === 0) {
    return { chunks: [], sources: [] };
  }

  const rawQueryTokens = tokenize(query);
  if (rawQueryTokens.length === 0) {
    return { chunks: [], sources: [] };
  }
  const queryTokens = expandQueryTokens(rawQueryTokens);

  const k1 = 1.5;
  const b = 0.75;

  const scored = index.chunks.map((chunk) => {
    const tfMap = new Map<string, number>();
    for (const token of chunk.tokens) {
      tfMap.set(token, (tfMap.get(token) ?? 0) + 1);
    }

    const titleSet = new Set(chunk.titleTokens);
    let score = 0;

    for (const qToken of queryTokens) {
      let tf = tfMap.get(qToken) ?? 0;

      // Soft prefix match for French/English inflections (e.g. "factur" -> "facturation", "factures")
      if (tf === 0 && qToken.length >= 4) {
        const stem = qToken.slice(0, Math.min(qToken.length, 6));
        for (const [docToken, count] of tfMap.entries()) {
          if (docToken.startsWith(stem) || (docToken.length >= 4 && qToken.startsWith(docToken))) {
            tf += count * 0.6;
          }
        }
      }

      if (tf <= 0) continue;

      const idf = index.idf.get(qToken) ?? 1.0;
      const denom = tf + k1 * (1 - b + b * (chunk.tokens.length / index.avgDocLength));
      score += idf * ((tf * (k1 + 1)) / denom);

      if (titleSet.has(qToken)) {
        score += 1.25;
      }
    }

    return { chunk, score };
  });

  const selected = scored
    .filter((item) => item.score > 0.25)
    .sort((a, bItem) => bItem.score - a.score)
    .slice(0, topK);

  const chunks = selected.map((item) => item.chunk);
  const sources: ChatSource[] = selected.map(({ chunk, score }) => ({
    id: chunk.id,
    title: chunk.docTitle,
    section: chunk.section,
    fileName: chunk.fileName,
    snippet: buildSnippet(chunk.content),
    score: Number(score.toFixed(2)),
  }));

  return { chunks, sources };
}

/**
 * Formats retrieved Markdown chunks into a grounded context block for the LLM system prompt.
 */
export function formatContextForPrompt(chunks: KnowledgeChunk[]): string {
  if (chunks.length === 0) {
    return 'Aucun extrait spécifique de la base de connaissances ne correspond directement à cette question.';
  }

  return chunks
    .map(
      (chunk, idx) =>
        `[Source ${idx + 1}: ${chunk.docTitle} — ${chunk.section} (${chunk.fileName})]\n${chunk.content}`
    )
    .join('\n\n---\n\n');
}
