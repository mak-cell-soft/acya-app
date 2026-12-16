# ACYA Élancé — AI Assistant Improvement Report

**Date:** 2026-12-16  
**Scope:** Knowledge Base, RAG Engine, Deterministic Math Verification, System Prompt, Security, and Chatbot UX (`elance-app.ui`)  
**Status:** Implemented & Validated

---

## 1. Summary of Improvements Implemented

### 1.1 Knowledge Base Enrichment & Factual Alignment (`elance-app.ui/knowledge-base/`)
Replaced outdated and incomplete documentation with **5 verified Markdown documents** grounded directly in the ACYA codebase (`pricing-section.tsx`, `measurement-units.ts`, `wood-stock-utils.ts`, `QwertyImportController.cs`, `TejController.cs`, `TejRsDialog`):

| Document | Verified Coverage |
| :--- | :--- |
| `01-plateforme-elance.md` | Platform overview, exact 3-tier annual pricing (**450 DT HT/an** Socle Standard, **600 DT HT/an** 1 Module Production OU Chantiers, **800 DT HT/an** Tous les modules), **30-day free trial without commitment**, demo & onboarding process, multi-tenant PostgreSQL schema isolation, official contact info (`+216 51 625 352`, `elance@acya.site`, `/contact`). |
| `02-modules-ventes-achats-facturation.md` | Full commercial cycle (clients, suppliers, quotes, BC, BL, invoices, returns/credit notes), mixed product/service invoicing, purchases & receipts, payments & financial tracking. |
| `03-stock-bois-production-chantiers.md` | 16 merchandise units + 7 service units with integer/decimal rules, multi-depot transfers & physical inventory, negative stock configuration (`allowNegativeStock`), wood M³ calculation formula & examples, inventory valuation, Production module (OF, raw materials, labor & cost of goods), BTP Chantiers module (phases, expenses, caisse de chantier, profitability). |
| `04-tresorerie-equipe-mobile.md` | Treasury (cash, checks, calibrated Tunisian traites, bank slips, reconciliation), Team/RBAC/HR, Vehicles fleet, Mobile app, Settings. |
| `05-integrations-qwerty-tej.md` | **Qwerty** secure webservice (`api/integrations/qwerty`) supporting all 5 operation types (`vente`, `achat`, `banque`, `caisse`, `rs`) per fiscal year/month; **TEJ** Tunisian Ministry of Finance Retenue à la Source (RS) certificate integration (Matricule Fiscal auth, beneficiary verification, TTC millimes calculation, XML generation/submission); Excel/PDF exports, email & real-time notifications. |

### 1.2 Multilingual RAG Retrieval Upgrade (`src/lib/chatbot/knowledge-base.ts`)
- Updated `tokenize()` to support Unicode Arabic script (`\u0600-\u06ff`) and normalize Arabic alef/hamza variants instead of stripping non-ASCII letters.
- Added `CROSS_LINGUAL_SYNONYMS` query expansion mapping French, English, Arabic, and Tunisian Arabizi domain keywords (`price/pricing/soum/سوم`, `wood/timber/خشب`, `construction/btp/شانتي`, `withholding/rs/tej`, `demo`, `contact`, etc.) to indexed French KB terms.

### 1.3 Deterministic Wood M³ Math Verifier (`src/lib/chatbot/math-verifier.ts`)
- Added a safe, zero-`eval` server-side calculation module that detects 3-dimension wood volume queries (`mm`, `cm`, `m`, and compact section notations like `50x225mm`) and piece counts.
- Computes exact `unitVolumeM3` and `totalVolumeM3` deterministically and injects a `[CALCUL VÉRIFIÉ PAR LE SERVEUR]` block into the LLM prompt so mathematical results are never approximated.

### 1.4 System Prompt, Token Efficiency & Security Hardening (`src/app/chatbot-api/route.ts`)
- **Identity & Languages:** Professional commercial & functional advisor for Élancé by ACYA; French by default with native support for English and Tunisian Arabic.
- **Response Quality:** Concise structure, concrete examples, step-by-step technical explanations, no repetitive introductions on ongoing turns (`hasHistory`), strict anti-hallucination, and explicit no-LaTeX formatting rule.
- **Contextual Commercial Conversion:** Naturally guides interested prospects toward demo booking, 30-day free trial, or contacting ACYA (`+216 51 625 352`, `elance@acya.site`, `/contact`) without forcing sales pitches into purely technical replies.
- **Security & Reliability:**
  - Enforced **64 KB hard payload byte-size cap** (`413 Payload Too Large`) before JSON parsing.
  - Removed all internal environment variable leaks (`GROQ_API_KEY`, `OPENROUTER_API_KEY`, `.env`) from client-facing error messages.
  - Added **25-second upstream fetch timeout** combined with client abort propagation.
  - Added graceful fallback messages containing official ACYA contact details when the AI provider is unavailable or rate-limited.
  - Hardened prompt-injection and private tenant-data refusal rules.
  - Optimized RAG chunk retrieval to `topK: 3` after live testing revealed Groq free-tier TPM throttling at `topK: 5`.

### 1.5 Chatbot UX & Markdown Renderer Improvements (`ChatWidget.tsx`, `ChatMarkdown.tsx`)
- Updated welcome message to the exact commercial introduction requested.
- Replaced the 4 legacy FAQs with the **6 commercially relevant FAQs** (modules, subscription tariffs, wood M³ stock, BTP chantiers, Qwerty integration, demo request).
- Added subtle commercial quick links (`Démo` → `/contact`, clickable `+216 51 625 352` → `tel:+21651625352`) in the widget footer and a `Contacter ACYA` action alongside `Réessayer` in error states.
- Upgraded `ChatMarkdown.tsx` to render **Markdown tables** cleanly with `tabular-nums` and allow validated **`tel:` links** and angle-bracket auto-links while maintaining strict XSS protection (no `dangerouslySetInnerHTML`, `javascript:` stripped).

---

## 2. Files Modified & Added

- `elance-app.ui/knowledge-base/01-plateforme-elance.md` (updated)
- `elance-app.ui/knowledge-base/02-modules-ventes-achats-facturation.md` (updated)
- `elance-app.ui/knowledge-base/03-stock-bois-production-chantiers.md` (updated)
- `elance-app.ui/knowledge-base/04-tresorerie-equipe-mobile.md` (updated)
- `elance-app.ui/knowledge-base/05-integrations-qwerty-tej.md` (new)
- `elance-app.ui/src/lib/chatbot/math-verifier.ts` (new)
- `elance-app.ui/src/lib/chatbot/knowledge-base.ts` (updated)
- `elance-app.ui/src/app/chatbot-api/route.ts` (updated)
- `elance-app.ui/src/components/chatbot/ChatMarkdown.tsx` (updated)
- `elance-app.ui/src/components/chatbot/ChatWidget.tsx` (updated)
- `elance-app.ui/src/lib/chatbot/__tests__/knowledge-base.vitest.ts` (updated)
- `elance-app.ui/src/components/chatbot/__tests__/ChatWidget.test.tsx` (updated)
- `elance-app.ui/vitest.config.ts` (updated `__dirname` → `process.cwd()` for Node 20 ESM compatibility)
