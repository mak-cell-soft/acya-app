# ACYA — Backup Monitoring & Alerting Architecture (Phase A7)

**Phase:** Phase A — Production Read-Only Audit  
**Date:** `2026-12-14`  
**Production VPS:** `vps-1d2bffb5` (`51.210.10.108` / WireGuard `wg1`: `10.10.0.2`)  
**Monitoring / Admin VPS:** `monitor.acya.site` (`51.254.216.8` / WireGuard `wg1`: `10.10.0.1`)

---

## 1. Discovered Production Monitoring Topology (Read-Only)

- **Existing Exporter on PROD:** `node_exporter` v1.12.1 (`node_exporter.service`) is already running as user `node_exporter`, listening exclusively on the private WireGuard interface **`10.10.0.2:9100`** (via drop-in `/etc/systemd/system/node_exporter.service.d/10-wireguard-wg1.conf`).
- **WireGuard Tunnel (`wg1`):** Active between PROD (`10.10.0.2/24`) and Admin/Monitoring VPS (`51.254.216.8:51821`, `10.10.0.1/32`).
- **Current Gap:** `node_exporter.service` does **not** currently pass `--collector.textfile.directory`, and `acya-backup-runner` only writes JSON files to `/opt/acya-backup/state/` (`last-run.json`, `last-success.json`). Consequently, Prometheus on `monitor.acya.site` has **zero visibility** into backup failures, exit codes, snapshot age, or tenant coverage status.

---

## 2. Architectural Choice: Textfile Collector vs. Dedicated HTTP Exporter

| Criterion | `node_exporter` Textfile Collector (RECOMMENDED) | Dedicated HTTP Exporter Daemon |
| :--- | :--- | :--- |
| **Backup Independence** | **100% decoupled** — runner writes a tiny local `.prom` file atomically (`tmp` -> `os.replace`); zero network calls, zero Admin VPS dependency. | Requires running an extra long-lived daemon + port + firewall/WG config. |
| **Failure Blast Radius** | Even if `node_exporter`, `wg1`, or `monitor.acya.site` is completely offline, the backup runner succeeds identically. | Extra daemon to monitor and maintain. |
| **Security Surface** | Zero new listening sockets; reuses hardened `node_exporter` (`10.10.0.2:9100`, `ProtectSystem=strict`, `ReadOnlyPaths=/`). | New network listener. |
| **Implementation Complexity** | ~60 lines of stdlib Python in `acya_backup/metrics.py` + 1 flag on `node_exporter.service`. | Medium (systemd unit, HTTP server, TLS/bind config). |

**Decision:** Use the **`node_exporter` textfile collector** at `/var/lib/node_exporter/textfile_collector/acya_backup.prom` (directory owned by `root:node_exporter`, mode `0750`; `.prom` file mode `0644`).
- In `acya-backup-runner.service`, add `/var/lib/node_exporter/textfile_collector` to `ReadWritePaths=`.
- **Fail-safe rule:** Metric emission MUST be wrapped in `try/except Exception` and log a warning only — a metrics I/O error must **never** alter the backup exit code or fail a backup run.

---

## 3. Proposed Prometheus Metric Specification

All metrics use prefix `acya_backup_` with low-cardinality labels (`environment="production"`, `host="vps-1d2bffb5"`):

| Metric Name | Type | Description |
| :--- | :--- | :--- |
| `acya_backup_last_success_timestamp_seconds` | Gauge | Unix epoch timestamp of the last verified successful full backup (`last-success.json`) |
| `acya_backup_last_attempt_timestamp_seconds` | Gauge | Unix epoch timestamp of the most recent terminal full backup attempt (`last-run.json`) |
| `acya_backup_last_exit_code` | Gauge | Exit code of the last full backup run (`0` = success, `21` = tenant coverage, `60` = restic, etc.) |
| `acya_backup_last_status` | Gauge | `1` if last full run succeeded (`outcome == "success"`), `0` otherwise |
| `acya_backup_consecutive_failures` | Gauge | Count of consecutive non-success full backup runs (resets to `0` on success) |
| `acya_backup_duration_seconds` | Gauge | Duration of the last full backup run in seconds |
| `acya_backup_snapshot_size_bytes` | Gauge | Total bytes processed in the last verified snapshot |
| `acya_backup_snapshot_data_added_bytes` | Gauge | Packed bytes added to Restic repository in the last run |
| `acya_backup_snapshot_count` | Gauge | Total snapshots observed in the repository (when available) |
| `acya_backup_tenant_registry_count` | Gauge | Total rows in `public.bo_tbl_enterprise` |
| `acya_backup_tenant_provisioned_count` | Gauge | Provisioned tenants requiring mandatory schema backup |
| `acya_backup_tenant_dumped_count` | Gauge | Validated per-tenant `.dump` archives produced |
| `acya_backup_tenant_pending_unprovisioned_count` | Gauge | Unprovisioned `Pending` registrations (non-blocking) |
| `acya_backup_tenant_orphan_schemas_count` | Gauge | Orphan `tenant_*` schemas in catalog without registry entry |
| `acya_backup_tenant_missing_schemas_count` | Gauge | Provisioned tenants missing a catalog schema (`> 0` is CRITICAL) |
| `acya_backup_coverage_status` | Gauge | `1` = complete, `0` = incomplete |
| `acya_backup_repository_available` | Gauge | `1` = repository preflight succeeded, `0` = unreachable |
| `acya_backup_stale_shared_locks_count` | Gauge | Count of stale shared locks detected during lock inspection |

---

## 4. Recommended Prometheus Alerting Rules (on Admin VPS `monitor.acya.site`)

| Alert Name | Severity | PromQL Expression | For | Meaning |
| :--- | :---: | :--- | :---: | :--- |
| `AcyabackupFailed` | **P1 Critical** | `acya_backup_last_exit_code != 0` | `5m` | Immediate alert on the **first** backup failure (prevents 4-day silent failure) |
| `AcyabackupConsecutiveFailures` | **P1 Critical** | `acya_backup_consecutive_failures >= 2` | `5m` | Escalation if 2+ consecutive runs fail |
| `AcyabackupStaleSnapshot` | **P1 Critical** | `(time() - acya_backup_last_success_timestamp_seconds) > 93600` | `10m` | No verified backup in > 26 hours (catches disabled/stopped systemd timer!) |
| `AcyabackupMetricsMissing` | **P1 Critical** | `absent(acya_backup_last_success_timestamp_seconds)` | `15m` | Textfile collector missing or `node_exporter` scrape broken |
| `AcyabackupTenantSchemaMissing` | **P1 Critical** | `acya_backup_tenant_missing_schemas_count > 0` | `1m` | Provisioned tenant schema absent from PostgreSQL |
| `AcyabackupRepositoryUnavailable` | **P1 Critical** | `acya_backup_repository_available == 0` | `10m` | Remote Restic SFTP repository unreachable |
| `AcyabackupOrphanTenantSchema` | **P2 Warning** | `acya_backup_tenant_orphan_schemas_count > 0` | `30m` | Unregistered `tenant_*` schema present (backed up, needs investigation) |
| `AcyabackupDurationAnomaly` | **P2 Warning** | `acya_backup_duration_seconds > 1800` | `5m` | Backup duration exceeded 30 minutes (baseline is ~36s) |

*Note on Remote Backup Disk Space:* Because `51.254.216.8` hosts `/data/backups/restic`, disk alerts (`< 20%` free = Warning, `< 10%` free = Critical) should be evaluated directly via the Admin VPS's own `node_exporter` `node_filesystem_avail_bytes{mountpoint="/data"}` metric.

---

## 5. Independence & Resilience Guarantee

- **PROD -> ADMIN dependency:** **NONE.** PROD never initiates an HTTP push, webhook, or SSH call to Prometheus/Grafana/Alertmanager during backup execution.
- **If `monitor.acya.site` is offline:** `acya-backup-runner` completes its full backup, writes `last-run.json`, `last-success.json`, and `/var/lib/node_exporter/textfile_collector/acya_backup.prom` locally, and exits `0`. When `monitor.acya.site` returns, Prometheus scrapes the latest metrics automatically on the next scrape interval (`15s–60s`).
- **Notification Recovery:** Because all metrics are gauges updated atomically on every terminal run, once a subsequent backup succeeds (`last_exit_code == 0`, `consecutive_failures == 0`, fresh `last_success_timestamp_seconds`), Alertmanager automatically sends a `RESOLVED` notification.
