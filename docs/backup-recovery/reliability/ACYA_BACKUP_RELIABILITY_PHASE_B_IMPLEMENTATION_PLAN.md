# ACYA — Backup Reliability Hardening: Phase B Implementation Plan

**Phase:** Phase B Blueprint (Produced during Phase A — **NOT YET EXECUTED**)  
**Prerequisite:** Explicit user approval to proceed from Phase A to Phase B  
**Target Environment:** Production VPS (`51.210.10.108`) + Optional Monitoring Rules on Admin VPS (`monitor.acya.site`)  
**Date:** `2026-12-14`

---

## 1. Scope

Phase B implements the hardening improvements identified in Phase A in **4 incremental, independently testable workstreams**:

1. **WS-1: Lifecycle-Aware Tenant Coverage & Audit-Reconciled Delta Check** (eliminates false failures on legitimate tenant deletions and pending signups while strengthening unexplained-drop detection).
2. **WS-2: Synchronized PostgreSQL Snapshot Consistency (`pg_export_snapshot`)** (eliminates mid-backup add/delete race conditions between `wood-app-db.full.dump`, `bo_tbl_enterprise`, `information_schema.schemata`, and per-tenant `.dump` files).
3. **WS-3: Comprehensive Unit, Integration & Regression Test Suite** (implements TC-01 through TC-20 from `ACYA_BACKUP_RELIABILITY_TEST_MATRIX.md` and fixes the 3 stale pre-go-live assertions).
4. **WS-4: Decoupled Prometheus Textfile Collector Metrics** (adds atomic `.prom` metric emission on PROD + `--collector.textfile.directory` on `node_exporter.service`, plus Prometheus alert rule templates for `monitor.acya.site`).

### Explicit Out-of-Scope (Preserved Invariants)
- No changes to Restic repository encryption, path, SFTP keys, or `FORBIDDEN_SUBCOMMANDS`.
- No execution of `restic unlock`, `restic forget`, or `restic prune` during Phase B.
- No modifications to PostgreSQL application schemas or live tenant data.
- No restarts of production application containers (`elance-app-*`, `admin-elance-*`, `8cdff3364501_wood-app-postgres`, `postgres-n8n`, `n8n`).

---

## 2. Files to Modify / Create

| Workstream | File Path | Action | Purpose |
| :--- | :--- | :--- | :--- |
| WS-1 | `/opt/acya-backup/config/backup.json` | Modify | Set `guards.minTenantCount` to catastrophic safety floor (`1`), add optional `guards.reconcileDeletionsWithAuditLog: true` |
| WS-1 | `/opt/acya-backup/lib/acya_backup/config.py` | Modify | Parse optional `reconcileDeletionsWithAuditLog` (default `true`) and optional `metrics.textfilePath` |
| WS-1 | `/opt/acya-backup/lib/acya_backup/postgres.py` | Modify | Add `DELETED_TENANTS_AUDIT_SQL`, lifecycle classification helper (`classify_tenant()`), and audit-reconciled delta evaluation against `last-success.json` |
| WS-2 | `/opt/acya-backup/lib/acya_backup/postgres.py` & `pipeline.py` | Modify | Add `SynchronizedSnapshot` context manager using `BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY; SELECT pg_export_snapshot();` + combined inventory query + `pg_dump --snapshot=<id>` for full and per-tenant dumps |
| WS-3 | `/opt/acya-backup/tests/test_backup_runner.py` | Modify | Add TC-01..TC-19 unit/regression tests and refactor the 3 stale pre-go-live tests to use fixture configs instead of live host state |
| WS-4 | `/opt/acya-backup/lib/acya_backup/metrics.py` | Create | Atomic Prometheus textfile writer (best-effort, fail-safe: never fails a backup run) |
| WS-4 | `/opt/acya-backup/lib/acya_backup/pipeline.py` | Modify | Invoke `write_backup_metrics()` in `finally:` block after terminal state persistence (`full` mode only) |
| WS-4 | `/etc/systemd/system/acya-backup-runner.service` | Modify | Add `/var/lib/node_exporter/textfile_collector` to `ReadWritePaths=` |
| WS-4 | `/etc/systemd/system/node_exporter.service.d/10-wireguard-wg1.conf` | Modify | Append `--collector.textfile.directory=/var/lib/node_exporter/textfile_collector` |

---

## 3. Proposed Code Changes (Summary)

### WS-1: Lifecycle Classification & Audit Reconciliation (`postgres.py`)
- **`classify_tenant(row, catalog_set)`:**
  - `Pending` + `not IsActive` + `not ActivatedAt` + `schema not in catalog_set` -> `pending_unprovisioned` (non-blocking warning).
  - `Deleted` + `schema not in catalog_set` -> `deleted_unprovisioned` (ignored).
  - All other rows (`Active`, `Trial`, `Suspended`, `Expired`, `Archived`, or any row whose schema exists in `catalog_set`) -> `provisioned_mandatory`.
- **Delta Check vs. `last-success.json`:**
  - Compute `disappeared = previous_provisioned_schemas - current_provisioned_schemas`.
  - If `disappeared` is non-empty and `reconcileDeletionsWithAuditLog` is enabled, query `public.bo_tbl_master_audit_logs` where `Action = 'Tenant Deleted'` and `Timestamp >= last_success_started_at`.
  - Match each disappeared schema against the audit `Details` (`Schema: <schema_name>`):
    - Matched -> record in `authorizedDeletions` (PASS).
    - Unmatched -> record in `unexplainedDisappearances` and fail with `unexplained_tenant_disappearance` (exit `21`), preventing silent unauthorized schema loss even with `minTenantCount = 1`.

### WS-2: Synchronized PostgreSQL Snapshot (`postgres.py` + `pipeline.py`)
- Open a single background `psql` session inside `8cdff3364501_wood-app-postgres` holding a `REPEATABLE READ READ ONLY` transaction:
  ```sql
  BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
  SELECT pg_export_snapshot();
  -- Atomically fetch registry + tenant_* catalog schemas in the exact same snapshot
  ```
- Pass `--snapshot=<exported_id>` to `pg_dump` for `wood-app-db.full.dump` AND for every per-tenant `pg_dump --schema=<schema>`.
- Commit/close the read-only session immediately after per-tenant dumps finish (~10s total hold time).
- **Fallback:** If `pg_export_snapshot()` is unavailable in a mocked/unit context, fall back cleanly to standard dump mode.

### WS-4: Fail-Safe Textfile Metrics (`metrics.py`)
- Write all `acya_backup_*` gauges to a temporary file `.acya_backup.prom.<pid>` in `/var/lib/node_exporter/textfile_collector/`, `fsync`, `chmod 0o644`, and `os.replace()` to `acya_backup.prom`.
- Track `consecutive_failures` by reading previous `last-run.json` or `telemetry.jsonl`.
- Wrap the entire emission in `try/except Exception as exc: logger.warn(f"metrics emission failed: {exc}")` so monitoring never impacts backup exit status.

---

## 4. Database Dependencies

- **Schema changes required:** **NONE.**
- **Read-only queries used:**
  - `public.bo_tbl_enterprise` (existing)
  - `information_schema.schemata` (existing)
  - `public.bo_tbl_master_audit_logs` (existing, read-only query filtered by `Action = 'Tenant Deleted'` and `Timestamp >= <last_success_ts>`)
  - `pg_export_snapshot()` (built-in PostgreSQL 15 function, requires no DDL or extensions)

---

## 5. Testing Strategy

1. **Unit Tests (`test_backup_runner.py`):** Execute all 20 test cases (TC-01..TC-20) via `PYTHONPATH=/opt/acya-backup/lib python3 -m unittest discover -s /opt/acya-backup/tests -v` — must achieve **100% pass (0 failures, 0 errors)**.
2. **Isolated PostgreSQL Integration Test:** Run synchronized snapshot race tests (TC-16, TC-17) against the dedicated non-production test container `acya-restore-test-pg` using temporary test schemas/tables, then clean up completely.
3. **Preflight Dry Run on PROD:** Execute `/opt/acya-backup/bin/acya-backup-runner --config /opt/acya-backup/config/backup.json --mode preflight --trigger phase-b-validation` (read-only against PROD DB & Restic).
4. **Controlled Full Backup & Isolated Restore Verification:** Execute one controlled run via `sudo systemctl start acya-backup-runner.service`, verify new snapshot (`restic snapshots --no-lock --latest 5`, isolated restore + SHA-256 + `pg_restore --list`), and verify `curl -s http://10.10.0.2:9100/metrics | grep acya_backup_`.

---

## 6. Rollback Strategy

Every modified file is backed up with a UTC timestamp (`*.bak.<TS>`) prior to editing:
1. Restore `/opt/acya-backup/config/backup.json`, `/opt/acya-backup/lib/acya_backup/*.py`, and `/etc/systemd/system/acya-backup-runner.service` + `node_exporter.service.d/10-wireguard-wg1.conf` from their `.bak.<TS>` copies.
2. Run `sudo systemctl daemon-reload` and `sudo systemctl restart node_exporter.service`.
3. Remove `/opt/acya-backup/lib/acya_backup/metrics.py` if newly added.
4. Validate with `--mode preflight` (`exit_code=0`).
5. Zero database or Restic rollback is ever needed because Phase B performs zero DB schema writes and zero destructive Restic operations.

---

## 7. Production Deployment Procedure (Step-by-Step)

1. Confirm no backup is running (`systemctl is-active acya-backup-runner.service`, `pgrep -af acya-backup-runner`).
2. Create timestamped backups of all target files in `/opt/acya-backup/` and `/etc/systemd/system/`.
3. Deploy WS-1, WS-2, WS-3, and WS-4 code/config updates preserving exact ownership (`root:root`) and restrictive file modes (`0600` / `0640`).
4. Create `/var/lib/node_exporter/textfile_collector` (`root:node_exporter`, `0750`), reload systemd (`systemctl daemon-reload`), and restart **only** `node_exporter.service` (verify `http://10.10.0.2:9100/metrics` healthy).
5. Run full unit + regression test suite (`100%` pass required).
6. Run `--mode preflight` (`exit_code=0` required).
7. Run one controlled backup via `sudo systemctl start acya-backup-runner.service`.
8. Verify Restic snapshot integrity, isolated restore SHA-256 + `pg_restore --list`, `.prom` metrics output on `10.10.0.2:9100`, and `acya-backup-runner.timer` next trigger (`02:30:00 UTC`).
9. (Separate Admin VPS step, upon approval) Deploy Prometheus alert rules and Grafana panel on `monitor.acya.site`.

---

## 8. Acceptance Criteria

- [ ] `unittest discover -s /opt/acya-backup/tests` passes **100%** (0 failures, 0 errors), including all 20 matrix scenarios.
- [ ] Legitimate tenant deletion (with audit entry) and unprovisioned `Pending` signup both pass coverage without manual `backup.json` edits.
- [ ] Missing provisioned schema, unexplained tenant disappearance, and zero-tenant truncation all fail deterministically with `exit_code=21`.
- [ ] Synchronized `pg_export_snapshot()` dumps complete cleanly with consistent full-dump and per-tenant TOCs.
- [ ] `curl -s http://10.10.0.2:9100/metrics | grep '^acya_backup_'` exposes all required gauges with accurate values.
- [ ] Simulated metrics-directory failure does not fail the backup runner.
- [ ] Controlled full backup produces a verified new Restic snapshot; all historical snapshots remain untouched; `acya-backup-runner.timer` remains enabled and scheduled for `02:30:00 UTC` (`03:30 Africa/Tunis`).
