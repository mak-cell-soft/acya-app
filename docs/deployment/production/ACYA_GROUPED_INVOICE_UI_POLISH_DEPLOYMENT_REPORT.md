# ACYA / Élancé — Grouped Invoice Modal UI Polish Deployment Report

**FINAL STATUS: `DEPLOYED / VISUAL UAT PENDING`**

---

## 1. Commit & Scope Summary

| Field | Value |
| :--- | :--- |
| **Branch** | `main` |
| **Commit SHA** | `12840b001b95884694d35f6b66a8979a24392026` |
| **Previous HEAD** | `378cdfb784f029fee2e969eb792cf77b15515f54` |
| **Commit Message** | `feat(ui): polish grouped invoice generation modal` |
| **Remote Push Verification** | Fast-forward push `378cdfb7..12840b00` to `origin/main`; `git ls-remote origin refs/heads/main` confirmed `12840b001b95884694d35f6b66a8979a24392026` |

### Files Committed (Exactly 3 Frontend Files)
1. `elance-app.ui/src/components/sales/customer-batch-conversion-modal.tsx`
2. `elance-app.ui/src/components/sales/hierarchical-bl-invoice-selector.tsx`
3. `elance-app.ui/src/components/sales/__tests__/hierarchical-bl-invoice-selector.test.tsx`

### Scope & Financial Integrity Protection
- Backend / API (`wood-app.api/`): **0 changes**
- Backoffice (`bo-acya-app/`): **0 changes**
- Database / migrations: **0 changes**
- Financial calculation module (`elance-app.ui/src/lib/invoice-math.ts`): **0 changes**
- Pre-deployment validation (canonical `node:20-alpine` / Node `v20.20.2`):
  - `npx tsc --noEmit`: **PASS** (0 errors)
  - `npx eslint`: **PASS** (0 errors, 0 warnings)
  - `npx vitest run` (`invoice-math.vitest.ts` + `hierarchical-bl-invoice-selector.test.tsx`): **12/12 PASS**
  - `git diff --check`: **PASS**

---

## 2. Docker Build & Deployment Execution

| Field | Value |
| :--- | :--- |
| **Service Deployed** | `elance-app-ui` ONLY (`--no-deps`) |
| **Build Command** | `sudo docker compose build --no-cache elance-app-ui` |
| **Build Start (UTC)** | `2026-12-09T14:38:14Z` |
| **Build End (UTC)** | `2026-12-09T14:40:48Z` (153.8s) |
| **Build Result** | **SUCCESS** (`sha256:7c0fe3f8a2cbdfcd332d92ac1385e01804a04745ab86d138cc28bb0c3f08d186`) |
| **Deploy Command** | `sudo docker compose up -d --no-deps elance-app-ui` |
| **Deployment Timestamp (UTC)** | `2026-12-09T14:41:35Z` |

---

## 3. Rollback Image Reference

The previously deployed `elance-app-ui` image was preserved prior to build:

| Tag | Image SHA256 |
| :--- | :--- |
| `acya-elance-app-ui:pre-ui-polish-20261209` | `sha256:898d8d1f209813dbd0e29f3521a816a02b5883ad1265d4e6c1cbc9ec3f536ec3` (short ID: `898d8d1f2098`) |

No Docker images were pruned, no rollback images were deleted, and no persistent volumes were touched.

---

## 4. Post-Deployment Verification

### Container Health & Isolation
- `elance-app-ui`: **Up** (`StartedAt: 2026-12-09T14:41:35.578881094Z`, `RestartCount: 0`, running `sha256:7c0fe3f8a2cbdfcd332d92ac1385e01804a04745ab86d138cc28bb0c3f08d186`).
- Unrelated services confirmed **untouched** (zero restarts):
  - `elance-app-api`: `Up 19 hours (healthy)`
  - `admin-elance-front`: `Up 9 days`
  - `admin-elance-back`: `Up 9 days`
  - `n8n`: `Up 12 days`
  - `postgres-n8n`: `Up 2 months (healthy)`
  - `8cdff3364501_wood-app-postgres`: `Up 2 months (healthy)`

### Container Logs (`sudo docker logs --tail 50 elance-app-ui`)
```text
▲ Next.js 16.4.6
- Local:         http://localhost:3000
- Network:       http://0.0.0.0:3000
✓ Ready in 0ms
✓ Running next.config took 1.7ms
```
Errors observed: **None**.

### HTTP & Deployed Bundle Verification
| Endpoint | Status | Response Time |
| :--- | :--- | :--- |
| `http://127.0.0.1:5000/` (container direct) | **HTTP 200** | `0.074s` |
| `http://127.0.0.1:5000/sales` (container direct) | **HTTP 200** | `0.014s` |
| `https://socobois.acya.site/` (via Nginx TLS) | **HTTP 200** | `0.023s` |
| `https://socobois.acya.site/sales` (via Nginx TLS) | **HTTP 200** | `0.019s` |

Live bundle inspection inside `elance-app-ui` (`/app/.next/static/`):
- Confirmed new modal width class (`1360px`) present in compiled static assets (`1q6r-0vntnvdr.css`, `1so37gu2hmw42.js`).
- Confirmed `"Estimation serveur"` occurrences in compiled static assets: **0**.

---

## 5. Remaining Visual / Business UAT Checks (User Action Required)

Because no headless browser is installed on this server and the user retains final sign-off for business UAT, please complete live inspection on **`https://socobois.acya.site/sales`** at `1366 × 768` and `1920 × 1080`:

- [ ] Open **Sales → Facturation Groupée** (`Générer Facture Groupée de la Journée`).
- [ ] Verify wider modal layout, centering, and comfortable outer margins.
- [ ] Verify merchandise table readability (column headings, descriptions, quantity inputs, PU HT, TVA, TTC, status badges) with no unwanted horizontal overflow.
- [ ] Verify right settings & financial summary panel (no `"Estimation serveur"` badge, no redundant disclaimer, clear subtotal/discount/HT/TVA/stamp/TTC hierarchy, highlighted final TTC).
- [ ] Verify vertical scrolling and persistent footer button visibility.
- [ ] Generate a test grouped invoice using controlled Socobois test data and verify the final TTC invariant matches expectations.
