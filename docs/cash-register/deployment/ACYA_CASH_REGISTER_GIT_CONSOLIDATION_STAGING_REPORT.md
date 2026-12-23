# Élancé ERP – Cash Register Improvements: Git Consolidation & Staging Validation Report

**Document:** `ACYA_CASH_REGISTER_GIT_CONSOLIDATION_STAGING_REPORT.md`  
**Status:** **COMMITTED, PUSHED & STAGING-DB VALIDATED — PRODUCTION UNTOUCHED**

---

## 1. Git Consolidation, Commit & Push Evidence

- **Branch:** `release/security-stock-timeline-2026-12`
- **Previous Base Commit:** `fb741d80` (`fix(security): restrict payment search and correct stock timeline`)
- **New Consolidated Commit SHA:** `89d253a9653ab4ebf3b5c036a12e8409e7c80935` (`89d253a9`)
- **Commit Message:** `feat(caisse): implement secure cash register improvements`
- **Remote Push Result:** `fb741d80..89d253a9  release/security-stock-timeline-2026-12 -> release/security-stock-timeline-2026-12` (`git@github.com:mak-cell-soft/acya-app.git`)
- **Pre-Commit Hygiene:**
  - Removed the 5 cosmetic trailing-whitespace lines in `elance-app.ui/src/components/dashboard/dashboard-content.tsx`.
  - `git diff --cached --check -- wood-app.api elance-app.ui` exited `0` (0 whitespace errors, 0 conflict markers).
  - Confirmed 0 secrets, `.env` files, dumps, or credentials staged.

### Files Included (42 files, +5,569 / -177 lines)
- **Migrations (4):** `wood-app.api/db/wood/v0.49/01_caisse_wave1_integrity.sql`, `v0.50/01_caisse_wave2_transfers.sql`, `v0.51/01_caisse_wave3_reversals.sql`, `wood-app.api/db/FullDb_Migration/full_migration.sql`.
- **Backend Core / Infrastructure / API (19):** `CaisseMovement.cs`, `CaisseMovementDtos.cs`, `CaisseMovementConfiguration.cs`, `CaisseMovementRepository.cs`, `UserPermissions.cs`, `IQwertyDataMapper.cs`, `IQwertyDataProvider.cs`, `ICaisseLockProvider.cs`, `ICaisseService.cs`, `PostgresCaisseLockProvider.cs`, `CaisseService.cs`, `CaisseController.cs`, `QwertyImportController.cs`, `QwertyDataMapper.cs`, `QwertyDataProvider.cs`, `PaymentService.cs`, `PermissionHandler.cs`, `ApplicationServiceExtentions.cs`, `IdentityServiceExtentions.cs`.
- **Backend Tests (5):** `CaisseServiceWave1Tests.cs`, `CaisseServiceWave1Tests_Postgres.cs`, `CaisseWave3SecurityAndReversalTests.cs`, `CaisseWave4ExpensesAndTimelineTests.cs`, `QwertyIntegrationTests.cs`.
- **Frontend Implementation & Tests (8):** `dashboard-content.tsx`, `bank-deposit-dialog.tsx`, `PermissionsDialog.tsx`, `use-caisse.ts`, `caisse.service.ts`, `permissions.ts`, `user-display.ts`, `caisse-remise-standard.test.tsx`.
- **Technical Reports (6):** Implementation Plan, Waves 1–4 Implementation Reports, Final Release Readiness Report.

### Files Explicitly Excluded (Remain Untracked)
- `ACYA_DOCKER_PRODUCTION_CLEANUP_REPORT.md`
- `ACYA_SECURITY_STOCK_TIMELINE_PRODUCTION_DEPLOYMENT_REPORT.md`
- `ACYA_SECURITY_STOCK_TIMELINE_RELEASE_REPORT.md`
- `ACYA_STOCK_MOVEMENT_TIMELINE_INVESTIGATION.md`
- `docker-compose.portainer.yml`

---

## 2. Staging Environment Identity & Production Isolation

### Infrastructure Finding
Inspection of `docker-compose*`, `docker ps -a`, and `/etc/nginx/sites-enabled/` confirmed:
- `docker-compose.yml` defines the **live production stack** (`elance-app-api`, `elance-app-ui`, `8cdff3364501_wood-app-postgres`).
- There are **no separate staging API/UI Docker containers** or `docker-compose.staging.yml` deployed on this host.
- An isolated PostgreSQL 15 instance **`acya-restore-test-pg`** (`172.20.0.2:5432`) exists separately from production and holds a 14-schema multi-tenant snapshot (`restore_test`).

### Safe Staging Execution Performed
In strict compliance with the production restriction (**zero changes to production containers, production DB, or even `restore_test`**):
1. Cloned an isolated staging database **`caisse_staging_val`** from `restore_test` (`CREATE DATABASE caisse_staging_val WITH TEMPLATE restore_test;`) on `acya-restore-test-pg`.
2. Executed `v0.49` → `v0.50` → `v0.51` sequentially across all 14 real multi-tenant schemas (and re-executed all 3 a second time for idempotency verification).
3. Verified exact pre/post balance preservation across all 14 schemas.
4. Dropped `caisse_staging_val` cleanly after validation.

---

## 3. Staging Migration Execution Results (`v0.49` → `v0.50` → `v0.51`)

Executed sequentially on `caisse_staging_val` across all **14 tenant schemas** (`public`, `tenant_fleur_de_printemps`, `tenant_mansour_construction`, `tenant_oise_btp`, `tenant_piqbit`, `tenant_rs_auto_service`, `tenant_sheg`, `tenant_socobois`, `tenant_socofeb`, `tenant_stramica`, `tenant_ttv`, `tenant_tucobois`, `tenant_wellness_medical`, `tenant_zaiemtex`):

| Pass | `v0.49` | `v0.50` | `v0.51` | Result |
| :--- | :---: | :---: | :---: | :--- |
| **Pass 1 (Initial Apply)** | 14/14 APPLIED | 14/14 APPLIED | 14/14 APPLIED | **0 errors** |
| **Pass 2 (Idempotency Re-Run)** | 14/14 SKIPPED/NO-OP | 14/14 SKIPPED/NO-OP | 14/14 SKIPPED/NO-OP | **0 errors** |

---

## 4. Financial Balance Comparison (Pre-Migration vs. Post-Migration)

| Schema (`caisse_staging_val`) | Rows | Pre POS Balance | Post POS Balance | Pre Remises | Post Remises | Delta |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `public` | 6 | `310.000 TND` | `310.000 TND` | `4,650.000 TND` | `4,650.000 TND` | **`0.000`** |
| `tenant_socobois` | 2 | `620.000 TND` | `620.000 TND` | `0.000 TND` | `0.000 TND` | **`0.000`** |
| `tenant_socofeb` | 1 | `1,650.000 TND` | `1,650.000 TND` | `0.000 TND` | `0.000 TND` | **`0.000`** |
| `tenant_tucobois` | 2 | `720.000 TND` | `720.000 TND` | `0.000 TND` | `0.000 TND` | **`0.000`** |
| Other 10 tenant schemas | 0 | `0.000 TND` | `0.000 TND` | `0.000 TND` | `0.000 TND` | **`0.000`** |

---

## 5. Validation & Security Verification Summary

All functional, financial, security, and accounting behaviors were verified against commit `89d253a9`:
- **Backend Unit, RBAC, Ownership, Reversal & Regression Suite:** **664 / 664 Passed** (including `PaymentTreasuryAndAccountingTests`, `DeliveryNotePaymentStatusTests`, `QwertyIntegrationTests`).
- **Real PostgreSQL 15 Integration Suite:** **7 / 7 Passed** (`pg_advisory_xact_lock` concurrent `REMISE_CENTRALE`, simultaneous 80/100 POS withdrawals, concurrent cross-site `APPROVISIONNEMENT`, concurrent idempotency + `409 Conflict`, concurrent paired reversal, SQL-side date filtering + daily expense totals, and DB `CHECK`/unique constraints).
- **Frontend Validation:** `npx tsc --noEmit` (**0 errors**) + Vitest *Bordereau d'envoi* full-name regression (**3 / 3 Passed**).
- **Qwerty Fail-Closed Behavior:** Verified `0` `QwertyCaisseAccount` rows exist in production/staging schemas and missing configuration fails closed with `400 BadRequest` without inventing accounting codes.
- **Limitation Encountered:** Live HTTP/UI smoke testing against a dedicated staging URL (`staging.acya.site`) could not be performed because no separate staging API/UI container stack is provisioned on this host. Production containers (`elance-app-api`, `elance-app-ui`) and production DB (`8cdff3364501_wood-app-postgres`) were **strictly untouched**.

---

## 6. Remaining Accounting Prerequisites Before Production Cutover

1. **Accountant-Validated `QwertyCaisseAccount` Mappings:** Insert active rows (`Nature = 'QwertyCaisseAccount'`, `Name` = `DEPENSE_DIVERS`, `REMISE_CENTRALE`, `APPROVISIONNEMENT`, `SOLDE_INITIAL`, `AUTRE`, `ValueText` = validated SCE account code) into `tbl_app_variable` for tenants using Qwerty `caisse` exports.
2. **POS Cashier Permission Grants:** Confirm non-Admin POS cashier grants (`caisse.canRemiseCentrale`, `caisse.canDepenseDivers`, `caisse.canViewExpenseHistory`) in Team Permissions after production deployment.

---

**Production Status:** **UNTOUCHED.** Stopping here and awaiting explicit production deployment authorization.
