# Élancé ERP – Cash Register Improvements: Wave 3 Implementation Report

**Document:** `ACYA_CASH_REGISTER_WAVE3_IMPLEMENTATION_REPORT.md`  
**Wave:** Wave 3 – Security, RBAC, Site Ownership & Auditable Reversals  
**Status:** Implemented & Verified Locally (NOT deployed to production; NOT committed)  
**Git Branch:** `release/security-stock-timeline-2026-12`  
**Base Commit:** `fb741d80` (`fix(security): restrict payment search and correct stock timeline`)

---

## 1. Permission Architecture (`CaissePermissions`)

Introduced a dedicated `Caisse` module inside `AppPermissionsMap` on both backend ([`UserPermissions.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Permissions/UserPermissions.cs#L45-L75)) and frontend ([`permissions.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/types/permissions.ts#L16-L46), [`PermissionsDialog.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/team/components/PermissionsDialog.tsx#L65-L96)):

| Permission Flag | Policy Name (`IdentityServiceExtentions.cs`) | Default for Non-Admin | Operation Covered |
| :--- | :--- | :---: | :--- |
| `CanRead` | `Caisse.CanRead` | `true` (legacy fallback) | View POS cash balance, movements, next-reference |
| `CanAdd` | `Caisse.CanAdd` | `false` | General POS add fallback (`REMISE_CENTRALE` / `DEPENSE_DIVERS`) |
| `CanApprovisionner` | `Caisse.CanApprovisionner` | **`false`** | Central-to-POS replenishment (`APPROVISIONNEMENT`) & central balance |
| `CanRemiseCentrale` | `Caisse.CanRemiseCentrale` | `false` | POS-to-central remittance (`REMISE_CENTRALE`) |
| `CanDepenseDivers` | `Caisse.CanDepenseDivers` | `false` | Record miscellaneous POS expenses (`DEPENSE_DIVERS`) |
| `CanInitSolde` | `Caisse.CanInitSolde` | **`false`** | One-time POS cash register initialization (`SOLDE_INITIAL`) |
| `CanAutreEntree` | `Caisse.CanAutreEntree` | **`false`** | Exceptional POS cash inflow (`AUTRE`) |
| `CanReverse` | `Caisse.CanReverse` | **`false`** | Auditable movement reversal (`POST /movement/{id}/reverse`) |
| `CanViewExpenseHistory` | `Caisse.CanViewExpenseHistory` | `false` | Consult historical daily expense records (Wave 4 endpoint) |

- **Safe Backward Compatibility:** Sensitive permissions (`CanApprovisionner`, `CanInitSolde`, `CanAutreEntree`, `CanReverse`) are **never** auto-granted to existing non-Admin users. `SuperAdmin` and `Admin` retain full administrative access via [`PermissionHandler.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/PermissionsHelper/PermissionHandler.cs#L28-L35) and `CaisseController.BuildActorContext()`. Existing user permission JSON records deserialize cleanly without migration (missing `caisse` key defaults to safe values).

---

## 2. Authorization Rules, Ownership & JWT Identity

Implemented via `CaisseActorContext` built strictly from `HttpContext.User` JWT claims in [`CaisseController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/CaisseController.cs#L32-L115):
- **JWT Identity Enforcement:** `CreatedByUserId` and `ReversedByUserId` are derived **exclusively** from `ClaimTypes.NameIdentifier` / `nameid`. Any `dto.CreatedByUserId` supplied by the client is ignored.
- **Cash-Register Ownership (Anti-IDOR):** Every POS endpoint (`GET /site/{siteId}`, `GET /movements/{siteId}`, `GET /appro-limit/{siteId}`, `POST /movement`, `POST /movement/{id}/reverse`) enforces `actor.IsAdmin || actor.DefaultSiteId == siteId` (`403 Forbidden`, `FORBIDDEN_SITE_ACCESS`).
- **Central / Multi-Site Visibility:** `GET /all` and `GET /principale/balance` require `actor.IsAdmin || actor.Permissions.CanApprovisionner` (`403 Forbidden` otherwise).
- **Physical Deletion Permanently Disabled:** `DELETE /api/Caisse/movement/{id}` returns **`405 Method Not Allowed`** (`HARD_DELETE_FORBIDDEN`) and never modifies or deletes any record.
- **Tenant Isolation:** Preserved via `TenantMiddleware` (JWT `tenant_slug` cross-check), `WoodAppContext.HasDefaultSchema`, `TenantModelCacheKeyFactory`, and schema-prefixed PostgreSQL advisory locks (`{schema}:CAISSE_PRINCIPALE`, `{schema}:CAISSE_SITE:{siteId}`).

---

## 3. Auditable Reversals (`POST /api/Caisse/movement/{id}/reverse`)

Implemented in [`CaisseService.ReverseMovementAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/CaisseService.cs#L430-L770):
- **Authorization & Input:** Requires `actor.IsAdmin || actor.Permissions.CanReverse`, site ownership across all legs, and a mandatory non-whitespace `reason` (`REVERSAL_REASON_REQUIRED`, ≤500 chars).
- **Atomic Paired Transfer Reversal:** If `TransferGroupId != null`, loads and validates **all** legs sharing `TransferGroupId` (e.g., both central `APPROVISIONNEMENT_CENTRALE` and POS `APPROVISIONNEMENT`), acquiring canonical locks (`CAISSE_PRINCIPALE` first, then affected `CAISSE_SITE`s ascending). Never partially reverses a transfer.
- **Guards:** Rejects payment-linked (`PAYMENT_LINKED_MOVEMENT`), bank-deposit-linked (`DEPOSIT_LINKED_MOVEMENT`), reversal counter-entries (`CANNOT_REVERSE_REVERSAL`), already-reversed rows (`409 Conflict`, `ALREADY_REVERSED`), and closed accounting periods (`CLOSED_ACCOUNTING_PERIOD` — prior fiscal year or tenant-configurable `AppVariable` `Nature = "CaisseClosedBeforeDate"`).
- **Balance Protection:** Verifies reversing a POS `ENTREE` will not drive POS negative (`INSUFFICIENT_POS_BALANCE_FOR_REVERSAL`), and reversing a `REMISE_CENTRALE` will not drive Caisse Principale negative (`INSUFFICIENT_MAIN_CAISSE_BALANCE_FOR_REVERSAL`).
- **Mathematically Exact Counter-Entries:** Original row(s) remain intact (`IsDeleted = false`, `Status = "REVERSED"`, `ReversedAt`, `ReversedByUserId`, `ReversalReason`). Compensating counter-entry row(s) are inserted with inverted `Type`, `ReversalOfMovementId = orig.Id`, shared `TransferGroupId`, and reasons `ANNULATION`, `REMISE_CENTRALE_ANNULATION`, or `APPROVISIONNEMENT_CENTRALE_ANNULATION`.
- **Balance Formula Updated:** [`CaisseMovementRepository.GetCaissePrincipaleBalanceAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/CaisseMovementRepository.cs#L130-L173) deducts `REMISE_CENTRALE_ANNULATION` and adds back `APPROVISIONNEMENT_CENTRALE_ANNULATION`, so originals + counter-entries net to exact zero while preserving 100% immutability.
- **Frontend Alignment:** Replaced hard-delete `confirm()` in [`dashboard-content.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/dashboard/dashboard-content.tsx) with an auditable Reversal Dialog (`useReverseCaisseMovement`), added `"Annulé"` badge on reversed timeline items, and gated `Approvisionner` / `Remise caisse` buttons and modal options via `caisse` permissions.

---

## 4. Database Migration `v0.51`

File: [`wood-app.api/db/wood/v0.51/01_caisse_wave3_reversals.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/wood/v0.51/01_caisse_wave3_reversals.sql) (mirrored in [`full_migration.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/FullDb_Migration/full_migration.sql#L2029-L2049)).

- **Additive Columns:** `"ReversalOfMovementId" INT NULL REFERENCES tbl_caisse_movements("id")`, `"ReversedAt" TIMESTAMP NULL`, `"ReversedByUserId" INT NULL REFERENCES tbl_app_user("id")`, `"ReversalReason" VARCHAR(500) NULL`.
- **Constraint:** `chk_caissemovements_reversal_not_self` (`CHECK ("ReversalOfMovementId" IS NULL OR "ReversalOfMovementId" <> "id")`).
- **Unique Index:** `ux_caissemovements_reversal_of` (`UNIQUE ("ReversalOfMovementId") WHERE "ReversalOfMovementId" IS NOT NULL`) — DB-level guarantee against duplicate reversals.
- **Idempotency Verified:** Executed `v0.49` + `v0.50` + `v0.51` twice each consecutively on PostgreSQL 15 in an isolated temporary database (`caisse_wave3_test`). **Not executed on production `wood-app-postgres`.**

---

## 5. Exact Test Results & PostgreSQL Integration Evidence

| Suite | Command | Result |
| :--- | :--- | :--- |
| **Full Backend Suite + All 6 Real PostgreSQL 15 Integration Tests** | `CAISSE_PG_TEST_CONN=... dotnet test tests/ms.webapp.api.acya.tests.csproj --verbosity minimal` (isolated temp DB `caisse_wave3_test` on `acya-restore-test-pg`, dropped after run) | **Passed: 659 / 659** (Failed: 0, Skipped: 0, Duration: 14 s) |
| **Frontend TypeScript Validation** | `cd elance-app.ui && npx tsc --noEmit` | **Passed** (Exit code 0, 0 errors) |

### Key Wave 3 Security & Reversal Test Proofs
- **Unit & Security Suite ([`CaisseWave3SecurityAndReversalTests.cs`](file:///home/ubuntu/acya-app/wood-app.api/tests/CaisseWave3SecurityAndReversalTests.cs)):**
  - `Cashier_WithoutSensitivePermissions_IsDeniedApprovisionnementInitAutreAndReverse` — Passed (`403` on all sensitive ops, `200` on permitted `DEPENSE_DIVERS`).
  - `NonAdmin_AccessingAnotherSite_IsDenied403_OnReadWriteAndReverse` — Passed (`403` on cross-site read/write/reverse; multi-site Admin succeeds).
  - `CreatedByUserId_IsDerivedExclusivelyFromJwt_IgnoringSpoofedDtoValue` — Passed (spoofed `999` ignored, JWT `42` persisted).
  - `DeleteMovement_IsPermanentlyDisabled_Returning405AndPreservingRow` — Passed (`405 Method Not Allowed`, row untouched).
  - `ReverseMovement_PairedApprovisionnement_ReversesBothLegsAtomically_AndRestoresExactBalances` — Passed (both legs reversed atomically, POS & Central restored exactly, duplicate reversal returns `409 Conflict`).
  - `ReverseMovement_RemiseCentrale_ChecksCentralBalance_AndRestoresBothRegisters` — Passed.
  - `ReverseMovement_RejectsClosedAccountingPeriod_AndPaymentLinkedMovements` — Passed (`400` on prior fiscal year & payment-linked movements).
- **Real PostgreSQL 15 Integration Proof (`Postgres_ConcurrentReversalOfPairedApprovisionnement_ExactlyOneSucceeds_AndBalancesExact`):**
  - 5 concurrent reversal requests fired against a paired `300.000 TND` `APPROVISIONNEMENT` → **exactly 1 succeeded** (reversing both legs atomically), **4 returned `409 Conflict` (`ALREADY_REVERSED`)**, final POS = `200.000 TND`, Caisse Principale = `800.000 TND`.
  - Also caught & fixed a real PostgreSQL transaction edge case during testing: moved the optional `AppVariables` cutoff lookup *before* `BeginTransactionAsync()` so a missing table never aborts an active PostgreSQL transaction (`25P02`).

---

## 6. Regression Evidence

All 659 backend tests passed, including:
- `PaymentTreasuryAndAccountingTests` (customer cash payments, recoveries, supplier cash payments, bank deposits, POS & unified Caisse Principale balance) — **Passed**
- `DeliveryNotePaymentStatusTests` — **Passed**
- `QwertyIntegrationTests` — **Passed**
- All Wave 1 & Wave 2 unit and PostgreSQL concurrency/idempotency tests — **Passed**

---

## 7. Remaining Risks (Scheduled for Wave 4)

- **Printed *Bordereau d'envoi* User Name:** Still displays email fallback until Wave 4 updates `dashboard-content.tsx` / `bank-deposit-dialog.tsx` / `CaisseRemiseStandard` + adds frontend regression tests.
- **Daily Expense History & Totals:** Dedicated `GET /api/Caisse/expenses/{siteId}` endpoint and dashboard daily expense panel/totals remain scheduled for Wave 4.
- **Qwerty Accounting Counterpart Mappings:** `QwertyDataMapper.MapCaisseMovements` still uses `532000` for manual movements until Wave 4 introduces tenant-configurable counterpart mappings (pending accountant validation).
- **Historical Timeline SQL Date Filtering:** `CaisseController.GetMovements` still filters date in memory after `.Take(count)` until Wave 4 pushes the date range into SQL.

---

## 8. Git Branch & Next Steps

- **Branch:** `release/security-stock-timeline-2026-12` (base commit `fb741d80`)
- **Working Tree:** 16 modified files, `v0.49` + `v0.50` + `v0.51` migrations, service/lock/test files (uncommitted; not pushed; not deployed).
- **Next Step:** Awaiting your review and explicit approval before starting **Wave 4 – Expenses, Accounting & UX**.
