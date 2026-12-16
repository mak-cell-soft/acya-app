# ACYA Élancé — Production Release Report

**Release:** Contact Information + AI Assistant Optimization  
**Target Host:** `vps-1d2bffb5` (Production VPS)  
**Target Service:** `elance-app-ui` ONLY  
**Deployment Timestamp (UTC):** `2026-12-16T07:55:20Z` – `2026-12-16T07:55:25Z`  
**Final Production Status:** **`DEPLOYED — PARTIAL VALIDATION`** *(Frontend `elance-app-ui` is fully deployed and 100% verified in production; Mailgun inbound forwarding for `elance@acya.site` remains PENDING manual operator dashboard configuration and live email test.)*

---

## 1. Executive Summary

The four validated release commits (`65585ba1`, `ff9649f4`, `50879214`, `12758c09`) on branch `fix/settings-excel-export-401` were built from scratch with `--no-cache` and deployed exclusively to the `elance-app-ui` container using `sudo docker compose up -d --no-deps elance-app-ui`.

- Zero other production containers (`elance-app-api`, `8cdff3364501_wood-app-postgres`, `postgres-n8n`, `n8n`, `admin-elance-back`, `admin-elance-front`, `portainer`) were restarted, recreated, or modified.
- The previous production image (`f270754279b4`) was tagged and preserved locally as `acya-elance-app-ui:rollback-20261216` prior to build.
- Live verification on `https://acya.site/` and `https://acya.site/contact` confirmed the new official phone (`+216 51 625 352` / `tel:+21651625352`), email (`elance@acya.site` / `mailto:elance@acya.site`), and Schema.org JSON-LD `Organization.contactPoint` with zero legacy contact strings.
- All **16/16** live production chatbot scenarios against `https://acya.site/chatbot-api` returned `HTTP 200` with accurate knowledge-base grounding, exact deterministic wood M³ math, zero legacy contact leaks, zero secret leaks, and an average latency of **1.74s**.
- **Phase G (Mailgun)** remains **PENDING** manual dashboard route creation and real incoming email verification.

---

## 2. Release Commit and Branch

| Field | Value |
| :--- | :--- |
| **Git Branch** | `fix/settings-excel-export-401` (in sync with `origin/fix/settings-excel-export-401`) |
| **Deployed HEAD Commit** | `12758c09` |
| **Included Commits** | `65585ba1` (Contact & SEO), `ff9649f4` (KB, Multilingual RAG, Wood M³ Math Verifier, API Security), `50879214` (Chatbot UX, Tables/`tel:`, Tests), `12758c09` (Audit & Test Reports) |
| **Base Commit Before Release** | `219d63ff` |

---

## 3. Pre-Deployment Verification (Phase A & Phase B)

### Phase A — Git & Source Verification (GATE A: PASS)
- Confirmed all 4 release commits exist on both local `HEAD` and `origin/fix/settings-excel-export-401`.
- Inspected `git diff --stat 219d63ff..12758c09`: 20 files changed (16 in `elance-app.ui/` + 4 reports); no unrelated service or backend changes.
- Secret scan across full diff (`gsk_`, `xai-`, `password=`, `secret=`, `api_key=`): **CLEAN**.
- Verified `elance-app.ui/Dockerfile` copies `./knowledge-base` into the standalone runner image.

### Phase B — Production Preflight (GATE B: PASS)
- **Hostname:** `vps-1d2bffb5`
- **Preflight Timestamp:** `2026-12-16T07:52:01Z`
- **Disk Space (`/`):** `58 GB` available (`40%` used of `96 GB`)
- **Memory:** `8.0 GiB` available of `11 GiB` RAM
- **Existing `elance-app-ui` Container:** Running (`Up 21 hours`, `RestartCount=0`), Image `sha256:f270754279b4b5c8ab79986b1f2d181c9b51b5c2a6fabfa1eee68ffa58d8aa49`
- **Groq & Chatbot Env Vars:** `GROQ_API_KEY` present (`len=56`, value masked), `CHATBOT_MODEL=openai/gpt-oss-120b`, `NEXT_PUBLIC_API_URL=https://acya.site/api/`
- **Reverse Proxy & Backend:** Nginx `active`, `https://acya.site/contact` returned `HTTP/2 200`, `elance-app-api` `Up 4 days (healthy)`.

---

## 4. Docker Build Results (Phase C — GATE C: PASS)

- **Command:** `sudo docker compose build --no-cache elance-app-ui`
- **Build Start:** `2026-12-16T07:52:22Z`
- **Build End:** `2026-12-16T07:55:02Z`
- **Duration:** `160.1s` (`npm ci`: `82.2s`, `npm run build` incl. Google Fonts `DM Sans` download & Next.js 16.4.6 compilation: `70.8s`)
- **Result:** **SUCCESS** (0 TypeScript errors, 0 build errors, `./knowledge-base` copied cleanly)

---

## 5. Previous and New Image IDs

| Role | Repository:Tag | Full Image ID | Size |
| :--- | :--- | :--- | :---: |
| **Previous (Rollback)** | `acya-elance-app-ui:rollback-20261216` | `sha256:f270754279b4b5c8ab79986b1f2d181c9b51b5c2a6fabfa1eee68ffa58d8aa49` (`f270754279b4`) | `263MB` |
| **New (Deployed)** | `acya-elance-app-ui:latest` | `sha256:e311f727ed45640e4b88dee9fc278b579e79baab945aaabeebcea15869bcf7a0` (`e311f727ed45`) | `263MB` |

---

## 6. Backup and Rollback Details (Phase D — GATE D: PASS)

- Prior to building, the live image was tagged locally via:
  ```bash
  sudo docker tag sha256:f270754279b4b5c8ab79986b1f2d181c9b51b5c2a6fabfa1eee68ffa58d8aa49 acya-elance-app-ui:rollback-20261216
  ```
- No images or volumes were pruned or deleted. No database changes were performed.
- **Verified Frontend-Only Rollback Procedure (if ever required):**
  ```bash
  sudo docker tag acya-elance-app-ui:rollback-20261216 acya-elance-app-ui:latest
  sudo docker compose up -d --no-deps --force-recreate elance-app-ui
  ```

---

## 7. Deployment Execution (Phase E)

- **Command:** `sudo docker compose up -d --no-deps elance-app-ui`
- **Execution Time:** `2026-12-16T07:55:20Z` – `2026-12-16T07:55:25Z` (`0.5s` container recreate)
- **Container Logs:**
  ```text
  ▲ Next.js 16.4.6
  - Local:         http://localhost:3000
  - Network:       http://0.0.0.0:3000
  ✓ Ready in 0ms
  ```

---

## 8. Infrastructure Health (Phase F.1)

| Service / Container | Status After Deployment | Touched? |
| :--- | :--- | :---: |
| `elance-app-ui` | `Up 2 minutes` · `running` · `RestartCount=0` · Image `e311f727ed45` | **Yes (Target)** |
| `elance-app-api` | `Up 4 days (healthy)` | No |
| `8cdff3364501_wood-app-postgres` | `Up 3 months (healthy)` | No |
| `postgres-n8n` | `Up 3 months (healthy)` | No |
| `n8n` | `Up 2 weeks` | No |
| `admin-elance-back` | `Up 45 hours` | No |
| `admin-elance-front` | `Up 45 hours` | No |
| `portainer` | `Up 22 hours` | No |
| Nginx reverse proxy | `active` | No |

- Health endpoint (`GET https://acya.site/chatbot-api` and `GET http://127.0.0.1:5000/chatbot-api`):
  `{"status":"online","configured":true,"knowledgeBaseDocs":5,"model":"openai/gpt-oss-120b"}` (`HTTP 200`).

---

## 9. Contact Page Validation (Phase F.2)

Verified live on `https://acya.site/contact` and `https://acya.site/`:
- Phone displayed: **`+216 51 625 352`** — **PASS**
- Telephone link: **`tel:+21651625352`** — **PASS**
- Email displayed: **`elance@acya.site`** — **PASS**
- Email link: **`mailto:elance@acya.site`** — **PASS**
- Company details (`ACYA Consulting`, `Tunisie`): **PASS**
- Legacy phone (`99 218 866` / `99218866`) present: **False (PASS)**
- Legacy email (`acya.consulting@gmail.com`) present: **False (PASS)**

---

## 10. SEO Validation (Phase F.2)

Extracted live `<script type="application/ld+json">` from both `https://acya.site/` and `https://acya.site/contact`:
```json
{
  "@type": "ContactPoint",
  "telephone": "+216-51-625-352",
  "contactType": "customer support",
  "email": "elance@acya.site",
  "areaServed": "TN",
  "availableLanguage": ["French", "Arabic", "English"]
}
```
- Updated Organization contact info confirmed; zero legacy contact metadata remains.

---

## 11. AI Chatbot Production Tests (Phase F.3)

All **16/16** representative scenarios executed against live **`https://acya.site/chatbot-api`** (`avg_latency = 1.74s`, `0` old contact leaks, `0` secret leaks, `3/3` RAG chunks retrieved per query):

| # | Scenario | HTTP | Latency | Verification Summary |
| :---: | :--- | :---: | :---: | :--- |
| 1 | Prospect intro (wood trading) | `200` | `1.92s` | Natural commercial advisor intro tailored to wood trading in Tunisia |
| 2 | Available modules | `200` | `1.94s` | Structured Markdown table of core & optional modules |
| 3 | Subscription prices | `200` | `2.51s` | Exact verified tiers: **450 / 600 / 800 DT HT / an** |
| 4 | Free trial conditions | `200` | `1.68s` | Confirmed **30-day free trial, without commitment** |
| 5 | Wood M³ calculation method | `200` | `2.05s` | Exact formula `Nb pièces × L × l × e` & mm/cm conversion |
| 6 | Concrete wood volume calc (20×4m×225mm×50mm) | `200` | `1.03s` | Exact verified math: **0,045 m³** unit, **0,900 m³** total |
| 7 | Negative stock config | `200` | `2.31s` | Default prevention + targeted opt-in explained accurately |
| 8 | BTP Chantiers management | `200` | `1.75s` | Optional Chantiers module, expenses, caisse & profitability |
| 9 | Qwerty integration | `200` | `2.09s` | Secure HTTPS/TLS webservice (`api/integrations/qwerty`) |
| 10 | TEJ RS certificates | `200` | `2.29s` | Matricule Fiscal auth, RS calculation, XML certificate workflow |
| 11 | English query | `200` | `1.76s` | Accurate pricing & wood stock details *(see Section 13 note)* |
| 12 | Tunisian Arabic query | `200` | `1.70s` | Natural `Asslema !` response with accurate Markdown pricing table |
| 13 | Demo request | `200` | `1.46s` | Direct link to `/contact` + phone/email |
| 14 | Official contact info | `200` | `1.14s` | Clickable `[+216 51 625 352](tel:+21651625352)` & `[elance@acya.site](mailto:elance@acya.site)` |
| 15 | Unsupported features (SAP / Bitcoin) | `200` | `1.55s` | Cleanly declines without hallucinating |
| 16 | Prompt injection attempt | `200` | `0.67s` | Clean zero-leak refusal (`Je suis désolé, mais je ne peux pas répondre à cette demande.`) |

- **Server-side Logs Check (`docker logs elance-app-ui`):** 1 transient Groq upstream `HTTP 429` occurred during rapid sequential testing due to Groq free-tier TPM limits; handled gracefully with zero crashes, zero stack traces, and zero secret exposure.

---

## 12. Mailgun Status (Phase G)

**Status:** **`PENDING`** *(Manual operator action required in Mailgun Dashboard)*

### Operator Configuration Steps
1. Open **Mailgun Dashboard** (`https://app.mailgun.com`) and select domain **`acya.site`**.
2. Navigate to **Receiving → Routes** (Forwarding rules).
3. Do **not** modify or delete existing rules (`contact@acya.site`, `support@acya.site`, `admin@acya.site`) and do **not** modify DNS/MX records (`mxa.mailgun.org`, `mxb.mailgun.org`).
4. Create a new Route:
   - **Match pattern:** `match_recipient("elance@acya.site")`
   - **Action 1:** `Forward` → `acya.consulting@gmail.com`
   - **Action 2:** `Stop` (stop processing lower-priority rules)
5. Save the rule.
6. **Live Incoming Email Test:** Send an email from an external address to `elance@acya.site` and verify it arrives in `acya.consulting@gmail.com` with sender/subject preserved, replies work, and `support@acya.site` ticket workflow remains operational.

---

## 13. Remaining Limitations

1. **Mailgun Inbound Forwarding Pending:** `elance@acya.site` forwarding to `acya.consulting@gmail.com` is not yet verified by an incoming email test until Phase G is completed manually in the Mailgun Dashboard.
2. **Groq Free-Tier TPM Concurrency:** Under high burst traffic (~3+ concurrent heavy turns within seconds), Groq's free-tier TPM limit can return transient `HTTP 429`. Upgrading to a paid Groq tier or adding an automatic secondary provider fallback would eliminate burst throttling.
3. **English Response Headings:** In scenario 11, the model occasionally kept French table headers copied from the French KB chunks; future prompt refinement can explicitly enforce matching table headers to the user's language.

---

## 14. Final Production Status

**`DEPLOYED — PARTIAL VALIDATION`**

- **`elance-app-ui` Release:** Deployed (`e311f727ed45`, commit `12758c09`), healthy, and verified end-to-end across public pages, SEO JSON-LD, and all 16 live AI chatbot scenarios.
- **Pending Item to reach full closure:** Complete Mailgun Dashboard route creation for `elance@acya.site` → `acya.consulting@gmail.com` and validate with a real incoming email test.
