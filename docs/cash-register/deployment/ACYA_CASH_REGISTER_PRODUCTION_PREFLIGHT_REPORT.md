# Élancé ERP – Cash Register Waves 1–4: Production Deployment Preparation & Preflight Audit Report

**Document:** `ACYA_CASH_REGISTER_PRODUCTION_PREFLIGHT_REPORT.md`  
**Audit Timestamp (UTC):** `2026-12-17T14:31:18Z`  
**Audit Mode:** Strictly READ-ONLY Preflight — **PRODUCTION UNTOUCHED**  
**Target Release:** Branch `release/security-stock-timeline-2026-12`, Commit `89d253a9653ab4ebf3b5c036a12e8409e7c80935` (`89d253a9`)

---

## 1. Executive Verdict

**Technical Readiness:** **READY** (Staging verdict: **GO**, 11/11 live staging checks passed, 664/664 backend + 7/7 PG15 tests passed, all 17 production schemas clean and compatible).  
**Production Deployment Gate:** **BLOCKED PENDING EXPLICIT BUSINESS APPROVAL & 2 OPERATIONAL PREREQUISITES**:
1. **Business Approval to Deploy:** Explicit production cutover authorization has not yet been granted.
2. **Operational Prerequisites (Non-Destructive, Must Be Coordinated at Cutover):**
   - **Qwerty Accounting Codes (`QwertyCaisseAccount`):** Currently `0` entries across all 17 production schemas. Fail-closed `400 BadRequest` will block Qwerty `caisse` exports of manual movements until accountant-approved codes are inserted.
   - **Non-Admin POS Cashier Grants:** 11 active non-Admin POS users across `tenant_socobois`, `tenant_socofeb`, `tenant_tucobois`, `public`, and `tenant_mansour_construction` currently have `HasCaisseKey = false` (especially `tenant_socobois` `User #3` at *Charguia I*). Admin approval is required before granting `canRemiseCentrale` / `canDepenseDivers` / `canViewExpenseHistory`.

---

## 2. Release Commit Verification

- **Current Branch:** `release/security-stock-timeline-2026-12`
- **Current HEAD:** `89d253a9653ab4ebf3b5c036a12e8409e7c80935` (`feat(caisse): implement secure cash register improvements`)
- **Tracked Working Tree:** **Clean** (0 modified tracked files; all 42 Waves 1–4 implementation, migration, test, and documentation files are immutably committed in `89d253a9` and pushed to `origin`).
- **Untracked Files (Not Part of Production Release):** `docker-compose.staging.yml`, `.env.staging.example`, `ACYA_CASH_REGISTER_GIT_CONSOLIDATION_STAGING_REPORT.md`, `ACYA_CASH_REGISTER_STAGING_INFRASTRUCTURE_REPORT.md`, this report, plus 5 pre-existing unrelated files. None affect `wood-app.api` or `elance-app.ui` production Docker builds.
- **Discrepancies:** None. Production can be built deterministically from commit `89d253a9`.

---

## 3. Production Database Inventory (Read-Only Snapshot at `2026-12-17T14:31:18Z`)

- **Database:** `wood-app-db` on `8cdff3364501_wood-app-postgres` (`postgres:15-alpine`, `Up 3 months (healthy)`)
- **Total Size:** `101 MB` across **17 schemas** (`public` + 16 `tenant_*` schemas).

| Schema | `v0.49` | `v0.50` | `v0.51` | Movements | Total POS Balance | Caisse Principale | `QwertyCaisseAccount` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`tenant_socobois`** | Pending | Pending | Pending | **26** | **`1,140.800 TND`** *(Charguia I)* | **`12,500.000 TND`** | **0** *(Missing)* |
| **`tenant_socofeb`** | Pending | Pending | Pending | **5** | **`2,740.000 TND`** *(Ghazela 1,090 + Sidi Amor 1,650)* | **`1,500.000 TND`** | **0** *(Missing)* |
| **`tenant_tucobois`** | Pending | Pending | Pending | **2** | **`720.000 TND`** *(Borj Louzir)* | **`0.000 TND`** | **0** *(Missing)* |
| **`public`** | Pending | Pending | Pending | **6** | **`310.000 TND`** *(Ghazela 300 + Sidi Amor 10)* | **`4,650.000 TND`** | **0** *(Missing)* |
| 13 other `tenant_*` schemas* | Pending | Pending | Pending | **0** | `0.000 TND` | `0.000 TND` | **0** *(Missing)* |

*\*`tenant_echo_sound`, `tenant_fleur_de_printemps`, `tenant_inky_pinky`, `tenant_mansour_construction`, `tenant_oise_btp`, `tenant_oxylab`, `tenant_piqbit`, `tenant_rs_auto_service`, `tenant_sheg`, `tenant_sotubois`, `tenant_ttv`, `tenant_wellness_medical`, `tenant_zaiemtex`.*

---

## 4. Migration Readiness (`v0.49`, `v0.50`, `v0.51`)

- **Current State:** All 3 migrations are **pending** (`v49=f, v50=f, v51=f`) across all 17 schemas.
- **Compatibility Verification:** 0 invalid amounts (`<= 0`), 0 invalid types, 0 `SOLDE_INITIAL` duplicates, 0 negative balances, and all 17 schemas have identical `tbl_caisse_movements` / `tbl_bank_deposits` / `tbl_sales_sites` structures.
- **Staging Proof:** All 3 migrations already executed cleanly and idempotently (2× passes, 0 errors, `0.000 TND` balance delta) on the full 17-schema production snapshot restored to `elance-staging-postgres` at `2026-12-17T14:21:35Z`.
- **Compatibility Issues Found:** None.

---

## 5. Qwerty Accounting Configuration Status & Accountant Checklist

- **Verified Production State:** **0 / 17 schemas** have any `QwertyCaisseAccount` entries in `tbl_appvariable`.
- **Fail-Closed Behavior:** Preserved. Payment-linked cash movements (`ENCAISSEMENT`, `RECOUVREMENT`, `REGLEMENT_FOURNISSEUR`) continue exporting via Customer/Supplier tiers; manual cash movements will fail closed with `400 BadRequest` until configured.

### Accountant Approval Checklist (Complete per Active Tenant Before Next Qwerty `caisse` Export)
For each tenant (`tenant_socobois`, `tenant_socofeb`, `tenant_tucobois`, `public`, etc.), the accountant must specify and sign off on `valuetext` for `tbl_appvariable` (`nature = 'QwertyCaisseAccount'`, `isactive = true`, `isdeleted = false`):

| `name` (Reason) | Required Account Class / Role | Approved Account Code (`valuetext`) | Accountant Sign-Off |
| :--- | :--- | :---: | :---: |
| `DEPENSE_DIVERS` | Class 6 miscellaneous operating expense account | `____________` | `[ ]` |
| `REMISE_CENTRALE` | Internal cash transfer transit account (no revenue/expense) | `____________` | `[ ]` |
| `APPROVISIONNEMENT` | Internal cash transfer transit account (shared by central leg) | `____________` | `[ ]` |
| `SOLDE_INITIAL` | Opening cash balance / equity transit account | `____________` | `[ ]` |
| `AUTRE` | Exceptional inflow / suspense account | `____________` | `[ ]` |

---

## 6. Non-Admin Cashier Permission Matrix (Read-Only Audit)

All **14** active non-Admin users (`idrole > 20`) across all 17 schemas currently have `HasCaisseKey = false`. Sensitive permissions (`canApprovisionner`, `canInitSolde`, `canAutreEntree`, `canReverse`) remain **`false` by default** for all non-Admin users.

| Schema | User ID | Role | Assigned Site | POS Site? | Explicit Perms? | Proposed Post-Deploy Grants (Requires Admin Approval) | Sensitive Perms Default |
| :--- | :---: | :--- | :--- | :---: | :---: | :--- | :---: |
| **`tenant_socobois`** | `#3` | `InvoiceAgent` (60) | **Charguia I** | **Yes** | Yes | `canRead`, `canRemiseCentrale`, `canDepenseDivers`, *(opt.)* `canViewExpenseHistory` | All `false` |
| `tenant_socobois` | `#2` | `StoreManager` (70) | El Omrane III | No (Depot) | Yes | None required | All `false` |
| **`tenant_socofeb`** | `#2` | `InvoiceAgent` (60) | Cité El Ghazela | **Yes** | Yes | Review: `canRead`, `canRemiseCentrale`, `canDepenseDivers` | All `false` |
| `tenant_socofeb` | `#5` | `User` (30) | Cité El Ghazela | **Yes** | Yes | Review with Admin | All `false` |
| `tenant_socofeb` | `#6` | `User` (30) | Cité El Ghazela | **Yes** | No | Review with Admin | All `false` |
| **`tenant_socofeb`** | `#7` | `InvoiceAgent` (60) | Sidi Amor | **Yes** | Yes | Review: `canRead`, `canRemiseCentrale`, `canDepenseDivers` | All `false` |
| `tenant_socofeb` | `#8`, `#9` | `Seller` (50) | Sidi Amor | **Yes** | No | Review with Admin | All `false` |
| `tenant_socofeb` | `#3` | `StoreManager` (70) | Raoued Plage | No (Depot) | Yes | None required | All `false` |
| **`tenant_tucobois`** | `#2` | `InvoiceAgent` (60) | Borj Louzir | **Yes** | Yes | Review: `canRead`, `canRemiseCentrale`, `canDepenseDivers` | All `false` |
| `public` | `#5`, `#7` | `InvoiceAgent` (60) | Sidi Amor / Ghazela | **Yes** | Yes | Review with Admin | All `false` |
| `public` | `#6` | `StoreManager` (70) | Raoued Plage | No (Depot) | Yes | None required | All `false` |
| `tenant_mansour_construction` | `#2` | `Conductor` (40) | Bureau Ariana Soghra | Yes | No | None required (0 movements) | All `false` |

---

## 7. Backup & Rollback Readiness

- **Latest Existing Backup:** `/home/ubuntu/backups/pre-deploy-fb741d80/wood-app-db_20261216_150828Z.sql.gz` (`1.89 MB`, compressed full dump of all 17 schemas from `2026-12-16 15:08 UTC`).
- **Disk Space for Fresh Pre-Deploy Backup:** **65 GiB free** on `/` (production DB is `101 MB` uncompressed / `~2 MB` gzipped) — taking a fresh full backup immediately before deployment is safe and fast (<5 seconds).
- **Tenant Assets:** `./storage/private/mobile` and `./storage/private/support` are host-mounted and untouched by this release.
- **Rollback Strategy (Backup/Restore First — No Destructive Reverse Migrations):**
  1. **Application-Only Rollback (No New Wave 2/3 Data Yet):** Because `v0.49`–`v0.51` are strictly additive, checking out `fb741d80` and rebuilding `api` + `elance-app-ui` via `docker compose up -d --no-deps` immediately restores the previous release without dropping columns.
  2. **Database Recovery (If Migration Fails or Post-Cutover Corruption Occurs):** Stop `elance-app-api` (`docker compose stop api`), restore the pre-deploy `pg_dump` backup (`wood-app-db_pre_89d253a9_*.sql.gz`) into a clean database, verify all 17 schemas & baseline balances (`socobois` POS `1,140.800` / Central `12,500.000`), then restart `api` on `fb741d80`.
  3. **Rule:** Never run `DROP COLUMN` or `docker compose down -v`.

---

## 8. Resource & Availability Assessment

- **Host Headroom (with Staging Running):** `7.1 GiB` RAM available (out of `11 GiB`), `65 GiB` disk free (`33%` used), 6 vCPUs (<1% idle).
- **Production Services Healthy:** `elance-app-api` (`Up 23 hours (healthy)`), `elance-app-ui` (`Up 23 hours`), `8cdff3364501_wood-app-postgres` (`Up 3 months (healthy)`).
- **Zero-Downtime Risk Profile:** Targeted `--no-deps` rebuild/restart causes only a brief (~5–10s) single-container restart per service; recommend executing during a low-traffic window (outside peak POS hours).

---

## 9. Detailed Production Deployment Runbook (DO NOT EXECUTE WITHOUT APPROVAL)

1. **`[READ-ONLY]` Pre-Deployment Health & Commit Check:**
   ```bash
   git rev-parse HEAD   # Must equal 89d253a9653ab4ebf3b5c036a12e8409e7c80935
   sudo docker ps --filter "name=elance-app|wood-app-postgres"
   curl -fsS http://127.0.0.1:8080/api/ApiHealth/HealthCheck
   ```
2. **`[READ-ONLY]` Fresh Full Production Database Backup & Integrity Check:**
   ```bash
   TS=$(date -u +"%Y%m%d_%H%M%SZ")
   mkdir -p /home/ubuntu/backups/pre-deploy-89d253a9
   sudo docker exec 8cdff3364501_wood-app-postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --no-acl' \
     | gzip > /home/ubuntu/backups/pre-deploy-89d253a9/wood-app-db_${TS}.sql.gz
   gzip -t /home/ubuntu/backups/pre-deploy-89d253a9/wood-app-db_${TS}.sql.gz
   ls -lh /home/ubuntu/backups/pre-deploy-89d253a9/
   ```
3. **`[REQUIRES EXPLICIT APPROVAL]` `[MODIFIES PRODUCTION]` Apply Migrations Sequentially Across All 17 Schemas:**
   ```bash
   sudo docker exec -i 8cdff3364501_wood-app-postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < wood-app.api/db/wood/v0.49/01_caisse_wave1_integrity.sql
   sudo docker exec -i 8cdff3364501_wood-app-postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < wood-app.api/db/wood/v0.50/01_caisse_wave2_transfers.sql
   sudo docker exec -i 8cdff3364501_wood-app-postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < wood-app.api/db/wood/v0.51/01_caisse_wave3_reversals.sql
   ```
   *(If any step exits non-zero, STOP immediately; do not proceed to Step 4; inspect error — all 3 scripts are transactional per `DO` block and idempotent.)*
4. **`[REQUIRES EXPLICIT APPROVAL]` `[MODIFIES PRODUCTION]` Targeted Production API & UI Rebuild/Restart (Per `AGENTS.md`):**
   ```bash
   sudo docker compose build --no-cache api elance-app-ui
   sudo docker compose up -d --no-deps api
   sudo docker compose up -d --no-deps elance-app-ui
   ```
5. **`[READ-ONLY]` Container Health & Log Verification:**
   ```bash
   sudo docker ps --filter "name=elance-app"
   curl -fsS http://127.0.0.1:8080/api/ApiHealth/HealthCheck
   curl -fsSI http://127.0.0.1:5000/login | head -n 5
   sudo docker logs --tail 100 elance-app-api
   ```
6. **`[READ-ONLY]` Post-Deployment Financial Balance Reconciliation:** Re-run the 17-schema read-only SQL balance query and verify **0.000 TND delta** (`socobois`: POS `1,140.800 TND`, Central `12,500.000 TND`; `socofeb`: POS `2,740.000 TND`, Central `1,500.000 TND`; `tucobois`: POS `720.000 TND`; `public`: POS `310.000 TND`, Central `4,650.000 TND`).
7. **`[REQUIRES EXPLICIT APPROVAL]` `[MODIFIES PRODUCTION]` Apply Approved Cashier Permissions & Accountant-Approved `QwertyCaisseAccount` Codes.**
8. **Rollback Decision Criteria:** Trigger immediate rollback if (a) `/api/ApiHealth/HealthCheck` fails after 60s, (b) any balance delta `!= 0.000` appears, (c) HTTP 500 errors occur on dashboard/payments/caisse endpoints, or (d) any migration fails to apply cleanly across all 17 schemas.

---

## 10. Post-Deployment Validation Checklist

- [ ] API Health (`200`) and Frontend `/login` (`200`) verified.
- [ ] All 17 schemas match pre-deployment POS & Caisse Principale balances (`0.000 TND` delta).
- [ ] Admin can view POS & Caisse Principale balances, historical dates via SQL-filtered timeline, and daily expense history (`GET /api/Caisse/expenses/{siteId}`).
- [ ] `DELETE /api/Caisse/movement/{id}` returns `405 Method Not Allowed`.
- [ ] Non-Admin POS cashier with approved grants can perform `REMISE_CENTRALE` & `DEPENSE_DIVERS` on own site, and receives `403` on `APPROVISIONNEMENT`, `SOLDE_INITIAL`, `AUTRE`, `/reverse`, central balance, and other sites.
- [ ] Cross-tenant request returns `403`.
- [ ] Printed *Bordereau d'envoi* displays operator full name (*Nom et prénom*) and never email.
- [ ] Qwerty `caisse` export fails closed (`400`) until accountant-approved `QwertyCaisseAccount` rows are configured, and exports cleanly once configured.

---

## 11. Outstanding Risks & Blockers

1. **Blocker 1 (Governance):** Explicit production deployment authorization from the business approver.
2. **Blocker 2 (Accounting):** Accountant sign-off on `QwertyCaisseAccount` account codes for active tenants (`0` currently configured).
3. **Blocker 3 (Operations):** Admin sign-off on POS cashier permission grants (especially `tenant_socobois` `User #3` at *Charguia I*, `tenant_socofeb` Users `#2/#7`, `tenant_tucobois` `User #2`).

---

## 12. Exact Actions Requiring Business Approval

1. **Authorize Production Cutover** of commit `89d253a9` (`v0.49` → `v0.50` → `v0.51` + targeted `api` and `elance-app-ui` rebuild/restart).
2. **Approve POS Cashier Permission Matrix** (Section 6) for post-cutover configuration by tenant Admins.
3. **Provide Accountant-Validated `QwertyCaisseAccount` Codes** (Section 5) before running the next Qwerty `caisse` export in production.

*Production remains completely untouched. Awaiting your explicit authorization.*
