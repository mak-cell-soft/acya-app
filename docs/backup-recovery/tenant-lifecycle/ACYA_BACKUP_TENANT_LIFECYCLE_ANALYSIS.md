# ACYA — Multi-Tenant Lifecycle Analysis for Backup Coverage (Phase A3)

**Phase:** Phase A — Production Read-Only Audit  
**Date:** `2026-12-14`  
**Scope:** `public.bo_tbl_enterprise`, `public.bo_tbl_master_audit_logs`, `bo-acya-app` Backoffice API, and `/opt/acya-backup/lib/acya_backup/postgres.py` + `pipeline.py`

---

## 1. Verified Production Database Schema & State

### `public.bo_tbl_enterprise` Lifecycle Columns
Directly inspected via `\d public.bo_tbl_enterprise` in `8cdff3364501_wood-app-postgres`:

| Column | Type | Nullable / Default | Lifecycle Role |
| :--- | :--- | :--- | :--- |
| `Id` | `bigint` (PK) | `NOT NULL` | Monotonic tenant identifier |
| `Slug` | `varchar(100)` (UNIQUE) | `NOT NULL` | URL subdomain slug (e.g. `echo-sound`) |
| `SchemaName` | `varchar(100)` (UNIQUE) | `NOT NULL` | Target PostgreSQL schema (`tenant_<slug_underscored>`) |
| `IsActive` | `boolean` | `DEFAULT false` | Runtime login/access toggle (`true` for `Active`/`Trial`, `false` for `Pending`/`Suspended`/`Expired`) |
| `Status` | `varchar(50)` | `DEFAULT 'Pending'` | Backoffice `TenantStatus` enum string |
| `Plan` | `varchar(50)` | `DEFAULT 'Trial'` | Subscription plan (`Trial`, `Starter`, `Pro`, etc.) |
| `CreatedAt` | `timestamptz` | `DEFAULT now()` | Registration timestamp |
| `ActivatedAt` | `timestamptz` | `NULL` | Timestamp of first activation; **`NULL` iff never activated/provisioned** |

*Note:* `public.bo_tbl_enterprise` has **no `IsDeleted` or `DeletedAt` column** — permanent deletion hard-deletes the row and records an audit trail entry in `public.bo_tbl_master_audit_logs` with `TenantId = NULL` and `Action = 'Tenant Deleted'`.

### `TenantStatus` Enum (`ms.admin.api.acya.common/Enums/TenantStatus.cs`)
| Enum Value | Int | Observed in PROD (`2026-12-14`) | `IsActive` | `ActivatedAt` | Schema Expected? |
| :--- | :-: | :-: | :-: | :-: | :-: |
| `Pending` | `0` | `1` (`echo-sound`) | `false` | `NULL` | **No** (until provisioned) |
| `Active` | `1` | `4` | `true` | `NOT NULL` | **YES (Mandatory)** |
| `Trial` | `2` | `3` | `true` | `NOT NULL` | **YES (Mandatory)** |
| `Suspended` | `3` | `1` | `false` | `NOT NULL` | **YES (Mandatory)** |
| `Expired` | `4` | `7` | `false` | `NOT NULL` | **YES (Mandatory)** |
| `Archived` | `5` | `0` | `false` | `NOT NULL` | **YES if schema exists** (never silently skip) |
| `Deleted` | `6` | `0` | `false` | `NOT NULL` | **No** (unless schema still exists -> orphan/dump) |

---

## 2. Backoffice Lifecycle Operations (Verified in C# Source)

1. **Self-Signup / Pending Registration (`EnterpriseController.Create`):**
   - Inserts row into `public.bo_tbl_enterprise` with `Status = 'Pending'`, `IsActive = false`, `ActivatedAt = NULL`, and pre-computed `SchemaName = tenant_<slug>`.
   - Does **not** create the PostgreSQL schema yet.
2. **Provisioning & Activation (`ProvisioningController.Provision` / `EnterpriseController.Activate` / `TenantProvisioningService.ProvisionTenantAsync`):**
   - Creates schema `tenant_<slug>`, runs baseline migration (`full_migration.sql`), seeds admin user, and sets `IsActive = true`, `Status = Active|Trial`, `ActivatedAt = DateTime.UtcNow`.
3. **Suspension / Expiration (`EnterpriseController.Suspend` / Subscription Scheduler):**
   - Sets `IsActive = false`, `Status = Suspended|Expired`.
   - **Retains the PostgreSQL schema and all tenant data intact.**
4. **Permanent Deletion (`EnterpriseController.Delete` -> `TenantProvisioningService.DeprovisionTenantAsync`):**
   - **Step 1:** Executes `DROP SCHEMA IF EXISTS "<SchemaName>" CASCADE;` on a standalone `NpgsqlConnection`.
   - **Step 2:** Deletes local welcome email / `/app/backups/backup_<slug>_*.dump` files.
   - **Step 3:** Inserts `MasterAuditLog` (`Action = "Tenant Deleted"`, `TenantId = null`, `Details = "Tenant '...' (Slug: ..., Schema: ...) deleted permanently."`).
   - **Step 4:** Hard-deletes the row from `public.bo_tbl_enterprise` via `_enterpriseRepository.DeleteAsync(enterprise)`.
   - **Critical Observation:** Steps 1 and 4 are **not wrapped in a single database transaction**. Between Step 1 and Step 4, the row still exists in `bo_tbl_enterprise` while the schema has already been dropped.

---

## 3. Scenario-by-Scenario Analysis (Scenarios A–G)

### Scenario A — New Tenant Signup (`Pending`, Unprovisioned)
- **State:** Row exists in `bo_tbl_enterprise` with `Status = 'Pending'`, `IsActive = false`, `ActivatedAt IS NULL`; schema absent from `information_schema.schemata`.
- **Policy:** Must **NOT** fail backup. Classify as `pendingUnprovisionedSchemas` and emit non-blocking warning `pending_unprovisioned_tenant`. Include the row in `tenant-registry.json` metadata.
- **Edge Case:** If a `Pending` row *does* already have a schema in `information_schema.schemata` (e.g. partial provisioning or admin pre-provisioning), **it MUST be dumped and verified** in both per-tenant and full dumps.

### Scenario B — Tenant Activation
- **State:** `Status IN ('Active', 'Trial')` or `ActivatedAt IS NOT NULL` or `IsActive = true`.
- **Policy:** Schema becomes **strictly mandatory**. Must exist in `information_schema.schemata`, must produce a validated per-tenant `.dump` TOC, and must appear in `wood-app-db.full.dump` TOC. Absence is a **CRITICAL** failure (`exit 21`, `registry_schema_missing`).

### Scenario C — Tenant Deactivation (`Suspended` / `Expired` / `Archived`)
- **State:** `IsActive = false`, `ActivatedAt IS NOT NULL`, `Status IN ('Suspended', 'Expired', 'Archived')`, schema still present in PostgreSQL.
- **Policy:** **Mandatory full backup coverage.** Deactivated/expired tenants often reactivate later or require legal/accounting data retention. Never exclude a tenant schema based on `IsActive = false`.

### Scenario D — Permanent Tenant Deletion
- **State:** Schema dropped via `DROP SCHEMA CASCADE`, audit entry written (`Action = 'Tenant Deleted'`), row deleted from `bo_tbl_enterprise`.
- **Policy:** Must **NOT** trigger a false `registry_below_minimum` failure.
- **Recommended Safeguard:**
  - Keep `guards.minTenantCount` as a low **catastrophic safety floor** (e.g., `1`, preventing empty-database backup from passing).
  - Compare current `provisioned_schemas` against `last-success.json` (`previous_schemas`). For any schema in `previous_schemas - current_schemas`:
    - Query `public.bo_tbl_master_audit_logs` for `Action = 'Tenant Deleted'` referencing that `SchemaName` since `last_success.startedAt`.
    - If an audit record confirms authorized deletion -> log `authorized_tenant_deletion` (info/metric) and **PASS**.
    - If **no** audit record exists -> classify as `unexplained_tenant_disappearance` (configurable: **WARNING + P1 Alert** or **FAIL** depending on strictness policy — recommended: **FAIL** unless explicitly overridden, or **P1 Alert** if manual DBA drops occur).

### Scenario E — Provisioned Tenant with Missing Schema
- **State:** Row in `bo_tbl_enterprise` is provisioned (`Status != 'Pending'` or `IsActive = true` or `ActivatedAt IS NOT NULL`), but `SchemaName` is absent from `information_schema.schemata`.
- **Policy:** **CRITICAL HARD FAILURE (`exit 21`, `registry_schema_missing`)**. Backup must abort and trigger immediate P1 alert.

### Scenario F — Orphan PostgreSQL Schema
- **State:** Schema matching `tenant_%` exists in `information_schema.schemata` with no matching row in `public.bo_tbl_enterprise`.
- **Possible Causes:** Partial deletion failure, manual DBA clone/restore, or uncleaned test schema.
- **Policy:** **Never silently exclude.** Current runner behavior is correct and must be preserved:
  1. Always dump every catalog `tenant_*` schema (`expected_dumps = (provisioned & catalog) | orphans`).
  2. Verify its presence in both per-tenant dump and `wood-app-db.full.dump`.
  3. Emit `orphan_tenant_schema` warning and expose `acya_backup_orphan_schemas` metric for operator investigation.

### Scenario G — Race Conditions During Backup (Provision / Deletion Mid-Run)
- **Current Vulnerability (`pipeline.py` lines 425–475):**
  1. `pg_dump wood-app-db` (`full_dump`) runs at $T_1$.
  2. `REGISTRY_SQL` runs at $T_2 > T_1$.
  3. `TENANT_SCHEMAS_SQL` runs at $T_3 > T_2$.
  4. Per-tenant `pg_dump --schema=<s>` runs sequentially at $T_4 \dots T_{4+n}$.
- **Failure Modes:**
  - **Tenant provisioned between $T_1$ and $T_2$:** Present in `registry` and `catalog`, absent from `full_dump` -> false `tenant_absent_from_full_dump` (`exit 21`).
  - **Tenant deleted between $T_2$ and $T_4$ (or mid-`EnterpriseController.Delete`):** Present in `registry`, dropped before `TENANT_SCHEMAS_SQL` or before `pg_dump --schema` -> false `registry_schema_missing` or `tenant_dump_toc_missing_schema` (`exit 21`).
- **Recommended Fix (PostgreSQL Synchronized Snapshot):**
  1. Open a single read-only `REPEATABLE READ` transaction on `wood-app-db` and call `SELECT pg_export_snapshot();` (supported natively in PostgreSQL 15).
  2. Inside that **exact same transaction**, execute a single combined SQL query returning both `bo_tbl_enterprise` and `information_schema.schemata` (`tenant_%`) — guaranteeing 100% atomic registry/catalog consistency.
  3. Pass `--snapshot=<snapshot_id>` to `pg_dump wood-app-db` (full dump) AND to every per-tenant `pg_dump --schema=<s>` while holding the read-only transaction open (~10 seconds total).
  4. Close the transaction once Stage 5 finishes.
  - **Result:** Full dump, registry JSON, catalog schema list, and all 15+ per-tenant dumps are guaranteed to reflect the **exact same MVCC point-in-time snapshot**, completely eliminating mid-backup add/delete race conditions!
  - *Note on `DROP SCHEMA` lock:* A `REPEATABLE READ` snapshot holds `ACCESS SHARE` only on tables it reads; if `DROP SCHEMA` runs concurrently, PostgreSQL queues DDL cleanly or if a rare serialization/lock error occurs, `ExitCode.DATABASE_EXPORT (20)` is already retryable by systemd (`RestartSec=5min`).
