# ACYA — Backup Reliability Hardening: Phase A Production Read-Only Audit & Architecture Assessment

**Phase:** Phase A — Production Read-Only Audit & Architecture Assessment  
**Execution Mode:** STRICT READ-ONLY (Zero production modifications, zero service restarts, zero backups executed)  
**Priority:** P1 — Production Infrastructure Reliability  
**Target:** Production VPS (`vps-1d2bffb5`, `51.210.10.108`)  
**Monitoring / Backup VPS:** `51.254.216.8` (`monitor.acya.site` / `wg1` peer `10.10.0.1`)  
**Date:** `2026-12-14`

---

## 1. Executive Summary

On `2026-12-14`, an emergency recovery resolved four consecutive nightly backup failures (`2026-12-11` through `2026-12-14`, exit code `21`) caused by a legitimate permanent tenant deletion (`tenant_stramica`) colliding with a hardcoded static guard (`guards.minTenantCount: 16`) and compounded by an unprovisioned `Pending` signup (`tenant_echo_sound`).

This Phase A read-only audit evaluates the complete production backup stack (`/opt/acya-backup/`), the Backoffice multi-tenant lifecycle (`bo-acya-app`), Restic integration, test coverage, and monitoring architecture to eliminate systemic fragility without weakening any data-loss safeguard.

### Key Audit Conclusions
1. **Core backup mechanics are solid:** Stage isolation, `flock(2)` concurrency control, `ProtectSystem=strict` systemd sandboxing, `FORBIDDEN_SUBCOMMANDS` enforcement, atomic telemetry (`acya.backup.run/v1`), and post-backup read-only snapshot verification are well-engineered.
2. **Three architectural fragilities remain:**
   - **Static Tenant Floor Coupling:** `guards.minTenantCount` is a static integer representing the total historical tenant count rather than a lifecycle-aware invariant, causing legitimate tenant deletions to break nightly backups.
   - **Non-Atomic Multi-Query Inventory & Dump Race Window (Scenario G):** Stage 4 (`pg_dump wood-app-db`), Stage 5 `REGISTRY_SQL`, Stage 5 `TENANT_SCHEMAS_SQL`, and per-tenant `pg_dump --schema` each execute on separate PostgreSQL snapshots, creating a real race window during concurrent Backoffice `Provision` or `Delete` operations (especially since `EnterpriseController.Delete` executes `DROP SCHEMA CASCADE` before deleting the `bo_tbl_enterprise` row).
   - **Zero Prometheus/Alertmanager Observability on PROD:** `node_exporter` v1.12.1 already runs on `10.10.0.2:9100` over WireGuard `wg1`, but has no `--collector.textfile.directory` configured and the backup runner emits no Prometheus metrics — allowing 4 consecutive nights of failure to go unalerted.

---

## 2. Phase A1 — Production Environment Discovery

| Attribute | Verified Production Value |
| :--- | :--- |
| **Hostname / Public IP** | `vps-1d2bffb5` / `51.210.10.108/32` (`ens3`) |
| **WireGuard Interfaces** | `wg0`: `10.200.0.2/24` (peer `10.200.0.1/32`); `wg1`: `10.10.0.2/24` (peer `51.254.216.8:51821`, `10.10.0.1/32`) |
| **OS / Kernel** | Ubuntu 25.04 / Linux `6.14.0-37-generic` (`x86-64`, KVM) |
| **Timezone / Clock** | `Etc/UTC` (`+0000`), NTP active & synchronized |
| **Local Storage** | `/` `46G / 96G` (`48%`, `50–51G` free, inodes `11%`); `/tmp` `4.7M / 5.8G` (`1%`) |
| **Memory / Swap / Load** | `11Gi` RAM (`3.4Gi` used, `8.0Gi` available); `4.0Gi` swap (`383Mi` used); load `0.10, 0.12, 0.09`; uptime `158d` |
| **Docker Containers (9)** | `8cdff3364501_wood-app-postgres` (healthy, PG 15 Alpine), `postgres-n8n` (healthy, PG 15 Alpine), `elance-app-api` (healthy), `elance-app-ui`, `admin-elance-front`, `admin-elance-back`, `n8n`, `acya-restore-test-pg`, `acya-restore-n8n-pg` |
| **Execution User** | `root:root` (`UID 0`, `UMask=0077`, `ProtectSystem=strict`) |
| **Python / Restic / Exporter** | Python `3.13.3` (stdlib only — zero third-party pip deps); Restic `0.19.1` (`/usr/local/bin/restic`); `node_exporter` `1.12.1` (`/usr/local/bin/node_exporter`) |
| **Remote Backup Destination** | `sftp:backup@51.254.216.8:/data/backups/restic` (`9.9GB / 97.9GB`, `10%` capacity, `82.9GB` available; SSH restricted to SFTP-only) |

### Discovered Backup Infrastructure Inventory
- **`/opt/acya-backup/bin/`:** `acya-backup-runner`, `acya-backup-verify`, `acya-backup-lock-inspect`, `acya-backup-history`, `acya-backup-scheduler`, `acya-scheduler-daemon`, `acya-tenant-restore`
- **`/opt/acya-backup/lib/acya_backup/`:** `config.py`, `errors.py`, `history.py`, `manifest.py`, `pipeline.py`, `postgres.py`, `proc.py`, `restic.py`, `restore.py`, `scheduler.py`, `telemetry.py`
- **`/opt/acya-backup/config/`:** `backup.json` (`0600`), `backup.rest-append-only.template.json` (`0600`), `restic.excludes` (`0640`), `scheduler-secret.token` (`0600`), plus timestamped pre-remediation backups (`*.bak.20261214T091300Z`)
- **`/opt/acya-backup/state/`:** `last-run.json`, `last-success.json`, `last-preflight.json`, `last-stage-only.json`, `runner.lock`, `scheduler-config.json`, `tenant-backup-history.json`
- **`/opt/acya-backup/logs/`:** `telemetry.jsonl`, `scheduler-audit.log`, `run-<id>.log` (90-day retention)
- **`/opt/acya-backup/tests/`:** `test_backup_runner.py`, `test_backup_history.py`, `test_tenant_restore.py`
- **`/etc/acya-backup/` (`0700 root:root`):** `.restic_password` (`0600`), `acya_backup_ed25519` (`0600`), `known_hosts` (`0600`)
- **Legacy artifacts (inactive):** `/etc/systemd/system/acya-backup.timer` (disabled), `/etc/systemd/system/acya-backup.service` (disabled), `/usr/local/bin/acya-production-backup.sh`, `/usr/local/bin/acya-apply-backup-timer.sh`, and `/etc/systemd/system/acya-backup-sync.path` (active watcher on legacy `/var/lib/acya-backup-state/backup-schedule.json`, non-interfering with `acya-backup-runner`).

---

## 3. Phase A2 — Complete Backup Architecture & Execution Flow

### Systemd Orchestration
- **`acya-backup-runner.timer`** (enabled, active): triggers `acya-backup-runner.service` daily at `02:30:00 UTC` (`03:30:00 Africa/Tunis`) via drop-in `/etc/systemd/system/acya-backup-runner.timer.d/10-schedule.conf` (managed by `acya-scheduler-daemon.service` on port `9095`).
- **`acya-backup-runner.service`** (`Type=oneshot`, `TimeoutStartSec=3h`, `Restart=on-failure`, `RestartSec=5min`, `StartLimitBurst=3`):
  - `RestartPreventExitStatus=10 12 21 30 40 61 70 75 129 130 143` (retries only transient codes: `11` PREFLIGHT, `13` LOCK_CONFLICT, `20` DATABASE_EXPORT, `50` TRANSFER, `60` RESTIC_BACKUP).
  - `ExecStopPost` runs `sweep_abandoned_staging()` and `record_interrupted_previous()` defensively after SIGKILL/OOM/timeout.

### Complete 12-Stage Pipeline (`pipeline.py` / `telemetry.py`)

```text
Systemd Timer (02:30 UTC / 03:30 Africa/Tunis)
       │
       ▼
acya-backup-runner (--mode full --trigger systemd-timer)
  ├─ Acquire non-blocking flock(2) on /opt/acya-backup/state/runner.lock (exit 75 if held)
  ├─ Sweep abandoned staging dirs & write current-run.json
  ├─ Gate: require repositoryWritesAuthorized == true (exit 10 if false)
       │
       ▼
  [1] preflight            -> UID 0, binaries, credentials, >=5GiB free, resolve PG containers
       │
       ▼
  [2] repository_preflight -> SFTP + restic cat config (version 2, repo 8a269157)
       │
       ▼
  [3] lock_inspection      -> Read-only list/cat locks (allow stale shared; block active/exclusive -> exit 13)
       │
       ▼
  [4] database_export      -> Dump globals + full dumps (wood-app-db, app-db-bo, n8n_db) + verify pg_restore TOC
       │
       ▼
  [5] tenant_coverage      -> Query bo_tbl_enterprise & information_schema.schemata, dump each tenant_*,
       │                      cross-check TOC & evaluate_coverage() (exit 21 on failure)
       ▼
  [6] file_collection      -> Validate non-secret data & config sources (mobile-releases, n8n-data, compose, nginx)
       │
       ▼
  [7] secret_collection    -> Validate protected secret paths in-place (letsencrypt, .env, .env.n8n, storage/secrets)
       │                      (never copied into staging)
       ▼
  [8] manifest             -> Generate staging/metadata/manifest.txt & manifest.json (SHA-256 of staged files)
       │
       ▼
  [9] size_assertions      -> Zero-size violation checks across staged artifacts
       │
       ▼
 [10] transfer             -> restic backup --json via SFTP (up to 2 attempts, 120s retry delay, 3h timeout)
       │
       ▼
 [11] snapshot             -> Parse snapshot ID & summary (reject restic exit 3 -> exit 61)
       │
       ▼
 [12] verification         -> Independent read-only restic snapshots/ls/dump verification:
       │                      tags, paths, manifest.txt/json SHA-256, tenant-registry.json count
       ▼
Cleanup & Reporting        -> Remove ephemeral staging dir, update last-run.json & last-success.json,
                              append telemetry.jsonl, release flock(2)
```

---

## 4. Phase A4 — Tenant Coverage Architecture Assessment

### Current State (`postgres.py` & `backup.json`)
- `evaluate_coverage()` validates:
  1. `missingSchemas` (provisioned registry rows absent from `information_schema.schemata`) -> `registry_schema_missing` (FAIL).
  2. `notDumped` (expected schemas missing a validated per-tenant `.dump` TOC) -> `tenant_dump_missing` (FAIL).
  3. `absentFromFullDump` (expected schemas absent from `wood-app-db.full.dump` TOC) -> `tenant_absent_from_full_dump` (FAIL).
  4. `invalid_schema_name` and `duplicate_schema_in_registry` -> FAIL.
  5. `len(provisioned_reg_set) < min_tenant_count` -> `registry_below_minimum` (FAIL).
  6. `orphanSchemas` (catalog `tenant_*` schemas without a registry row) -> **always dumped** + non-blocking warning `orphan_tenant_schema`.
  7. `pendingUnprovisionedSchemas` (`Status='Pending'`, `IsActive=false`, `ActivatedAt=NULL`, absent from catalog) -> non-blocking warning `pending_unprovisioned_tenant`.

### Evaluation of `guards.minTenantCount` Options

| Option | Assessment | Verdict |
| :--- | :--- | :--- |
| **1. Keep static `minTenantCount` at exact current count (`15`)** | Breaks again on the very next legitimate tenant deletion. | **Rejected** |
| **2. Replace with dynamic coverage validation only (no floor)** | Vulnerable to catastrophic silent truncation (e.g., empty `bo_tbl_enterprise` + empty catalog would pass as `0 == 0`). | **Rejected** |
| **3. Remove `minTenantCount` entirely** | Weakens catastrophic-loss detection. | **Rejected** |
| **4. Hybrid: Dynamic Lifecycle-Aware Coverage + Low Emergency Safety Floor + Previous-Run Delta Check** | Set `minTenantCount` as a **true catastrophic safety floor** (e.g., `1` or configurable `minProvisionedFloor`, never equal to exact current headcount), AND cross-check against `last-success.json` provisioned inventory + `bo_tbl_master_audit_logs` (`Tenant Deleted`) to detect **unexplained** tenant drops without breaking on **authorized** deletions. | **RECOMMENDED** |

### Why Option 4 Is Superior
- **Never weakens protection:** Any provisioned tenant (`Active`, `Trial`, `Suspended`, `Expired`, `Archived`) missing a PostgreSQL schema still causes an immediate **CRITICAL** exit-21 failure. Any unexplained drop in tenant count between consecutive backups that has no corresponding `Tenant Deleted` audit event in `public.bo_tbl_master_audit_logs` emits a high-severity alert / configurable guard failure.
- **Lifecycle-independent:** Authorized permanent deletions via Backoffice are recorded in `public.bo_tbl_master_audit_logs` (`Action = 'Tenant Deleted'`). Reconciling against the audit log distinguishes legitimate admin deletions from accidental schema/table loss.

---

## 5. Phase A6 — Backup Reliability & Restic Audit

- **Repository:** `sftp:backup@51.254.216.8:/data/backups/restic`, repo ID `8a269157`, Restic `0.19.1`, format version `2` (`compression: auto`).
- **Snapshots:** `26` total (`5a78f673` on `2026-10-05` through verified `82cc4083` on `2026-12-14 09:14:30 UTC`, `807.305 MiB`).
- **Duration Trend:** Consistent `36.0s – 37.1s` on full successful runs (`19.7s – 20.1s` on Dec 11–14 failures before transfer).
- **Safety Invariants Verified in `restic.py`:**
  - `FORBIDDEN_SUBCOMMANDS` blocks `unlock`, `repair`, `prune`, `forget`, `restore`, `rebuild-index` inside the runner.
  - Read-only commands pass `--no-lock`; SFTP uses `StrictHostKeyChecking=yes` with pinned `/etc/acya-backup/known_hosts`.
  - Retry logic: `backupAttempts: 2` with `retryDelaySeconds: 120` on transient SFTP/Restic errors; exit code `3` (incomplete snapshot) is explicitly non-retryable (`ExitCode.RESTIC_INCOMPLETE = 61`).
  - Stale locks: 4 historical shared locks from `2026-10-13` are classified as `stale_shared` (`allowStaleShared: true`, non-blocking); active or exclusive locks block safely (`ExitCode.LOCK_CONFLICT = 13`).
- **Gaps Identified:**
  1. **No Automated Retention Policy Defined:** All 26 snapshots are retained indefinitely (currently only `9.9GB / 97.9GB` = `10%`, so not urgent, but requires a documented manual/scheduled retention policy before storage grows).
  2. **No Periodic `restic check --read-data-subset` Schedule:** Current verification checks snapshot metadata (`snapshots`, `ls`, `dump` of manifests), not packfile cryptographic integrity across historical packs.
  3. **No Automated Isolated Restore Drill Cadence:** Restore verification is manual today.

---

## 6. Phase A8 — Failure Scenario Analysis (FMEA)

| Failure Mode | Risk Level | Impact | Current Detection | Proposed Mitigation |
| :--- | :---: | :--- | :--- | :--- |
| **Legitimate tenant deletion** | **HIGH** | False backup failure (`exit 21`) | `last-run.json` only (no alert) | Hybrid coverage guard (low floor + audit-log-aware delta check) + Prometheus alert |
| **Pending tenant signup (unprovisioned)** | **HIGH** | False `registry_schema_missing` | Patched in incident response; no unit test | Formalize lifecycle classifier + add comprehensive unit tests |
| **Provisioned tenant with missing schema** | **CRITICAL** | Silent tenant data omission if unchecked | Fails `exit 21` (`registry_schema_missing`) | Preserve hard failure + immediate P1 Prometheus/Alertmanager alert |
| **Race condition during backup (delete/provision mid-run)** | **HIGH** | False `registry_schema_missing` or `tenant_absent_from_full_dump` | Fails `exit 21` (non-retryable) | Single-transaction inventory query + PostgreSQL `pg_export_snapshot()` synchronized dumps (or atomic consistency check) |
| **PostgreSQL container unavailable** | **CRITICAL** | No database dumps | Fails `exit 20` (retried by systemd) | Keep retry + immediate Alertmanager alert on `last_exit_code != 0` |
| **Restic / SFTP unreachable** | **CRITICAL** | No off-site snapshot | Fails `exit 50`/`60` (retried) | Keep retry + Alertmanager alert + stale-snapshot alert (`> 26h`) |
| **Local or remote disk full** | **HIGH** | Failed staging or truncated transfer | Local `minFreeBytes=5GiB` check; no remote disk check | Keep local check + monitor remote disk via Admin VPS `node_exporter` |
| **Systemd timer disabled / stopped** | **CRITICAL** | Silent absence of backups | None | Prometheus `acya_backup_last_success_timestamp` freshness alert (`> 26h`) |
| **Admin VPS (`monitor.acya.site`) offline** | **MEDIUM** | Monitoring/alerting blind spot | Missing heartbeat | Strict decoupling: PROD writes local `.prom` textfile only; never calls Admin VPS during backup |
| **Overlapping backup execution** | **MEDIUM** | Lock conflict / wasted I/O | `flock(2)` on `runner.lock` (`exit 75`) + systemd oneshot | Keep dual guard + alert on `exit_code == 75` |
| **Orphan PostgreSQL schema** | **MEDIUM** | Unregistered tenant data | Dumped + warning `orphan_tenant_schema` | Keep dumping unconditionally + expose `acya_backup_orphan_schemas` metric for investigation |

---

## 7. Phase A9 — Target Architecture

```text
┌──────────────────────────────────────────────────────────────────────────┐
│                     PRODUCTION VPS (51.210.10.108)                       │
│                                                                          │
│  systemd timer (02:30 UTC) ──▶ acya-backup-runner (root, ProtectSystem)  │
│                                     │                                    │
│        ┌────────────────────────────┼────────────────────────────┐       │
│        ▼                            ▼                            ▼       │
│  PostgreSQL (PG 15)          Local Sources &              Atomic State   │
│  - Single-tx inventory       Secrets (in-place)           & Metrics      │
│  - Synchronized snapshot     - mobile-releases            - last-run.json│
│    (pg_export_snapshot)      - n8n-data, nginx            - telemetry    │
│  - Lifecycle-aware guard     - .env, letsencrypt          - backup.prom  │
│    (Pending/Provisioned/                                    (atomic tmp  │
│     Audit-reconciled)                                        -> rename)  │
│        │                            │                            │       │
│        └──────────────┬─────────────┘                            ▼       │
│                       │                               node_exporter      │
│                       │ SFTP (ed25519,                (10.10.0.2:9100,   │
│                       │  pinned known_hosts)           --collector.      │
│                       │                                textfile.dir)     │
└───────────────────────┼──────────────────────────────────────────┬───────┘
                        │                                          │
                        ▼                                          │ WireGuard wg1
┌──────────────────────────────────────────────────────────────────┼───────┐
│                 REMOTE BACKUP & MONITORING VPS (51.254.216.8)    │       │
│                                                                  │       │
│  ┌───────────────────────────────────┐   ┌───────────────────────▼─────┐ │
│  │ SFTP-Only Restic Repo (8a269157)  │   │ Prometheus (scrape pull)    │ │
│  │ /data/backups/restic (97.9GB)     │   │  -> Alertmanager (P1/P2)    │ │
│  │ - Append-safe nightly snapshots   │   │  -> Grafana Dashboard       │ │
│  │ - Independent read-only verify    │   │  (Zero dependency from PROD │ │
│  └───────────────────────────────────┘   │   backup runner to Admin)   │ │
│                                          └─────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────┘
```

### Architecture Principles Preserved
1. Backup execution remains 100% local to PROD (`51.210.10.108`).
2. Restic repository remains on the remote SFTP-only destination (`51.254.216.8:/data/backups/restic`).
3. Monitoring is strictly **pull-based** via `node_exporter` textfile collector over `wg1` — if Prometheus, Grafana, or Alertmanager is down, backups continue unaffected.
4. Tenant lifecycle changes (`Pending` signup, activation, suspension/expiration, authorized Backoffice deletion) never cause false failures, while missing provisioned schemas and unexplained mass tenant loss remain hard failures.
5. Every backup produces a point-in-time consistent inventory and independently verified Restic snapshot.

---

## Companion Phase A Deliverables

1. [ACYA_BACKUP_TENANT_LIFECYCLE_ANALYSIS.md](../tenant-lifecycle/ACYA_BACKUP_TENANT_LIFECYCLE_ANALYSIS.md)
2. [ACYA_BACKUP_RELIABILITY_TEST_MATRIX.md](./ACYA_BACKUP_RELIABILITY_TEST_MATRIX.md)
3. [ACYA_BACKUP_MONITORING_ARCHITECTURE.md](../architecture/ACYA_BACKUP_MONITORING_ARCHITECTURE.md)
4. [ACYA_BACKUP_RELIABILITY_PHASE_B_IMPLEMENTATION_PLAN.md](./ACYA_BACKUP_RELIABILITY_PHASE_B_IMPLEMENTATION_PLAN.md)
