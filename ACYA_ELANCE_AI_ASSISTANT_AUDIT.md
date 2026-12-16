# ACYA Élancé — AI Assistant Technical Audit

**Date:** 2026-12-16  
**Scope:** Public ACYA Élancé AI Chatbot (`elance-app.ui`)  
**Status:** Pre-Implementation Technical Audit

---

## 1. Executive Summary

The public ACYA Élancé website embeds a floating AI assistant (**Assistant Élancé IA**) powered by a Next.js server-side Backend-for-Frontend (BFF) route handler (`/chatbot-api`) connected to **Groq** (`https://api.groq.com/openai/v1/chat/completions`) running **`openai/gpt-oss-120b`** with **BM25 Markdown RAG** over `elance-app.ui/knowledge-base/`.

The assistant **genuinely uses its local Markdown knowledge base** (not pure general model knowledge) and achieves low end-to-end latency (**0.64s – 1.26s** measured live against `http://127.0.0.1:5000/chatbot-api`). However, the audit identified **critical factual inaccuracies in the knowledge base**, **outdated contact details**, **missing multilingual/Arabic retrieval**, **lack of deterministic wood M³ math verification**, **Markdown rendering gaps (tables, `tel:` links, raw LaTeX)**, and **minor security/error-handling leaks**.

---

## 2. Architecture & Component Inventory

| Layer | File(s) | Role |
| :--- | :--- | :--- |
| **Global Mount** | `elance-app.ui/src/components/providers.tsx` | Mounts `<ChatWidget />` globally across the Next.js app |
| **Frontend UI** | `src/components/chatbot/ChatWidget.tsx`, `ChatLauncher.tsx`, `ChatMarkdown.tsx`, `ChatAssistantIcon.tsx` | Floating launcher, responsive dialog/bottom-sheet, streaming display, custom safe Markdown renderer |
| **Client State** | `src/store/use-chatbot-store.ts` | Zustand store persisted in `sessionStorage` (`elance-ai-chatbot-session`, max 40 messages) |
| **HTTP/SSE Client** | `src/services/chatbot.service.ts` | Calls `GET /chatbot-api` (health) and `POST /chatbot-api` (SSE stream: `sources`, `delta`, `done`, `error`) |
| **Backend BFF** | `src/app/chatbot-api/route.ts` | Rate limiting, Zod validation, BM25 RAG retrieval, system prompt construction, upstream LLM streaming relay |
| **RAG Engine** | `src/lib/chatbot/knowledge-base.ts` | Filesystem Markdown parser, section chunker, BM25 + heading boost + prefix matcher |
| **Rate Limiter** | `src/lib/chatbot/rate-limit.ts` | In-memory sliding-window limiter (20 req / 60s per IP, max 2000 buckets) |
| **Knowledge Base** | `elance-app.ui/knowledge-base/*.md` | 4 curated Markdown files packaged into Docker image (`Dockerfile` line 29) |

---

## 3. Inference Provider, Model & Latency Verification

- **Configured Provider Priority (`resolveProviderConfig()`):** `CHATBOT_API_KEY` → `GROQ_API_KEY` → `OPENROUTER_API_KEY` → `XAI_API_KEY`.
- **Actual Active Runtime Provider:** **Groq** (`https://api.groq.com/openai/v1`), authenticated via server-side `GROQ_API_KEY`.
- **Actual Model Identifier:** `openai/gpt-oss-120b` (via `CHATBOT_MODEL` env var). Note: `XAI_API_KEY` / `XAI_MODEL=grok-3-mini` remain in `.env` as legacy fallback, and stale comments/test mocks still reference Grok.
- **Measured Baseline Latency (Live Probe on `127.0.0.1:5000/chatbot-api`):**
  - Health check (`GET /chatbot-api`): **0.009s** (`200 OK`, `knowledgeBaseDocs: 4`)
  - Contact query: **0.64s**
  - Pricing query: **1.05s**
  - Wood M³ calculation query: **1.26s**
- **Conclusion on Model Choice:** Groq `openai/gpt-oss-120b` delivers sub-1.5s full responses with strong French fluency. **Do not downgrade the model.**

---

## 4. Knowledge Base & RAG Audit Findings

### 4.1 Confirmed RAG Operation
`retrieveKnowledge()` splits Markdown files by `#`, `##`, and `###` headings into chunks, indexes them in memory with file `mtime`/`size` fingerprinting, scores queries via BM25 (`k1=1.5, b=0.75`) + heading boost (`+1.25`) + 6-char prefix fallback, and injects the top 4 chunks into the system prompt.

### 4.2 Factual Inaccuracies & Outdated Content
1. **Outdated Contact Details:** `01-plateforme-elance.md` and `route.ts` line 121 still advertise `+216 99 218 866` and `acya.consulting@gmail.com` instead of **`+216 51 625 352`** and **`elance@acya.site`**.
2. **Pricing Inaccuracy (High Severity):** `01-plateforme-elance.md` only states `450 DT / an` and lists Production and Chantiers under it. In the live `pricing-section.tsx`, the actual verified tiers are:
   - **Socle Standard (ACYA Plateforme):** **450 DT HT / an** (~1,23 DT/jour)
   - **1 Module (Production OU Chantiers BTP):** **600 DT HT / an** (~1,64 DT/jour)
   - **Tous les modules (Production + Chantiers BTP):** **800 DT HT / an** (~2,19 DT/jour)
   - **Trial & Conditions:** **Essai gratuit 30 jours, sans engagement**, facturation annuelle.
3. **TEJ Integration Inaccuracy:** `02-modules-ventes-achats-facturation.md` vaguely describes TEJ as e-invoicing schemas. In the actual codebase (`TejController.cs`, `TejRsDialog`), TEJ is the Tunisian Ministry of Finance **Retenue à la Source (RS) certificate** integration (authentication via Matricule Fiscal, RS calculation on TTC in millimes, beneficiary verification, XML certificate generation/submission).
4. **Incomplete Qwerty Documentation:** Only mentions sales and purchases. Actual `QwertyImportController.cs` supports 5 operation types: **`vente`**, **`achat`**, **`banque`**, **`caisse`**, and **`rs`** (retenue à la source), filtered by fiscal year (`exercice`) and month (`mois`) with strict tenant isolation.
5. **Missing Functional Coverage:**
   - Negative stock configuration (`allowNegativeStock` on receipts, transfers, and production materials).
   - Measurement units (16 merchandise units + 7 service units in `measurement-units.ts`, integer vs decimal rules).
   - Exact wood M³ calculation rules (`wood-stock-utils.ts`: standard `pièces × longueur × largeur × épaisseur` and custom width/length modes).
   - Inventory valuation, demonstration process, and clear commercial conversion guidance.

### 4.3 Retrieval Limitations
- **Arabic / Multilingual Blind Spot:** `tokenize()` splits on `[^a-z0-9]+`, stripping all Arabic script characters. A user asking in Arabic or Tunisian Arabic receives **0 RAG chunks**.
- **No Synonym / Cross-Lingual Expansion:** English (`pricing`, `wood`, `warehouse`, `construction`) or Tunisian Arabic (`soum`, `khashab`, `chantier`, `demo`) queries fail to match French KB terms reliably.

---

## 5. UX, Rendering & Math Verification Findings

1. **Welcome Message & FAQs:** Current welcome message does not match the required commercial identity. Only 4 FAQs are displayed; key commercial FAQs (modules overview, subscription tariffs, demo request) are missing or phrased narrowly.
2. **Markdown Renderer (`ChatMarkdown.tsx`):**
   - Does **not** render Markdown tables (LLM table output renders as raw pipe characters).
   - Does **not** allow `tel:` scheme in `sanitizeHref()` (strips clickable phone links to plain text).
   - Does **not** auto-link angle-bracket URLs like `<https://acya.site>`.
   - LLM emits raw LaTeX (`\[ V = ... \]`) which displays ugly raw backslashes in chat bubbles.
3. **No Deterministic Math Verification:** Wood M³ calculations rely solely on LLM token prediction. Server-side deterministic calculation verification is needed for dimensional wood volume queries.
4. **No Quick Commercial Actions:** The widget lacks subtle contextual action links (e.g., direct link to `/contact` or demo request) when visitors want to reach ACYA Consulting.

---

## 6. Security & Reliability Findings

| Check | Current State | Action Needed |
| :--- | :--- | :--- |
| **Server-side API keys** | PASS — Only read in `route.ts`, never in client bundle | Verify in production build |
| **Rate limiting** | PASS — 20 req / 60s per IP in `rate-limit.ts` | Keep & verify headers |
| **Input validation** | PASS — Zod validates message (<=2000), history (<=12), pathname | Add raw body size cap (<= 64 KB) before JSON parse |
| **Error message leakage** | **FAIL** — Lines 198 & 270 expose `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `.env` | Replace with generic user-friendly French errors + contact fallback |
| **Prompt injection protection** | **PARTIAL** — Basic single line in system prompt | Harden system prompt against role-override, system-prompt extraction, and cross-tenant data queries |
| **Upstream timeout** | **MISSING** — No fetch timeout if provider hangs | Add 25s upstream timeout combined with `request.signal` |
| **Graceful fallback** | **PARTIAL** — Returns 503 JSON error | Include helpful fallback message with ACYA contact details (`+216 51 625 352`, `elance@acya.site`) |
| **PII / Sensitive Logging** | PASS — Only logs error message / HTTP status, never user prompt or API keys | Maintain strict no-prompt-logging policy |

---

## 7. Recommended Implementation Plan

1. **Phase 1 (Contact Updates):** Update phone to `+216 51 625 352` (`tel:+21651625352`) and email to `elance@acya.site` (`mailto:elance@acya.site`) across `contact-client.tsx`, `public-footer.tsx`, `layout.tsx` (JSON-LD), `knowledge-base/`, and `chatbot-api/route.ts`.
2. **Phase 2 (Mailgun):** Document exact manual Mailgun Route configuration (`elance@acya.site` → `acya.consulting@gmail.com`) preserving `contact@`, `support@`, `admin@`, and DNS/MX records, plus incoming email test protocol.
3. **Phase 4 (Knowledge Base + RAG + Prompt + Math Verifier):**
   - Rewrite and expand `knowledge-base/` with verified codebase facts (pricing tiers, 30-day trial, commercial cycle, 16+7 units, negative stock, wood M³, valuation, production, BTP, Qwerty 5 types, TEJ RS certificates, demo/contact).
   - Upgrade `knowledge-base.ts` with Unicode-aware tokenization + French/English/Tunisian Arabic synonym expansion.
   - Add deterministic `src/lib/chatbot/math-verifier.ts` for wood M³ volume calculations.
   - Upgrade system prompt in `route.ts` for role identity, concise commercial conversion, multilingual support (FR/EN/Tunisian Arabic), anti-hallucination, anti-LaTeX, and prompt-injection defense.
4. **Phase 5 & 6 (UX + Security):**
   - Update `ChatWidget.tsx` welcome message, 6 commercial FAQs, subtle contact/demo quick link, accessible labels, and clean footer.
   - Upgrade `ChatMarkdown.tsx` to support Markdown tables and safe `tel:` links.
   - Harden `route.ts` (remove env var leaks, add 64 KB body limit, add upstream timeout, add graceful fallback).
5. **Phase 7 & 8 (Testing & Validation):**
   - Create and run a 25+ question evaluation test suite covering all required categories, plus unit tests (`vitest`), `tsc --noEmit`, `npm run lint`, and `npm run build`.
