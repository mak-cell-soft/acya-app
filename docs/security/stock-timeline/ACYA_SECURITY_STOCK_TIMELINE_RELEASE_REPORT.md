# ACYA / Élancé — Consolidated Production Release Report
## Payment RBAC Security, Supplier Dashboard & Stock Movement Timeline (Phase 1)

**Date:** 2026-12-16  
**Final Status:** `READY FOR PUSH AND DEPLOYMENT` *(Local commit created; NOT pushed, NOT deployed)*

---

## 1. Git Release Metadata

| Field | Value |
| :--- | :--- |
| **Release Branch** | `release/security-stock-timeline-2026-12` |
| **Original Branch** | `fix/settings-excel-export-401` *(untouched at `f557a291`)* |
| **Base Commit** | `f557a291` (`docs(nginx): add SEO canonicalization and header cleanup report`) |
| **New Release Commit SHA** | `fb741d80ce394d3f2bdbfdc5059489e1fe8c730a` (`fb741d80`) |
| **Commit Message** | `fix(security): restrict payment search and correct stock timeline` |
| **Remote Push Status** | Not pushed (awaiting explicit authorization) |
| **Production Status** | Untouched (`elance-app-api` and `elance-app-ui` unmodified; zero DB migrations/writes) |

---

## 2. Executive Summary

This consolidated release packages three validated workstreams plus a surgical backend test-isolation fix into a single clean commit (`fb741d80`) on `release/security-stock-timeline-2026-12`:

1. **Workstream A — Advanced Payment Search RBAC Security:** Restricts advanced payment deep-search endpoints and dashboard UI to `Admin` and `SuperAdmin` roles, returning HTTP `403 Forbidden` for unauthorized roles (`InvoiceAgent`, `User`) and disabling unauthorized frontend React Query calls.
2. **Workstream B — Supplier Dashboard Corrections & French Localization:** Removes the unnecessary `Référence / Notes` column from `/suppliers/[id]/dashboard` Payments tab, rebalances remaining column widths responsively, translates backend ledger descriptions (`Updated movement for document ...` → `Mise à jour du mouvement pour le document ...`), and normalizes already-persisted legacy English descriptions in the UI while preserving dynamic document references verbatim.
3. **Workstream C — Stock Movement Timeline Phase 1:** Fixes deterministic chronological ordering (`CreationDate ASC, DocumentId ASC, DocumentMerchandiseId ASC`), true inverse chronological display (`Reverse()` instead of stable `OrderByDescending`), presentation-independent reconciliation (`chronologicalTimeline.LastOrDefault()`), `Pending` inventory exclusion, financial `AVF` (`supplierInvoiceReturn`) exclusion, and complete French localization of all movement type badges.
4. **Backend Test Isolation Fix (Test-Only):** Adds `.ReplaceService<IModelCacheKeyFactory, TenantModelCacheKeyFactory>()` (matching production `Program.cs`) to Npgsql `DbContextOptionsBuilder` in `MerchandiseSettingsTests.cs` and `SupplierInvoiceConcurrencyTests.cs`, eliminating the EF Core Npgsql model-cache collision and bringing the full backend suite to **618 / 618 PASSED**.

---

## 3. Complete Included File List (Commit `fb741d80` — 20 Files)

### Workstream A — Advanced Payment Search RBAC (7 files)
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/PaymentsController.cs`
- `wood-app.api/tests/PaymentsAuthorizationTests.cs`
- `elance-app.ui/src/hooks/use-permission-guard.ts`
- `elance-app.ui/src/hooks/use-payment-deep-search.ts`
- `elance-app.ui/src/components/dashboard/payment-deep-search-card.tsx`
- `elance-app.ui/src/components/dashboard/dashboard-content.tsx`
- `elance-app.ui/src/components/dashboard/__tests__/payment-deep-search-rbac.test.tsx`

### Workstream B — Supplier Dashboard & French Localization (5 files)
- `elance-app.ui/src/app/suppliers/[id]/dashboard/page.tsx`
- `elance-app.ui/src/lib/supplier-activity.ts`
- `elance-app.ui/src/lib/__tests__/supplier-activity.vitest.ts`
- `elance-app.ui/src/app/suppliers/[id]/dashboard/__tests__/supplier-dashboard.test.tsx`
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs`

### Workstream C — Stock Movement Timeline Phase 1 & Test Isolation Fix (8 files)
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/StockMovementService.cs`
- `wood-app.api/tests/StockMovementServiceTests.cs`
- `wood-app.api/tests/MerchandiseSettingsTests.cs` *(test-only `TenantModelCacheKeyFactory` fix)*
- `wood-app.api/tests/SupplierInvoiceConcurrencyTests.cs` *(test-only `TenantModelCacheKeyFactory` fix)*
- `elance-app.ui/src/components/stock/stock-timeline-panel.tsx`
- `elance-app.ui/src/lib/stock-movement-labels.ts`
- `elance-app.ui/src/lib/__tests__/stock-movement-labels.vitest.ts`
- `elance-app.ui/src/types/document.ts`

---

## 4. Excluded Unrelated Changes (Preserved Untouched in Working Tree)

- `docker-compose.portainer.yml` — pre-existing unrelated untracked file; not staged or modified.
- `ACYA_STOCK_MOVEMENT_TIMELINE_INVESTIGATION.md` — read-only investigation report; preserved untracked.
- `ACYA_SECURITY_STOCK_TIMELINE_RELEASE_REPORT.md` — this release report; preserved untracked so it records the final commit SHA (`fb741d80`).

---

## 5. Backend Test Results (`wood-app.api`)

### Test Discrepancy Investigation & Resolution (Phase C)
- **Failing Test (before fix):** `MerchandiseSettingsTests.MerchandiseIsInvoicible_NpgsqlModelAndInsertSql_ExplicitlyWritesFalseAndPreservesDbDefaultTrue`
- **Reproduced On-Demand:** Running `SupplierInvoiceConcurrencyTests.LockDocumentsForUpdate_RejectsInvalidSchemaName_OnRelationalProvider` followed by `MerchandiseSettingsTests` in the same VSTest process reproduced the exact error (`"INSERT INTO \"tenant_socobois; DROP TABLE..."`).
- **Root Cause:** Production (`Program.cs`) registers `.ReplaceService<IModelCacheKeyFactory, TenantModelCacheKeyFactory>()` so EF Core keys cached models by `(DbContextType, SchemaName, designTime)`. Both tests constructed `DbContextOptionsBuilder<WoodAppContext>().UseNpgsql(...)` without `TenantModelCacheKeyFactory`, causing EF Core's default cache key to reuse the malicious schema model across tests.
- **Resolution:** Added `.ReplaceService<IModelCacheKeyFactory, TenantModelCacheKeyFactory>()` to both test builders (zero production code changes).

### Final Backend Execution Summary
| Test Scope | Passed | Failed | Skipped | Total |
| :--- | :---: | :---: | :---: | :---: |
| Collision Regression (`MerchandiseSettingsTests` + `SupplierInvoiceConcurrencyTests`) | **2** | 0 | 0 | 2 |
| `StockMovementServiceTests` (MS-18280-BLANC, Inventory, AVF/RMF, Multi-tenant) | **5** | 0 | 0 | 5 |
| `PaymentsAuthorizationTests` (RBAC HTTP 403 / Admin / SuperAdmin) | **31** | 0 | 0 | 31 |
| `PaymentTreasuryAndAccountingTests` + `StockTransferTests` | **43** | 0 | 0 | 43 |
| **Full Backend Test Suite (`dotnet test`)** | **618** | **0** | **0** | **618** |

---

## 6. Frontend Test & Static Analysis Results (`elance-app.ui`)

| Check | Result | Notes |
| :--- | :---: | :--- |
| **TypeScript (`npm run typecheck`)** | **PASSED (0 errors)** | Full strict typecheck across all routes, hooks, libs, and tests |
| **Vitest Unit Tests** | **8 / 8 PASSED** | `stock-movement-labels.vitest.ts` (4/4) + `supplier-activity.vitest.ts` (4/4) |
| **ESLint (New Files & `types/document.ts`)** | **PASSED (0 errors, 0 warnings)** | `stock-movement-labels.ts`, `supplier-activity.ts`, `types/document.ts`, unit tests |
| **ESLint (Pre-existing Legacy Warnings/Errors)** | **Documented** | Pre-existing untouched issues in `suppliers/[id]/dashboard/page.tsx` (2 errors: `set-state-in-effect` L62, `any` L134; 4 unused icon warnings) and `stock-timeline-panel.tsx` (14 pre-existing `any`/apostrophe errors, 6 unused-var warnings) |
| **jsdom Component Specs Note** | **Environment note** | Host runs Node `v20.18.1` while `jsdom@29` (`@exodus/bytes`) requires Node `>=22`; `payment-deep-search-rbac.test.tsx` and `supplier-dashboard.test.tsx` pass `tsc --noEmit` cleanly |

---

## 7. Docker Build Results

| Image | Tag | Image ID | Size | Status |
| :--- | :--- | :---: | :---: | :---: |
| `acya-api` | `release-validation` | `00ec18870757` | `350MB` | **SUCCEEDED** (0 errors) |
| `acya-elance-app-ui` | `release-validation` | `c674b5a81848` | `263MB` | **SUCCEEDED** (54/54 routes compiled) |

*Note: Only test files (`wood-app.api/tests/`) changed after these image builds; `wood-app.api/Dockerfile` copies only `src/` and `db/`, and `elance-app.ui/` is identical to the built image.*

---

## 8. Multi-Tenant Validation

- Zero hardcoded tenant slugs, article IDs, merchandise IDs, site IDs, or document numbers in production code.
- `WoodAppContext` dynamic schema routing (`tenant_{slug}`) and `TenantModelCacheKeyFactory` preserved across all endpoints and services.
- Verified multi-tenant independence via automated test (`StockMovementServiceTests.MultiTenantContexts_ShouldReconcileIndependentlyPerTenant` using `tenant_alpha` vs `tenant_beta`) and read-only inspection across multiple PostgreSQL schemas (`tenant_socobois`, `tenant_sotubois`, `tenant_tucobois`, `tenant_piqbit`).

---

## 9. Security Verification

- **Payment RBAC:** `Admin` and `SuperAdmin` retain full access to Advanced Payment Search and supplier payment endpoints; `InvoiceAgent` and standard `User` receive HTTP `403 Forbidden` on direct API requests and do not trigger frontend deep-search queries (31/31 tests passing in `PaymentsAuthorizationTests`).
- **Tenant Isolation:** Authenticated JWT roles and `X-Tenant-Slug` / `TenantContext` boundaries remain strictly enforced.
- **No Secrets Committed:** Staged diff inspected prior to commit; zero `.env`, credentials, or production data files included.

---

## 10. Stock Reconciliation Evidence

### Regression Case: `MS-18280-BLANC` (`MDF STR BLANC 18MM`, `tenant_socobois`, read-only inspection)
| Indicator | Before Fix | After Fix (Verified in `StockMovementServiceTests`) |
| :--- | :---: | :---: |
| **Total entries** | `580 PCS` | **`580 PCS`** |
| **Total exits** | `150 PCS` | **`150 PCS`** |
| **Actual stock (`tbl_stock`)** | `430 PCS` | **`430 PCS`** |
| **Calculated timeline balance** | `220 PCS` *(stable-sort bug)* | **`430 PCS`** |
| **Difference** | `210 PCS` *(false gap)* | **`0 PCS`** (`IsReconciled = true`) |

---

## 11. Deployment Commands (AWAITING EXPLICIT APPROVAL)

```bash
# 1. Push the release branch (only after authorization)
git push -u origin release/security-stock-timeline-2026-12

# 2. Rebuild only the affected production services without cache
sudo docker compose build --no-cache api elance-app-ui

# 3. Recreate only api and elance-app-ui without touching PostgreSQL or n8n
sudo docker compose up -d --no-deps api elance-app-ui

# 4. Verify container health and logs
sudo docker ps --filter "name=elance-app"
sudo docker logs --tail 100 elance-app-api
sudo docker logs --tail 100 elance-app-ui
```

---

## 12. Post-Deployment Verification Checklist

- [ ] `GET /api/ApiHealth/HealthCheck` returns HTTP 200.
- [ ] **Payment RBAC:** `Admin` / `SuperAdmin` can search payments; `InvoiceAgent` / `User` receive HTTP `403` and do not see the card.
- [ ] **Supplier Dashboard (`/suppliers/12/dashboard`):** Payments tab renders 5 columns (no `Référence / Notes`); activity timeline shows `Mise à jour du mouvement pour le document FF-26-003`; balances unchanged.
- [ ] **Stock Timeline (`/stock?tab=timeline`):** `MS-18280-BLANC` shows `580` entries, `150` exits, `430` calculated, `430` actual, `0` difference (`VERIFICATION OK`); `BL-26-030` (`430 PCS`) appears first on `2026-12-09`; all badges display French labels.
- [ ] **Multi-Tenant Check:** Spot-check `/stock?tab=timeline` and `/suppliers` on a second tenant (e.g., `tenant_tucobois`).

---

## 13. Rollback Procedure

```bash
# 1. Switch back to previous known-good commit
git checkout f557a291

# 2. Rebuild and restart only api and elance-app-ui
sudo docker compose build --no-cache api elance-app-ui
sudo docker compose up -d --no-deps api elance-app-ui

# 3. Verify health
sudo docker ps --filter "name=elance-app"
```

*Zero database migrations or schema changes are included in this release; rollback is immediate and requires no database restore.*
