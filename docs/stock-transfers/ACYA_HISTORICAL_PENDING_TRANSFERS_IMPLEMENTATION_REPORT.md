# ACYA Élancé — Historical Pending Inter-Site Transfers Implementation Report

**Date:** 2026-11-27  
**Reference Tenant:** `socofeb` (implemented generically across **all** ACYA tenants)  
**Status:** Implementation & Verification Complete — **Awaiting Explicit Production Deployment Authorization**  
**Related Investigation:** [ACYA_HISTORICAL_PENDING_TRANSFERS_INVESTIGATION.md](ACYA_HISTORICAL_PENDING_TRANSFERS_INVESTIGATION.md)

---

## 1. Implemented Changes

All six approved phases were implemented while preserving existing transfer creation, dispatch, stock deduction, destination credit, rejection, edit/resend, and validation-code generation workflows:

1. **Database Index Migration (Files Only — Not Executed on Production):**
   - Added idempotent multi-tenant SQL migration `v0.45/01_add_stock_transfer_status_date_index.sql` creating composite `(status, transferdate DESC)` and partial pending `(transferdate DESC) WHERE status = 1` indexes on `tbl_stock_transfer` across all `tenant_%` schemas and `public`.
   - Synchronized `wood-app.api/db/FullDb_Migration/full_migration.sql` and EF Core `StockTransferConfiguration.cs`.
2. **Backend Historical Transfer Search & Pagination Endpoint:**
   - Added `GET /api/Stock/transfers/search` (`StockController.SearchStockTransfers` → `StockService.SearchStockTransfersAsync` → `StockRepository.SearchStockTransfersAsync`).
   - Supports SQL-level filtering by `reference` (matches `Reference`, `DocSortie`, `DocReception`), `status`, `fromDate`, `toDate`, `olderPendingOnly` (`Status == Pending && TransferDate < DateTime.UtcNow.AddDays(-30)` with **no lower date bound**), server-side pagination (`page`, `pageSize` clamped `1..100`), deterministic ordering (`TransferDate DESC, Id DESC`), `itemsCount`, and `historicalPendingCount`.
   - Preserves default recent 30-day register behavior when no explicit filter is active, eliminates the `DocumentMerchandises` row-duplication join, and aligns date comparisons with PostgreSQL `timestamp without time zone` + `Npgsql.EnableLegacyTimestampBehavior = true` UTC storage.
3. **Validation-Code Authorization & Protection (Fail-Closed):**
   - Audited and hardened **every** backend endpoint/method returning `ConfirmationCode`:
     - `GetStockTransfersInfos`
     - `GetStockTransfersInfosDetails`
     - `GetStockTransferById`
     - `GetFilteredStockInfosTransfers`
     - `SearchStockTransfers`
     - `GetConfirmationCode` (`GET /api/Stock/confirmation-code/{transferId}` — returns HTTP `403 Forbidden` for unauthorized callers)
     - `PendingNotification` payloads in `UpdateTransferAsync`, `ResendTransferAsync`, and `GetEnrichedMissedNotificationsAsync` (stripped any legacy `ConfirmationCode` from destination notifications).
   - Populated `OriginSiteId` and `DestinationSiteId` on `StockTransferInfoDto` and `StockTransferDetailsDto`.
   - Fixed frontend `isOriginUser` in `StockTransfersList.tsx` to fail closed (`false`) whenever `originSiteId` or `user.defaultSiteId` is missing for non-admin users.
4. **Notification Enrichment with Persisted Dispatch Dates:**
   - Implemented `NotificationService.GetEnrichedMissedNotificationsAsync(int siteId)` using a single batched `StockTransfer` lookup (zero N+1) returning `PendingTransferNotificationDto` with the authoritative persisted `StockTransfer.TransferDate`, live `Status`, `OriginSite`, `ItemsCount`, and `Reference`, while excluding orphaned notifications for already confirmed/rejected/cancelled transfers.
   - Added `TransferDate` and `Status` to live SignalR `ReceiveTransferNotification` broadcasts and `NotificationDto`.
   - Fixed `NotificationsController.Delete` to resolve `DefaultSiteId` (with DB and `DefaultSite` address fallback) so notification dismissal matches `tenant:{slug}:site-{siteId}` reliably.
5. **Frontend Historical Search, Filters, Pagination & Notification UI:**
   - Added server-backed filter bar (Reference search, Status select, Start/End date pickers, dedicated **"En attente > 30j"** toggle with live `historicalPendingCount` badge, Reset button), server-side pagination bar, and origin-only/Admin **"Code de Validation (Expéditeur)"** display + Copy button in `StockTransfersList.tsx`.
   - Enhanced `NavbarNotifications` Section 1 and `GlobalTransferConfirmDialog` to display transfer reference, sender site, persisted dispatch date (never substituting notification creation time), article count, current status badge, and a `> 30j` indicator.
6. **Automated Regression & Security Tests:**
   - Created `wood-app.api/tests/HistoricalPendingTransfersTests.cs` covering all historical search, PIN security across every endpoint, fail-closed missing-site behavior, historical reception integrity, no double-confirmation/stock-duplication, persisted dispatch date in notifications, notification dismissal, and multi-tenant isolation.

---

## 2. Files Modified & Created

### Backend (`wood-app.api/`)
- **Created:** `wood-app.api/db/wood/v0.45/01_add_stock_transfer_status_date_index.sql`
- **Modified:** `wood-app.api/db/FullDb_Migration/full_migration.sql`
- **Modified:** `wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Documents/StockTransferConfiguration.cs`
- **Modified:** `wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/StockTransferDto.cs`
- **Modified:** `wood-app.api/src/ms.webapp.api.acya.core/Interfaces/IStockService.cs`
- **Modified:** `wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/StockRepository.cs`
- **Modified:** `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/StockService.cs`
- **Modified:** `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/NotificationService.cs`
- **Modified:** `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/StockController.cs`
- **Modified:** `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/NotificationsController.cs`
- **Created:** `wood-app.api/tests/HistoricalPendingTransfersTests.cs`

### Frontend (`elance-app.ui/`)
- **Modified:** `elance-app.ui/src/types/stock.ts`
- **Modified:** `elance-app.ui/src/services/components/stock.service.ts`
- **Modified:** `elance-app.ui/src/hooks/use-stock.ts`
- **Modified:** `elance-app.ui/src/services/components/notification.service.ts`
- **Modified:** `elance-app.ui/src/hooks/use-notifications.tsx`
- **Modified:** `elance-app.ui/src/components/shared/navbar.tsx`
- **Modified:** `elance-app.ui/src/components/stock/global-transfer-confirm-dialog.tsx`
- **Modified:** `elance-app.ui/src/components/stock/stock-transfers-list.tsx`

---

## 3. Database Migration Details

- **Migration Script:** `wood-app.api/db/wood/v0.45/01_add_stock_transfer_status_date_index.sql`
- **Baseline Sync:** `wood-app.api/db/FullDb_Migration/full_migration.sql` (appended under `-- From v0.45`)
- **Indexes Added (Idempotent, Non-Destructive, Zero Schema/Column Changes):**
  - `ix_tbl_stock_transfer_status_transferdate ON {schema}.tbl_stock_transfer (status, transferdate DESC)`
  - `ix_tbl_stock_transfer_pending_date ON {schema}.tbl_stock_transfer (transferdate DESC) WHERE status = 1`
- **Multi-Tenant Loop:** Iterates over `information_schema.schemata WHERE schema_name LIKE 'tenant_%' OR schema_name = 'public'` with `IF EXISTS` table check and `IF NOT EXISTS` index creation.
- **Production Execution Status:** **NOT executed** (per Deployment Restrictions — ready to execute upon deployment approval).

---

## 4. API Endpoint Changes

| Endpoint | Change | Notes |
| :--- | :--- | :--- |
| `GET /api/Stock/transfers/search` | **New (`[Authorize]`)** | Paginated, SQL-filtered transfer search (`reference`, `status`, `fromDate`, `toDate`, `olderPendingOnly`, `olderThanDays`, `page`, `pageSize`) returning `PagedStockTransfersDto` (`items`, `totalCount`, `page`, `pageSize`, `totalPages`, `historicalPendingCount`). |
| `GET /api/Stock/transfers/infos` | Hardened (`[Authorize]`) | Preserved backwards-compatible route; now populates `OriginSiteId`/`DestinationSiteId`, scopes non-admin callers to their site, and redacts `ConfirmationCode` for non-origin/non-admin callers. |
| `GET /api/Stock/transfers/details` | Hardened (`[Authorize]`) | Populates `OriginSiteId`/`DestinationSiteId` and redacts `ConfirmationCode` for non-origin/non-admin callers. |
| `GET /api/Stock/transfers/filtered` | Hardened (`[Authorize]`) | Enforces site scoping and redacts `ConfirmationCode` for non-origin/non-admin callers. |
| `GET /api/Stock/transfers/{id}` | Hardened (`[Authorize]`) | Populates `OriginSiteId`/`DestinationSiteId` and redacts `ConfirmationCode` for non-origin/non-admin callers. |
| `GET /api/Stock/confirmation-code/{transferId}` | Hardened (`[Authorize]`) | Returns `403 Forbidden` unless caller is Admin/SuperAdmin or assigned to `OriginSiteId`. |
| `GET /api/Stock/notifications/missed` | Enriched (`[Authorize]`) | Delegates to `NotificationService.GetEnrichedMissedNotificationsAsync`; returns `PendingTransferNotificationDto` with persisted `TransferDate`, live `Status`, `OriginSite`, `ItemsCount`, `Reference`, strips any legacy PIN, and excludes non-Pending transfers. |
| `DELETE /api/Notifications/{transferId}` | Fixed (`[Authorize]`) | Resolves `DefaultSiteId` claim (with DB & `DefaultSite` address fallback) so dismissal matches `tenant:{slug}:site-{siteId}`. |

---

## 5. Validation-Code Security Improvements

- **Centralized Fail-Closed Server Rule (`CanViewConfirmationCode`):**
  - Allows `ConfirmationCode` **only** when `isAdmin || (originSiteId > 0 && callerSiteId.HasValue && callerSiteId.Value == originSiteId)`.
  - Missing `OriginSiteId`, missing `DefaultSiteId`, or destination-site callers always receive `ConfirmationCode = null` (or `403 Forbidden` on `/confirmation-code/{transferId}`).
- **Destination Notification Scrubbing:** Removed `ConfirmationCode` from `PendingNotification.Content` during `UpdateTransferAsync` / `ResendTransferAsync` and stripped any legacy `ConfirmationCode` in `GetEnrichedMissedNotificationsAsync`.
- **Frontend Fail-Closed Fix:** `isOriginUser(tr)` in `StockTransfersList.tsx` now returns `false` (previously returned `true`) when `tr.originSiteId` or `user.defaultSiteId` is missing for non-admin users.
- **No Security Weakening:** 4-digit PIN verification and atomic `Pending`-only state transition in `ConfirmTransferAsync` remain completely unchanged.

---

## 6. Frontend Changes & Visual Verification

- **`StockTransfersList.tsx` (`/stock?tab=transfers`):**
  - Added filter panel: Reference input (debounced), Status dropdown, Start/End date pickers, **"En attente > 30j"** toggle with live count badge, and Reset button.
  - Added server-side pagination bar (`Précédent` / `Suivant`, `Page X sur Y — Z transferts`).
  - Added **"Code de Validation (Expéditeur)"** banner with Copy button inside the Details Dialog, rendered strictly when `status === Pending`, `isOriginUser(tr)` is true, and `confirmationCode` is provided by the backend.
- **`NavbarNotifications` (`navbar.tsx`) & `GlobalTransferConfirmDialog`:**
  - Section 1 transit cards now display: Transfer reference, Sender site, persisted Dispatch date (`Expédié le : dd/MM/yyyy` from `StockTransfer.TransferDate`), Article count, Status badge (`En attente`), and a `> 30j` indicator when older than 30 days.
  - `GlobalTransferConfirmDialog` displays the persisted dispatch date in the voucher header.
- **Screenshots:** Not captured because starting/deploying live services is outside the authorized scope (Section 6: Implementation & Testing Only).

---

## 7. Automated Test Results & Baseline Comparison

Executed via `/home/ubuntu/.dotnet/dotnet test wood-app.api/tests/ms.webapp.api.acya.tests.csproj` (using `-p:UseArtifactsOutput=true` because existing `obj/` folders are root-owned from prior Docker builds):

- **New Suite (`HistoricalPendingTransfersTests`):** **6 / 6 PASSED (100%)**
  1. `SearchTransfers_OlderPendingOnly_ReturnsAllHistoricalPendingRegardlessOfAge` — **PASS**
  2. `ValidationCodeSecurity_DestinationUserCannotRetrievePinThroughAnyEndpoint` — **PASS**
  3. `ValidationCodeSecurity_OriginUserAndAdminCanRetrievePin_MissingSiteDenied` — **PASS**
  4. `HistoricalPendingTransfer_RemainsReceivableWithOriginalCode_AndPreventsDoubleConfirm` — **PASS**
  5. `MissedNotifications_DisplayPersistedDispatchDate_StripPin_ExcludeConfirmed_AndDismissWorks` — **PASS**
  6. `MultiTenantIsolation_HistoricalSearchCannotExposeAnotherTenantsTransfers` — **PASS**
- **Tenant Notification Isolation Suite (`TenantNotificationIsolationTests`):** **8 / 8 PASSED (100%)**
- **Full Backend Test Suite:** **455 Passed, 4 Failed, 0 Skipped (459 Total)**

### Baseline Commit Verification (`HEAD` before commit: `8a572c78`)

An isolated detached `git worktree` at baseline commit `8a572c78` was used to execute the 4 failing tests directly against the unmodified baseline:

| Test | Baseline (`8a572c78`) | Implementation (`52018f61`) | Determination |
| :--- | :--- | :--- | :--- |
| `StockTransferTests.ConfirmTransfer_ShouldUseStockRepositoryWithCorrectIds` | **FAIL** (`L'utilisateur #999 ... introuvable`) | **FAIL** (identical) | **Pre-existing** |
| `StockTransferTests.ResendTransfer_OldPinRejected_NewPinAccepted` | **FAIL** (line 1308 `Assert.True`) | **FAIL** (identical) | **Pre-existing** |
| `MobileReleasesTests.SendMobileAppInvitation_HtmlEncodes_InterpolatedData` | **FAIL** (line 3506 `Assert.True`) | **FAIL** (identical) | **Pre-existing** |
| `DevicePushTokenRegistrationTests.MigrationAndBaselineSql_StructureVerified` | **PASS** (standard `tests/bin/` path) | **FAIL** only under `-p:UseArtifactsOutput=true` (redirects `AppContext.BaseDirectory`) | **Environmental** (root-owned host `obj/` dirs) |

**Conclusion:** Zero regressions introduced by this implementation.

### Pre-Commit Verification Checklist

- **`TransferStatus.Pending` Enum Mapping:** Verified in `wood-app.api/src/ms.webapp.api.acya.common/TransferStatus.cs:11` (`Pending = 1`) and `full_migration.sql:336` (`status integer NOT NULL`). Partial index predicate `WHERE status = 1` is exact.
- **Migration Idempotency & Multi-Tenant Coverage:** Verified in `v0.45/01_add_stock_transfer_status_date_index.sql` (`WHERE schema_name LIKE 'tenant_%' OR schema_name = 'public'`, `IF EXISTS` table check, `CREATE INDEX IF NOT EXISTS`) and synchronized in `full_migration.sql`.
- **Whitespace & Hygiene (`git diff --check`):** Passed with exit code `0` (3 trailing whitespace lines fixed before commit).
- **Scoped Staging:** Only the 19 intended implementation files were staged and committed; unrelated untracked reports were excluded.

---

## 8. TypeScript, Lint & Build Results (`elance-app.ui/`)

- **`npx tsc --noEmit`:** **PASS (0 errors)**
- **`npx eslint` on modified files:** **0 new errors** introduced by our changes (`navbar.tsx` `react-hooks/purity` and `react-hooks/set-state-in-effect` issues caught and resolved via lazy `useState(() => Date.now())`). Full-repo `npm run lint` reports 1,727 pre-existing legacy lint problems across untouched files (primarily `@typescript-eslint/no-explicit-any`).
- **`npm run build`:** All application TypeScript/TSX modules compiled cleanly; build exited on `next/font/google` attempting to download `DM Sans` from `https://fonts.googleapis.com` in this offline sandbox (`Failed to fetch DM Sans from Google Fonts`). In production Docker builds with internet access, `next/font/google` fetches the font normally.

---

## 9. Multi-Tenant Verification

- Zero hardcoded `socofeb` or tenant-specific identifiers anywhere in backend, frontend, or SQL.
- All queries execute through scoped `WoodAppContext` routed by `TenantMiddleware` (`tenant_{slug}`).
- Automated test `MultiTenantIsolation_HistoricalSearchCannotExposeAnotherTenantsTransfers` confirmed strict isolation between `tenant_socofeb` and `tenant_mansour`.
- SQL migration script loops dynamically over all `tenant_%` schemas + `public` and is mirrored in `full_migration.sql` for future tenant provisioning.

---

## 10. Regression Assessment

- **Unchanged Core Workflows:** Transfer creation (`InitiateTransferAsync`), origin stock deduction, destination stock credit (`ConfirmTransferAsync`), rejection (`RejectTransferAsync`), edit/resend (`UpdateTransferAsync`/`ResendTransferAsync`), and 4-digit PIN generation were not redesigned or altered.
- **Backwards Compatibility:** `GET /api/Stock/transfers/infos` remains intact for any existing callers; `PendingTransferNotificationDto` preserves all original `PendingNotification` fields alongside the new enriched fields.
- **Risk Level:** Low — additive search endpoint, additive non-blocking SQL indexes, and fail-closed PIN redaction.

---

## 11. Git Status & Local Commit Hash

- **Branch:** `main` (local commit only — **NOT pushed** to `origin`)
- **Commit Hash:** `52018f6124a356b14b8898a481912a0ca6bdf5e6` (`52018f61`)
- **Commit Message:**
  ```text
  feat(stock): add historical pending transfer search, PIN authorization, and notification dispatch dates
  ```
- **Committed Scope:** `19 files changed, 1696 insertions(+), 116 deletions(-)` (17 modified tracked files + `wood-app.api/db/wood/v0.45/01_add_stock_transfer_status_date_index.sql` + `wood-app.api/tests/HistoricalPendingTransfersTests.cs`). No unrelated or untracked report files were included.

---

## 12. Remaining Issues / Limitations

1. **Production DB Migration Verification:** Could not connect to live PostgreSQL from this session (Docker socket permission denied, and production execution is restricted). Upon deployment approval, run `wood-app.api/db/wood/v0.45/01_add_stock_transfer_status_date_index.sql` against the database before or alongside the API rollout.
2. **Offline `next/font/google` Build:** `npm run build` requires outbound access to `fonts.googleapis.com` (normal in the production VPS Docker build environment).
3. **Pre-existing `StockTransferTests.cs` Failures:** Two legacy tests (`ConfirmTransfer_ShouldUseStockRepositoryWithCorrectIds` and `ResendTransfer_OldPinRejected_NewPinAccepted`) fail due to missing `AppUser` seeding in their test setup; left untouched to avoid modifying unrelated legacy tests.
4. **Root-Owned `obj/` Directories:** `wood-app.api/**/obj` directories on the host are currently owned by `root`, requiring `-p:UseArtifactsOutput=true` when running `dotnet test` as `ubuntu`.
