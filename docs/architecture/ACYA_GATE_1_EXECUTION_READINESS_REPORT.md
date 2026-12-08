# ACYA / Élancé — GATE 1 Execution Readiness Report

> **Prepared Date:** 2026-12-08  
> **Governing Plan:** [ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md](ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md) (**Revision 1.4**, Section 6.2 & Section 10)  
> **Prior Blocked Audit Record:** [ACYA_MERCHANDISE_INVOICING_GATE_1_READ_ONLY_AUDIT_REPORT.md](ACYA_MERCHANDISE_INVOICING_GATE_1_READ_ONLY_AUDIT_REPORT.md)  
> **Database Access Status:** **ZERO CONNECTIONS OPENED · ZERO SQL EXECUTED**  
> **GATE 1 Readiness Status:** **`READY TO EXECUTE UPON FORMAL GATE 0 SIGN-OFF & EXPLICIT GATE 1 AUTHORIZATION`**

---

## 1. Executive Summary

All technical prerequisites for executing **GATE 1** (the strictly read-only **D1** and **D8** historical data audits) have been independently verified **without connecting to PostgreSQL or running any SQL**.

| Readiness Dimension | Status | Evidence Summary |
| :--- | :---: | :--- |
| **Target PostgreSQL Container Identification** | **VERIFIED** | Unambiguously identified as **`8cdff3364501_wood-app-postgres`** (`postgres:15-alpine`, Compose project `acya-app`, Compose service `postgres`, `Up 2 months (healthy)`). |
| **Target Database Distinction** | **VERIFIED** | Verified via `docker-compose.yml` & `docker-compose.n8n.yml`: target DB is **`wood-app-db`** (also hosting `public.bo_tbl_enterprise`), cleanly distinct from `postgres-n8n`, `app-db-bo`, `acya-restore-test-pg`, and `acya-restore-n8n-pg`. |
| **Operator Execution Path (`sudo docker exec`)** | **VERIFIED** | Current host user `ubuntu` has verified `sudo -n` capability (`(ALL) NOPASSWD: ALL`) to execute `sudo docker exec -i 8cdff3364501_wood-app-postgres psql -U postgres -d wood-app-db` using local container socket auth (zero password exposure). |
| **Revision 1.4 D1 & D8 SQL Procedures** | **VERIFIED** | Section 6.2 Audit 1 (`L710–800`) and Audit 2 (`L818–1033`) verified intact, column-guarded, 1:1 pre-aggregated, and PII-free. |
| **Read-Only Transaction Safeguards** | **VERIFIED** | Exact command templates enforce `SET default_transaction_read_only = on`, `BEGIN TRANSACTION READ ONLY`, `SET LOCAL statement_timeout = '120s'`, `SET LOCAL lock_timeout = '5s'`, `SHOW transaction_read_only` (`on`), and `ROLLBACK`. |
| **Governance Preconditions (GATE 0 Sign-Off & GATE 1 Auth)** | **PENDING STAKEHOLDER APPROVAL** | GATE 1 remains strictly blocked until the stakeholder approves [ACYA_GATE_0_CLOSURE_PROPOSAL.md](ACYA_GATE_0_CLOSURE_PROPOSAL.md) and explicitly authorizes executing GATE 1. |

---

## 2. Unambiguous Target Database & Container Identification `[VERIFIED]`

Inspected non-destructively via `sudo -n docker ps` and `sudo -n docker inspect` (metadata/mounts/networks ONLY — `.Config.Env` was **not** inspected, ensuring zero secret exposure) cross-referenced against [docker-compose.yml](file:///home/ubuntu/acya-app/docker-compose.yml) and [docker-compose.n8n.yml](file:///home/ubuntu/acya-app/docker-compose.n8n.yml):

| Container Name | Image | Compose Project / Service | Attached Network | Data Mount / Volume | Role | GATE 1 Target? |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **`8cdff3364501_wood-app-postgres`** | `postgres:15-alpine` | `acya-app` / `postgres` | `acya-app_wood-app-network` | `/home/ubuntu/acya-app/wood-app.api/postgres-data-new_2026_04_22 -> /var/lib/postgresql/data` | **Production ACYA ERP PostgreSQL** (`wood-app-db` + `app-db-bo`) | **YES (`-d wood-app-db`)** |
| `postgres-n8n` | `postgres:15-alpine` | `acya-app` / `postgres-n8n` | `acya_n8n_network` | Docker volume `postgres_n8n` | n8n automation database | **NO — DO NOT TOUCH** |
| `acya-restore-test-pg` | `postgres:15-alpine` | *(standalone)* | `acya-restore-net` | Docker volume `acya-restore-test-data` | Backup restore-test instance | **NO — DO NOT TOUCH** |
| `acya-restore-n8n-pg` | `postgres:15-alpine` | *(standalone)* | `acya-restore-n8n-net` | Docker volume `acya-restore-n8n-data` | n8n backup restore-test instance | **NO — DO NOT TOUCH** |

### Database Role Verification (`docker-compose.yml` Lines 10–13, 49–52, 168)
- **`wood-app-db`** (`POSTGRES_DB:-wood-app-db`):
  - Used by `api` (`ConnectionStrings__WoodAppContextConnection` AND `ConnectionStrings__MasterConnection`) and `admin-api` (`ConnectionStrings__MasterConnection`).
  - Contains all tenant schemas (`tenant_*`) **and** the master registry table `public.bo_tbl_enterprise` (`[VERIFIED]` per `docker-compose.yml:49,52,168` and `ELANCE_INFRASTRUCTURE_MASTER_DOSSIER.md:114-151`).
- **`app-db-bo`** (`APP_DB:-app-db-bo`):
  - Separate database on the same Postgres instance used by `ConnectionStrings__AppContextConnection` (`docker-compose.yml:50`). **Not** the tenant ERP data target for D1/D8.
- **Healthcheck Confirmation (`docker-compose.yml:28`):** `pg_isready -U postgres -d wood-app-db` confirms user `postgres` and database `wood-app-db`.

---

## 3. Audit Procedure Verification (Revision 1.4 Section 6.2)

### 3.1 Audit 1 (D1) — Historical `tbl_merchandise` Flags & Schema Drift (`L710–800`) `[VERIFIED]`
- **Scope:** Iterates all schemas in `information_schema.schemata` matching `schema_name LIKE 'tenant_%' OR schema_name = 'public'`.
- **Schema-Drift Safety:** Checks existence of `tbl_merchandise`, `isinvoicible`, `allownegativstock`, and `isdeleted` in `information_schema` before running dynamic SQL.
  - Missing `tbl_merchandise` → emits `[D1 AUDIT] Schema=... | SKIPPED` and continues.
  - Missing `isinvoicible` or `allownegativstock` → emits `[D1 AUDIT] INCOMPLETE SCHEMA` and skips dynamic SQL without aborting.
  - Missing `isdeleted` → labels count `TotalRows_DeletionStatusUnknown` rather than `ActiveTotal`.
- **Outputs:** Aggregated counts only (`ActiveTotal` or `TotalRows_DeletionStatusUnknown`, `isinvoicible` `nullable`/`T`/`F`/`NULL`, `allownegativstock` `nullable`/`T`/`F`/`NULL`).
- **PII / Credential Safety:** **100% PII-free.** No customer names, product labels, prices, emails, phones, or credentials are queried.
- **Data Mutation Safety:** Strictly `SELECT` + `RAISE NOTICE` inside `READ ONLY` transaction. Never alters `FALSE` or `NULL` values.

### 3.2 Audit 2 (D8) — Multi-Tenant Grouped Invoicing, Directionality & Proxies (`L818–1033`) `[VERIFIED]`
- **Scope:** Dynamically checks `public.bo_tbl_enterprise` (`"SchemaName"`, `"IsActive"`) in `information_schema.columns`; when present, scans `public` + all active registered `tenant_%` schemas (note: we should also capture an inventory of inactive `tenant_%` schemas separately so coverage explicitly distinguishes active vs inactive/excluded schemas!).
- **Exhaustive Schema Guards:** Verifies all **4 required tables** and all **16 referenced columns** before executing dynamic SQL on any schema (`tbl_document`: 8 cols; `tbl_document_document_relationship`: 2 cols; `tbl_document_merchandise`: 4 cols; `tbl_payments`: 2 cols). Missing tables/columns emit `[D8 AUDIT] INCOMPLETE SCHEMA` and skip only that schema.
- **Anti-Cartesian Guarantee:** `link_agg` aggregates relationship stats per `inv_id` independently; `line_agg` aggregates `tbl_document_merchandise` totals per `documentid` independently; `inv_combined` joins `link_agg LEFT JOIN line_agg` strictly **1:1**.
- **Bidirectional Link Coverage:** Captures both `canonical` (`Parent = Invoice 6, Child = BL 5`) and legacy `inverted` (`Parent = BL 5, Child = Invoice 6`).
- **PII / Credential Safety:** **100% PII-free.** Outputs strictly numeric aggregates per schema; never selects `ConnectionString`, counterpart names, emails, phones, or document numbers.

### 3.3 Additive Metric Alignment Option (For Stakeholder Confirmation)
As noted in [ACYA_MERCHANDISE_INVOICING_GATE_1_READ_ONLY_AUDIT_REPORT.md](ACYA_MERCHANDISE_INVOICING_GATE_1_READ_ONLY_AUDIT_REPORT.md) Section 8, Revision 1.4's verbatim SQL blocks omit four helpful overview counters requested in the GATE 1 brief:
1. **D1 Companion Counter:** Total `tbl_merchandise` rows (including soft-deleted rows) alongside `ActiveTotal` when `isdeleted` exists.
2. **D8 Companion Counters:** Per-schema count of total non-deleted BL documents (`type = 5`), total non-deleted customer invoices (`type = 6`), and count of BLs linked to `> 1` distinct non-deleted invoice (detecting any pre-existing multi-invoice BLs).
3. **Registry Coverage Counter (Non-PII):** `SELECT "SchemaName", "IsActive", "Status" FROM public.bo_tbl_enterprise ORDER BY "SchemaName";` (explicitly excluding `"Name"`, `"Email"`, `"Phone"`, `"ConnectionString"` — zero PII/secrets) so the report accounts for 100% of active vs inactive tenant schemas.

> **Recommendation:** Execute the **exact verbatim Revision 1.4 D1 and D8 SQL blocks** in their own dedicated transactions, AND execute the three tiny read-only companion aggregate checks above in a third read-only transaction (subject to stakeholder confirmation).

---

## 4. Exact Prepared Execution Plan (DO NOT EXECUTE UNTIL AUTHORIZED)

> **STRICT SAFEGUARD:** Do **NOT** execute any command below until the stakeholder formally closes GATE 0 and explicitly authorizes GATE 1 execution.

### Step 1 — Independent Read-Only Preflight & Schema Inventory Transaction
```bash
sudo -n docker exec -i 8cdff3364501_wood-app-postgres psql -U postgres -d wood-app-db -v ON_ERROR_STOP=1 <<'SQL'
SET default_transaction_read_only = on;
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '120s';
SET LOCAL lock_timeout = '5s';

SHOW transaction_read_only;

SELECT current_database() AS target_db, current_user AS db_user, now() AT TIME ZONE 'UTC' AS audit_utc;

SELECT schema_name
FROM information_schema.schemata
WHERE schema_name LIKE 'tenant_%' OR schema_name = 'public'
ORDER BY schema_name;

-- Non-PII tenant activation status (strictly excludes Name, Email, Phone, ConnectionString)
SELECT "SchemaName", "IsActive", "Status"
FROM public.bo_tbl_enterprise
ORDER BY "SchemaName";

ROLLBACK;
SQL
```

### Step 2 — Independent Read-Only Transaction for Audit 1 (D1)
```bash
sudo -n docker exec -i 8cdff3364501_wood-app-postgres psql -U postgres -d wood-app-db -v ON_ERROR_STOP=1 <<'SQL'
SET default_transaction_read_only = on;
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '120s';
SET LOCAL lock_timeout = '5s';

SHOW transaction_read_only;

-- Execute exact verbatim Revision 1.4 Section 6.2 Audit 1 (D1) DO $$ ... END $$; block (L710-800)

ROLLBACK;
SQL
```

### Step 3 — Independent Read-Only Transaction for Audit 2 (D8)
```bash
sudo -n docker exec -i 8cdff3364501_wood-app-postgres psql -U postgres -d wood-app-db -v ON_ERROR_STOP=1 <<'SQL'
SET default_transaction_read_only = on;
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '120s';
SET LOCAL lock_timeout = '5s';

SHOW transaction_read_only;

-- Execute exact verbatim Revision 1.4 Section 6.2 Audit 2 (D8) DO $$ ... END $$; block (L818-1033)

ROLLBACK;
SQL
```

### Step 4 — Optional Approved Companion Aggregates (Read-Only Transaction)
- Only if approved by stakeholder: compute per-schema total `tbl_merchandise` count (active + deleted), total active BL count (`type = 5`), total active customer invoice count (`type = 6`), and BLs linked to `> 1` active customer invoice (using the same column-guarded schema loop inside `BEGIN TRANSACTION READ ONLY; ... ROLLBACK;`).

### Built-In Abort Conditions
Execution MUST abort immediately if:
1. `SHOW transaction_read_only;` does not return `on`.
2. `current_database()` does not return `wood-app-db`.
3. Any query attempts a write operation (engine will reject immediately under `READ ONLY`).
4. Any unexpected schema error occurs outside the documented `INCOMPLETE SCHEMA` guards.

---

## 5. Verification Status Summary

- **Technical Readiness:** **PASS (100% Ready)**
- **Database Connections Opened in This Session:** `0`
- **SQL Queries Executed in This Session:** `0`
- **Remaining Prerequisites to Execute GATE 1:**
  1. Stakeholder approval of [ACYA_GATE_0_CLOSURE_PROPOSAL.md](ACYA_GATE_0_CLOSURE_PROPOSAL.md) (formal GATE 0 sign-off).
  2. Explicit stakeholder authorization to execute Steps 1–3 (and optionally Step 4) against `8cdff3364501_wood-app-postgres` / `wood-app-db`.

---

*End of GATE 1 Execution Readiness Report — Zero PostgreSQL connections opened. Awaiting explicit stakeholder authorization.*
