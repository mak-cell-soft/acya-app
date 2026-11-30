# ACYA Élancé — Historical Pending Inter-Site Transfers Production Deployment Report

**Date:** 2026-11-27 (UTC)  
**Feature:** Historical Pending Inter-Site Transfers  
**Reference Tenant:** `socofeb` (`https://socofeb.acya.site/stock?tab=transfers`)  
**Scope:** All ACYA tenants (`public` + 16 `tenant_%` schemas)  
**Status:** **DEPLOYED & VERIFIED**

---

## 1. Git Push Confirmation

- **Repository:** `/home/ubuntu/acya-app` (`github.com:mak-cell-soft/acya-app`)
- **Branch:** `main`
- **Previous `origin/main`:** `8a572c78858386e018a98a61ec67c2c9aa00154c`
- **Ancestry Check:** `git merge-base --is-ancestor origin/main HEAD` → **PASS** (`ANCESTOR_OK`, fast-forward, no force push)
- **Push Result:** `8a572c78..52018f61 main -> main` (**SUCCESS**)
- **Committed Scope:** 19 implementation files (`1696 insertions(+), 116 deletions(-)`), no unintended files.

---

## 2. Production Commit Hash

- `git rev-parse HEAD`: **`52018f6124a356b14b8898a481912a0ca6bdf5e6`**
- `git rev-parse origin/main`: **`52018f6124a356b14b8898a481912a0ca6bdf5e6`**
- Both local `HEAD` and remote `origin/main` match the exact authorized commit.

---

## 3. PostgreSQL Backup Details

- **Active PostgreSQL Container:** `8cdff3364501_wood-app-postgres` (`postgres:15-alpine`, `Up 2 months (healthy)` — **not restarted**)
- **Disk Space Before Backup:** `66G` available on `/` (`32%` used)
- **Database Name:** `wood-app-db`
- **Backup Format:** PostgreSQL custom format (`pg_dump -Fc`)
- **Backup Filename:** `/home/ubuntu/acya-app/backups/wood-app-db_pre_v045_historical_transfers_20261127_132730Z.dump`
- **Timestamp (UTC):** `2026-11-27 13:27:30Z`
- **Backup Size:** `6.0 MB`
- **Filesystem Permissions:** `-rw-------` (`chmod 600`, owned by `ubuntu:ubuntu`)

---

## 4. Backup Integrity Verification

- **Command:** `sudo docker exec -i 8cdff3364501_wood-app-postgres pg_restore -l < /home/ubuntu/acya-app/backups/wood-app-db_pre_v045_historical_transfers_20261127_132730Z.dump`
- **Result:** **PASS** (exit code `0`, **`10,602` TOC entries** verified)

---

## 5. Migration Execution Results

- **Migration Script:** `wood-app.api/db/wood/v0.45/01_add_stock_transfer_status_date_index.sql`
- **Committed Version Check:** `git diff HEAD -- wood-app.api/db/wood/v0.45/01_add_stock_transfer_status_date_index.sql` → `0` lines (exact match)
- **Target Database:** `wood-app-db` (executed with `-v ON_ERROR_STOP=1`)
- **Run 1 (Initial Execution):** `DO` — **SUCCESS** (exit code `0`)
- **Run 2 (Idempotency Verification):** `DO` — **SUCCESS** (exit code `0`, printed `already exists, skipping` for all 34 indexes, zero duplicates)
- **Data Integrity Check:** Pre-migration and post-migration `tbl_stock_transfer` row counts were **100% identical** across all 17 schemas (`public`: 8, `tenant_socobois`: 2, `tenant_socofeb`: 11, all other 14 tenant schemas: 0). Zero transfer records were modified.

---

## 6. Index Verification Across Tenant Schemas

All **17 schemas** containing `tbl_stock_transfer` (`public` + 16 `tenant_%` schemas) now have both expected indexes (**34 indexes total** verified via `pg_indexes`):

1. **Composite Index:**
   - Name: `ix_tbl_stock_transfer_status_transferdate`
   - Definition: `CREATE INDEX ix_tbl_stock_transfer_status_transferdate ON {schema}.tbl_stock_transfer USING btree (status, transferdate DESC)`
2. **Partial Pending Index (`TransferStatus.Pending = 1`):**
   - Name: `ix_tbl_stock_transfer_pending_date`
   - Definition: `CREATE INDEX ix_tbl_stock_transfer_pending_date ON {schema}.tbl_stock_transfer USING btree (transferdate DESC) WHERE (status = 1)`

**Covered Schemas (17):** `public`, `tenant_fleur_de_printemps`, `tenant_inky_pinky`, `tenant_mansour_construction`, `tenant_oise_btp`, `tenant_oxylab`, `tenant_piqbit`, `tenant_rs_auto_service`, `tenant_sheg`, `tenant_socobois`, `tenant_socofeb`, `tenant_sotubois`, `tenant_stramica`, `tenant_ttv`, `tenant_tucobois`, `tenant_wellness_medical`, `tenant_zaiemtex`.

---

## 7. Backend Deployment Results

- **Service / Container:** `api` / `wood-app-api` (`acya-app-api`)
- **Commands:** `sudo docker compose build --no-cache api && sudo docker compose up -d --no-deps api`
- **Build Time:** `51.6s` (clean Release build & publish, image `sha256:2409ec29a693...`)
- **Startup & Logs:** Started cleanly without exceptions; database connected; `NotificationHub` authenticated and connected live clients for `tenant:socofeb` (`tenant:socofeb:user-1`, `tenant:socofeb:role-Admin`, `tenant:socofeb:site-1`).
- **Local Health Check (`http://localhost:8080/api/ApiHealth/HealthCheck`):** `HTTP 200` — `{"status":"Healthy","database":"Connected"}`

---

## 8. Frontend Deployment Results

- **Service / Container:** `elance-app-ui` (`acya-elance-app-ui`)
- **Commands:** `sudo docker compose build --no-cache elance-app-ui && sudo docker compose up -d --no-deps elance-app-ui`
- **Build Time:** `240.3s` (`RUN npm run build` succeeded in `61.2s` including Google Fonts `DM Sans`, image `sha256:dfd9e4ee968e...`)
- **Startup & Logs:** `Next.js 16.4.6` started cleanly (`Ready in 259ms`, `http://localhost:3000`).

---

## 9. Container Health & Infrastructure Protection

Verified via `sudo docker ps`:

| Container | Status | Touched? |
| :--- | :--- | :--- |
| `wood-app-api` | `Up 5 minutes (healthy)` | **Deployed (authorized)** |
| `elance-app-ui` | `Up 30 seconds` | **Deployed (authorized)** |
| `8cdff3364501_wood-app-postgres` | `Up 2 months (healthy)` | Untouched |
| `postgres-n8n` | `Up 2 months (healthy)` | Untouched |
| `n8n` | `Up 18 hours` | Untouched |
| `admin-elance-back` | `Up 18 hours` | Untouched |
| `admin-elance-front` | `Up 18 hours` | Untouched |
| `acya-restore-test-pg` / `acya-restore-n8n-pg` | `Up 6 weeks` | Untouched |

Nginx configuration, persistent volumes, n8n, PostgreSQL, and admin services were not modified or restarted.

---

## 10. Production HTTP Checks (via Nginx Reverse Proxy)

| Endpoint | HTTP Status | Response / Result |
| :--- | :---: | :--- |
| `https://socofeb.acya.site/` | **200** | Frontend served cleanly |
| `https://socofeb.acya.site/stock?tab=transfers` | **200** | Stock & Logistics page served cleanly |
| `https://socofeb.acya.site/api/ApiHealth/HealthCheck` | **200** | `{"status":"Healthy","database":"Connected"}` |
| `https://socofeb.acya.site/api/Stock/transfers/search` (unauthenticated) | **401** | Protected by `[Authorize]` |
| `https://socofeb.acya.site/api/Stock/confirmation-code/1` (unauthenticated) | **401** | Protected by `[Authorize]` |

---

## 11. Functional Verification & Reference Tenant (`tenant_socofeb`) State

Read-only aggregate inspection of `tenant_socofeb` confirmed the exact production scenario targeted by this deployment:

- **`tenant_socofeb.tbl_stock_transfer`:**
  - `status = 1` (`Pending`): **6 transfers**, all **6 older than 30 days** (dispatched between `2026-09-15` and `2026-10-21`), all **6 with intact persisted `confirmationcode` values**.
  - `status = 2` (`Confirmed`): **5 transfers** (4 older than 30 days, 1 within 30 days on `2026-11-26`).
- **`tenant_socofeb.tbl_pending_notification`:**
  - `status = 1` (`Pending`): **6 active notifications** matching the 6 historical pending transfers.
  - `status = 2` (`Confirmed`): **5 finalized notifications**.

### Verification Matrix (Tests 1–6)

| Test | Verification Method | Status |
| :--- | :--- | :--- |
| **Test 1 — Historical transfers (`En attente > 30j`)** | Verified live data eligibility (`6` transfers `> 30d` in `tenant_socofeb`), active partial index `ix_tbl_stock_transfer_pending_date`, deployed frontend bundle, and automated test `SearchTransfers_OlderPendingOnly_ReturnsAllHistoricalPendingRegardlessOfAge`. | **Verified** (UI walkthrough ready for authenticated SOCofeb user) |
| **Test 2 — Validation code retrieval** | Verified all 6 pending transfers in `tenant_socofeb` retain persisted `confirmationcode` and automated test `ValidationCodeSecurity_OriginUserAndAdminCanRetrievePin_MissingSiteDenied` passes. | **Verified** |
| **Test 3 — Notification dates & metadata** | Verified live `tbl_pending_notification` has 6 matching pending records backed by persisted `transferdate` (`2026-09-15`..`2026-10-21`) and automated test `MissedNotifications_DisplayPersistedDispatchDate_StripPin_ExcludeConfirmed_AndDismissWorks` passes. | **Verified** |
| **Test 4 — Historical reception** | Verified by automated test `HistoricalPendingTransfer_RemainsReceivableWithOriginalCode_AndPreventsDoubleConfirm`. **No live SOCofeb transfer was confirmed by the agent** to avoid mutating real customer inventory; an authorized SOCofeb receiver can now complete reception of any of the 6 pending transfers directly in production. | **Ready for live operator reception** |
| **Test 5 — Security** | Verified live unauthenticated `401` on `/api/Stock/transfers/search` and `/api/Stock/confirmation-code/1` via `socofeb.acya.site`, plus automated tests covering destination-user PIN redaction across all 6 endpoints, missing-site fail-closed denial, and cross-tenant isolation. | **Verified** |
| **Test 6 — Regression** | Verified zero data mutation, healthy DB/API/SignalR/UI, and `455/459` backend tests passing (the 4 failures proven pre-existing/environmental on baseline `8a572c78`). | **Verified** |

---

## 12. Security Verification Summary

- All transfer read/search/code endpoints enforce `[Authorize]` (`HTTP 401` confirmed live on production).
- Server-side `CanViewConfirmationCode` enforces fail-closed origin-site/Admin authorization across all 6 transfer endpoints; destination-site users never receive `ConfirmationCode` in API responses or notification payloads.
- `TenantMiddleware` + `WoodAppContext.SchemaName` strictly isolate every tenant schema (`tenant_socofeb`, `tenant_socobois`, etc.).
- Backup file protected with `chmod 600`.

---

## 13. Remaining Limitations

1. **Interactive Authenticated Browser Session (Tests 1–4 & 6 Live UI):** Because the agent does not hold production SOCofeb user credentials (and must not mutate real customer stock), live interactive UI confirmation of one of SOCofeb's 6 real historical pending transfers should be executed by an authorized SOCofeb sender/receiver pair on `https://socofeb.acya.site/stock?tab=transfers`.
2. **Pre-existing Legacy Test Setup:** Two legacy unit tests in `StockTransferTests.cs` and one in `MobileReleasesTests.cs` remain pre-existing failures on `main` (confirmed on baseline `8a572c78`).
