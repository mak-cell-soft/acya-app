# ACYA — Backup Reliability Test Coverage Audit & Test Matrix (Phase A5)

**Phase:** Phase A — Production Read-Only Audit  
**Date:** `2026-12-14`  
**Audited Suite:** `/opt/acya-backup/tests/` (`test_backup_runner.py`, `test_backup_history.py`, `test_tenant_restore.py`)

---

## 1. Existing Test Suite Audit

Running `PYTHONPATH=/opt/acya-backup/lib python3 -m unittest discover -s /opt/acya-backup/tests -v` reports **44 tests** (`41 pass`, `3 stale pre-go-live assertions`):

### Existing Coverage in `test_backup_runner.py`
| Test Class | Count | What It Covers | Gaps Identified |
| :--- | :-: | :--- | :--- |
| `TestConfigAndRedaction` | 4 | Production config schema, append-only template, `testMode=false` guard, secret redaction | Still asserts pre-go-live defaults in `TestPhase11B1RegressionSuite` |
| `TestTenantCoverageLogic` | 3 | `test_complete_16_tenant_coverage`, `test_missing_catalog_schema_detected`, `test_missing_from_full_dump_detected` | **No tests** for Pending signups, orphan schemas, deactivated/expired/archived tenants, legitimate deletion delta, unexplained drop, zero tenants, duplicate/invalid schema names, or mid-run races |
| `TestLockEvaluationAndForbiddenCommands` | 4 | Oct 13 stale shared locks, stale exclusive block, active shared block, `FORBIDDEN_SUBCOMMANDS` | Good coverage |
| `TestManifestAndSecretIsolation` | 1 | Rejects secret inside staging; validates manifest SHA-256 | Missing manifest corruption / truncated dump tests |
| `TestEndToEndDisposableRepository` | 1 | End-to-end backup & verification against disposable local Restic repo | Uses mocked/disposable staging; no live PostgreSQL snapshot consistency test |
| `TestPhase11B1RegressionSuite` | 7 | PID reuse, active exclusive lock, CLI lock inspection, Restic version, write gate, no `unlock` anywhere, timer disabled | **3 stale tests fail in production** because they assert `repositoryWritesAuthorized == false` and `acya-backup-runner.timer == disabled` (pre-Nov-6 go-live gate assertions) |

### Test Framework Capabilities
- Uses Python 3.13 stdlib `unittest` (zero external dependencies — ideal for minimal production footprint).
- Pure functions (`evaluate_coverage`, `evaluate_locks`, `verify_manifest`) are trivially unit-testable in milliseconds.
- Isolated PostgreSQL integration tests are feasible using the existing dedicated test container `acya-restore-test-pg` (or an ephemeral `postgres:15-alpine` container in CI/staging — never against live `8cdff3364501_wood-app-postgres`).

---

## 2. Proposed Comprehensive Test Matrix

| ID | Test Case | Category | Setup / Input | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **TC-01** | New `Pending` tenant without schema | Unit (`evaluate_coverage`) | 15 provisioned + 1 `Pending` (`IsActive=False`, `ActivatedAt=None`, not in catalog) | **PASS** (`status="complete"`), `warnings=["pending_unprovisioned_tenant"]`, `pendingUnprovisionedSchemas=["tenant_new"]`, `registryCount=16`, `provisionedCount=15` |
| **TC-02** | `Pending` tenant WITH existing schema | Unit (`evaluate_coverage`) | 15 provisioned + 1 `Pending` whose schema IS in catalog, dumped, and in full dump | **PASS** (`status="complete"`), `pendingUnprovisionedSchemas=[]`, schema included in `schemas` & `dumpedCount=16` |
| **TC-03** | `Pending` tenant WITH schema NOT dumped | Unit (`evaluate_coverage`) | Same as TC-02, but schema missing from `dumped_schemas` | **FAIL** (`status="incomplete"`, `tenant_dump_missing`) |
| **TC-04** | Activated tenant (`Active` / `Trial`) with schema | Unit (`evaluate_coverage`) | `Status="Active"` or `"Trial"`, `ActivatedAt` set, schema in catalog + dumps | **PASS** (`status="complete"`, `problems=[]`) |
| **TC-05** | Activated tenant WITHOUT schema | Unit (`evaluate_coverage`) | `Status="Active"`, `ActivatedAt` set, schema absent from catalog | **FAIL** (`status="incomplete"`, `registry_schema_missing`, exit `21`) |
| **TC-06** | `Pending` tenant with `IsActive=True` or `ActivatedAt` set, missing schema | Unit (`evaluate_coverage`) | Inconsistent `Pending` row that was previously activated, schema absent | **FAIL** (`status="incomplete"`, `registry_schema_missing`) |
| **TC-07** | Deactivated tenant (`Suspended` / `Expired` / `Archived`) with schema retained | Unit (`evaluate_coverage`) | `IsActive=False`, `ActivatedAt` set, schema present in catalog + dumps | **PASS** (`status="complete"`, schema MUST be in `schemas` & `dumpedCount`) |
| **TC-08** | Deactivated tenant (`Suspended` / `Expired`) with missing schema | Unit (`evaluate_coverage`) | `IsActive=False`, `ActivatedAt` set, schema absent from catalog | **FAIL** (`status="incomplete"`, `registry_schema_missing`) — never silently skipped |
| **TC-09** | Legitimate permanent tenant deletion (with audit log) | Unit + Integration | Previous run had 16 schemas; current has 15; `bo_tbl_master_audit_logs` has `Action='Tenant Deleted'` for removed schema; `minTenantCount=1` | **PASS** (`status="complete"`, `authorizedDeletions=["tenant_stramica"]`) |
| **TC-10** | Unexplained tenant disappearance (NO audit log) | Unit + Integration | Previous run had 15 schemas; current has 14; NO `Tenant Deleted` audit entry | **FAIL** (or configurable P1 alert: `unexplained_tenant_disappearance`) |
| **TC-11** | Orphan PostgreSQL schema present | Unit (`evaluate_coverage`) | 15 registry rows + 16 catalog schemas (`tenant_orphan` dumped & in full dump) | **PASS with warning** (`orphan_tenant_schema`, `orphanSchemas=["tenant_orphan"]`, `dumpedCount=16` — never excluded) |
| **TC-12** | Orphan PostgreSQL schema NOT dumped | Unit (`evaluate_coverage`) | Same as TC-11, but `tenant_orphan` missing from `dumped_schemas` | **FAIL** (`tenant_dump_missing`) |
| **TC-13** | Registry / schema naming mismatch | Unit (`evaluate_coverage`) | `Slug="foo-bar"`, `SchemaName="tenant_baz"` | **PASS with warning** (`slug_schema_naming_mismatch`) if valid schema name; **FAIL** (`invalid_schema_name`) if regex fails |
| **TC-14** | Duplicate schema in registry | Unit (`evaluate_coverage`) | Two rows sharing `SchemaName="tenant_dup"` | **FAIL** (`duplicate_schema_in_registry`) |
| **TC-15** | Zero provisioned tenants | Unit (`evaluate_coverage`) | Empty registry (`0` provisioned) with `minTenantCount=1` | **FAIL** (`registry_below_minimum`) — protects against catastrophic truncation |
| **TC-16** | Tenant added concurrently during backup | Integration (PG 15 snapshot) | Start synchronized snapshot (`pg_export_snapshot`), create new schema + registry row in second connection, complete dumps | **PASS** — full dump, registry, catalog, and per-tenant dumps match exact snapshot without `tenant_absent_from_full_dump` |
| **TC-17** | Tenant deleted concurrently during backup | Integration (PG 15 snapshot) | Start synchronized snapshot, run `DROP SCHEMA CASCADE` + `DELETE` in second connection | **PASS** (or retryable `DATABASE_EXPORT` if lock timeout, never false `registry_schema_missing`) |
| **TC-18** | Manifest SHA-256 inconsistency / tampered dump | Unit (`manifest.py` / `restic.py`) | Alter 1 byte of staged dump or `manifest.txt` digest mismatch on verification | **FAIL** (`ExitCode.MANIFEST = 40` or `ExitCode.VERIFICATION = 70`) |
| **TC-19** | Prometheus `.prom` textfile atomic emission | Unit (`telemetry.py` / `metrics.py`) | Run finishes with `success` and `failed` (`exit 21`); verify `.prom` syntax, gauges, atomic replace, and failure tolerance if metrics dir unavailable | **PASS** — valid OpenMetrics/Prometheus format; backup NEVER fails even if metrics write fails |
| **TC-20** | Stale Phase 11B.1 pre-go-live tests refactored | Regression | Split pre-go-live assertions into mock/config-unit tests instead of reading live `/etc/systemd` & live `backup.json` | **PASS** (`100%` green test suite on production host) |
