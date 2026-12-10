# ACYA / Élancé — GATE 4B Phase A Controlled Production Deployment Report

- **Project:** ACYA Merchandise Settings, Negative Stock & Selective / Partial Invoicing — **Phase A**
- **Governing Plan:** [ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md](file:///home/ubuntu/acya-app/docs/architecture/ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md) (Revision 1.5)
- **Preceding Gates:**
  - GATE 3 Final Re-Verification: `PASS — READY FOR GATE 4 APPROVAL` ([ACYA_GATE_3_FINAL_REVERIFICATION_REPORT.md](file:///home/ubuntu/acya-app/docs/architecture/ACYA_GATE_3_FINAL_REVERIFICATION_REPORT.md))
  - GATE 4A Git Consolidation & Push: `COMPLETED — PUSHED & SYNCHRONIZED` ([ACYA_GATE_4A_GIT_CONSOLIDATION_REPORT.md](file:///home/ubuntu/acya-app/docs/architecture/ACYA_GATE_4A_GIT_CONSOLIDATION_REPORT.md))
- **Approved Git Baseline:** `main @ 1bccdad3a9e94ef09269afa1063b8cd9194d3692` (`== origin/main`)
- **Production Host:** `vps-1d2bffb5` (`/home/ubuntu/acya-app`)
- **Deployment Window (UTC):** `2026-12-08T14:13:47Z` → `2026-12-08T14:20:40Z`
- **Verdict:** **`PARTIAL SUCCESS — DEPLOYMENT COMPLETED WITH LIMITED ISSUES`**
  *(Infrastructure, pre-migration backup, `v0.47` migration across 17/17 schemas, backend/frontend targeted deployments, container health, unauthenticated/tenant-isolation API checks, public HTTPS routes, compiled Phase A frontend bundles, and 100% historical flag preservation all **PASSED**. Limited non-blocking items: (1) live interactive authenticated Admin vs. non-Admin UI UAT walkthrough requires operator-supplied tenant credentials and was deliberately not bypassed via credential extraction or token forging; (2) pre-existing unrelated EF Core history gap for `20260831170000_AddVehicleExpenseTable` on `tenant_oxylab` and `tenant_sotubois` prevented EF's startup history insert on those 2 schemas, though `v0.47` SQL already applied and verified all Phase A DDL on all 17 schemas.)*

---

## 1. Production Preflight

**Timestamp:** `2026-12-08T14:13:47Z` — **PASS**

| Check | Observed Production State | Status |
| :--- | :--- | :--- |
| Hostname / Path | `vps-1d2bffb5` / `/home/ubuntu/acya-app` | PASS |
| Git Branch & HEAD | `main @ 1bccdad3a9e94ef09269afa1063b8cd9194d3692` (`== origin/main`, `0` dirty files) | PASS |
| Docker Compose Version | `v2.37.1` | PASS |
| Running Containers (Pre-Deploy) | All 9 containers Up/Healthy (`elance-app-api`, `elance-app-ui`, `admin-elance-back`, `admin-elance-front`, `8cdff3364501_wood-app-postgres`, `postgres-n8n`, `n8n`, `acya-restore-test-pg`, `acya-restore-n8n-pg`) | PASS |
| Disk Free (`/dev/sda1`) | `63G` available (`35%` used of `96G`) | PASS |
| Memory / Swap | `8.0Gi` available (`11Gi` total) / `3.5Gi` swap free | PASS |
| Automated Restic Backup | `/opt/acya-backup/state/last-run.json`: `run-20261208T023000Z-0522ae28`, snapshot `f38151fd` (`2026-12-08T02:30:28Z`), `outcome: "success"`, `exitCode: 0`, `verification: "verified"`, 16 tenants | PASS |
| DB Preflight (`wood-app-db`, read-only) | `17` schemas (`public` + `16` `tenant_%`); all `17` had `isinvoicible` default `<NONE>`, `allownegativstock` default `<NONE>`, `idx_tbl_merchandise_settings_flags = f`, `ef_v047 = f` | PASS |
| Pre-Migration Historical Baseline | `tenant_socofeb`: `184` FALSE (`278` active), `tenant_tucobois`: `1` FALSE (`2` active), `public`: `9` FALSE (`181` active), `0` NULLs across all 17 schemas | PASS |

### Pre-Deployment Container Image Baseline

| Service | Container Name | Pre-Deployment Image ID | Network Aliases |
| :--- | :--- | :--- | :--- |
| `api` | `elance-app-api` | `sha256:46f10feb73b0c229c8c636063439d1d27bb00b0bc03b6ee7a3c0922ca4a9b427` | `elance-app-api`, `api`, `wood-app-api` |
| `elance-app-ui` | `elance-app-ui` | `sha256:65ec2b74c00b0c4a4629d4ce34ed1613ad179d5a286aa3830bbde19618544783` | `elance-app-ui`, `migration-ui` |
| `postgres` | `8cdff3364501_wood-app-postgres` | `sha256:9943612906a85ac94fc483581457e28bd13a424e0e0fceb0499a81f058e53c81` | *(unchanged)* |

---

## 2. Backup Evidence

**Timestamp:** `2026-12-08T14:14:19Z` → `2026-12-08T14:14:22Z` — **PASS**

### Pre-Migration Custom-Format PostgreSQL Dump

| Property | Value |
| :--- | :--- |
| File Path | `/home/ubuntu/acya-app/backups/wood-app-db_pre_v047_phase_a_20261208_141419Z.dump` |
| Permissions | `0600` (`-rw-------`), gitignored (`DIRTY=0`) |
| Format | PostgreSQL custom format (`pg_dump -Fc`) |
| Size | `6,242,042` bytes (`6.0 MB`) |
| SHA-256 | `dea8ba7f2eb119341b6adc0df77753a5184af86baac62b7c84b5ce12b1939642` |
| Readability Verification | `pg_restore --list` → **`EXIT_CODE=0`**, **`10,636` TOC entries**, **`17 / 17` `tbl_merchandise` TABLE DATA entries confirmed** |
| Complementing Automated Backup | Restic snapshot `f38151fd` (`2026-12-08T02:30:28Z`, `verified`) |

### Pre-Deployment Docker Rollback Image Tags

| Rollback Tag | Image ID | Size | Original Created At |
| :--- | :--- | :--- | :--- |
| `acya-app-api:pre-phase-a-20261208` | `46f10feb73b0` | `350 MB` | `2026-12-02 10:28:54 UTC` |
| `acya-elance-app-ui:pre-phase-a-20261208` | `65ec2b74c00b` | `262 MB` | `2026-12-02 10:31:26 UTC` |

---

## 3. Migration SHA256 and Execution Logs

**Timestamp:** `2026-12-08T14:14:45Z` → `2026-12-08T14:14:46Z` — **PASS**

| Property | Value |
| :--- | :--- |
| SQL Artifact | [01_merchandise_flags_defaults_and_index.sql](file:///home/ubuntu/acya-app/wood-app.api/db/wood/v0.47/01_merchandise_flags_defaults_and_index.sql) |
| SHA-256 | `5f67e42c767193b670014d78f0bb56459ee604d6ff05329f863dd0bbe9b6aecc` |
| Execution Guards | `ON_ERROR_STOP=1`, `lock_timeout='10s'`, `statement_timeout='120s'` |
| Run 1 Result | **`EXIT_CODE=0`** — `17 / 17` schemas `APPLIED` (`SET DEFAULT TRUE` on `isinvoicible`, `SET DEFAULT FALSE` on `allownegativstock`, `CREATE INDEX IF NOT EXISTS idx_tbl_merchandise_settings_flags`) |
| Run 2 (Idempotency Verification) | **`EXIT_CODE=0`** — `17 / 17` schemas completed cleanly with existing index skipped (`NOTICE: relation "idx_tbl_merchandise_settings_flags" already exists, skipping`) |
| Data Backfill / Mutations | **None** (`0` `UPDATE` statements; no historical flags modified) |

---

## 4. Schema-by-Schema Verification

**Post-Deployment Read-Only Verification Timestamp:** `2026-12-08T14:20:39Z` (`BEGIN TRANSACTION READ ONLY;`) — **17 / 17 SCHEMAS VERIFIED**

All 17 schemas have exact index definition:
`CREATE INDEX idx_tbl_merchandise_settings_flags ON <schema>.tbl_merchandise USING btree (isdeleted, isinvoicible, allownegativstock)`

| # | Schema | `IsActive` (Registry) | `isinvoicible` Default | `allownegativstock` Default | `idx_tbl_merchandise_settings_flags` | EF `v0.47` History | EF `20260831` VehicleExp History |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | `public` | *(master)* | `true` | `false` | `TRUE` | `FALSE` *(not migrated by tenant loop)* | `TRUE` |
| 2 | `tenant_fleur_de_printemps` | `FALSE` (Expired) | `true` | `false` | `TRUE` | `FALSE` *(inactive)* | `TRUE` |
| 3 | `tenant_inky_pinky` | `FALSE` (Expired) | `true` | `false` | `TRUE` | `FALSE` *(inactive)* | `FALSE` |
| 4 | `tenant_mansour_construction` | `TRUE` (Active) | `true` | `false` | `TRUE` | **`TRUE`** | `TRUE` |
| 5 | `tenant_oise_btp` | `FALSE` (Expired) | `true` | `false` | `TRUE` | `FALSE` *(inactive)* | `TRUE` |
| 6 | `tenant_oxylab` | `TRUE` (Active) | `true` | `false` | `TRUE` | `FALSE` *(see Section 12)* | `FALSE` *(pre-existing)* |
| 7 | `tenant_piqbit` | `TRUE` (Active) | `true` | `false` | `TRUE` | **`TRUE`** | `TRUE` |
| 8 | `tenant_rs_auto_service` | `FALSE` (Expired) | `true` | `false` | `TRUE` | `FALSE` *(inactive)* | `FALSE` |
| 9 | `tenant_sheg` | `FALSE` (Expired) | `true` | `false` | `TRUE` | `FALSE` *(inactive)* | `FALSE` |
| 10 | `tenant_socobois` | `TRUE` (Trial) | `true` | `false` | `TRUE` | **`TRUE`** | `TRUE` |
| 11 | `tenant_socofeb` | `TRUE` (Active) | `true` | `false` | `TRUE` | **`TRUE`** | `TRUE` |
| 12 | `tenant_sotubois` | `TRUE` (Trial) | `true` | `false` | `TRUE` | `FALSE` *(see Section 12)* | `FALSE` *(pre-existing)* |
| 13 | `tenant_stramica` | `FALSE` (Suspended) | `true` | `false` | `TRUE` | `FALSE` *(inactive)* | `FALSE` |
| 14 | `tenant_ttv` | `FALSE` (Expired) | `true` | `false` | `TRUE` | `FALSE` *(inactive)* | `FALSE` |
| 15 | `tenant_tucobois` | `TRUE` (Trial) | `true` | `false` | `TRUE` | **`TRUE`** | `TRUE` |
| 16 | `tenant_wellness_medical` | `FALSE` (Suspended) | `true` | `false` | `TRUE` | `FALSE` *(inactive)* | `FALSE` |
| 17 | `tenant_zaiemtex` | `FALSE` (Expired) | `true` | `false` | `TRUE` | `FALSE` *(inactive)* | `FALSE` |

---

## 5. Historical Flag Preservation

**Post-Deployment Read-Only Audit (`2026-12-08T14:20:39Z`):** **100% IDENTICAL TO GATE 1 & PRE-MIGRATION BASELINE**

| Schema | Total Rows | Active (`isdeleted=FALSE`) | `isinvoicible = TRUE` | `isinvoicible = FALSE` | `isinvoicible IS NULL` | `allownegativstock = TRUE` | `allownegativstock = FALSE` | `allownegativstock IS NULL` | Match vs. GATE 1 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `tenant_socofeb` | `278` | `278` | `94` | **`184`** | `0` | `0` | `278` | `0` | **EXACT MATCH** |
| `tenant_tucobois` | `2` | `2` | `1` | **`1`** | `0` | `0` | `2` | `0` | **EXACT MATCH** |
| `public` | `181` | `181` | `172` | **`9`** | `0` | `0` | `181` | `0` | **EXACT MATCH** |
| `tenant_mansour_construction` | `43` | `43` | `43` | `0` | `0` | `1` | `42` | `0` | **EXACT MATCH** |
| `tenant_socobois` | `8` | `8` | `8` | `0` | `0` | `0` | `8` | `0` | **EXACT MATCH** |
| `tenant_zaiemtex` | `1` | `1` | `1` | `0` | `0` | `1` | `0` | `0` | **EXACT MATCH** |
| *Other 11 schemas* | `0` | `0` | `0` | `0` | `0` | `0` | `0` | `0` | **EXACT MATCH** |

- Confirmed: `tenant_socofeb` = **184** FALSE, `tenant_tucobois` = **1** FALSE, `public` = **9** FALSE, **0** NULLs.
- Zero historical records were altered during migration, deployment, or verification.

---

## 6. Backend Deployment Evidence

**Timestamp:** `2026-12-08T14:15:07Z` → `2026-12-08T14:16:10Z` — **PASS**

- **Commands Executed (Safe Targeted Workflow Only):**
  1. `sudo -n docker compose build --no-cache api`
  2. `sudo -n docker compose up -d --no-deps api`
- **No forbidden Docker commands executed.** Unrelated services (`postgres`, `postgres-n8n`, `n8n`, `admin-elance-back`, `admin-elance-front`) were untouched.

| Property | Value |
| :--- | :--- |
| Service / Container | `api` / `elance-app-api` |
| Old Image ID | `sha256:46f10feb73b0c229c8c636063439d1d27bb00b0bc03b6ee7a3c0922ca4a9b427` |
| New Image ID | `sha256:5fbf44cb8ed5b7ee4ec2bab653e01ee729419307bb839d6b8974c534553089b4` |
| Started At | `2026-12-08T14:15:57.621222279Z` |
| Health Status | `running` / **`healthy`** |
| Port Bindings | `443/tcp -> (unexposed)`, `80/tcp -> 127.0.0.1:8080` (localhost-only preserved) |
| Network & Aliases | `acya-app_wood-app-network` (`[elance-app-api, api, wood-app-api]`) |
| Health Check (`GET http://127.0.0.1:8080/api/ApiHealth/HealthCheck`) | **`HTTP 200`** — `{"status":"Healthy","database":"Connected"}` |
| Startup EF Migrations | `20261208100000_AddMerchandiseFlagsDefaultsAndIndex` recorded on 5/7 active tenants; 2/7 (`oxylab`, `sotubois`) hit pre-existing `20260831170000_AddVehicleExpenseTable` error (caught cleanly by `Program.cs`; API started cleanly and listening on `http://[::]:80`) |

---

## 7. Frontend Deployment Evidence

**Timestamp:** `2026-12-08T14:16:40Z` → `2026-12-08T14:19:17Z` — **PASS**

- **Commands Executed (Safe Targeted Workflow Only):**
  1. `sudo -n docker compose build --no-cache elance-app-ui` (`153.9s`, `npm ci` `80.8s`, `npm run build` `67.6s`)
  2. `sudo -n docker compose up -d --no-deps elance-app-ui`

| Property | Value |
| :--- | :--- |
| Service / Container | `elance-app-ui` / `elance-app-ui` |
| Old Image ID | `sha256:65ec2b74c00b0c4a4629d4ce34ed1613ad179d5a286aa3830bbde19618544783` |
| New Image ID | `sha256:e7a205498ce9c1e0148a80190c342681e1179d2c3966021a8eba00ec53aeb5f0` |
| Started At | `2026-12-08T14:19:15.132780071Z` |
| Runtime | `Next.js 16.4.6` — `✓ Ready in 0ms`, `✓ Running next.config took 1.9ms`, zero startup errors |
| Port Bindings | `3000/tcp -> 127.0.0.1:5000` (localhost-only preserved) |
| Network & Aliases | `acya-app_wood-app-network` (`[elance-app-ui, elance-app-ui, migration-ui]`) |
| Phase A Bundle Verification (`/app/.next/static/chunks/`) | Verified present in running container: `Merchandise/settings` (`5` chunks), `bulk-flags` (`5` chunks), `Paramètres de Stock` (`43mdhpprt009j.js`) |

---

## 8. API / UI Functional Checks

### A. Live Production Checks Executed (`2026-12-08T14:16:25Z` & `14:19:35Z`)

| Category | Check | Target | Expected | Observed | Status |
| :--- | :--- | :--- | :---: | :---: | :---: |
| API Health | Localhost health check | `GET http://127.0.0.1:8080/api/ApiHealth/HealthCheck` | `200` Healthy | `200` `{"status":"Healthy","database":"Connected"}` | **PASS** |
| API Health (HTTPS) | Public tenant health via Nginx | `https://socofeb.acya.site/api/ApiHealth/HealthCheck` & `socobois` | `200` | `200` / `200` | **PASS** |
| Tenant Resolution | Public enterprise settings | `https://socofeb.acya.site/api/enterprise/public-settings?slug=socofeb` & `socobois` | `200` | `200` `{"isRneRequired":false}` | **PASS** |
| Tenant Isolation | Unknown tenant slug rejection | `GET /api/Merchandise/settings` (`X-Tenant-Slug: nonexistent-phase-a-smoke`) | `404` | `404` `{"error":"Tenant 'nonexistent-phase-a-smoke' is not registered."}` | **PASS** |
| RBAC / Auth Guard | Unauthenticated settings read | `GET /api/Merchandise/settings` (`X-Tenant-Slug: socofeb`) | `401` | `401` | **PASS** |
| RBAC / Auth Guard | Invalid Bearer JWT rejected | `GET /api/Merchandise/settings` (`Authorization: Bearer invalid.token.signature`) | `401` | `401` | **PASS** |
| RBAC / Auth Guard | Unauthenticated single flag update | `PATCH /api/Merchandise/1/flags` (`X-Tenant-Slug: socofeb`) | `401` | `401` | **PASS** |
| RBAC / Auth Guard | Unauthenticated bulk flag update | `PATCH /api/Merchandise/bulk-flags` (`X-Tenant-Slug: socofeb`) | `401` | `401` | **PASS** |
| Existing API Regression | Protected ERP endpoints | `GET /api/Document/1`, `GET /api/Stock` (`socofeb`, unauth) | `401` (no `500`) | `401` / `401` | **PASS** |
| Frontend Routes (Local) | Core + Settings routes | `/`, `/login`, `/settings`, `/settings?tab=stock`, `/dashboard`, `/articles`, `/stock`, `/sales`, `/purchases`, `/accounting/treasury`, `/inventory` | `200` | **`200`** on all `11/11` routes | **PASS** |
| Frontend Routes (HTTPS) | Live tenant Nginx routes | `https://socofeb.acya.site` & `https://socobois.acya.site` (`/login`, `/settings`, `/settings?tab=stock`) | `200` | **`200`** on all `6/6` routes | **PASS** |

### B. Pending Operator-Authenticated Interactive Browser UAT (Explicitly Disclosed)

No live production tenant user credentials were provided for this session. In accordance with strict security boundaries, passwords were not extracted or reset and JWTs were not forged. Consequently, the following interactive production browser checks remain for the stakeholder / tenant administrator:

1. Sign in as an **Admin / SuperAdmin** on `https://socobois.acya.site/settings?tab=stock` (or `socofeb.acya.site`) and verify:
   - The `Stock` tab renders in Settings with merchandise list, pagination, search, and filters.
   - `isinvoicible` and `allownegativstock` badges accurately reflect persisted state (`socofeb`: 184 non-invoicable items visible and untouched).
   - Service merchandise items lock `allownegativstock` to `FALSE` (disabled toggle).
   - Optional controlled single + bulk toggle on a single non-historical test item (with immediate restoration to its prior value) writes an `AuditLogs` entry.
2. Sign in as a **non-Admin** user and confirm:
   - The `Stock` tab is hidden from Settings navigation and direct `/settings?tab=stock` access is denied/redirected.
   - Direct API calls to `GET /api/Merchandise/settings`, `PATCH /api/Merchandise/{id}/flags`, and `PATCH /api/Merchandise/bulk-flags` return `403 Forbidden`.

*(All of these behaviors were verified under automated test suites in GATE 3: `481/481` backend tests including RBAC `403`, single/bulk updates, service lock, audit trail, and Npgsql SQL default tests + `13/13` Vitest frontend tests covering URL tab sync, optimistic rollback, and service-item lock.)*

---

## 9. Container Health

**Verified at `2026-12-08T14:19:35Z`:**

| Container | Status | Port Bindings | Impacted by GATE 4B? |
| :--- | :--- | :--- | :---: |
| `elance-app-ui` | `Up 20 seconds` (Next.js `Ready`) | `127.0.0.1:5000->3000/tcp` | **Replaced (Phase 5)** |
| `elance-app-api` | `Up 3 minutes (healthy)` | `443/tcp`, `127.0.0.1:8080->80/tcp` | **Replaced (Phase 4)** |
| `8cdff3364501_wood-app-postgres` | `Up 2 months (healthy)` | `5432/tcp` (internal only) | Untouched |
| `postgres-n8n` | `Up 2 months (healthy)` | `5432/tcp` (internal only) | Untouched |
| `n8n` | `Up 11 days` | `127.0.0.1:5678->5678/tcp` | Untouched |
| `admin-elance-front` | `Up 8 days` | `127.0.0.1:5002->3000/tcp` | Untouched |
| `admin-elance-back` | `Up 8 days` | `127.0.0.1:8082->80/tcp` | Untouched |
| `acya-restore-test-pg` | `Up 7 weeks` | *(internal only)* | Untouched |
| `acya-restore-n8n-pg` | `Up 7 weeks` | *(internal only)* | Untouched |

- **Listening TCP Ports (`ss -tln`):** Strictly `0.0.0.0:80`, `0.0.0.0:443` (Nginx), and localhost-only `127.0.0.1:5000`, `127.0.0.1:8080`, `127.0.0.1:5678`. **Zero new public ports exposed.**
- **Zero unexpected container restarts.**

---

## 10. Disk & Memory Observations

| Metric | Pre-Deployment (`14:13:47Z`) | Post-Deployment (`14:19:35Z`) | Delta / Assessment |
| :--- | :---: | :---: | :--- |
| Disk `/` Used / Free (`/dev/sda1`, `96G`) | `34G` used / `63G` free (`35%`) | `37G` used / `60G` free (`39%`) | `+3G` (Docker build layers + 6MB dump); healthy headroom (`60G` free) |
| RAM Used / Available (`11Gi` total) | `8.0Gi` available | `3.4Gi` used / `8.0Gi` available | Stable, zero memory pressure |
| Swap Used / Free (`4.0Gi` total) | `3.5Gi` free | `546Mi` used / `3.5Gi` free | Stable |
| Git Working Tree | `1bccdad3...`, `0` dirty | `1bccdad3...`, `0` dirty | Clean (before report file creation) |

---

## 11. Rollback Artifacts and Procedure

### Preserved Rollback Artifacts on Host

1. **PostgreSQL Pre-Migration Backup:**
   - `/home/ubuntu/acya-app/backups/wood-app-db_pre_v047_phase_a_20261208_141419Z.dump`
   - Size: `6,242,042` bytes | SHA-256: `dea8ba7f2eb119341b6adc0df77753a5184af86baac62b7c84b5ce12b1939642`
   - Verified readable (`pg_restore --list` → `10,636` entries, `17/17` `tbl_merchandise` tables).
2. **Automated Restic Snapshot:** `f38151fd` (`2026-12-08T02:30:28Z`, verified).
3. **Pre-Phase A Docker Images (Tagged Locally):**
   - `acya-app-api:pre-phase-a-20261208` (`46f10feb73b0`)
   - `acya-elance-app-ui:pre-phase-a-20261208` (`65ec2b74c00b`)

### Application-Only Rollback Procedure (Preserving Migration State)

Because `v0.47` is strictly additive (`SET DEFAULT` + B-tree index, no column/data removal) and fully backward-compatible with the prior release, **do NOT blindly restore the full database dump** (which would discard post-deployment business transactions) and **do NOT run `Down()` automatically**.

If an application rollback is ever required:

```bash
cd /home/ubuntu/acya-app
# Re-tag preserved pre-Phase A images as latest
sudo docker tag acya-app-api:pre-phase-a-20261208 acya-app-api:latest
sudo docker tag acya-elance-app-ui:pre-phase-a-20261208 acya-elance-app-ui:latest

# Targeted container restart ONLY (never docker compose down / --remove-orphans)
sudo docker compose up -d --no-deps --no-build api
sudo docker compose up -d --no-deps --no-build elance-app-ui

# Verify health
curl -fsS http://127.0.0.1:8080/api/ApiHealth/HealthCheck
curl -fsS -o /dev/null -w "%{http_code}\n" http://127.0.0.1:5000/login
```

---

## 12. Issues and Deviations

1. **Limited Verification Scope — Interactive Authenticated Admin / Non-Admin Browser UAT Pending:**
   - **Cause:** No production tenant Admin or non-Admin credentials were supplied; credential extraction, password alteration, or JWT minting was intentionally prohibited.
   - **Mitigation:** Unauthenticated `401`, invalid-JWT `401`, unknown-tenant `404`, public HTTPS route `200`, compiled Phase A UI chunks, and GATE 3 automated suites (`481/481` backend + `13/13` Vitest) are all verified PASS. Operator UAT checklist provided in Section 8B.
2. **Pre-Existing Unrelated EF Core History Gap on `tenant_oxylab` and `tenant_sotubois`:**
   - **Observation:** During `elance-app-api` startup, EF Core `Database.Migrate()` logged `42P07: relation "tbl_vehicle_expense" already exists` while attempting to apply pre-existing migration `20260831170000_AddVehicleExpenseTable` on `tenant_oxylab` and `tenant_sotubois` (both have `0` merchandise rows). Consequently, EF Core stopped before recording `20261208100000_AddMerchandiseFlagsDefaultsAndIndex` in `__EFMigrationsHistory` on those 2 schemas (`5/7` active tenants recorded it cleanly).
   - **Impact on Phase A:** **None.** Phase 3's standalone multi-tenant SQL migration `v0.47` already applied and verified `isinvoicible` default `true`, `allownegativstock` default `false`, and `idx_tbl_merchandise_settings_flags` on all `17/17` schemas including `tenant_oxylab` and `tenant_sotubois`.
   - **Action Taken:** Deliberately left untouched during GATE 4B because modifying unrelated historical EF migration history is outside Phase A scope. Recommended as a separate, small maintenance follow-up if stakeholder approves reconciling `__EFMigrationsHistory` on `tenant_oxylab` and `tenant_sotubois`.
3. **Zero Scope Deviations:**
   - No Phase B or Phase C code deployed.
   - No `v0.48` migration created or executed.
   - No staging provisioning performed.
   - No historical `isinvoicible = FALSE` records modified.
   - No Git history rewritten; no forbidden Docker commands run.

---

## 13. Final Production Status

- **Deployment Status:** Phase A (`1bccdad3a9e94ef09269afa1063b8cd9194d3692`) is **LIVE in production** across PostgreSQL (`17/17` schemas), `elance-app-api` (`5fbf44cb8ed5`, `healthy`), and `elance-app-ui` (`e7a205498ce9`, `Next.js 16.4.6 Ready`).
- **Verdict:** **`PARTIAL SUCCESS — DEPLOYMENT COMPLETED WITH LIMITED ISSUES`**
- **Next Action:** **STOPPED.** Awaiting:
  1. Stakeholder / tenant Admin confirmation of the interactive authenticated UI UAT checklist (Section 8B).
  2. Optional decision on reconciling pre-existing `20260831170000_AddVehicleExpenseTable` EF history on `tenant_oxylab` and `tenant_sotubois`.
  3. Separate formal stakeholder authorization before beginning Phase B or staging provisioning.
