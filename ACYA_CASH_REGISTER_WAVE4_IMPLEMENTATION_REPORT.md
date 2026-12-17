# Élancé ERP – Cash Register Improvements: Wave 4 Implementation Report

**Document:** `ACYA_CASH_REGISTER_WAVE4_IMPLEMENTATION_REPORT.md`  
**Wave:** Wave 4 – Expenses, Accounting & UX  
**Final Status:** **IMPLEMENTED & VERIFIED LOCALLY — NOT DEPLOYED TO PRODUCTION.**  
**Git Branch:** `release/security-stock-timeline-2026-12`  
**Base Commit:** `fb741d80` (`fix(security): restrict payment search and correct stock timeline`)

---

## 1. Files Modified & Created in Wave 4

### Created Files (3)
1. [`elance-app.ui/src/lib/user-display.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/lib/user-display.ts) — Operator display-name resolver (`resolveOperatorDisplayName`), strictly prioritizing full name (*Nom et prénom*) and never exposing email as primary identity.
2. [`elance-app.ui/src/components/print/__tests__/caisse-remise-standard.test.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/print/__tests__/caisse-remise-standard.test.tsx) — Vitest regression suite for printed *Bordereau d'envoi* operator full name.
3. [`wood-app.api/tests/CaisseWave4ExpensesAndTimelineTests.cs`](file:///home/ubuntu/acya-app/wood-app.api/tests/CaisseWave4ExpensesAndTimelineTests.cs) — Unit/controller test suite for `GET /api/Caisse/expenses/{siteId}`, daily totals, reversed exclusion, RBAC/site ownership, and SQL-side date filtering before pagination.

### Modified Files (12)
1. [`wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/CaisseMovementDtos.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/CaisseMovementDtos.cs) — Added `CreatedByUserId`/`CreatedByUserName` to `CaisseMovementDto` and added `CaisseExpenseItemDto`, `CaisseDailyExpenseTotalDto`, and `CaisseExpenseHistoryResponseDto`.
2. [`wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/CaisseMovementRepository.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/CaisseMovementRepository.cs) — Added SQL-side `GetMovementsBySiteAndDateAsync`, `GetExpenseHistoryAsync`, and `ResolveUserFullNamesAsync`.
3. [`wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/CaisseController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/CaisseController.cs) — Switched `GetMovements` to SQL-side date filtering + pagination + operator full name projection; added `GET /api/Caisse/expenses/{siteId}` with `[Authorize(Policy = "Caisse.CanViewExpenseHistory")]` and site ownership check.
4. [`wood-app.api/src/ms.webapp.api.acya.core/Integrations/Qwerty/Interfaces/IQwertyDataProvider.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Integrations/Qwerty/Interfaces/IQwertyDataProvider.cs) — Added `GetCaisseAccountMappingsAsync()` and `GetCaisseMovementsByIdsAsync(...)`.
5. [`wood-app.api/src/ms.webapp.api.acya.core/Integrations/Qwerty/Interfaces/IQwertyDataMapper.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Integrations/Qwerty/Interfaces/IQwertyDataMapper.cs) — Added tenant-configurable `MapCaisseMovements(movements, accountMappings, originalMovementsById)` overload.
6. [`wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/Integrations/Qwerty/QwertyDataProvider.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/Integrations/Qwerty/QwertyDataProvider.cs) — Implemented `GetCaisseAccountMappingsAsync()` (`tbl_app_variable` where `Nature = "QwertyCaisseAccount"`) and `GetCaisseMovementsByIdsAsync(...)`.
7. [`wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/Integrations/Qwerty/QwertyDataMapper.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/Integrations/Qwerty/QwertyDataMapper.cs) — Removed hardcoded `"532000"`, enforced explicit tenant configuration, preserved original counterpart on reversals with inverted debit/credit, and threw actionable validation errors on missing config.
8. [`wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/Integrations/QwertyImportController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/Integrations/QwertyImportController.cs) — Loaded tenant account mappings + cross-period reversal originals and returned `400 BadRequest` on missing accounting configuration.
9. [`wood-app.api/tests/QwertyIntegrationTests.cs`](file:///home/ubuntu/acya-app/wood-app.api/tests/QwertyIntegrationTests.cs) — Updated `MapCaisseMovements` tests and added missing-config & reversal counterpart/debit-credit tests.
10. [`wood-app.api/tests/CaisseServiceWave1Tests_Postgres.cs`](file:///home/ubuntu/acya-app/wood-app.api/tests/CaisseServiceWave1Tests_Postgres.cs) — Added `Postgres_SqlDateFilteringBeforePagination_AndExpenseHistoryDailyTotals`.
11. [`elance-app.ui/src/services/treasury/caisse.service.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/services/treasury/caisse.service.ts) & [`elance-app.ui/src/hooks/use-caisse.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/hooks/use-caisse.ts) — Added `getExpenses`, `useCaisseExpenses`, and expense cache invalidation.
12. [`elance-app.ui/src/components/dashboard/dashboard-content.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/dashboard/dashboard-content.tsx) & [`elance-app.ui/src/components/accounting/bank-deposit-dialog.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/accounting/bank-deposit-dialog.tsx) — Fixed printed *Bordereau d'envoi* operator full name and added the **"Dépenses diverses du jour"** panel with daily active total & reversed status badges.

---

## 2. Backend & Frontend Changes Summary

- **Backend:** Added `GET /api/Caisse/expenses/{siteId}` (SQL-side filtering, daily & period active totals, pagination, RBAC, site ownership), fixed `GET /api/Caisse/movements/{siteId}` to filter by date in SQL before `Skip`/`Take`, resolved operator full names from `AppUser -> Person.FullName`, and refactored `QwertyDataMapper.MapCaisseMovements` to require tenant-configured `AppVariables` mappings.
- **Frontend:** Fixed printed *Bordereau d'envoi* operator identity across both dashboard and bank deposit print triggers via `resolveOperatorDisplayName`, added `useCaisseExpenses` + daily expenses summary/history UI gated by `canViewExpenseHistory`, and synchronized expense cache invalidation on add/reverse mutations.

---

## 3. Database Migrations

- **No new database migration was required for Wave 4.**
- Wave 4 relies cleanly on the existing Wave 1–3 schema (`v0.49` `idx_caissemovements_site_date` + `Status`, `v0.50` `TransferGroupId` + nullable `SalesSiteId`, `v0.51` `ReversalOfMovementId`/`ReversedAt`/`ReversedByUserId`/`ReversalReason`) and the existing per-tenant `tbl_app_variable` table.
- All three migrations (`v0.49`, `v0.50`, `v0.51`) remain mirrored in [`full_migration.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/FullDb_Migration/full_migration.sql) and were re-verified idempotently on PostgreSQL 15. **No migration was executed on production.**

---

## 4. Accounting Configuration Documentation (`QwertyCaisseAccount`)

Hardcoded fallback `ContrePartie = "532000"` has been **completely removed** from `QwertyDataMapper.MapCaisseMovements`. Every tenant exporting manual cash movements to Qwerty must configure active `AppVariables` rows in their tenant schema (`tbl_app_variable`):

| `Nature` | `Name` (Movement Reason) | `ValueText` (Account Code) | Accounting Purpose |
| :--- | :--- | :--- | :--- |
| `QwertyCaisseAccount` | `DEPENSE_DIVERS` | *(Accountant-validated Class 6 expense account)* | Petty-cash miscellaneous operating expenses |
| `QwertyCaisseAccount` | `REMISE_CENTRALE` | *(Accountant-validated internal transfer account)* | POS → Caisse Principale internal cash transfer (no revenue/expense) |
| `QwertyCaisseAccount` | `APPROVISIONNEMENT` | *(Accountant-validated internal transfer account)* | Caisse Principale → POS internal cash transfer (also inherited by `APPROVISIONNEMENT_CENTRALE` unless separately configured) |
| `QwertyCaisseAccount` | `SOLDE_INITIAL` | *(Accountant-validated opening balance account)* | Initial POS cash register float |
| `QwertyCaisseAccount` | `AUTRE` | *(Accountant-validated exceptional/suspense account)* | Exceptional manual cash inflow |

- **Reversal Handling:** Reversal counter-entries (`ANNULATION`, `REMISE_CENTRALE_ANNULATION`, `APPROVISIONNEMENT_CENTRALE_ANNULATION`) automatically resolve the original movement via `ReversalOfMovementId` (including across calendar months via `GetCaisseMovementsByIdsAsync`), reuse the **exact same `ContrePartie`**, and invert `debit`/`credit` automatically.
- **Fail-Closed Validation:** If any manual movement's reason lacks an active `QwertyCaisseAccount` mapping, `QwertyImportController` returns **`400 BadRequest`** with an explicit message naming the missing `(Nature, Name, ValueText)` configuration—never silently assigning an arbitrary account.
- **Accountant Validation Required:** Exact Tunisian SCE account numbers must be confirmed with each tenant's accountant before inserting `QwertyCaisseAccount` rows into production.

---

## 5. Security & RBAC Validation

- `GET /api/Caisse/expenses/{siteId}` enforces `[Authorize(Policy = "Caisse.CanViewExpenseHistory")]` **and** controller-level `actor.IsAdmin || actor.Permissions.CanViewExpenseHistory` (`403 FORBIDDEN_EXPENSE_HISTORY`) **and** site ownership `actor.CanAccessSite(siteId)` (`403 FORBIDDEN_SITE_ACCESS`).
- `QwertyDataProvider.GetCaisseAccountMappingsAsync()` reads strictly from the tenant-scoped `WoodAppContext` (`tenant_{slug}.tbl_app_variable`), preserving full multi-tenant isolation.
- All Wave 3 RBAC, ownership, JWT identity, and anti-hard-delete (`405`) controls remain intact.

---

## 6. Expense-History Behavior (`DEPENSE_DIVERS`)

- Mandatory non-whitespace description enforced on both backend (`CaisseService`) and frontend modal.
- `GET /api/Caisse/expenses/{siteId}` supports `date` (single day) or `fromDate`/`toDate` (date range, validated `fromDate <= toDate`), `page`, and `pageSize` (clamped `1..200`).
- SQL-side filtering selects only `SalesSiteId == siteId && !IsDeleted && Type == "SORTIE" && Reason == "DEPENSE_DIVERS"` within `[fromStart, toEndExclusive)`.
- Reversed expenses (`Status == "REVERSED"`) remain visible in `items` with `"Annulé"` badge and `reversalReason`, while `periodActiveTotal` and each day's `activeTotal` strictly exclude reversed expenses.
- Never increases Caisse Principale.

---

## 7. Printed *Bordereau d'envoi* Correction

- Root cause (`dashboard-content.tsx` & `bank-deposit-dialog.tsx` falling through `login || username || email` while omitting `user.fullname`) fixed via [`resolveOperatorDisplayName`](file:///home/ubuntu/acya-app/elance-app.ui/src/lib/user-display.ts).
- Prioritizes historical movement operator full name (`createdByUserName` from `AppUser -> Person.FullName`), then authenticated user's `user.fullname`, falling back safely to `'Utilisateur'` only when full name is unavailable.
- Never displays an email address as primary identity; preserves the exact `CaisseRemiseStandard` layout and Half-A4 print styles.

---

## 8. Historical Timeline SQL Filtering Correction

- Replaced in-memory date filtering after `.Take(count)` with [`CaisseMovementRepository.GetMovementsBySiteAndDateAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/CaisseMovementRepository.cs#L76-L97):
  1. Applies `WHERE SalesSiteId = @siteId AND NOT IsDeleted AND MovementDate >= @dayStart AND MovementDate < @dayEnd` **in SQL**.
  2. Orders deterministically by `MovementDate DESC, Id DESC`.
  3. Applies `Skip((page - 1) * count).Take(count)` **after** filtering and ordering.
- Preserves full backward compatibility with `GET /api/Caisse/movements/{siteId}?count=100&date=YYYY-MM-DD` (plus optional `page=1`).

---

## 9. Exact Backend & Frontend Test Results

| Suite | Command | Result |
| :--- | :--- | :--- |
| **Full Backend Suite + All 7 Real PostgreSQL 15 Integration Tests** | `CAISSE_PG_TEST_CONN=... dotnet test tests/ms.webapp.api.acya.tests.csproj --verbosity minimal` (isolated temp DB `caisse_wave4_test` on `acya-restore-test-pg`, dropped after run) | **Passed: 664 / 664** (Failed: 0, Skipped: 0, Duration: 14 s) |
| **Frontend TypeScript Validation** | `cd elance-app.ui && npx tsc --noEmit` | **Passed** (Exit code 0, 0 errors) |
| **Frontend Vitest *Bordereau d'envoi* Regression Suite** | `cd elance-app.ui && npx vitest run --configLoader runner src/components/print/__tests__/caisse-remise-standard.test.tsx` | **Passed: 3 / 3** (Failed: 0, Duration: 1.02 s) |

---

## 10. Real PostgreSQL 15 Integration Evidence (7/7 Passed)

All 7 tests in [`CaisseServiceWave1Tests_Postgres.cs`](file:///home/ubuntu/acya-app/wood-app.api/tests/CaisseServiceWave1Tests_Postgres.cs) passed against real PostgreSQL 15 (`acya-restore-test-pg`, temporary `caisse_wave4_test` DB dropped after execution):
1. `Postgres_SqlDateFilteringBeforePagination_AndExpenseHistoryDailyTotals` (Wave 4): Seeded 110 movements today + 4 movements yesterday (including 3 `DEPENSE_DIVERS`, 1 `REVERSED`) → `GetMovementsBySiteAndDateAsync(1, yesterday, count: 10)` returned all 4 yesterday movements in exact `MovementDate DESC, Id DESC` order; `GetExpenseHistoryAsync` computed exact active total `55.500 TND` excluding the `50.000 TND` reversed expense.
2. `Postgres_ConcurrentReversalOfPairedApprovisionnement_ExactlyOneSucceeds_AndBalancesExact` (Wave 3) — Passed.
3. `Postgres_SimultaneousPosWithdrawals_Two80Against100_ExactlyOneSucceeds` (Wave 2) — Passed.
4. `Postgres_ConcurrentApprovisionnementAcrossDifferentSites_PreventsCentralOverdraft` (Wave 2) — Passed.
5. `Postgres_ConcurrentRemiseCentrale_AdvisoryLocksPreventOverdraft` (Wave 1) — Passed.
6. `Postgres_ConcurrentIdempotency_ReturnsSingleMovement_And409OnConflict` (Wave 1) — Passed.
7. `Postgres_DbConstraints_EnforcePositiveAmountAndSoldeInitialLifetimeUniqueness` (`v0.49` + `v0.50` + `v0.51` applied twice idempotently) — Passed.

---

## 11. Regression Results for Waves 1–3 & Existing ERP Flows

All 664 backend tests passed with 0 failures:
- **Wave 1–3 suites:** `CaisseServiceWave1Tests`, `CaisseWave3SecurityAndReversalTests`, `CaisseWave4ExpensesAndTimelineTests`, `CaissePostgresIntegrationTests` — **All Passed**.
- **Existing ERP regression suites:** `PaymentTreasuryAndAccountingTests` (customer cash payments, recoveries, supplier cash payments, bank deposits, POS & unified Caisse Principale balances), `DeliveryNotePaymentStatusTests`, `QwertyIntegrationTests` — **All Passed**.

---

## 12. Git Branch, Base Commit & Working-Tree Status

- **Branch:** `release/security-stock-timeline-2026-12`
- **Base Commit:** `fb741d80` (`fix(security): restrict payment search and correct stock timeline`)
- **Working Tree:** 23 modified tracked files (+1,206 / -173 lines across Waves 1–4) + new migration folders (`v0.49`, `v0.50`, `v0.51`), service/lock/helper/test files, and wave reports. **Uncommitted, unpushed, and NOT deployed to production.**

---

## 13. Remaining Risks & Limitations

1. **Tenant Qwerty Accounting Setup Required Before Export:** Because silent fallback to `532000` is intentionally removed, tenants using the Qwerty `caisse` export must configure their accountant-validated `QwertyCaisseAccount` rows in `tbl_app_variable` prior to running their next Qwerty caisse export (otherwise the export will fail-closed with a clear `400 BadRequest` listing the missing reason).
2. **Vitest `jsdom` on Node 20.18.1:** On this server's Node `20.18.1`, `vitest.config.ts` requires `--configLoader runner` and `jsdom` hits an upstream ESM cycle in `html-encoding-sniffer`; our *Bordereau d'envoi* regression tests use `@vitest-environment node` with `renderToStaticMarkup` (matching `PrintVariantDialog`'s actual server-markup print path) and pass cleanly.
3. **Production Deployment Pending Authorization:** Migrations `v0.49`, `v0.50`, `v0.51` and the updated `api` / `elance-app-ui` containers have **not** been applied or deployed to production.

---

**Final Status: IMPLEMENTED & VERIFIED LOCALLY — NOT DEPLOYED TO PRODUCTION.**
