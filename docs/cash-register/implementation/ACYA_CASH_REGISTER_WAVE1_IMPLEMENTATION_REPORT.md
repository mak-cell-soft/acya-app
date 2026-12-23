# Élancé ERP – Cash Register Improvements: Wave 1 Implementation Report

**Document:** `ACYA_CASH_REGISTER_WAVE1_IMPLEMENTATION_REPORT.md`  
**Wave:** Wave 1 – Financial Integrity Foundation  
**Status:** Implemented & Verified Locally (NOT deployed to production; NOT committed)  
**Git Branch:** `release/security-stock-timeline-2026-12`  
**Base Commit:** `fb741d80` (`fix(security): restrict payment search and correct stock timeline`)

---

## 1. Files Modified & Created

### Created Files (7)
1. [`wood-app.api/db/wood/v0.49/01_caisse_wave1_integrity.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/wood/v0.49/01_caisse_wave1_integrity.sql) — Incremental multi-tenant SQL migration (Wave 1 only).
2. [`wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Interfaces/ICaisseLockProvider.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Interfaces/ICaisseLockProvider.cs) — Concurrency lock provider abstraction.
3. [`wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Interfaces/ICaisseService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Interfaces/ICaisseService.cs) — Cash register application service contract & `CaisseOperationResult<T>`.
4. [`wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PostgresCaisseLockProvider.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PostgresCaisseLockProvider.cs) — Transaction-scoped PostgreSQL `pg_advisory_xact_lock` implementation (with canonical lock ordering and InMemory `SemaphoreSlim` fallback for unit tests).
5. [`wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/CaisseService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/CaisseService.cs) — Core Wave 1 domain validation, transactional locking, idempotency, and balance protection logic.
6. [`wood-app.api/tests/CaisseServiceWave1Tests.cs`](file:///home/ubuntu/acya-app/wood-app.api/tests/CaisseServiceWave1Tests.cs) — 23 unit/controller/locking test cases.
7. [`wood-app.api/tests/CaisseServiceWave1Tests_Postgres.cs`](file:///home/ubuntu/acya-app/wood-app.api/tests/CaisseServiceWave1Tests_Postgres.cs) — 3 real PostgreSQL 15 integration tests (migration idempotency, concurrent `pg_advisory_xact_lock`, concurrent idempotency + `409 Conflict`, DB `CHECK` & partial unique index enforcement).

### Modified Files (8)
1. [`wood-app.api/db/FullDb_Migration/full_migration.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/FullDb_Migration/full_migration.sql) (+32 lines) — Appended `v0.49` Wave 1 columns, constraints, and indexes for newly provisioned tenants.
2. [`wood-app.api/src/ms.webapp.api.acya.core/Entities/CaisseMovement.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Entities/CaisseMovement.cs) (+3 lines) — Added `IdempotencyKey` and `Status` (`"ACTIVE"` default).
3. [`wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/CaisseMovementDtos.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/CaisseMovementDtos.cs) (+3 lines) — Added `IdempotencyKey` to `CreateCaisseMovementDto` and `IdempotencyKey`/`Status` to `CaisseMovementDto`.
4. [`wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Treasury/CaisseMovementConfiguration.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Treasury/CaisseMovementConfiguration.cs) (+2 lines) — Mapped `IdempotencyKey` (`VARCHAR(100)`) and `Status` (`VARCHAR(20)`, default `'ACTIVE'`).
5. [`wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Extentions/ApplicationServiceExtentions.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Extentions/ApplicationServiceExtentions.cs) (+2 lines) — Registered `ICaisseLockProvider` (Singleton) and `ICaisseService` (Scoped).
6. [`wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/CaisseController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/CaisseController.cs) (+23 / -42 lines) — Delegated `POST /api/Caisse/movement` to `ICaisseService`, added `Idempotency-Key` header fallback, removed legacy double-counting cap.
7. [`elance-app.ui/src/hooks/use-caisse.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/hooks/use-caisse.ts) (+1 line) — Added `idempotencyKey?: string` to `useAddCaisseMovement`.
8. [`elance-app.ui/src/components/dashboard/dashboard-content.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/dashboard/dashboard-content.tsx) (+54 / -21 lines) — Generates per-modal UUID `idempotencyKey`, removes misleading `approLimit` daily cash-sales cap UI/alert, temporarily disables `APPROVISIONNEMENT` option until Wave 2, enforces mandatory description for `AUTRE` & `DEPENSE_DIVERS`, and replaces native `alert()` with Sonner `toast.error()`.

---

## 2. Migration Details (`v0.49`)

File: [`wood-app.api/db/wood/v0.49/01_caisse_wave1_integrity.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/wood/v0.49/01_caisse_wave1_integrity.sql) (mirrored in [`full_migration.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/FullDb_Migration/full_migration.sql#L1977-L2007)).

- **Additive Columns:**
  - `"IdempotencyKey" VARCHAR(100) NULL`
  - `"Status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'`
- **Constraints:**
  - `chk_caissemovements_amount_positive`: `CHECK ("Amount" > 0)`
  - `chk_caissemovements_type_valid`: `CHECK ("Type" IN ('ENTREE', 'SORTIE'))`
  - `chk_caissemovements_status_valid`: `CHECK ("Status" IN ('ACTIVE', 'REVERSED'))`
- **Indexes:**
  - `ux_caissemovements_idempotency_key`: `UNIQUE ("IdempotencyKey") WHERE "IdempotencyKey" IS NOT NULL`
  - `ux_caissemovements_solde_initial_site`: `UNIQUE ("SalesSiteId") WHERE "Reason" = 'SOLDE_INITIAL'` (enforces lifetime uniqueness regardless of `IsDeleted` or `Status`)
  - `idx_caissemovements_site_date`: `("SalesSiteId", "MovementDate" DESC)`
- **Verification:** Executed twice consecutively against PostgreSQL 15 in an isolated test database to verify strict idempotency. **Not executed on production `wood-app-postgres`.**

---

## 3. Business Rules Implemented in Wave 1

1. **Double-Counting Eliminated:** Removed the `TodayEspeceTotal - TodayManualEntreeTotal` cap from `POST /api/Caisse/movement` and the dashboard modal.
2. **`APPROVISIONNEMENT` Safely Disabled Pending Wave 2:** Attempting `Reason = "APPROVISIONNEMENT"` returns `400 BadRequest` (`APPROVISIONNEMENT_PENDING_WAVE2`) and the option is disabled in the UI modal, guaranteeing zero unilateral POS cash inflation before Wave 2's atomic two-legged Caisse Principale → POS transfer.
3. **`SOLDE_INITIAL` Lifetime Uniqueness:** Enforced both in `CaisseService` (inside locked transaction, ignoring `IsDeleted` and `Status`) and at DB level (`ux_caissemovements_solde_initial_site`). A previously initialized site can never be initialized again, even if its original movement was reversed or deleted.
4. **Strict Input & Domain Validation:**
   - `Amount > 0` and max 3 decimal places (`INVALID_AMOUNT`, `INVALID_AMOUNT_PRECISION`).
   - `Type` strictly in `{"ENTREE", "SORTIE"}`.
   - System-only reasons (`ENCAISSEMENT`, `RECOUVREMENT`, `REGLEMENT_FOURNISSEUR`, `VERSEMENT_BANQUE`, `ANNULATION`, etc.) rejected (`SYSTEM_REASON_FORBIDDEN`).
   - Strict `(Type, Reason)` allowlist (`ENTREE`: `SOLDE_INITIAL`, `AUTRE`; `SORTIE`: `REMISE_CENTRALE`, `DEPENSE_DIVERS`).
   - Mandatory non-whitespace `Notes` for `AUTRE` (`JUSTIFICATION_REQUIRED`) and `DEPENSE_DIVERS` (`EXPENSE_DESCRIPTION_REQUIRED`).
   - Target `SalesSiteId` verified to exist and have `IsForSale == true`.
5. **Sufficient POS Balance Enforcement:** All `SORTIE` movements (`REMISE_CENTRALE`, `DEPENSE_DIVERS`) check authoritative POS balance inside the locked transaction and reject overdrafts with `400 BadRequest` (`INSUFFICIENT_POS_BALANCE`), rolling back cleanly.
6. **Canonical Concurrency Locking:**
   - `PostgresCaisseLockProvider` acquires transaction-scoped `pg_advisory_xact_lock` using deterministic SHA-256 64-bit keys scoped by `TenantContext.SchemaName`.
   - `REMISE_CENTRALE` acquires **both** `{schema}:CAISSE_PRINCIPALE` and `{schema}:CAISSE_SITE:{siteId}` in canonical order (`CAISSE_PRINCIPALE` first) while preserving its exact single-row balance semantics.
7. **Strict Idempotency with `409 Conflict`:**
   - Reusing an existing `IdempotencyKey` with identical business parameters (`SalesSiteId`, `Type`, `Reason`, `Amount`, `Reference`, `Notes`) returns `200 OK` with the original movement without inserting a duplicate.
   - Reusing an existing `IdempotencyKey` with differing parameters returns **`409 Conflict`** (`IDEMPOTENCY_KEY_CONFLICT`).

---

## 4. Tests Executed & Exact Results

| Suite | Command | Result |
| :--- | :--- | :--- |
| **Backend Unit & Full Regression Suite** | `dotnet test tests/ms.webapp.api.acya.tests.csproj --verbosity minimal` | **Passed: 646 / 646** (Failed: 0, Skipped: 0, Duration: 9 s) |
| **PostgreSQL 15 Concurrency, Idempotency & Constraint Integration Suite** | `CAISSE_PG_TEST_CONN=... dotnet test --filter "FullyQualifiedName~CaissePostgresIntegrationTests"` (isolated temporary DB `caisse_wave1_test` on `acya-restore-test-pg`, dropped after run) | **Passed: 3 / 3** (Failed: 0, Skipped: 0, Duration: 1 s) |
| **Frontend TypeScript Validation** | `cd elance-app.ui && npx tsc --noEmit` | **Passed** (Exit code 0, 0 errors) |

### Key PostgreSQL Integration Test Proofs
- `Postgres_ConcurrentRemiseCentrale_AdvisoryLocksPreventOverdraft`: 5 concurrent `REMISE_CENTRALE` requests of `60.000 TND` against a `100.000 TND` POS balance serialized via `pg_advisory_xact_lock` → **1 succeeded, 4 rejected (`INSUFFICIENT_POS_BALANCE`)**, final POS balance = **`40.000 TND`**, Caisse Principale balance = **`60.000 TND`**.
- `Postgres_ConcurrentIdempotency_ReturnsSingleMovement_And409OnConflict`: 5 concurrent identical `DEPENSE_DIVERS` (`75.000 TND`) requests sharing one `IdempotencyKey` → all returned the exact same movement ID (**1 row persisted**, POS balance reduced once from `500.000` to `425.000 TND`); subsequent reuse of the same key with `90.000 TND` returned **`409 Conflict`** (`IDEMPOTENCY_KEY_CONFLICT`).
- `Postgres_DbConstraints_EnforcePositiveAmountAndSoldeInitialLifetimeUniqueness`: Applied `v0.49/01_caisse_wave1_integrity.sql` twice idempotently; verified PostgreSQL rejected `Amount = 0`, `Type = 'INVALID'`, and a second `SOLDE_INITIAL` even when the first row had `Status = 'REVERSED'` and `IsDeleted = TRUE`.

---

## 5. Regression Evidence

All existing treasury, payment, delivery note, and Qwerty accounting regression tests passed within the 646/646 backend suite:
- `PaymentTreasuryAndAccountingTests` (customer cash payments, recoveries, supplier cash payments from Caisse Principale, POS & Caisse Principale balance formulas) — **Passed**
- `DeliveryNotePaymentStatusTests` — **Passed**
- `QwertyIntegrationTests` — **Passed**
- `REMISE_CENTRALE` single-row balance effect (POS decreases, Caisse Principale increases) explicitly verified in both InMemory and PostgreSQL tests.

---

## 6. Remaining Risks (Addressed in Subsequent Waves)

- **Wave 2 (Pending):** `APPROVISIONNEMENT` (Central → POS) is intentionally disabled in Wave 1 until the atomic two-legged transfer (`SalesSiteId` nullable + `TransferGroupId`) is implemented in Wave 2.
- **Wave 3 (Pending):** `CaisseController` still relies on `[Authorize]` without `Caisse` RBAC policies, `SalesSiteId` ownership checks, JWT `CreatedByUserId` override, or replacement of `DELETE /api/Caisse/movement/{id}` with auditable reversals.
- **Wave 4 (Pending):** Daily expense history endpoint/UI, Qwerty accounting counterpart mapping fixes, printed *Bordereau d'envoi* full-name fix, SQL date-filtering fix for historical timeline movements, and Treasury cache invalidation remain scheduled for Wave 4.

---

## 7. Git Status & Next Steps

- **Branch:** `release/security-stock-timeline-2026-12` (based on `fb741d80`)
- **Working Tree:** 8 modified files, 7 new Wave 1 files (uncommitted; not pushed; not deployed).
- **Next Step:** Awaiting explicit approval to proceed to **Wave 2 – Cash Transfers**.
