# Élancé ERP – Dedicated Staging Infrastructure & Live Validation Report

**Document:** `ACYA_CASH_REGISTER_STAGING_INFRASTRUCTURE_REPORT.md`  
**Release Commit:** `89d253a9653ab4ebf3b5c036a12e8409e7c80935` (`release/security-stock-timeline-2026-12`)  
**Staging Verdict:** **GO — DEDICATED ISOLATED STAGING OPERATIONAL & ALL 11 LIVE VALIDATIONS PASSED**  
**Production Status:** **STRICTLY UNTOUCHED** (`elance-app-api` Up 23h, `elance-app-ui` Up 23h, `8cdff3364501_wood-app-postgres` Up 3 months)

---

## 1. Infrastructure Assessment

Inspected host VPS before provisioning:
- **CPU:** 6 vCPUs (< 1% total utilization across all existing containers).
- **Memory:** 11 GiB total, **6.4 GiB available** (+ 3.6 GiB free swap).
- **Disk:** 96 GiB total on `/dev/sda1`, **66 GiB free** (32% used).
- **Ports:** Production binds `127.0.0.1:8080` (API) and `127.0.0.1:5000` (UI). `127.0.0.1:18080` and `127.0.0.1:15000` were free.
- **Conclusion:** VPS has abundant CPU, RAM, and disk headroom to host a resource-capped, strictly isolated staging stack without impacting production (separate VPS not required at this time).

---

## 2. Dedicated Staging Architecture

Created independent Compose stack [`docker-compose.staging.yml`](file:///home/ubuntu/acya-app/docker-compose.staging.yml) (`name: acya-staging`), template [`.env.staging.example`](file:///home/ubuntu/acya-app/.env.staging.example), and gitignored `.env.staging` (`chmod 600`) with freshly generated staging-only secrets:

```text
[Local Loopback / SSH Tunnel Only — Zero Public Exposure]
  ├── http://127.0.0.1:15000  →  elance-staging-ui       (Next.js 16, commit 89d253a9, 512 MiB cap)
  ├── http://127.0.0.1:18080  →  elance-staging-api      (.NET 7 API, commit 89d253a9, 1 GiB cap)
  └── [internal-only 5432]    →  elance-staging-postgres (PostgreSQL 15, 1 GiB cap, NOT exposed to host)
                                 Network: acya-staging-network (isolated bridge)
```

---

## 3. Docker Containers, Networks & Volumes

| Component | Name | Image / Driver | Status / Limits | Ports |
| :--- | :--- | :--- | :--- | :--- |
| Staging DB | `elance-staging-postgres` | `postgres:15-alpine` | **Healthy** (1 GiB / 1.0 CPU) | Internal `5432/tcp` only |
| Staging API | `elance-staging-api` | `acya-elance-staging-api:89d253a9` | **Healthy** (1 GiB / 1.5 CPU) | `127.0.0.1:18080->80/tcp` |
| Staging UI | `elance-staging-ui` | `acya-elance-staging-ui:89d253a9` | **Up** (512 MiB / 1.0 CPU) | `127.0.0.1:15000->3000/tcp` |
| Network | `acya-staging-network` | `bridge` | Isolated from `acya-app_wood-app-network` & `acya_n8n_network` | — |
| Volumes | `acya_staging_postgres_data`, `acya_staging_api_dpkeys`, `acya_staging_api_mobile`, `acya_staging_api_support` | `local` | 100% separate from production volumes | — |

---

## 4. Domain & Routing Configuration

- **Production Nginx:** **0 modifications** (all `*.acya.site` production routes remain untouched).
- **Staging Access:** Bound strictly to loopback (`http://127.0.0.1:15000` for UI, `http://127.0.0.1:18080/api/` for API). Accessible securely via SSH port-forwarding (`ssh -L 15000:127.0.0.1:15000 -L 18080:127.0.0.1:18080 ubuntu@<vps>`), guaranteeing zero public internet exposure and zero search-engine indexing.

---

## 5. Database Isolation Evidence

- **Source & Restore Timestamp:** Controlled read-only `pg_dump` from `wood-app-db` (`8cdff3364501_wood-app-postgres`) restored into `wood-app-staging-db` (`elance-staging-postgres`) at **`2026-12-17T14:21:35Z`**.
- **Proven Network Isolation:** Prior to clearing `public.bo_tbl_enterprise."ConnectionString"` in `elance-staging-postgres`, a test request caused `elance-staging-api` to **fail closed** attempting to resolve production host `postgres`, proving `acya-staging-network` cannot reach production PostgreSQL.
- **Connection Sanitization:** Cleared `public.bo_tbl_enterprise."ConnectionString" = ''` inside `elance-staging-postgres` ONLY (16 rows updated), routing all 17 tenant schemas strictly to `staging-postgres`.

---

## 6. Migration Results (`v0.49` → `v0.50` → `v0.51`)

Executed sequentially on `elance-staging-postgres` (`wood-app-staging-db`) across all **17 schemas** (`public` + 16 `tenant_*` schemas):
- `v0.49/01_caisse_wave1_integrity.sql`: **17/17 APPLIED** (0 errors)
- `v0.50/01_caisse_wave2_transfers.sql`: **17/17 APPLIED** (0 errors)
- `v0.51/01_caisse_wave3_reversals.sql`: **17/17 APPLIED** (0 errors)
- **Historical Balances Preserved:** `tenant_socobois` Site #1 (*Charguia I*) = `1,140.800 TND`, Caisse Principale = `12,500.000 TND` (exact match with pre-migration audit).

---

## 7. Application Deployment Details

- Built `acya-elance-staging-api:89d253a9` and `acya-elance-staging-ui:89d253a9` from commit `89d253a9`.
- Healthcheck verified: `GET http://127.0.0.1:18080/api/ApiHealth/HealthCheck` → `HTTP 200`, `GET http://127.0.0.1:15000/login` → `HTTP 200`.
- Restart policy: `unless-stopped` with `read_only: true`, `cap_drop: ALL`, and `no-new-privileges:true`.

---

## 8. Security Verification

- **Separate Secrets:** Freshly generated `STAGING_POSTGRES_PASSWORD` and `STAGING_JWT_SECRET` in `.env.staging` (`chmod 600`, gitignored). Production JWTs cannot authenticate against staging and vice versa.
- **Outbound Side Effects Disabled:** SMTP pointed to `127.0.0.1:1025` (empty credentials), n8n pointed to `127.0.0.1:1`, TEJ credentials empty, Firebase credentials not mounted — staging cannot send real customer/supplier emails, e-invoices, or push notifications.
- **No Public Exposure / No Indexing:** PostgreSQL not published to host; API/UI bound exclusively to `127.0.0.1`.
- **RBAC, Ownership & Tenant Isolation Verified Live:** Non-Admin cashier blocked (`403`) on `APPROVISIONNEMENT`, central balance, cross-site access (`/site/2`), and unpermitted expense history; cross-tenant request (`socobois` JWT with `X-Tenant-Slug: socofeb`) blocked (`403`); `DELETE /api/Caisse/movement/{id}` blocked (`405`).

---

## 9. Live Functional Validation Results (11 / 11 Passed on `socobois`)

| # | Test Scenario | Observed Live Staging Result | Verdict |
| :--- | :--- | :--- | :---: |
| 1 | API Health (`GET /api/ApiHealth/HealthCheck`) | `HTTP 200` | **PASS** |
| 2 | Frontend UI (`GET http://127.0.0.1:15000/login`) | `HTTP 200` | **PASS** |
| 3 | Initial Balances (`socobois` Site #1 & Central) | POS = `1,140.800 TND`, Central = `12,500.000 TND` | **PASS** |
| 4 | `APPROVISIONNEMENT` (`100.000 TND` Central → POS) | `HTTP 200`, `TransferGroupId = 88fb0e02-59fa-4f8d-9470-82bdb9b0f972`, POS = `1,240.800`, Central = `12,400.000` | **PASS** |
| 5 | `REMISE_CENTRALE` (`50.000 TND` POS → Central) | `HTTP 200`, POS = `1,190.800`, Central = `12,450.000` | **PASS** |
| 6 | `DEPENSE_DIVERS` (empty rejected `400`; `25.000 TND` valid) & `GET /expenses/1` | `HTTP 400` on whitespace; `HTTP 200` on valid; `PeriodActiveTotal = 25.000`, `Operator = Aymen NEFZI` (full name, no email) | **PASS** |
| 7 | Physical Deletion Blocked (`DELETE /movement/{id}`) | `HTTP 405 Method Not Allowed` (`HARD_DELETE_FORBIDDEN`) | **PASS** |
| 8 | Auditable Reversals of all 3 test movements (`POST /reverse`) | All 3 reversed cleanly; POS restored to **`1,140.800 TND`**, Central restored to **`12,500.000 TND`**, `ActiveExpenses = 0.000 TND` | **PASS** |
| 9 | RBAC, Site Ownership & Cross-Tenant Isolation | CashierAppro=`403`, CashierCentral=`403`, CrossSite=`403`, CashierExpenses=`403`, CrossTenant=`403` | **PASS** |
| 10 | Historical SQL Date Filtering (`GET /movements/1?count=50`) | `HTTP 200`, 6 movements returned for today | **PASS** |
| 11 | Qwerty Fail-Closed (`GET /api/integrations/qwerty/import?type=caisse...`) | `HTTP 400` naming missing `QwertyCaisseAccount` for `REMISE_CENTRALE` (no hardcoded `532000`) | **PASS** |

---

## 10. Resource Utilization (Post-Provisioning `docker stats`)

| Container | CPU % | Memory Usage / Limit | Mem % |
| :--- | :---: | :---: | :---: |
| `elance-staging-api` | `0.05%` | `335.3 MiB / 1 GiB` | `32.74%` |
| `elance-staging-ui` | `0.00%` | `33.4 MiB / 512 MiB` | `6.52%` |
| `elance-staging-postgres` | `0.15%` | `112.1 MiB / 1 GiB` | `10.95%` |
| **Total Staging Footprint** | **`0.20%`** | **`~481 MiB`** | — |

Production containers remained completely unaffected (`elance-app-api`: `0.05% CPU`, `562.3 MiB / 2 GiB`, `Up 23 hours`; `elance-app-ui`: `0.00% CPU`, `77.25 MiB / 1 GiB`, `Up 23 hours`).

---

## 11. Remaining Risks

1. **Staging Snapshot Contains Real Restored Tenant Data (Loopback-Only):** Because staging is bound strictly to `127.0.0.1`, it is not externally reachable; if external/public staging access is ever enabled via Nginx, PII anonymization should be applied first.
2. **Production Accounting Prerequisite:** Before running Qwerty `caisse` export in production after cutover, accountant-validated `QwertyCaisseAccount` rows must be added to `tbl_app_variable`.
3. **Working Tree Hygiene:** `docker-compose.staging.yml`, `.env.staging.example`, `ACYA_CASH_REGISTER_GIT_CONSOLIDATION_STAGING_REPORT.md`, and this report are currently untracked locally (`.env.staging` is gitignored).

---

## 12. Explicit Staging GO / NO-GO Verdict

**STAGING VERDICT: GO**

The dedicated isolated staging stack (`elance-staging-postgres`, `elance-staging-api`, `elance-staging-ui`) built from commit `89d253a9` is running, healthy, strictly isolated from production, and passed **11 / 11** live functional, financial, security, and accounting validations.

**Production remains strictly untouched.** Awaiting your explicit authorization before any production migration or deployment.
