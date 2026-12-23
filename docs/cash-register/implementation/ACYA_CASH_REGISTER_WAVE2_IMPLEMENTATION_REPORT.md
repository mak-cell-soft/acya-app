# Élancé ERP – Cash Register Improvements: Wave 2 Implementation Report

**Document:** `ACYA_CASH_REGISTER_WAVE2_IMPLEMENTATION_REPORT.md`  
**Wave:** Wave 2 – Cash Transfers (`APPROVISIONNEMENT` Central → POS & Hardened `REMISE_CENTRALE`)  
**Status:** Implemented & Verified Locally (NOT deployed to production; NOT committed)  
**Git Branch:** `release/security-stock-timeline-2026-12`  
**Base Commit:** `fb741d80` (`fix(security): restrict payment search and correct stock timeline`)

---

## 1. Architecture & Implementation Details

### 1.1 Atomic Two-Legged `APPROVISIONNEMENT` (Caisse Principale → POS)
Implemented in [`CaisseService.AddMovementAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/CaisseService.cs#L155-L335):
- Re-enabled `APPROVISIONNEMENT` only after the full atomic two-legged transfer pipeline was wired end-to-end.
- **Canonical Lock Acquisition:** Acquires both `{schema}:CAISSE_PRINCIPALE` (rank 0) and `{schema}:CAISSE_SITE:{siteId}` (rank 1) via PostgreSQL `pg_advisory_xact_lock` inside a single `BeginTransactionAsync()` transaction, preventing deadlocks even when multiple POS sites transfer simultaneously.
- **Central Balance Enforcement:** Re-reads authoritative Caisse Principale balance inside the locked transaction; rejects with `400 BadRequest` (`INSUFFICIENT_MAIN_CAISSE_BALANCE`) and rolls back if `Amount > mainCaisseBalance`.
- **Two Correlated Movements Created Atomically:**
  1. **Central Leg:** `SalesSiteId = null`, `Type = "SORTIE"`, `Reason = "APPROVISIONNEMENT_CENTRALE"`, `Amount = dto.Amount`, `TransferGroupId = G`, `Reference = sharedRef` (`APP-YYYYMMDD-NNN` if omitted).
  2. **POS Leg:** `SalesSiteId = dto.SalesSiteId`, `Type = "ENTREE"`, `Reason = "APPROVISIONNEMENT"`, `Amount = dto.Amount`, `TransferGroupId = G`, `Reference = sharedRef`, `IdempotencyKey = dto.IdempotencyKey`.
- **Idempotency & Rollback:** Replaying an `IdempotencyKey` with identical parameters (including omitted reference matching auto-generated `APP-` reference) returns `200 OK` with the original POS leg without duplicating either leg; conflicting parameters return `409 Conflict` (`IDEMPOTENCY_KEY_CONFLICT`). Any exception rolls back the entire transaction cleanly.

### 1.2 Preserved & Hardened `REMISE_CENTRALE` (POS → Caisse Principale)
- **Strict Non-Regression:** Preserved the exact single-row movement (`SalesSiteId = siteId`, `Type = "SORTIE"`, `Reason = "REMISE_CENTRALE"`) and exact balance semantics (POS decreases once, Caisse Principale increases once).
- **Enhancements:** Acquires both `{schema}:CAISSE_PRINCIPALE` and `{schema}:CAISSE_SITE:{siteId}` locks in canonical order, assigns a `TransferGroupId` for reconciliation, auto-generates `REM-YYYYMMDD-NNN` when reference is omitted, enforces sufficient POS balance inside the transaction, and supports idempotency with `409 Conflict`.

### 1.3 Unified Authoritative Central Balance Calculation
- [`CaisseMovementRepository.GetCaissePrincipaleBalanceAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/CaisseMovementRepository.cs#L130-L157) is now the **single authoritative implementation**:
  $$\text{Balance}_{\text{Principale}} = \sum(\text{REMISE\_CENTRALE}_{\text{SORTIE}}) - \sum(\text{APPROVISIONNEMENT\_CENTRALE}_{\text{Site=NULL, SORTIE}}) - \sum(\text{BankDeposits}_{\text{ESPECE/CASH, Site=NULL}}) - \sum(\text{REGLEMENT\_FOURNISSEUR}_{\text{SORTIE}})$$
- [`PaymentService`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PaymentService.cs#L24-L44) now injects `CaisseMovementRepository` (optional parameter with `new CaisseMovementRepository(context)` fallback for full test-constructor compatibility) and delegates [`GetMainCashRegisterBalanceAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PaymentService.cs#L845-L848) directly to `_caisseMovementRepository.GetCaissePrincipaleBalanceAsync()`, eliminating the duplicated formula.

---

## 2. Files Modified & Created in Wave 2

### Created (1)
1. [`wood-app.api/db/wood/v0.50/01_caisse_wave2_transfers.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/wood/v0.50/01_caisse_wave2_transfers.sql) — Incremental multi-tenant SQL migration `v0.50`.

### Modified (10)
1. [`wood-app.api/db/FullDb_Migration/full_migration.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/FullDb_Migration/full_migration.sql) — Appended `v0.50` DDL for newly provisioned tenants.
2. [`wood-app.api/src/ms.webapp.api.acya.core/Entities/CaisseMovement.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Entities/CaisseMovement.cs) — Made `SalesSiteId` nullable (`int?`) and added `TransferGroupId` (`Guid?`).
3. [`wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/CaisseMovementDtos.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/CaisseMovementDtos.cs) — Updated `CaisseMovementDto.SalesSiteId` to `int?` and added `TransferGroupId`.
4. [`wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Treasury/CaisseMovementConfiguration.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Treasury/CaisseMovementConfiguration.cs) — Mapped `TransferGroupId` and configured optional `SalesSite` FK (`.IsRequired(false)`).
5. [`wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/CaisseMovementRepository.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/CaisseMovementRepository.cs) — Parameterized `GetLastReferenceAsync(string prefix = "REF")` and updated authoritative `GetCaissePrincipaleBalanceAsync()`.
6. [`wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PaymentService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PaymentService.cs) — Unified `GetMainCashRegisterBalanceAsync()` to delegate to `CaisseMovementRepository`.
7. [`wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/CaisseService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/CaisseService.cs) — Implemented atomic two-legged `APPROVISIONNEMENT`, enhanced `REMISE_CENTRALE`, and updated idempotency reference matching for auto-generated `APP-`/`REM-` references.
8. [`wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/CaisseController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/CaisseController.cs) — Projected `TransferGroupId` and `Status` in `GetMovements`.
9. [`elance-app.ui/src/hooks/use-caisse.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/hooks/use-caisse.ts) — Invalidated `['treasury', 'caisse-principale']` and `['treasury', 'all-caisses']` on `useAddCaisseMovement` success.
10. [`elance-app.ui/src/components/dashboard/dashboard-content.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/dashboard/dashboard-content.tsx) — Re-enabled `APPROVISIONNEMENT` in the `Approvisionner` modal now that the atomic two-legged transfer is operational.
11. Tests updated: [`CaisseServiceWave1Tests.cs`](file:///home/ubuntu/acya-app/wood-app.api/tests/CaisseServiceWave1Tests.cs) and [`CaisseServiceWave1Tests_Postgres.cs`](file:///home/ubuntu/acya-app/wood-app.api/tests/CaisseServiceWave1Tests_Postgres.cs).

---

## 3. Database Migration `v0.50`

File: [`wood-app.api/db/wood/v0.50/01_caisse_wave2_transfers.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/wood/v0.50/01_caisse_wave2_transfers.sql) (mirrored in [`full_migration.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/FullDb_Migration/full_migration.sql#L2009-L2028)).

- `ALTER TABLE tbl_caisse_movements ALTER COLUMN "SalesSiteId" DROP NOT NULL`
- `ALTER TABLE tbl_caisse_movements ADD COLUMN IF NOT EXISTS "TransferGroupId" UUID NULL`
- `ADD CONSTRAINT chk_caissemovements_site_or_central CHECK ("SalesSiteId" IS NOT NULL OR "Reason" IN ('APPROVISIONNEMENT_CENTRALE', 'APPROVISIONNEMENT_CENTRALE_ANNULATION'))`
- `CREATE INDEX IF NOT EXISTS idx_caissemovements_transfer_group_id ON tbl_caisse_movements ("TransferGroupId") WHERE "TransferGroupId" IS NOT NULL`
- **Idempotency Verified:** Executed `v0.49` twice and `v0.50` twice consecutively on PostgreSQL 15 in an isolated temporary database (`caisse_wave2_test`). **Not executed on production `wood-app-postgres`.**

---

## 4. Transfer Transaction Flow & Before/After Balance Reconciliation

### Flow (`APPROVISIONNEMENT`: Central → POS)
```text
POST /api/Caisse/movement { salesSiteId: 1, type: "ENTREE", reason: "APPROVISIONNEMENT", amount: 350, idempotencyKey }
  → BeginTransactionAsync()
  → pg_advisory_xact_lock(tenant:CAISSE_PRINCIPALE)
  → pg_advisory_xact_lock(tenant:CAISSE_SITE:1)
  → Check IdempotencyKey (exact match -> 200 replay | mismatch -> 409 Conflict)
  → Verify SalesSite(1).IsForSale == true
  → Read GetCaissePrincipaleBalanceAsync() -> if 350 > centralBalance -> Rollback + 400 INSUFFICIENT_MAIN_CAISSE_BALANCE
  → Generate shared TransferGroupId (UUID) + Reference (APP-YYYYMMDD-NNN)
  → INSERT leg 1: (SalesSiteId=NULL, SORTIE, APPROVISIONNEMENT_CENTRALE, 350, TransferGroupId, Reference)
  → INSERT leg 2: (SalesSiteId=1,    ENTREE, APPROVISIONNEMENT,          350, TransferGroupId, Reference, IdempotencyKey)
  → SaveChangesAsync() + CommitAsync() (locks released atomically)
```

### Before / After Balance Reconciliation Example (Verified in `UnifiedCentralBalance_ReconcilesRemiseApprovisionnementBankDepositAndSupplierCash`)
| Event | POS Site #1 Balance | Caisse Principale Balance | Combined Cash (POS + Central) |
| :--- | :---: | :---: | :---: |
| Initial (`ENCAISSEMENT` 2,000 − `REMISE_CENTRALE` 1,500; Central − `REGLEMENT_FOURNISSEUR` 200 − `BankDeposit` 400) | `500.000 TND` | `900.000 TND` | `1,400.000 TND` |
| **`APPROVISIONNEMENT` 250.000 TND (Central → Site #1)** | **`750.000 TND`** (+250) | **`650.000 TND`** (−250) | **`1,400.000 TND`** (net 0 — exact conservation!) |

---

## 5. Exact Test Results & PostgreSQL Concurrency Evidence

| Suite | Command | Result |
| :--- | :--- | :--- |
| **Backend Unit & Full Regression Suite** | `dotnet test tests/ms.webapp.api.acya.tests.csproj --verbosity minimal` | **Passed: 651 / 651** (Failed: 0, Skipped: 0, Duration: 10 s) |
| **Real PostgreSQL 15 Integration Suite** | `CAISSE_PG_TEST_CONN=... dotnet test --no-build --filter "FullyQualifiedName~CaissePostgresIntegrationTests" --verbosity normal` (isolated temporary DB `caisse_wave2_test` on `acya-restore-test-pg`, dropped after run) | **Passed: 5 / 5** (Failed: 0, Skipped: 0, Duration: 7.16 s) |
| **Frontend TypeScript Validation** | `cd elance-app.ui && npx tsc --noEmit` | **Passed** (Exit code 0, 0 errors) |

### Real PostgreSQL 15 Concurrency & Constraint Evidence (5/5 Passed)
1. **`Postgres_SimultaneousPosWithdrawals_Two80Against100_ExactlyOneSucceeds` (748 ms):** Two simultaneous `80.000 TND` POS withdrawals (`DEPENSE_DIVERS`) against a `100.000 TND` balance → **1 succeeded, 1 rejected (`INSUFFICIENT_POS_BALANCE`)**, final POS balance = **`20.000 TND`**.
2. **`Postgres_ConcurrentApprovisionnementAcrossDifferentSites_PreventsCentralOverdraft` (1 s):** Site #1 and Site #3 simultaneously requested `70.000 TND` each from a `100.000 TND` Caisse Principale → **1 succeeded (creating exactly 2 paired rows with shared `TransferGroupId`), 1 rejected (`INSUFFICIENT_MAIN_CAISSE_BALANCE`)**, final Caisse Principale = **`30.000 TND`**, sum of POS Site #1 + Site #3 = **`70.000 TND`**, zero deadlocks.
3. **`Postgres_ConcurrentRemiseCentrale_AdvisoryLocksPreventOverdraft` (3 s):** 5 concurrent `60.000 TND` `REMISE_CENTRALE` requests against `100.000 TND` → **1 succeeded, 4 rejected**, final POS = `40.000 TND`, Caisse Principale = `60.000 TND`.
4. **`Postgres_ConcurrentIdempotency_ReturnsSingleMovement_And409OnConflict` (773 ms):** 5 concurrent identical requests sharing one `IdempotencyKey` created **1 row**; conflicting reuse returned **`409 Conflict`**.
5. **`Postgres_DbConstraints_EnforcePositiveAmountAndSoldeInitialLifetimeUniqueness` (108 ms):** Applied `v0.49` + `v0.50` twice idempotently; verified `chk_caissemovements_amount_positive`, `chk_caissemovements_type_valid`, `ux_caissemovements_solde_initial_site` (including reversed + soft-deleted rows), and `v0.50`'s `chk_caissemovements_site_or_central` (rejecting `SalesSiteId IS NULL` for non-central reasons).

---

## 6. Regression Results

All existing regression suites passed within the 651/651 run:
- `PaymentTreasuryAndAccountingTests` (customer cash payments, recoveries, supplier cash payments via unified `GetMainCashRegisterBalanceAsync`, bank deposits, POS & Caisse Principale balances) — **Passed**
- `DeliveryNotePaymentStatusTests` — **Passed**
- `QwertyIntegrationTests` — **Passed**
- `REMISE_CENTRALE` preserved single-row semantics verified across both InMemory and PostgreSQL tests.

---

## 7. Git Branch & Next Steps

- **Branch:** `release/security-stock-timeline-2026-12` (base commit `fb741d80`)
- **Working Tree:** 10 modified files, `v0.49` + `v0.50` migrations, service/lock/test files (uncommitted; not pushed; not deployed).
- **Next Step:** Awaiting your review and explicit approval before starting **Wave 3 – Security & Audit** (dedicated `Caisse` RBAC module, `SalesSiteId` ownership checks, JWT `CreatedByUserId` enforcement, and replacing hard-delete with auditable reversals).
