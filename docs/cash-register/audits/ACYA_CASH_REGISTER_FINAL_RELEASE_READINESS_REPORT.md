# Élancé ERP – Cash Register Improvements: Final Release Readiness Audit Report

**Document:** `ACYA_CASH_REGISTER_FINAL_RELEASE_READINESS_REPORT.md`  
**Audit Type:** Strictly READ-ONLY Final Release Readiness Audit (Waves 1–4 Consolidated)  
**Git Branch:** `release/security-stock-timeline-2026-12`  
**Base Commit:** `fb741d80` (`fix(security): restrict payment search and correct stock timeline`)  
**Production State:** Untouched (no migrations executed, no containers rebuilt/restarted, no commits/pushes made)

---

## 1. Overall Readiness Verdict

**Verdict: READY FOR GIT CONSOLIDATION & STAGING — CONDITIONAL GO FOR PRODUCTION**

All four implementation waves (**Wave 1 – Financial Integrity**, **Wave 2 – Cash Transfers**, **Wave 3 – Security, RBAC & Reversals**, **Wave 4 – Expenses, Accounting & UX**) are complete, internally consistent, verified against real PostgreSQL 15 concurrency/constraint tests, and free of regressions across all 664 backend tests, TypeScript type-checking, and frontend *Bordereau d'envoi* regression tests.

Production cutover is **CONDITIONAL GO** pending two operational prerequisites (detailed in Section 9):
1. Accountant-validated `QwertyCaisseAccount` rows in `tbl_app_variable` for tenants using Qwerty `caisse` exports (currently `0` rows across all 17 schemas; export intentionally fails closed until configured).
2. Post-cutover verification of non-Admin POS cashier `Caisse` permission grants (`canRemiseCentrale`, `canDepenseDivers`, `canViewExpenseHistory`) in `tbl_user_permissions`.

---

## 2. Git Integrity

- **Branch & Base Commit:** `release/security-stock-timeline-2026-12` at `fb741d80`.
- **Tracked Modified Files (23):** All 23 modified files (+1,206 / -173 lines) are strictly scoped to Cash Register Improvements Waves 1–4 (backend entities/DTOs/configs/repository/controller/services/Qwerty/permissions/tests, `full_migration.sql`, and frontend dashboard/hooks/services/permissions/bank-deposit dialog).
- **Untracked Cash Register Implementation Files:**
  - Migrations: `wood-app.api/db/wood/v0.49/01_caisse_wave1_integrity.sql`, `v0.50/01_caisse_wave2_transfers.sql`, `v0.51/01_caisse_wave3_reversals.sql`
  - Backend: `ICaisseLockProvider.cs`, `ICaisseService.cs`, `PostgresCaisseLockProvider.cs`, `CaisseService.cs`
  - Backend Tests: `CaisseServiceWave1Tests.cs`, `CaisseServiceWave1Tests_Postgres.cs`, `CaisseWave3SecurityAndReversalTests.cs`, `CaisseWave4ExpensesAndTimelineTests.cs`
  - Frontend: `elance-app.ui/src/lib/user-display.ts`, `elance-app.ui/src/components/print/__tests__/caisse-remise-standard.test.tsx`
  - Reports: `ACYA_CASH_REGISTER_IMPROVEMENTS_IMPLEMENTATION_PLAN.md`, `ACYA_CASH_REGISTER_WAVE1..4_IMPLEMENTATION_REPORT.md`, and this report.
- **Pre-Existing Unrelated Untracked Files (Not Touched):** `ACYA_DOCKER_PRODUCTION_CLEANUP_REPORT.md`, `ACYA_SECURITY_STOCK_TIMELINE_*`, `ACYA_STOCK_MOVEMENT_TIMELINE_INVESTIGATION.md`, `docker-compose.portainer.yml` — must **not** be staged when committing the Cash Register release.
- **Missing Files Check:** None — all referenced interfaces, services, migrations, DTOs, frontend utilities, and tests are present in the working tree.
- **Conflict Markers & Whitespace (`git diff --check`):**
  - **0** merge-conflict markers.
  - **5** minor cosmetic trailing-whitespace lines in `elance-app.ui/src/components/dashboard/dashboard-content.tsx` (lines 11, 648, 649, 656, 657; inherited from surrounding JSX style — zero functional impact; may optionally be trimmed before commit).

---

## 3. Financial Integrity Audit

| Financial Rule | Verification Status | Evidence |
| :--- | :---: | :--- |
| Customer cash payments (`ENCAISSEMENT`/`RECOUVREMENT`) never manually duplicated | **PASS** | System-only reasons blocked in `CaisseService.AddMovementAsync` (`SYSTEM_REASON_FORBIDDEN`); double-counting `especeTotal` cap removed. |
| `APPROVISIONNEMENT` is a genuine two-legged transfer (Central → POS) | **PASS** | Atomically inserts `SalesSiteId=NULL, SORTIE, APPROVISIONNEMENT_CENTRALE` + `SalesSiteId=siteId, ENTREE, APPROVISIONNEMENT` with shared `TransferGroupId` & `Reference` inside one locked transaction. |
| `REMISE_CENTRALE` preserves historical single-row semantics | **PASS** | Single POS `SORTIE / REMISE_CENTRALE` row preserved; POS decreases once, Caisse Principale increases once; canonical dual locking + `TransferGroupId` added. |
| `DEPENSE_DIVERS` never increases Caisse Principale | **PASS** | Only reduces POS balance; requires non-whitespace description; excluded from central inflows. |
| `SOLDE_INITIAL` unique over site lifetime | **PASS** | Enforced both in `CaisseService` (ignoring `IsDeleted` & `Status`) and DB unique index `ux_caissemovements_solde_initial_site`. |
| `AUTRE` requires authorization & justification | **PASS** | Requires `IsAdmin || Permissions.CanAutreEntree` (`403`) and non-whitespace `Notes` (`400 JUSTIFICATION_REQUIRED`). |
| Idempotency prevents duplicate submissions | **PASS** | `IdempotencyKey` checked inside locked transaction + `ux_caissemovements_idempotency_key`; exact replay returns `200`, mismatch returns `409 Conflict`. |
| Concurrent operations cannot produce negative balances | **PASS** | PostgreSQL `pg_advisory_xact_lock` in canonical order (`CAISSE_PRINCIPALE` before `CAISSE_SITE:{id}`); proven under real PostgreSQL 15 concurrency tests. |
| Reversals preserve original movements & exact balances | **PASS** | Originals marked `Status='REVERSED'` (`IsDeleted=false`); counter-entries inserted atomically; unified `GetCaissePrincipaleBalanceAsync` accounts for `REMISE_CENTRALE_ANNULATION` & `APPROVISIONNEMENT_CENTRALE_ANNULATION`. |
| Reversed expenses excluded from active totals | **PASS** | `GetExpenseHistoryAsync` excludes `Status='REVERSED'` from `PeriodActiveTotal` and `DailyTotals[].ActiveTotal` while keeping reversed rows visible for audit. |

---

## 4. Security & Authorization Audit

- **All `CaisseController` Endpoints Audited:**
  - `GET /site/{siteId}`, `GET /movements/{siteId}`, `GET /appro-limit/{siteId}`: `[Authorize(Policy = "Caisse.CanRead")]` + `actor.CanAccessSite(siteId)` (`403 FORBIDDEN_SITE_ACCESS`).
  - `GET /next-reference`: `[Authorize(Policy = "Caisse.CanRead")]`.
  - `GET /expenses/{siteId}`: `[Authorize(Policy = "Caisse.CanViewExpenseHistory")]` + explicit `actor.IsAdmin || actor.Permissions.CanViewExpenseHistory` + `actor.CanAccessSite(siteId)`.
  - `GET /all`, `GET /principale/balance`: `actor.IsAdmin || actor.Permissions.CanApprovisionner` (`403` otherwise).
  - `POST /movement`: `CaisseService` enforces site ownership + per-reason granular `CaissePermissions` + JWT `UserId`.
  - `POST /movement/{id}/reverse`: `[Authorize(Policy = "Caisse.CanReverse")]` + site ownership across all paired legs + central reversal guard.
  - `DELETE /movement/{id}`: Permanently blocked with **`405 Method Not Allowed`** (`HARD_DELETE_FORBIDDEN`); zero `HardDeleteAsync` calls remain in any controller.
- **JWT Identity:** `CreatedByUserId` and `ReversedByUserId` are derived exclusively from JWT `ClaimTypes.NameIdentifier` / `nameid`.
- **Sensitive Permissions:** `CanApprovisionner`, `CanInitSolde`, `CanAutreEntree`, `CanReverse` default to `false` for all non-Admin users.
- **Paired Reversal Atomicity & Accounting Periods:** All legs sharing `TransferGroupId` are validated and reversed atomically (never partially); movements from prior fiscal years or `<= CaisseClosedBeforeDate` are rejected (`400 CLOSED_ACCOUNTING_PERIOD`).
- **Tenant Isolation:** Preserved via `TenantMiddleware`, `WoodAppContext.HasDefaultSchema`, `TenantModelCacheKeyFactory`, and schema-prefixed advisory lock keys. No security control relies solely on the frontend.

---

## 5. Accounting Readiness Audit (Qwerty)

- **Hardcoded `532000` Removed:** Verified 0 occurrences of `532000` in `Services/Integrations/Qwerty/`.
- **Fail-Closed Validation:** Missing `QwertyCaisseAccount` mappings throw `InvalidOperationException` and return `400 BadRequest` from `QwertyImportController` with explicit instructions.
- **Reversal Accounting Integrity:** Reversal counter-entries resolve the reversed original movement (including across months via `GetCaisseMovementsByIdsAsync`), reuse the **exact same counterpart account**, and invert `debit`/`credit` automatically.
- **Internal Transfers:** `REMISE_CENTRALE`, `APPROVISIONNEMENT`, and `APPROVISIONNEMENT_CENTRALE` map to tenant-configured internal-transfer transit accounts (never artificial revenue or expense).
- **Production State Verified (Read-Only):** Currently **`0` `QwertyCaisseAccount` rows** exist across all 17 schemas in `wood-app-postgres`. No accounting codes were inserted automatically.

---

## 6. Migration Safety Audit (`v0.49`, `v0.50`, `v0.51` + `full_migration.sql`)

| Migration | Scope | Idempotent? | Destructive DDL? | Synced to `full_migration.sql`? |
| :--- | :--- | :---: | :---: | :---: |
| `v0.49/01_caisse_wave1_integrity.sql` | `IdempotencyKey`, `Status`, `CHECK` (`Amount > 0`, `Type`, `Status`), `ux_caissemovements_idempotency_key`, `ux_caissemovements_solde_initial_site`, `idx_caissemovements_site_date` | **Yes** (verified 2× on PG 15) | **None** | **Yes** (`L1977-L2007`) |
| `v0.50/01_caisse_wave2_transfers.sql` | `SalesSiteId DROP NOT NULL`, `TransferGroupId UUID`, `chk_caissemovements_site_or_central`, `idx_caissemovements_transfer_group_id` | **Yes** (verified 2× on PG 15) | **None** | **Yes** (`L2009-L2028`) |
| `v0.51/01_caisse_wave3_reversals.sql` | `ReversalOfMovementId`, `ReversedAt`, `ReversedByUserId`, `ReversalReason`, `chk_caissemovements_reversal_not_self`, `ux_caissemovements_reversal_of` | **Yes** (verified 2× on PG 15) | **None** | **Yes** (`L2030-L2049`) |

- All 17 production schemas were audited read-only prior to Wave 1: 0 invalid amounts, 0 invalid types, 0 `SOLDE_INITIAL` duplicates, 0 negative balances — guaranteeing clean constraint validation without altering any historical record.

---

## 7. Test Evidence & Coverage Review

*(Baseline results verified from Waves 1–4 execution logs; not re-run during this read-only audit.)*

| Verification Suite | Verified Result |
| :--- | :--- |
| **Backend Unit, Security, Accounting & Regression Suite** (`dotnet test`) | **664 / 664 Passed** (0 failed, 0 skipped, 14 s) |
| **Real PostgreSQL 15 Integration Tests** (`CaissePostgresIntegrationTests`) | **7 / 7 Passed** (advisory locks, concurrent `REMISE_CENTRALE`, simultaneous 80/100 POS withdrawals, concurrent cross-site `APPROVISIONNEMENT`, concurrent idempotency + `409`, concurrent paired reversal, SQL date filtering + expense totals, `v0.49`–`v0.51` 2× idempotency) |
| **Frontend TypeScript (`npx tsc --noEmit`)** | **Passed** (0 errors) |
| **Frontend *Bordereau d'envoi* Vitest Regression** (`caisse-remise-standard.test.tsx`) | **3 / 3 Passed** (1.02 s) |

### Minor Coverage Gaps Noted (Non-Blocking)
- Frontend interactive component tests for the Dashboard `Approvisionner` / `Remise caisse` / Reversal dialogs are blocked by the server's Node `20.18.1` + `jsdom` ESM cycle (while TypeScript compilation and `renderToStaticMarkup` print regression tests pass). Recommend upgrading CI/host Node to Node 22 LTS or switching Vitest environment to `happy-dom` in a future tooling task.

---

## 8. Remaining Risks

1. **Unconfigured `QwertyCaisseAccount` in Production (High Operational Visibility, Fail-Safe):** Until accountant-validated account codes are inserted into `tbl_app_variable`, Qwerty `caisse` export will return `400 BadRequest` for manual movements (customer/supplier payment-linked cash movements continue exporting normally).
2. **Non-Admin Cashier Permission Grants:** Existing non-Admin users with an explicit `tbl_user_permissions` JSON record will have `caisse.canRemiseCentrale = false` and `caisse.canDepenseDivers = false` until a tenant Admin enables them via the Team Permissions UI.
3. **5 Cosmetic Trailing Whitespace Lines in `dashboard-content.tsx`:** Non-functional; can be cleaned in a pre-commit pass if desired.

---

## 9. Tenant Configuration Prerequisites (Before Production Cutover / First Qwerty Export)

For each active tenant using Qwerty `caisse` exports (especially `tenant_socobois`, `tenant_socofeb`, `tenant_tucobois`, and `public`), obtain accountant sign-off and configure active rows in `{schema}.tbl_app_variable`:

| `nature` | `name` | `valuetext` | `isactive` | `isdeleted` |
| :--- | :--- | :--- | :---: | :---: |
| `QwertyCaisseAccount` | `DEPENSE_DIVERS` | *(Accountant-approved Class 6 expense code)* | `true` | `false` |
| `QwertyCaisseAccount` | `REMISE_CENTRALE` | *(Accountant-approved internal transfer code)* | `true` | `false` |
| `QwertyCaisseAccount` | `APPROVISIONNEMENT` | *(Accountant-approved internal transfer code)* | `true` | `false` |
| `QwertyCaisseAccount` | `SOLDE_INITIAL` | *(Accountant-approved opening balance code)* | `true` | `false` |
| `QwertyCaisseAccount` | `AUTRE` | *(Accountant-approved exceptional inflow code)* | `true` | `false` |

*(Optional per tenant: `nature = 'CaisseClosedBeforeDate'`, `valuetext = 'YYYY-MM-DD'` to lock reversals on/before a closed monthly accounting cutoff in addition to the built-in prior-fiscal-year lock.)*

---

## 10. Recommended Deployment Sequence (Upon Explicit Approval)

1. **Git Consolidation:** Stage **only** the Cash Register Waves 1–4 files (excluding pre-existing unrelated untracked reports / `docker-compose.portainer.yml`), commit cleanly on `release/security-stock-timeline-2026-12` (or dedicated release branch), and push.
2. **Pre-Cutover Backup:** Take a full `pg_dump` backup of `wood-app-db` (`8cdff3364501_wood-app-postgres`).
3. **Apply Incremental Migrations Sequentially (Zero-Downtime, Additive):**
   - `v0.49/01_caisse_wave1_integrity.sql`
   - `v0.50/01_caisse_wave2_transfers.sql`
   - `v0.51/01_caisse_wave3_reversals.sql`
4. **Targeted Production Rebuild & Restart (Per `AGENTS.md` — NEVER `docker compose down`):**
   ```bash
   sudo docker compose build --no-cache api elance-app-ui
   sudo docker compose up -d --no-deps api
   sudo docker compose up -d --no-deps elance-app-ui
   sudo docker ps --filter "name=elance-app"
   sudo docker logs --tail 100 elance-app-api
   ```
5. **Post-Cutover Tenant Configuration & Read-Only Smoke Checks:**
   - Verify `socobois` Charguia I POS balance (`1,140.800 TND`) and Caisse Principale (`12,500.000 TND`) remain 100% unchanged.
   - Configure accountant-approved `QwertyCaisseAccount` rows and grant appropriate `Caisse` permissions to POS cashiers.
   - Verify printed *Bordereau d'envoi* shows operator full name (*Nom et prénom*) and historical timeline navigation loads past dates accurately.

---

## 11. Explicit GO / NO-GO Recommendation

- **Git Consolidation & Staging:** **GO**
- **Production Deployment:** **CONDITIONAL GO** — Proceed once you explicitly authorize the deployment sequence above and coordinate accountant validation for `QwertyCaisseAccount` + POS cashier permission grants.

*Audit complete. Stopping here and awaiting your explicit authorization before any Git commit, push, staging deployment, or production deployment.*
