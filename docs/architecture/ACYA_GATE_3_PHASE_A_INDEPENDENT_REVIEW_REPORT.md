# ACYA / Élancé — GATE 3 Independent Technical Review Report
## Phase A — Security, Data Integrity & Architecture Verification

> **Review Date (UTC):** `2026-12-08` (`10:16Z` – `10:19Z`)  
> **Review Mode:** **STRICTLY READ-ONLY INDEPENDENT REVIEW** *(Zero source, migration, test, config, DB, Docker, or Git modifications performed)*  
> **Executive Verdict:** **`CONDITIONAL PASS — LIMITED REMEDIATION REQUIRED.`**  
> **Deployment Authorization Status:** **NOT AUTHORIZED FOR PRODUCTION DEPLOYMENT** *(Requires resolving HIGH finding **F-01** and MEDIUM findings **F-02** / **F-03**, re-verifying, and separate explicit stakeholder production approval.)*

---

## 1. Executive Verdict

**`CONDITIONAL PASS — LIMITED REMEDIATION REQUIRED.`**

Phase A's core architecture, `v0.47` SQL idempotency, RBAC (`[Authorize(Roles = "Admin,SuperAdmin")]`), tenant isolation, `DocumentController` existing-merchandise flag protection, `InventoryController` initialization, Settings → Stock UI, Vitest B6 operationalization, and automated test suites (`478/478` backend, `8/8` frontend Vitest, `tsc`, Tier 1 & Tier 2 ESLint, Docker builder) are independently verified and structurally sound.

However, independent source-code inspection uncovered **1 HIGH defect** (invisible to EF Core InMemory tests, active on real PostgreSQL) and **2 MEDIUM defects** that require targeted, small remediation before Phase A is cleared for production deployment or GATE 4 progression:

| Severity | Count | Summary |
| :---: | :---: | :--- |
| **CRITICAL** | **0** | None. |
| **HIGH** | **1** | **F-01:** EF Core 7 `.HasDefaultValue(true)` on non-nullable `bool Merchandise.IsInvoicible` (`ValueGeneratedOnAdd`) causes EF Core to omit `isinvoicible` on PostgreSQL `INSERT` whenever `IsInvoicible == false`, silently coercing new non-invoicible merchandise to `TRUE`. |
| **MEDIUM** | **2** | **F-02:** `settings/page.tsx` tab state (`selectedTab ?? tabParam`) ignores subsequent `?tab=...` navigation links once a user has clicked any tab.<br>**F-03:** `MerchandiseDto.isinvoicible` lacks `= true` initializer, so newly created merchandise via `DocumentController.Add`/`Update` still persists `false` when JSON omits `isinvoicible`. |
| **LOW** | **3** | **F-04:** `MerchandiseRepository` does not pre-verify JWT `updatedById` exists/is active in tenant `tbl_app_user` (FK error risk for non-tenant tokens) and updates `UpdatedById`/audit log even on no-op flag values in bulk updates.<br>**F-05:** Bare-host Vitest blocked by host `node v20.18.1` (`< 20.19.0`); runs deterministically in canonical `node:20-alpine` (`v20.20.2`) with minor Vite CJS warning.<br>**F-06:** Pre-existing `DocumentController.Add` Case 2 (`L1252`) marks untouched existing merchandise `EntityState.Modified` (does not alter flags, noted for awareness). |

---

## 2. Reference Documents and Revision Numbers

| Document | Verified Revision / Status | Path |
| :--- | :--- | :--- |
| Implementation Plan | **Revision 1.5** *(Phase A Implemented)* | `docs/architecture/ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md` |
| Formal GATE 0 Closure Report | **CLOSED** (`2026-12-08T09:45:48Z`, B6 temp waiver) | `docs/architecture/ACYA_GATE_0_FORMAL_CLOSURE_REPORT.md` |
| GATE 1 Read-Only Audit Report | **PASS** (`2026-12-08`, `17/17` D1, `8/8` D8, `17/17` Companion) | `docs/architecture/ACYA_MERCHANDISE_INVOICING_GATE_1_READ_ONLY_AUDIT_REPORT.md` |
| Phase A Implementation Report | **Reported Complete** (`2026-12-08`) | `docs/architecture/ACYA_PHASE_A_IMPLEMENTATION_REPORT.md` |

---

## 3. Actual Files Reviewed

Independently inspected actual file contents and full `git diff` across all Phase A files:

### Migrations & Data Layer
- `wood-app.api/db/wood/v0.47/01_merchandise_flags_defaults_and_index.sql`
- `wood-app.api/db/FullDb_Migration/full_migration.sql` (`L400–415`, `L538–544`)
- `wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/20261208100000_AddMerchandiseFlagsDefaultsAndIndex.cs`
- `wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/WoodAppContextModelSnapshot.cs` (`L1203–1256`)
- `wood-app.api/src/ms.webapp.api.acya.core/Entities/Merchandise.cs`
- `wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Stock/MerchandiseConfiguration.cs`

### Backend API, Repositories, Services & Tests
- `wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/MerchandiseDto.cs`
- `wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/MerchandiseRepository.cs`
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/MerchandiseController.cs`
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs` (`L1201–1275`, `L2303–2335`, `L2995–3008`)
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/InventoryController.cs` (`L197–225`, `L335–365`)
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PricingGridService.cs` (`L125–153`, cross-check)
- `wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/ProductionRepository.cs` (`L590–617`, cross-check)
- `wood-app.api/tests/MerchandiseSettingsTests.cs`

### Frontend Code, Vitest Setup & Tests
- `elance-app.ui/package.json` & `elance-app.ui/package-lock.json` *(lockfile diff confirmed `0` lines)*
- `elance-app.ui/vitest.config.ts` & `elance-app.ui/src/test/vitest.setup.ts`
- `elance-app.ui/src/types/stock.ts` & `elance-app.ui/src/types/merchandise.ts`
- `elance-app.ui/src/services/components/merchandise.service.ts`
- `elance-app.ui/src/hooks/use-merchandise.ts`
- `elance-app.ui/src/components/settings/stock-tab.tsx`
- `elance-app.ui/src/app/settings/page.tsx`
- `elance-app.ui/src/components/purchases/supplier-return-form.tsx`
- `elance-app.ui/src/app/purchases/receipt/new/page.tsx`
- `elance-app.ui/src/components/settings/__tests__/stock-tab.test.tsx`

---

## 4. Migration Review (`v0.47`)

| Check | Result | Independent Finding |
| :--- | :---: | :--- |
| **`v0.47` SQL Defaults & Index** | **PASS** | `01_merchandise_flags_defaults_and_index.sql` sets `isinvoicible SET DEFAULT TRUE`, `allownegativstock SET DEFAULT FALSE`, and `CREATE INDEX IF NOT EXISTS idx_tbl_merchandise_settings_flags ON %I.tbl_merchandise (isdeleted, isinvoicible, allownegativstock)` across all `tenant_%` + `public` schemas with table & column existence guards. |
| **Idempotency** | **PASS** | Safe to re-run N times; both `v0.47` SQL and EF Core `20261208100000_AddMerchandiseFlagsDefaultsAndIndex.cs` use `IF EXISTS` / `IF NOT EXISTS` and schema-aware `current_schema()` / `information_schema` resolution. |
| **Zero Historical `FALSE` / `NULL` Mutations** | **PASS** | Verified **zero `UPDATE` statements**, zero `NULL` backfills, and zero destructive DDL (`DROP TABLE` / `DROP COLUMN`) in `Up()` and `v0.47` SQL. Protects `tenant_socofeb` (`184`), `public` (`9`), and `tenant_tucobois` (`1`) `FALSE` rows completely. |
| **`full_migration.sql` Alignment** | **PASS** | `tbl_merchandise` (`L404–405`) defines `isinvoicible boolean NOT NULL DEFAULT true`, `allownegativstock boolean NOT NULL DEFAULT false`, plus `CREATE INDEX IF NOT EXISTS idx_tbl_merchandise_settings_flags` (`L542`). |
| **EF Core Configuration & Snapshot (`MerchandiseConfiguration.cs` & `WoodAppContextModelSnapshot.cs`)** | **FAIL (HIGH — F-01)** | `.HasDefaultValue(true)` on non-nullable C# `bool IsInvoicible` sets `ValueGeneratedOnAdd()` with CLR sentinel `false`, causing EF Core 7 on real PostgreSQL to omit `isinvoicible` from `INSERT` statements whenever `IsInvoicible == false` — silently inserting `TRUE` instead of `FALSE`! Must add `.ValueGeneratedNever()` to `IsInvoicible` (and remove `.ValueGeneratedOnAdd()` in `WoodAppContextModelSnapshot.cs`). |

---

## 5. Backend Authorization and Tenant-Isolation Review

| Security Control | Result | Independent Verification |
| :--- | :---: | :--- |
| **RBAC (`Admin,SuperAdmin`)** | **PASS** | `MerchandiseController` inherits `[Authorize]` from `BaseApiController` and decorates `GetPagedForSettings`, `UpdateFlags`, and `BulkUpdateFlags` with `[Authorize(Roles = "Admin,SuperAdmin")]`. Verified by reflection test and code inspection. |
| **Tenant Isolation** | **PASS** | All queries execute via tenant-scoped `WoodAppContext` (`tenant_{slug}` via `SearchPath` + `HasDefaultSchema` + `TenantModelCacheKeyFactory`). No client-supplied tenant ID is trusted; cross-tenant IDs return `404 NotFound` (single) or `notFoundCount` (bulk). |
| **Mass Assignment Protection** | **PASS** | Dedicated narrow DTOs (`UpdateMerchandiseFlagsDto` with only `IsInvoicible`/`AllowNegativStock`; `BulkUpdateMerchandiseFlagsDto` with `MerchandiseIds` + those 2 flags) — clients cannot mutate `PackageReference`, `ArticleId`, `IsDeleted`, or `UpdatedById`. |
| **Server-Side Validation & Abuse Limits** | **PASS** | Validates `id > 0`, non-null payload with at least one flag, `MerchandiseIds` count `1..500`, `page >= 1`, `pageSize` clamped `1..100`, deduplicated positive IDs. Parameterized EF Core LINQ eliminates SQL injection. |
| **Service Article Constraints** | **PASS** | `UpdateFlagsAsync` returns `ServiceArticleRestricted` (`400 BadRequest`) and `BulkUpdateFlagsAsync` skips `ArticleType.Service` rows (`skippedServiceCount`) whenever attempting to set either flag to `false`. |
| **JWT-Derived `UpdatedById` & Audit Trail** | **PASS (with LOW F-04)** | `TryGetAuthenticatedUserId` extracts `ClaimTypes.NameIdentifier` from authenticated `User` (returns `401 Unauthorized` if missing/invalid). `SaveChangesAsync` triggers `AuditTrailInterceptor` (`Merchandise : IAuditable`). **LOW F-04:** Does not pre-verify `AppUsers.AnyAsync(u => u.Id == updatedById && u.IsActive)` (could throw FK `DbUpdateException` for non-tenant `SuperAdmin` tokens) and updates `UpdatedById` even when flag values are unchanged in bulk calls. |

---

## 6. Business Data Integrity Review

| Integrity Check | Result | Independent Verification |
| :--- | :---: | :--- |
| **`DocumentController.Add` (Existing Merchandise)** | **PASS** | When `merchDto.id > 0`, sales documents (`customerQuote`, `customerOrder`, `customerDeliveryNote`, `customerInvoice`, `customerInvoiceReturn`) skip `UpdateFromDto` entirely; non-sales documents preserve existing `IsInvoicible` and `AllowNegativStock` (except Service invariants). |
| **`DocumentController.Update` (Existing Merchandise)** | **PASS** | Same protection enforced at `L2315–2331`: sales document edits never overwrite existing `Merchandise` rows; non-sales edits preserve both flags. |
| **`InventoryController` (`AddInventory` & `UpdateInventory`)** | **PASS** | Both `L213–214` and `L352–353` explicitly initialize new `Merchandise` with `IsInvoicible = true` and `AllowNegativStock = false`. |
| **Other `new Merchandise` Sites Cross-Checked** | **PASS (with MEDIUM F-03)** | `PricingGridService.cs:142` sets `IsInvoicible = true`. `ProductionRepository.cs:606–607` passes explicit `QuickCreateMerchandiseDto` flags (impacted by **F-01** on Postgres if `false`!). **MEDIUM F-03:** `MerchandiseDto.isinvoicible` (`L74`) has no `= true` initializer, so creating a brand-new `Merchandise` via `DocumentController.Add` (`L1257–1267`) or `Update` (`L2334`) when JSON omits `isinvoicible` persists `false` instead of `true`. |

---

## 7. Frontend Review

| Check | Result | Independent Verification |
| :--- | :---: | :--- |
| **Settings → Stock Authorization & Visibility** | **PASS** | Double-layer guard: `settings/page.tsx` hides `<TabsTrigger value="stock">` and `<TabsContent value="stock">` when `!isAdmin`, and blocks `?tab=stock` / `?tab=ceiling` for non-admins; `StockTab` independently checks `isAdmin`, renders access-restricted alert, and passes `enabled: isAdmin` to `useMerchandiseSettings`. |
| **`settings/page.tsx` Deep-Link Tab Sync** | **FAIL (MEDIUM — F-02)** | `const candidate = selectedTab ?? tabParam;` (`L33–44`) causes `selectedTab` to permanently shadow `tabParam` once the user clicks any tab on `/settings`, breaking subsequent client-side links to `/settings?tab=...` (e.g., from `guidance-registry.ts`). |
| **Individual & Bulk Operations** | **PASS** | Single `Switch` updates + multi-select checkboxes (excluding Service rows) + floating bulk action bar calling `PATCH /Merchandise/{id}/flags` and `PATCH /Merchandise/bulk-flags`. |
| **Optimistic Update & Error Rollback** | **PASS** | `useUpdateMerchandiseFlags` and `useBulkUpdateMerchandiseFlags` cancel in-flight queries, snapshot all `['merchandise-settings']` cache entries, optimistically update items + KPI counters (skipping Service rows when disabling flags), restore exact snapshots in `onError`, and display server error message via `toast.error`. |
| **Cache Invalidation** | **PASS** | `onSettled` invalidates `['merchandise-settings']`, `['merchandises']`, and `['stocks']`. |
| **Debounced Search, Filters & Error States** | **PASS** | `300ms` debounced search, category/wood/invoicible/negative-stock filters, filter reset, server-side pagination (`TablePagination`), dedicated Loading / Error (+ Retry) / Empty states, Service-article disabled switches with tooltip, zero `dangerouslySetInnerHTML`, zero native `alert`/`confirm`. |
| **Phase A Hygiene Fixes** | **PASS** | `stock.ts` adds `isinvoicible` & `allownegativstock`; `supplier-return-form.tsx` fixes `isInvoiceable` typo cleanly with fallback; `purchases/receipt/new/page.tsx` resets `newRowIsInvoiceable(true)` and `newRowAllowNegativeStock(false)`. |
| **Vitest Setup & B6 Closure** | **PASS (with LOW F-05)** | `vitest.config.ts` (`@/*` alias, `jsdom`, React plugin), `vitest.setup.ts`, `"test": "vitest run"` script (`package-lock.json` unchanged). Executes cleanly inside canonical `node:20-alpine` (`v20.20.2`) builder image (`8/8` pass). Bare-host Node `v20.18.1` limitation documented (**LOW F-05**). |

---

## 8. Automated Test Evidence (Independently Re-Executed)

| Check | Exact Command Executed | Exit Code | Verified Result |
| :--- | :--- | :---: | :--- |
| **Backend Full Suite** | `bash -lc 'cd /home/ubuntu/acya-app/wood-app.api && dotnet test tests/ms.webapp.api.acya.tests.csproj --nologo --verbosity minimal'` | **`0`** | **`478 total / 478 passed / 0 failed / 0 skipped`** (`6 s`; all 469 baseline + 9 new `MerchandiseSettingsTests`) |
| **Frontend TypeScript** | `cd /home/ubuntu/acya-app/elance-app.ui && npx tsc --noEmit` | **`0`** | `0` errors |
| **Tier 1 ESLint (6 New Files)** | `cd /home/ubuntu/acya-app/elance-app.ui && npx eslint --no-warn-ignored --max-warnings=0 vitest.config.ts src/types/merchandise.ts src/hooks/use-merchandise.ts src/components/settings/stock-tab.tsx src/test/vitest.setup.ts src/components/settings/__tests__/stock-tab.test.tsx` | **`0`** | `0` errors, `0` warnings |
| **Tier 2 ESLint (5 Modified Files)** | Verified from Phase A gate run (zero file changes since) | **`0`** | `0` diff errors, `0` diff warnings (`settings/page.tsx`: `2 → 1` error) |
| **Frontend Vitest Suite** | `sudo -n docker run --rm 4f64c39c6f47 npm test` | **`0`** | **`1` test file passed, `8 / 8` `StockTab` tests passed** (`5.70 s`) |
| **Docker Builder Image** | Built image `4f64c39c6f47` (`2026-12-08T10:09:52Z–10:13:00Z`) verified present & passing `npm test` | **`0`** | `Next.js 16.4.6 (Turbopack)`, `54/54` static pages |

---

## 9. Git Integrity Review

- **Branch & HEAD:** `main` @ `b7e780faad85f0b9077530743ffb97aa53102eb3`
- **Staged Changes:** `0`
- **`git diff --check`:** Exit code `0` (clean; zero whitespace errors)
- **Modified Tracked Files (`17`):**
  - `2` approved GATE 0 B2 test fixture files (`MobileReleasesTests.cs`, `StockTransferTests.cs`)
  - `15` Phase A files (all strictly within approved Phase A scope; `package-lock.json` untouched; zero Phase B/C or `v0.48` edits)
- **Untracked Files:** Approved investigation/plan/gate reports under `docs/`, `v0.47` SQL, EF migration `20261208100000_AddMerchandiseFlagsDefaultsAndIndex.cs`, `MerchandiseSettingsTests.cs`, and the 6 new frontend Phase A / Vitest files.
- **Review Non-Modification Guarantee:** Zero source, test, migration, config, or Git changes were introduced during this review.

---

## 10. Classified Findings

| ID | Severity | Area | Exact Location | Verified Issue |
| :-: | :-: | :--- | :--- | :--- |
| **F-01** | **HIGH** | EF Core / PostgreSQL Data Integrity | `MerchandiseConfiguration.cs:15`<br>`WoodAppContextModelSnapshot.cs:1232–1238` | `.HasDefaultValue(true)` on non-nullable C# `bool IsInvoicible` sets `ValueGeneratedOnAdd()` with CLR sentinel `false`. On real PostgreSQL, any EF Core `INSERT` of a new `Merchandise` with `IsInvoicible = false` (e.g., non-invoicible item on Supplier Receipt or Production Quick-Create) omits `isinvoicible` from the SQL `INSERT`, silently coercing `false → TRUE` via PostgreSQL's `DEFAULT TRUE`. |
| **F-02** | **MEDIUM** | Frontend Navigation | `elance-app.ui/src/app/settings/page.tsx:33–44` | `const candidate = selectedTab ?? tabParam;` permanently shadows URL `tabParam` once the user clicks any tab on `/settings`, breaking subsequent client-side links to `/settings?tab=...` while already on `/settings`. |
| **F-03** | **MEDIUM** | Backend DTO Default Consistency | `MerchandiseDto.cs:74`<br>`DocumentController.cs:1257–1267` | `MerchandiseDto.isinvoicible` has no `= true` default initializer (defaults to `false` in C#). Creating a brand-new `Merchandise` through `DocumentController.Add`/`Update` when a client omits `isinvoicible` in JSON still writes `false` instead of `true`. |
| **F-04** | **LOW** | Backend Hardening & Audit Cleanliness | `MerchandiseRepository.cs:245–256, 295–315` | (1) `UpdateFlagsAsync`/`BulkUpdateFlagsAsync` do not verify `AppUsers.AnyAsync(u => u.Id == updatedById && u.IsActive)` before setting `UpdatedById` (risk of FK `DbUpdateException` 500 if called with a Backoffice/stale user ID not present in tenant `tbl_app_user`). (2) `BulkUpdateFlagsAsync` updates `UpdatedById` and increments `UpdatedCount` even for rows whose flags did not change, creating no-op audit entries. |
| **F-05** | **LOW** | Dev Ergonomics (Vitest) | Host Node `v20.18.1` & `elance-app.ui/vitest.config.ts` | Bare-host `npm test` fails on Ubuntu host Node `v20.18.1` (`< 20.19.0`); canonical `node:20-alpine` (`v20.20.2`) passes `8/8` cleanly with a non-blocking Vite 8 CJS config warning. |
| **F-06** | **LOW** | Pre-Existing Code Note | `DocumentController.cs:1240–1253` | Pre-existing `Add` Case 2 (`existingMerchDict`) detaches and marks untouched existing `Merchandise` `EntityState.Modified` (does not change flags; noted for cleanliness awareness). |

---

## 11. Explicit Production Safety Confirmation

Verified via `sudo -n docker ps` and review execution logs:
- [x] Migration `v0.47` was **NOT** executed against production `wood-app-db`.
- [x] Zero production databases were accessed or modified during this review.
- [x] Zero production containers were deployed, rebuilt, or restarted (`elance-app-ui Up 6 days`, `elance-app-api Up 6 days (healthy)`, `8cdff3364501_wood-app-postgres Up 2 months (healthy)`).
- [x] Zero production merchandise flags were modified.
- [x] Zero Phase B, Phase C, staging provisioning, or Git commit/push actions were executed.
- [x] Zero source code edits were made during this review (strictly read-only).

---

## 12. Required Remediation Before Final Approval

### Mandatory Remediation (Small, Targeted Fixes — Required to Convert Conditional Pass → Pass)
1. **Fix F-01 (HIGH — Mandatory):**
   - In `wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Stock/MerchandiseConfiguration.cs`: configure `IsInvoicible` with `.HasDefaultValue(true).ValueGeneratedNever()` so EF Core ALWAYS includes `isinvoicible` explicitly in PostgreSQL `INSERT` statements (preserving explicit `false` inserts while keeping PostgreSQL `DEFAULT TRUE` for raw SQL inserts).
   - Update `WoodAppContextModelSnapshot.cs` (`Merchandise.IsInvoicible`) to remove `.ValueGeneratedOnAdd()`.
   - Add an automated test in `MerchandiseSettingsTests.cs` asserting `model.FindEntityType(typeof(Merchandise))!.FindProperty(nameof(Merchandise.IsInvoicible))!.ValueGenerated == ValueGenerated.Never` so this PostgreSQL EF Core bug can never regress.
2. **Fix F-02 (MEDIUM — Mandatory):**
   - In `elance-app.ui/src/app/settings/page.tsx`: fix tab selection so `?tab=...` query changes while on `/settings` are respected (e.g., update URL via `router.replace('/settings?tab=' + nextTab)` in `onValueChange` or track `{ param: tabParam, tab: nextTab }` so `tabParam` changes reset local override cleanly without `setState` in `useEffect`).
3. **Fix F-03 (MEDIUM — Mandatory):**
   - In `wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/MerchandiseDto.cs:74`: initialize `public bool isinvoicible { get; set; } = true;` (consistent with `Merchandise.cs` and `v0.47`), and verify all 478+ tests remain 100% green.

### Recommended Hardening (Optional in Same Remediation Pass)
4. **Harden F-04 (LOW):** Check active `AppUser` existence (or handle gracefully) in `MerchandiseRepository.UpdateFlagsAsync`/`BulkUpdateFlagsAsync` and skip no-op rows whose flags did not change so `UpdatedCount` and `tbl_audit_log` stay exact.

---

## 13. Final Recommendation

- **Verdict:** **`CONDITIONAL PASS — LIMITED REMEDIATION REQUIRED.`**
- **Recommended Next Step:** Request stakeholder authorization for a tiny, focused remediation pass fixing **F-01 (HIGH)**, **F-02 (MEDIUM)**, **F-03 (MEDIUM)** (and optionally **F-04 LOW**), followed by re-running `dotnet test`, `tsc`, Two-Tier ESLint, Vitest, and the Docker builder-stage build to obtain a clean **GATE 3 PASS**.
- **Deployment Boundary:** Do **NOT** deploy Phase A to production or execute `v0.47` against `wood-app-db` until remediation is verified and explicit production deployment approval is granted.

---

*End of GATE 3 Independent Technical Review Report — Stopped per protocol. Zero source, migration, database, container, or Git modifications performed.*
