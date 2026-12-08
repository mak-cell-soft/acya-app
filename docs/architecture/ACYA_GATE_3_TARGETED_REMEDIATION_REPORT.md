# ACYA / Élancé — GATE 3 Targeted Remediation Report
## F-01 (HIGH) · F-02 (MEDIUM) · F-03 (MEDIUM)

> **Remediation Date (UTC):** `2026-12-08` (`10:21Z` – `10:26Z`)  
> **Authorized Scope:** Strictly **F-01**, **F-02**, and **F-03** from [ACYA_GATE_3_PHASE_A_INDEPENDENT_REVIEW_REPORT.md](ACYA_GATE_3_PHASE_A_INDEPENDENT_REVIEW_REPORT.md) *(**F-04** explicitly excluded and untouched)*  
> **Governing Plan:** [ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md](ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md) (**Revision 1.5**)  
> **Production Impact Status:** **ZERO PRODUCTION CHANGES (NO DB MIGRATION · NO DEPLOYMENT · NO CONTAINER RESTART)**  
> **Remediation Status:** **`COMPLETE — READY FOR INDEPENDENT GATE 3 RE-VERIFICATION`**

---

## 1. F-01 Correction & PostgreSQL SQL Evidence (HIGH — Resolved)

### Root Cause Fixed
Configuring `.HasDefaultValue(true)` alone on non-nullable C# `bool Merchandise.IsInvoicible` caused EF Core 7 to assign `ValueGenerated.OnAdd` with CLR sentinel `false`, omitting `isinvoicible` from PostgreSQL `INSERT` statements whenever `IsInvoicible == false` and silently coercing new non-invoicible merchandise to `TRUE`.

### Exact Code Corrections Applied
1. **`wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Stock/MerchandiseConfiguration.cs` (`L15`):**
   ```csharp
   entity.Property(e => e.IsInvoicible).HasColumnName("isinvoicible").HasDefaultValue(true).ValueGeneratedNever();
   ```
2. **`wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/WoodAppContextModelSnapshot.cs` (`L1232–1237`):**
   Removed `.ValueGeneratedOnAdd()` from `Merchandise.IsInvoicible`, retaining `.HasDefaultValue(true)` and `.HasColumnName("isinvoicible")`.
3. **Preserved Unchanged:** `wood-app.api/db/wood/v0.47/01_merchandise_flags_defaults_and_index.sql`, `wood-app.api/db/FullDb_Migration/full_migration.sql`, and `20261208100000_AddMerchandiseFlagsDefaultsAndIndex.cs` retain PostgreSQL `DEFAULT TRUE` untouched with zero data mutations.

### Verified Npgsql PostgreSQL SQL & Model Evidence
Added automated test `MerchandiseSettingsTests.MerchandiseIsInvoicible_NpgsqlModelAndInsertSql_ExplicitlyWritesFalseAndPreservesDbDefaultTrue` using the real **Npgsql** EF Core provider (`UseNpgsql(...)` without connecting to any production database):
- **Metadata Verified:**
  - `IsInvoicible.ValueGenerated == ValueGenerated.Never`
  - `IsInvoicible.GetDefaultValue() == (object)true`
  - `IsInvoicible.GetBeforeSaveBehavior() == PropertySaveBehavior.Save`
- **Actual Generated PostgreSQL `INSERT` SQL Verified (via `ICommandBatchPreparer` + `IUpdateSqlGenerator.AppendInsertOperation`):**
  - Target statement contains `INSERT INTO tenant_socobois.tbl_merchandise` and **explicitly includes column `isinvoicible`** in the `INSERT` column list.
  - `ColumnModification` for `isinvoicible` has **`IsWrite == true`** and **`Value == false`** — proving explicit `false` is written verbatim to PostgreSQL and is NOT omitted or replaced by the database default.
- **Actual Generated PostgreSQL DDL Verified (via `Database.GenerateCreateScript()`):**
  - Emits **`isinvoicible boolean NOT NULL DEFAULT TRUE`** and **`allownegativstock boolean NOT NULL DEFAULT FALSE`** — proving direct SQL `INSERT` statements omitting `isinvoicible` still default to `TRUE` in PostgreSQL.

---

## 2. F-02 Correction & Navigation Regression Tests (MEDIUM — Resolved)

### Root Cause Fixed
`elance-app.ui/src/app/settings/page.tsx` previously stored a local `selectedTab` state (`selectedTab ?? tabParam`) that permanently shadowed URL `?tab=...` changes once a user clicked any tab while already on `/settings`.

### Exact Code Corrections Applied
1. **`elance-app.ui/src/app/settings/page.tsx` (`L17–64`, `L106–110`):**
   - Made URL search parameter `tabParam` (`useSearchParams().get('tab')`) the single source of truth for `activeTab` (eliminating `selectedTab` state and any `setState`-in-`useEffect`).
   - Added `handleTabChange` using `router.push(`${pathname}?${params.toString()}`, { scroll: false })`:
     - Validates target tab against `VALID_SETTINGS_TABS` and blocks non-admin attempts on `ADMIN_ONLY_SETTINGS_TABS` (`ceiling`, `stock`).
     - No-ops when `nextTab === activeTab && tabParam === nextTab` (preventing redundant pushes / loops).
     - Clears stale `section` parameter when navigating away from `params`.
   - Invalid `?tab=...` and non-admin `?tab=stock` / `?tab=ceiling` fall back safely to `'enterprise'` without navigation loops.
2. **`elance-app.ui/vitest.config.ts` (`L16`):**
   - Added `'src/app/**/__tests__/**/*.test.{ts,tsx}'` to Vitest `include` patterns.

### New Navigation Regression Suite (`elance-app.ui/src/app/settings/__tests__/settings-page.test.tsx` — `5 / 5 PASS`)
1. Clicking a tab (`Stock`) calls `router.push('/settings?tab=stock', { scroll: false })` and renders `StockTab` — **PASS**
2. Clicking a tab (`Stock`) THEN performing client-side navigation to `/settings?tab=params&section=categories` switches cleanly to `ParamsTab`, and clicking `Audit` clears stale `section` — **PASS**
3. Simulated Browser Back and Forward history navigation restores `StockTab → EnterpriseTab → StockTab` with zero extra `router.push` calls (no loops) — **PASS**
4. Invalid `?tab=nonexistent-tab` falls back safely to `EnterpriseTab` with zero `router.push` calls — **PASS**
5. Non-admin (`Sales`) navigating to `?tab=stock` or `?tab=ceiling` falls back safely to `EnterpriseTab`, hides restricted tabs, and never renders `StockTab` or `DailyCeilingTab` — **PASS**

---

## 3. F-03 Correction & Serialization / Default Tests (MEDIUM — Resolved)

### Root Cause Fixed
`MerchandiseDto.isinvoicible` lacked a `= true` initializer, so JSON payloads omitting `"isinvoicible"` deserialized to `false`, causing new `Merchandise` rows created via `DocumentController.Add` (`L1257`) or `DocumentController.Update` (`L2334`) to default to `false`.

### Exact Code Correction Applied
- **`wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/MerchandiseDto.cs` (`L74`):**
  ```csharp
  public bool isinvoicible { get; set; } = true;
  ```
- **Inspected `DocumentController` Creation Paths:**
  - `Add` (`L1257–1267`): constructs `new Merchandise(merchDto)` and assigns `IsInvoicible = merchDto.isinvoicible` (`true` when omitted, `false` when explicitly supplied).
  - `Update` (`L2334`): constructs `new Merchandise(merchDto)` (calling `UpdateFromDto(merchDto)` → `true` when omitted, `false` when explicitly supplied).

### New Serialization & Creation Regression Tests (`MerchandiseSettingsTests.cs` — `2 / 2 PASS`)
1. `MerchandiseDto_JsonDeserialization_DefaultsIsInvoicibleToTrueAndPreservesExplicitFalse`: verifies `JsonSerializer.Deserialize<MerchandiseDto>` returns `isinvoicible == true` when omitted and `false` when explicitly supplied as `false` — **PASS**
2. `DocumentController_Update_NewMerchandise_UsesTrueWhenOmittedAndPreservesExplicitFalse`: verifies both direct `new Merchandise(dto)` (used by `DocumentController.Add:1257`) and `DocumentController.Update` persist `IsInvoicible == true` when omitted in JSON and `IsInvoicible == false, AllowNegativStock == true` when explicitly supplied — **PASS**

---

## 4. Exact Modified and Created Files (This Remediation Pass)

| Action | File Path | Finding |
| :---: | :--- | :---: |
| **Modified** | `wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Stock/MerchandiseConfiguration.cs` | F-01 |
| **Modified** | `wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/WoodAppContextModelSnapshot.cs` | F-01 |
| **Modified** | `wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/MerchandiseDto.cs` | F-03 |
| **Modified** | `wood-app.api/tests/MerchandiseSettingsTests.cs` | F-01 & F-03 tests |
| **Modified** | `elance-app.ui/src/app/settings/page.tsx` | F-02 |
| **Modified** | `elance-app.ui/vitest.config.ts` | F-02 test discovery |
| **Created** | `elance-app.ui/src/app/settings/__tests__/settings-page.test.tsx` | F-02 tests |
| **Created** | `docs/architecture/ACYA_GATE_3_TARGETED_REMEDIATION_REPORT.md` | Report |

- **Confirmed Untouched:** `MerchandiseRepository.cs` (**F-04** excluded), `package.json`, `package-lock.json` (`0` diff lines), `v0.47/01_merchandise_flags_defaults_and_index.sql`, `full_migration.sql`, `20261208100000_AddMerchandiseFlagsDefaultsAndIndex.cs`.

---

## 5. Commands Executed and Exit Codes

| # | Command | Exit Code | Key Output |
| :-: | :--- | :---: | :--- |
| **1** | `bash -lc 'cd /home/ubuntu/acya-app/wood-app.api && dotnet test tests/ms.webapp.api.acya.tests.csproj --nologo --verbosity minimal'` | **`0`** | **`481 total / 481 passed / 0 failed / 0 skipped`** (`10 s`) |
| **2** | `(cd elance-app.ui && npx tsc --noEmit)` | **`0`** | `0` errors |
| **3** | Tier 1 ESLint (`--max-warnings=0` on all 7 new frontend files including `settings-page.test.tsx`) | **`0`** | `0` errors, `0` warnings |
| **4** | Tier 2 ESLint (diff-line & net-count check on all 5 modified existing frontend files) | **`0`** | `0` diff errors, `0` diff warnings |
| **5** | `sudo -n docker build --target builder --build-arg NEXT_PUBLIC_API_URL=https://acya.site/api/ ./elance-app.ui` | **`0`** | Built `226fdbf772da`, `Next.js 16.4.6`, `54/54` static pages |
| **6** | `sudo -n docker run --rm 226fdbf772da npm test` | **`0`** | **`2` test files passed, `13 / 13` tests passed** (`5.99 s`) |
| **7** | `git diff --check && git diff --name-only elance-app.ui/package-lock.json` | **`0`** | Clean diff; `package-lock.json` diff = `0` |

---

## 6. Full Backend & Frontend Test Results

- **Backend xUnit Suite (`wood-app.api`):**
  - **Total:** **`481`** (`469` pre-existing regression baseline + `12` `MerchandiseSettingsTests`, up `+3` from `478`)
  - **Passed:** **`481`** | **Failed:** **`0`** | **Skipped:** **`0`** | **Duration:** `10 s`
- **Frontend Vitest Suite (`elance-app.ui`, canonical `node:20-alpine` image `226fdbf772da`):**
  - **Total Test Files:** **`2`** (`2` passed)
  - **`src/components/settings/__tests__/stock-tab.test.tsx`:** **`8 / 8` passed**
  - **`src/app/settings/__tests__/settings-page.test.tsx`:** **`5 / 5` passed**
  - **Total Frontend Tests:** **`13 / 13` passed** (`0` failed, `5.99 s`)

---

## 7. TypeScript and Two-Tier ESLint Results

- **`npx tsc --noEmit`:** **PASS (`EXIT_CODE=0`, `0` errors)**
- **Tier 1 ESLint (all 7 new files, `--max-warnings=0`):** **PASS (`EXIT_CODE=0`, `0` errors, `0` warnings)**
  - `vitest.config.ts`, `src/types/merchandise.ts`, `src/hooks/use-merchandise.ts`, `src/components/settings/stock-tab.tsx`, `src/test/vitest.setup.ts`, `src/components/settings/__tests__/stock-tab.test.tsx`, `src/app/settings/__tests__/settings-page.test.tsx`
- **Tier 2 ESLint (all 5 modified existing files):** **PASS (`EXIT_CODE=0`, `0` diff errors, `0` diff warnings)**
  - `src/types/stock.ts`: `base(err=2, warn=0) -> cur(err=2, warn=0)` | `diff_errors=0, diff_warnings=0`
  - `src/services/components/merchandise.service.ts`: `base(err=0, warn=0) -> cur(err=0, warn=0)` | `diff_errors=0, diff_warnings=0`
  - `src/app/settings/page.tsx`: `base(err=2, warn=0) -> cur(err=1, warn=0)` | `diff_errors=0, diff_warnings=0`
  - `src/components/purchases/supplier-return-form.tsx`: `base(err=12, warn=20) -> cur(err=12, warn=20)` | `diff_errors=0, diff_warnings=0`
  - `src/app/purchases/receipt/new/page.tsx`: `base(err=20, warn=6) -> cur(err=20, warn=6)` | `diff_errors=0, diff_warnings=0`

---

## 8. Canonical Docker Builder-Stage Result

- **Start / End (UTC):** `2026-12-08T10:24:24Z` – `2026-12-08T10:25:41Z` (`1m 17s` with cached `npm ci`)
- **Exit Code:** **`0` (PASS)**
- **Built Builder Image:** `226fdbf772da`
- **Build Milestones:** `▲ Next.js 16.4.6 (Turbopack)`, `✓ Compiled successfully in 17.7s` (including `DM Sans`), `Finished TypeScript in 50s` (`0` errors), **`✓ Generating static pages using 5 workers (54/54) in 1876ms`**.
- **Running Production Containers Post-Build:** All 9 containers confirmed 100% untouched (`elance-app-ui Up 6 days`, `elance-app-api Up 6 days (healthy)`, `8cdff3364501_wood-app-postgres Up 2 months (healthy)`, etc.).

---

## 9. Migration Integrity Verification (`v0.47`)

- **Consistency Confirmed Across All 4 Artifacts:**
  1. `db/wood/v0.47/01_merchandise_flags_defaults_and_index.sql` — idempotent multi-tenant loop (`SET DEFAULT TRUE` / `SET DEFAULT FALSE` / `CREATE INDEX IF NOT EXISTS idx_tbl_merchandise_settings_flags`), zero `UPDATE` statements.
  2. `db/FullDb_Migration/full_migration.sql` — `isinvoicible boolean NOT NULL DEFAULT true`, `allownegativstock boolean NOT NULL DEFAULT false`, `idx_tbl_merchandise_settings_flags`.
  3. `Migrations/20261208100000_AddMerchandiseFlagsDefaultsAndIndex.cs` — schema-aware (`current_schema()`), idempotent `Up()` & `Down()`.
  4. `MerchandiseConfiguration.cs` + `WoodAppContextModelSnapshot.cs` — `IsInvoicible` retains `.HasDefaultValue(true)` with `.ValueGeneratedNever()` (no `.ValueGeneratedOnAdd()`), ensuring PostgreSQL keeps `DEFAULT TRUE` while EF Core always writes explicit `false` on `INSERT`.
- **Zero Historical `FALSE` Modifications:** Confirmed by automated test `MigrationV047_AndBaselineSql_AreIdempotentAndNeverMutateHistoricalFlags` (`Assert.DoesNotContain("UPDATE ", v047Sql)`).

---

## 10. Git Working-Tree Status

- Branch: `main` @ `b7e780faad85f0b9077530743ffb97aa53102eb3`
- Staged changes: `0` | `git diff --check`: exit `0` | `package-lock.json` diff: `0`
- Only authorized B2 fixtures (`2`), Phase A + F-01/F-02/F-03 files (`15` modified tracked + `9` new source/migration/test files), and project documentation under `docs/` are present. Zero Git commits or pushes performed.

---

## 11. Explicit Production Safety Confirmation

- [x] **Zero** production database connections or migrations executed.
- [x] **Zero** production merchandise flags modified.
- [x] **Zero** production deployments or container restarts.
- [x] **Zero** F-04 modifications (`MerchandiseRepository.cs` untouched).
- [x] **Zero** Phase B/C, `v0.48`, or staging provisioning work performed.
- [x] **Zero** `package-lock.json` or Git history changes.

---

## 12. Remaining Findings Status

| ID | Severity | Status | Disposition |
| :-: | :-: | :---: | :--- |
| **F-01** | **HIGH** | **RESOLVED** | `.ValueGeneratedNever()` applied, snapshot synced, Npgsql `INSERT` SQL & DDL verified by automated test. |
| **F-02** | **MEDIUM** | **RESOLVED** | URL-driven `activeTab` + `router.push` synchronization implemented and verified by `5/5` navigation tests. |
| **F-03** | **MEDIUM** | **RESOLVED** | `MerchandiseDto.isinvoicible = true` applied and verified by JSON deserialization & `DocumentController` creation tests. |
| **F-04** | **LOW** | **DEFERRED (OUT OF SCOPE)** | Explicitly excluded from this remediation mandate (`MerchandiseRepository.cs` untouched); active `AppUser` pre-check and no-op bulk update skip remain optional future hardening. |
| **F-05** | **LOW** | **OPEN (INFORMATIONAL)** | Bare-host Node is `v20.18.1` (`< 20.19.0`); canonical `node:20-alpine` (`v20.20.2`) runs Vitest cleanly (`13/13` pass) with minor non-blocking Vite CJS notice. |
| **F-06** | **LOW** | **OPEN (PRE-EXISTING)** | Pre-existing `DocumentController.Add` Case 2 (`L1252`) marks untouched existing `Merchandise` `EntityState.Modified` (does not alter flags). |

---

*End of GATE 3 Targeted Remediation Report — Stopped per protocol. Ready for independent GATE 3 re-verification (and subsequent GATE 4 production approval).*
