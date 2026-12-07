# ACYA Élancé ERP — Phase 1 Production Deployment Report

**Deployment Date (UTC):** `2026-12-02` (`10:36:18Z` → `10:36:19Z`)  
**Target VPS:** `vps-1d2bffb5`  
**Deployed Compose Services:** `api` (renamed container: `elance-app-api`) and `elance-app-ui`  
**Deployment Status:** **SUCCESS — LIVE & HEALTHY**  
**Git Status:** Working tree contains intended Phase 1 changes + container rename + audit reports; **no commits or pushes executed**.

---

## 1. Deployment Timeline & Container / Image Tracking

| Metric | Backend (`api`) | Frontend (`elance-app-ui`) |
| :--- | :--- | :--- |
| **Compose Service Name** | `api` *(unchanged)* | `elance-app-ui` *(unchanged)* |
| **Previous Container Name** | `wood-app-api` | `elance-app-ui` |
| **New Container Name** | **`elance-app-api`** *(with network alias `wood-app-api`)* | **`elance-app-ui`** *(with network alias `migration-ui`)* |
| **Previous Container ID** | `2bf0975cfd96182c036b2f093aa83e7534a1a68fb11e20a3d57b71f56bb92008` | `8c61ec119a0b3318aae0330bc1730ad823f3f2c4e614e26f08d305809e7c1520` |
| **New Container ID** | `53a3c9b0e3e0fbbeda09d878e56d0d543ee35de7e41b3f136762af27e51887b7` | `59704dcc5ec0c900ae5579bbbde228326a84c2da964c877e6d664539b67994bd` |
| **Previous Image ID (Preserved)** | `sha256:f75befbe9622e75202f1bab6f1b88c0e651a391bda66bffc50f02b4a853e9f12` (`acya-app-api:rollback-pre-phase1`) | `sha256:1992181a835e47e5868e3b1e98f025a4432d3837dc5e38d79f7dd271af17209a` (`acya-elance-app-ui:rollback-pre-phase1`) |
| **Deployed Image ID** | `sha256:46f10feb73b0c229c8c636063439d1d27bb00b0bc03b6ee7a3c0922ca4a9b427` (`acya-app-api:latest`) | `sha256:65ec2b74c00b0c4a4629d4ce34ed1613ad179d5a286aa3830bbde19618544783` (`acya-elance-app-ui:latest`) |
| **Container Started At (UTC)** | `2026-12-02T10:36:19.18420142Z` | `2026-12-02T10:36:19.348533687Z` |
| **Post-Deploy State** | `running (healthy)`, `Restarts=0` | `running`, `Restarts=0` |

### Untouched Services Confirmed (Zero Collateral Restarts)
- `8cdff3364501_wood-app-postgres`: `Up 2 months (healthy)`
- `admin-elance-back`: `Up 47 hours`
- `admin-elance-front`: `Up 45 hours`
- `n8n`: `Up 5 days`
- `postgres-n8n`: `Up 2 months (healthy)`
- `acya-restore-test-pg` / `acya-restore-n8n-pg`: `Up 7 weeks`

---

## 2. Build Validation Results

Executed non-disruptive production Docker build (`sudo docker compose build --no-cache api elance-app-ui`) prior to container switchover (**198.4s, exit code 0**):

- **Backend (`api`):**
  - `dotnet restore`: `5.1s`
  - `dotnet build -c Release`: `19.7s` (0 errors)
  - `dotnet publish -c Release`: `18.9s`
- **Frontend (`elance-app-ui`):**
  - `RUN npm ci`: `78.4s` (clean dependency install)
  - `RUN npm run build`: `67.3s` (`✓ Compiled successfully in 17.8s`, `DM Sans` Google Font retrieved and bundled with 0 font/TypeScript errors)
- **Automated Backend Suite (Pre-Deploy):** **68 / 68 tests passed** (`DeliveryNotePaymentStatusTests`, `PaymentTreasuryAndAccountingTests`, `DocumentTransporterVehicleIntegrationTests`, `ServiceArticleTests`, `DeliveryTrackingTests`, `TenantNotificationIsolationTests`).

---

## 3. API Container Rename Confirmation (`wood-app-api` → `elance-app-api`)

- Updated [docker-compose.yml](file:///home/ubuntu/acya-app/docker-compose.yml#L35-L109):
  - Kept Compose service name `api` unchanged.
  - Changed `container_name` from `wood-app-api` to **`elance-app-api`**.
  - Added backward-compatible network alias `wood-app-api` under `networks.wood-app-network.aliases` (mirroring `elance-app-ui`'s existing `migration-ui` alias) so the untouched `admin-elance-back` container continues resolving `http://wood-app-api:80/api/ApiHealth/HealthCheck` with zero disruption.
  - Verified live DNS resolution from inside `admin-elance-back`: `wood-app-api`, `elance-app-api`, and `api` all resolve to `172.18.0.3`.
- Updated future-build & runbook references:
  - [bo-acya-app/admin-elance-back/src/ms.admin.api.acya/appsettings.json](file:///home/ubuntu/acya-app/bo-acya-app/admin-elance-back/src/ms.admin.api.acya/appsettings.json#L25-L26)
  - [bo-acya-app/admin-elance-back/src/ms.admin.api.acya/Controllers/HealthController.cs](file:///home/ubuntu/acya-app/bo-acya-app/admin-elance-back/src/ms.admin.api.acya/Controllers/HealthController.cs#L61-L62)
  - [docs/deployment/CONFIG-STEPS.md](file:///home/ubuntu/acya-app/docs/deployment/CONFIG-STEPS.md#L56-L75)
- Validated effective Compose config (`sudo docker compose config --quiet` → exit code `0`).
- Confirmed via `sudo docker ps`: `elance-app-api` replaced `wood-app-api` cleanly with no duplicate API container.

---

## 4. Backup Verification & Migration Status

### Production Backup Verified
- **Runner:** ACYA Phase 11B Production Backup Runner v2.0.0 (`acya-backup-runner.timer`)
- **Run ID:** `20261202T023000Z-d1919ec6` (`2026-12-02T02:30:38Z`, `outcome: success`, `exitCode: 0`)
- **Restic Snapshot ID:** `ba7100b36368b8071cc35873bf36647fce185aaf696edaec04bef3d027316ad9`
- **Tenant Coverage:** **16 / 16** tenant schemas including `tenant_socobois` (`zeroSizeViolations: 0`, `integrityStatus: Verified`, manifest SHA-256 `bf5c5295a4898aee075305924dbc242d3d84aa469151d33c1776614dbe3d9bfd`).

### Migration `v0.46` Status — **POSTPONED (NOT EXECUTED)**
- Per Phase 3 authorization, [`wood-app.api/db/wood/v0.46/01_add_payments_active_document_index.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/wood/v0.46/01_add_payments_active_document_index.sql) (`sha256: b62c3531aad039d66b13fe18cd5bd2fe413d61bcf9f836b7e2934605a2942e59`) was **NOT** executed.
- Verified directly against `tenant_socobois` (`pg_indexes` on `tbl_payments`): only the 4 pre-existing indexes (`PK_tbl_payments`, `IX_tbl_payments_customerid`, `IX_tbl_payments_documentid`, `IX_tbl_payments_updatedbyid`) exist. The script remains ready for a separate controlled maintenance operation.

---

## 5. Health Checks & Functional Smoke-Test Results

### 5.1 Service Health & HTTP Probes

| Check | Endpoint / Target | Result |
| :--- | :--- | :--- |
| **API Docker Health** | `elance-app-api` (`docker inspect`) | `Status=running`, `Health=healthy`, `Restarts=0` |
| **API Health Endpoint (Direct)** | `GET http://127.0.0.1:8080/api/ApiHealth/HealthCheck` (`X-Tenant-Slug: socobois`) | `HTTP 200` — `{"status":"Healthy","database":"Connected"}` |
| **API Health Endpoint (Nginx HTTPS)** | `GET https://socobois.acya.site/api/ApiHealth/HealthCheck` | `HTTP 200` — `{"status":"Healthy","database":"Connected"}` |
| **Frontend SSR Route (Direct)** | `GET http://127.0.0.1:5000/sales` (`Host: socobois.acya.site`) | `HTTP 200` (`22,625 bytes`) |
| **Frontend Route (Nginx HTTPS)** | `GET https://socobois.acya.site/sales` | `HTTP 200` (`22,625 bytes`) |
| **Auth Enforcement on Document API** | Unauthenticated `POST /api/Document/_typefiltered` (`X-Tenant-Slug: socobois`) | `HTTP 401` (JWT auth + tenant middleware enforced) |
| **API Startup Logs** | `sudo docker logs elance-app-api` | Clean startup, DI completed, PostgreSQL connected across tenant schemas, **0 HTTP 500s**, **0 payment/document errors** *(note: 2 pre-existing caught EF migration warnings on legacy tenants `oxylab`/`sotubois` where `tbl_vehicle_expense` already exists)* |
| **Frontend Startup Logs** | `sudo docker logs elance-app-ui` | `▲ Next.js 16.4.6 — Ready in 0ms`, **0 errors**, **0 SSR/hydration errors** |

### 5.2 Functional Smoke-Test Coverage & Authenticated UI Note
- **Verified Server-Side & Via Automated Regression Suite (`DeliveryNotePaymentStatusTests`, 68/68 passing):**
  - Uninvoiced BL statuses (`Non Payé`, `Partiellement Payé`, `Payé`), single-converted BLs (`via FAC-...`), grouped invoices (`FC-26-004`, `FC-26-003` — `Non Payé` when 0 payments), `BOUNCED` exclusion, direct payment blocking on invoiced BLs (`InvalidOperationException`), `Régler via FAC` invoice `counterpart_id` attribution + HTTP 400 customer mismatch rejection, and multi-tenant isolation.
- **Operator Visual Check Recommended (Authenticated Browser Session):** Because unauthenticated API probes properly return `HTTP 401` (and no credentials were spoofed or bypassed), please sign in to `https://socobois.acya.site/sales` in your browser to visually confirm the 13 BLs (`BL-26-001` through `BL-26-013`), `FC-26-003` (`Non Payé`, `0 / 1 149,550 DT`), `FC-26-004` (`Partiellement Payé`, `5 000 / 8 133,800 DT`), expanded rows, and detail drawer payment panel.

---

## 6. Post-Deployment Historical Payment Integrity Verification (READ-ONLY)

Verified directly in `tenant_socobois` (`BEGIN TRANSACTION READ ONLY`) **after** container deployment:

| Protected Records | Verification Result |
| :--- | :--- |
| **Payments `#21–#27`** (including synthetic `#24` = `5,000 DT`) | **100% UNCHANGED** (all 7 rows identical in `documentid`, `customerid`, `amount`, `paymentmethod`, `isdeleted=f`) |
| **Caisse Movements `#7–#11`** | **100% UNCHANGED** (`#7` `500`, `#8` `2,500`, `#9` `2,000`, `#10` `9,000`, `#11` `540`) |
| **Bank Deposits `#13–#15`** | **100% UNCHANGED** (`BORD-261116-866` `9,000`, `BORD-261116-867` Inst `#15` Net `744.050` & Inst `#16` Net `2,544.050`) |
| **Payment Instruments `#15` & `#16`** | **100% UNCHANGED** (`#56998` Amen Bank `PENDING`, `#44875` ATB `PENDING`, `ispaidatbank=f`) |
| **Account Ledger Balances (`#22, #23, #24`)** | **100% UNCHANGED** (`#22`: `1,890.000`, `#23`: `8,712.800`, `#24`: `434.200`) |

---

## 7. Controlled Docker Cleanup & Disk Space Report

Executed **after** all health checks and DB integrity checks passed, using strictly narrow non-destructive commands:

### Commands Executed
1. `sudo docker tag sha256:f75befbe9622e75202f1bab6f1b88c0e651a391bda66bffc50f02b4a853e9f12 acya-app-api:rollback-pre-phase1`
2. `sudo docker tag sha256:1992181a835e47e5868e3b1e98f025a4432d3837dc5e38d79f7dd271af17209a acya-elance-app-ui:rollback-pre-phase1`
3. `sudo docker image prune -f` *(removed 3 unreferenced dangling `<none>:<none>` images from `2026-11-26` — **1.56 GB reclaimed**)*
4. `sudo docker builder prune -f` *(removed 68 unused legacy build cache objects — **9.938 GB reclaimed**)*

*(Zero volumes pruned, zero named images removed, zero active containers touched.)*

### Disk Usage Before vs. After Cleanup

| Metric | Before Cleanup | After Cleanup | Reclaimed |
| :--- | :---: | :---: | :---: |
| **Host Root FS (`df -h /`)** | `40G Used / 56G Avail (42%)` | **`30G Used / 67G Avail (31%)`** | **~10–11 GB freed** |
| **Docker Images (`docker system df`)** | `24 total / 9.022 GB` | **`21 total / 7.328 GB`** | **`1.56 GB`** |
| **Docker Build Cache (`docker system df`)** | `140 entries / 9.804 GB` | **`73 entries / 0 B`** | **`9.938 GB`** |
| **Docker Volumes (`docker system df`)** | `12 total / 477.3 MB` | `12 total / 477.3 MB` | `0 B` *(untouched)* |

### Rollback Image Preservation Confirmed Post-Cleanup
- `acya-app-api:rollback-pre-phase1` → `sha256:f75befbe9622e75202f1bab6f1b88c0e651a391bda66bffc50f02b4a853e9f12` (**VERIFIED PRESENT**)
- `acya-elance-app-ui:rollback-pre-phase1` → `sha256:1992181a835e47e5868e3b1e98f025a4432d3837dc5e38d79f7dd271af17209a` (**VERIFIED PRESENT**)

### Instant Rollback Procedure (If Ever Required)
```bash
sudo docker tag acya-app-api:rollback-pre-phase1 acya-app-api:latest
sudo docker tag acya-elance-app-ui:rollback-pre-phase1 acya-elance-app-ui:latest
sudo docker compose up -d --no-deps api elance-app-ui
```

---

## 8. Remaining Open Accounting Warnings (Unchanged)

As documented in [ACYA_FC_26_004_ACCOUNTING_RECONCILIATION_REVIEW.md](file:///home/ubuntu/acya-app/docs/audits/ACYA_FC_26_004_ACCOUNTING_RECONCILIATION_REVIEW.md):

1. **`FC-26-004` & Post-Invoicing BL Payments (`#25, #26, #27` = `3,840.000 DT`):** `FC-26-004` conservatively displays `5,000.000 / 8,133.800 DT` (`Partiellement Payé`) without adding `#25–#27`. Accounting must independently validate the commercial attribution of payments `#21–#27` and Customer `#23`'s (`Rami TASTOURI`) ledger balance (`8,133.800 DT`) — attribution of the `5,000 DT` synthetic payment `#24` to Customer `#23` has **not** received accounting approval.
2. **Two Overdue `PENDING` Traites (`#15` & `#16` — `3,300.000 DT`, `BORD-261116-867`):** Traite `#56998` (`750 DT`, Amen Bank, Operation SARL) and Traite `#44875` (`2,550 DT`, ATB, Ahmed MANSOURI) matured on `2026-11-20` (12 days overdue). Treasury must independently confirm whether both Traites were honored or rejected at Bank `#1`.
3. **`FC-26-003` (`1,149.550 DT`):** Now accurately displays `Non Payé` (`0.000 / 1,149.550 DT`) until accounting links an applicable payment (e.g., Customer `#21`'s unallocated `1,350 DT` recouvrement if intended).
4. **Deferred Separate Items:** Migration `v0.46` (`idx_tbl_payments_documentid_active` — ready for maintenance window), Finding #3 (policy on soft-deleting paid invoices), and Finding #5 (`AccountService.SyncLedgerForInvoiceAsync` single-conversion direction).
