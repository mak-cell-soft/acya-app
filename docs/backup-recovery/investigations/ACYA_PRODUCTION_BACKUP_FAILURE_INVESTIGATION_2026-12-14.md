# ACYA — Production Backup Failure Investigation & Recovery Report (2026-12-14)

**Status:** `RECOVERY COMPLETED — SNAPSHOT VERIFIED.`  
**Priority:** P1 — Production Backup Reliability  
**Environment:** Production VPS (`vps-1d2bffb5`, `51.210.10.108`)  
**Incident Date:** 2026-12-14 (recurring nightly since 2026-12-11)  
**Scheduled Execution:** `02:30:00 UTC` (`03:30:00 Africa/Tunis`)  
**Backup Runner / Timer:** `acya-backup-runner.service` / `acya-backup-runner.timer`

---

## 1. Executive Summary

Automated production backups failed for four consecutive nights (`2026-12-11` through `2026-12-14`) at `02:30:20 UTC` (`03:30:20 Africa/Tunis`) with exit code `21` (`ExitCode.TENANT_COVERAGE`).

Independent forensic investigation confirmed **two distinct tenant-coverage issues**, neither of which involved PostgreSQL dump failure, SSH/SFTP connectivity, Restic repository corruption, or write authorization:

1. **Primary Root Cause (CONFIRMED):** On `2026-12-10 09:46:37 UTC`, a Super Admin permanently deleted tenant `Stramica` (`slug: stramica`, `schema: tenant_stramica`) via Backoffice (`public.bo_tbl_master_audit_logs` Id `300`). This legitimately reduced the provisioned tenant count from `16` to `15`. Because `/opt/acya-backup/config/backup.json` enforced a static guard `guards.minTenantCount: 16`, the `tenant_coverage` stage failed with `registry_below_minimum` (exit code `21`) on every subsequent run.
2. **Secondary Live Blocker Discovered During Preflight (CONFIRMED):** At `2026-12-14 09:07:45 UTC`, a new unprovisioned tenant signup (`Id=50`, `slug: echo-sound`, `schema: tenant_echo_sound`, `Status: Pending`, `IsActive: false`, `ActivatedAt: NULL`) was inserted into `public.bo_tbl_enterprise`. Because `Pending` registrations do not have a PostgreSQL schema created until Super Admin activation, `evaluate_coverage()` in `/opt/acya-backup/lib/acya_backup/postgres.py` would have treated `tenant_echo_sound` as a fatal `registry_schema_missing` error during recovery.

Minimal, reversible remediation was applied to `/opt/acya-backup/config/backup.json` (`minTenantCount: 16 -> 15`) and `/opt/acya-backup/lib/acya_backup/postgres.py` (classifying unprovisioned `Pending` registrations as a non-blocking `pending_unprovisioned_tenant` warning while preserving strict schema checks for all provisioned tenants). A controlled production backup via `acya-backup-runner.service` then succeeded (`exit_code=0`), producing verified Restic snapshot `82cc4083` (`807.305 MiB`, 26 total snapshots preserved), validated via both Restic metadata inspection and an isolated restore + SHA-256 + `pg_restore --list` verification.

---

## 2. Incident Timeline

| Timestamp (UTC) | Timestamp (Africa/Tunis) | Event |
| :--- | :--- | :--- |
| `2026-12-10T02:30:28Z` | `2026-12-10 03:30:28` | Last successful nightly backup prior to incident (`run-20261210T023000Z-57c10551`, snapshot `2d16cdf8`, 16 tenants including `tenant_stramica`). |
| `2026-12-10T09:46:37Z` | `2026-12-10 10:46:37` | Super Admin permanently deleted tenant `Stramica` (`tenant_stramica`) via Backoffice (`public.bo_tbl_master_audit_logs` Id `300`). Provisioned tenant count dropped `16 -> 15`. |
| `2026-12-11T02:30:20Z` | `2026-12-11 03:30:20` | Scheduled backup `20261211T023000Z-0cba0b3f` failed at `stage=tenant_coverage` (`registry_below_minimum`, exit code `21`). |
| `2026-12-12T02:30:20Z` | `2026-12-12 03:30:20` | Scheduled backup `20261212T023000Z-f2441303` failed at `stage=tenant_coverage` (`registry_below_minimum`, exit code `21`). |
| `2026-12-13T02:30:21Z` | `2026-12-13 03:30:21` | Scheduled backup `20261213T023000Z-2de2ad8c` failed at `stage=tenant_coverage` (`registry_below_minimum`, exit code `21`). |
| `2026-12-14T02:30:00Z` | `2026-12-14 03:30:00` | Scheduled backup `20261214T023000Z-3d476211` started (`systemd-timer`). |
| `2026-12-14T02:30:20Z` | `2026-12-14 03:30:20` | Scheduled backup `20261214T023000Z-3d476211` failed after `19.69s` at `stage=tenant_coverage` (`registry_below_minimum`, exit code `21`). Staging directory cleaned up; no Restic upload attempted. |
| `2026-12-14T09:07:45Z` | `2026-12-14 10:07:45` | New self-signup tenant `echo-sound` (`tenant_echo_sound`, `Status=Pending`, unprovisioned) inserted into `public.bo_tbl_enterprise` (Id `50`). |
| `2026-12-14T09:09:43Z` | `2026-12-14 10:09:43` | Investigation started (Phase 0 preflight & Phase 1–2 forensics). |
| `2026-12-14T09:13:17Z` | `2026-12-14 10:13:17` | Timestamped backups created; minimal fixes applied to `postgres.py` and `backup.json`. |
| `2026-12-14T09:13:37Z` | `2026-12-14 10:13:37` | Read-only preflight (`--mode preflight`) succeeded (`exit_code=0`). |
| `2026-12-14T09:14:04Z` | `2026-12-14 10:14:04` | Controlled production backup (`acya-backup-runner.service`, run `20261214T091404Z-2cd56ccd`) started. |
| `2026-12-14T09:14:41Z` | `2026-12-14 10:14:41` | Controlled backup completed cleanly (`exit_code=0`, `36.019s`), creating snapshot `82cc4083`. |
| `2026-12-14T09:15:38Z` | `2026-12-14 10:15:38` | Isolated restore, SHA-256 verification, and `pg_restore --list` TOC check passed; temp directory removed. |

---

## 3. Initial System Health (Phase 0 Preflight)

- **Host / IP:** `vps-1d2bffb5` (`51.210.10.108/32` on `ens3`), Ubuntu 25.04, kernel `6.14.0-37-generic`
- **Clock / Timezone:** `2026-12-14T09:09:44+00:00`, `Etc/UTC`, NTP active & synchronized
- **Local Storage:** `/` at `48%` (`46G` used / `51G` available of `96G`; inodes `11%`); `/tmp` at `1%` (`5.7G` available)
- **Remote Storage (`backup@51.254.216.8:/data/backups/restic`):** `10%` (`9.9GB` used / `82.9GB` available of `97.9GB`)
- **Memory & Load:** `3.4Gi` used / `8.0Gi` available of `11Gi` RAM (`383Mi`/`4.0Gi` swap); load average `0.10, 0.12, 0.09`; uptime 158 days
- **Docker Containers:** All 9 containers running and healthy (`8cdff3364501_wood-app-postgres` healthy, `postgres-n8n` healthy, `elance-app-api` healthy, `elance-app-ui`, `admin-elance-front`, `admin-elance-back`, `n8n`, `acya-restore-test-pg`, `acya-restore-n8n-pg`). Zero production containers were restarted.

---

## 4. Root Cause Analysis

```text
INCIDENT: ACYA PRODUCTION BACKUP FAILURE

Date: 2026-12-14 (recurring since 2026-12-11)
Service: acya-backup-runner.service
Failed execution: 2026-12-14T02:30:00Z – 2026-12-14T02:30:20Z (run 20261214T023000Z-3d476211)
Duration: 19.69s

ROOT CAUSE (CONFIRMED):
1. On 2026-12-10 09:46:37 UTC, Super Admin permanently deleted tenant 'Stramica'
   (slug: stramica, schema: tenant_stramica) via Backoffice (bo_tbl_master_audit_logs Id 300),
   reducing the provisioned tenant count in public.bo_tbl_enterprise and
   information_schema.schemata from 16 to 15. Because /opt/acya-backup/config/backup.json
   enforced guards.minTenantCount=16, evaluate_coverage() flagged 'registry_below_minimum'
   and aborted the run with exit code 21.
2. Additionally, at 2026-12-14 09:07:45 UTC, a Pending (unprovisioned) tenant registration
   ('echo-sound', schema 'tenant_echo_sound', Status='Pending', IsActive=false,
   ActivatedAt=NULL) was added to public.bo_tbl_enterprise. evaluate_coverage() treated all
   registry rows—including unprovisioned Pending signups without a schema—as requiring a
   catalog schema, which would fail with 'registry_schema_missing' during recovery.

FIRST FAILING COMMAND:
/opt/acya-backup/bin/acya-backup-runner --config /opt/acya-backup/config/backup.json --mode full --trigger systemd-timer
(stage=tenant_coverage -> evaluate_coverage() in /opt/acya-backup/lib/acya_backup/postgres.py)

ERROR:
run 20261214T023000Z-3d476211 failed at stage=tenant_coverage category=registry_below_minimum: tenant coverage validation failed (registry_below_minimum)

EXIT CODE:
21 (ExitCode.TENANT_COVERAGE; non-retryable per RestartPreventExitStatus)

AFFECTED COMPONENT:
Backup runner tenant coverage guard (guards.minTenantCount in backup.json and
evaluate_coverage() in /opt/acya-backup/lib/acya_backup/postgres.py).
PostgreSQL dumps, SSH/SFTP transport, Restic repository, systemd timer, and
acya-backup-sync.path were all independently verified as healthy and uninvolved.

IMPACT:
4 missed nightly snapshots (2026-12-11 through 2026-12-14 02:30 UTC).
No partial backups uploaded; all 25 historical snapshots remained completely intact.

DATA INTEGRITY:
Verified. All 15 provisioned tenant schemas exist, match public.bo_tbl_enterprise,
and exported cleanly.

RECOMMENDED CORRECTION:
1. Update guards.minTenantCount in /opt/acya-backup/config/backup.json from 16 to 15.
2. Update evaluate_coverage() in /opt/acya-backup/lib/acya_backup/postgres.py to treat
   unprovisioned Pending registrations (Status='Pending', IsActive=false, ActivatedAt=NULL,
   schema absent from catalog) as a non-blocking warning ('pending_unprovisioned_tenant')
   rather than a fatal 'registry_schema_missing' failure.
```

---

## 5. Exact Failing Operation

- **Runner Stage Order:** `preflight` (succeeded, 0.094s) -> `repository_preflight` (succeeded, 2.867s) -> `lock_inspection` (succeeded, 6.024s, 4 historical non-blocking stale shared locks from Oct 13) -> `database_export` (succeeded, 3.579s, exported `wood-app-db` 6,115,000 B, `app-db-bo` 833 B, `n8n_db` 529,905 B) -> **`tenant_coverage` (FAILED, 7.107s)**.
- All 15 per-tenant dumps succeeded and matched the full `wood-app-db` TOC (`fullDumpContainsAll: true`, `missingSchemas: []`, `orphanSchemas: []`).
- Failure occurred strictly on the assertion `len(registry) < min_tenant_count` (`15 < 16`).
- Stages `file_collection`, `secret_collection`, `manifest`, `size_assertions`, `transfer`, `snapshot`, and `verification` were never reached; ephemeral staging was cleaned up and the remote Restic repository was not modified.

---

## 6. Relevant Sanitized Logs

### Failed Scheduled Run (`2026-12-14T02:30:00Z`)
```text
2026-12-14T02:30:00+00:00 vps-1d2bffb5 systemd[1]: Starting acya-backup-runner.service - ACYA Phase 11B Production Backup Runner...
2026-12-14T02:30:00+00:00 vps-1d2bffb5 acya-backup-runner[782172]: 2026-12-14T02:30:00Z [INFO] started run 20261214T023000Z-3d476211 (mode=full, trigger=systemd-timer)
2026-12-14T02:30:10+00:00 vps-1d2bffb5 acya-backup-runner[782172]: 2026-12-14T02:30:10Z [INFO] exporting database primary/wood-app-db
2026-12-14T02:30:12+00:00 vps-1d2bffb5 acya-backup-runner[782172]: 2026-12-14T02:30:12Z [INFO] exporting database primary/app-db-bo
2026-12-14T02:30:12+00:00 vps-1d2bffb5 acya-backup-runner[782172]: 2026-12-14T02:30:12Z [INFO] exporting database n8n/n8n_db
2026-12-14T02:30:20+00:00 vps-1d2bffb5 acya-backup-runner[782172]: 2026-12-14T02:30:20Z [ERROR] run 20261214T023000Z-3d476211 failed at stage=tenant_coverage category=registry_below_minimum: tenant coverage validation failed (registry_below_minimum)
2026-12-14T02:30:20+00:00 vps-1d2bffb5 acya-backup-runner[782172]: 2026-12-14T02:30:20Z [INFO] cleaned up ephemeral staging directory
2026-12-14T02:30:20+00:00 vps-1d2bffb5 systemd[1]: acya-backup-runner.service: Main process exited, code=exited, status=21/n/a
2026-12-14T02:30:20+00:00 vps-1d2bffb5 systemd[1]: acya-backup-runner.service: Failed with result 'exit-code'.
```

### Backoffice Master Audit Evidence (`public.bo_tbl_master_audit_logs`)
```text
Id=300 | Action=Tenant Deleted | Details=Tenant 'Stramica' (Slug: stramica, Schema: tenant_stramica) deleted permanently. | PerformedBy=Super Admin | Timestamp=2026-12-10 09:46:37.911273+00
```

---

## 7. Remediation Applied

1. **Backups of original files created (preserving ownership & mode):**
   - `/opt/acya-backup/config/backup.json.bak.20261214T091300Z` (`0600 root:root`)
   - `/opt/acya-backup/lib/acya_backup/postgres.py.bak.20261214T091300Z` (`0640 root:root`)
2. **Configuration update:** Updated `guards.minTenantCount` from `16` to `15` in `/opt/acya-backup/config/backup.json`.
3. **Coverage guard refinement:** Updated `evaluate_coverage()` in `/opt/acya-backup/lib/acya_backup/postgres.py` to:
   - Identify unprovisioned `Pending` registrations (`Status == "Pending"`, `not IsActive`, `not ActivatedAt`, and schema not in `catalog_schemas`) in `pendingUnprovisionedSchemas` with non-blocking warning `pending_unprovisioned_tenant`.
   - Enforce `missingSchemas` and `min_tenant_count` against `provisioned_reg_set`, while preserving `registryCount = len(registry)` for `tenant-registry.json` snapshot verification parity.
4. **Validation before execution:**
   - JSON syntax (`python3 -m json.tool`) and Python bytecode compilation (`python3 -m py_compile`) passed.
   - Unit tests `test_backup_runner.TestTenantCoverageLogic` passed (`3/3 OK`).
   - File permissions verified unchanged (`backup.json` `0600 root:root`, `postgres.py` `0640 root:root`).
   - Read-only preflight run (`--mode preflight`, run `20261214T091337Z-50fb1dfd`) exited `0`.

---

## 8. Configuration & Code Changes

### `/opt/acya-backup/config/backup.json`
```diff
--- /opt/acya-backup/config/backup.json.bak.20261214T091300Z
+++ /opt/acya-backup/config/backup.json
@@ -20,7 +20,7 @@
       "acya-restore-test-pg",
       "acya-restore-n8n-pg"
     ],
-    "minTenantCount": 16
+    "minTenantCount": 15
   },
```

### `/opt/acya-backup/lib/acya_backup/postgres.py`
```diff
--- /opt/acya-backup/lib/acya_backup/postgres.py.bak.20261214T091300Z
+++ /opt/acya-backup/lib/acya_backup/postgres.py
@@ -161,9 +161,20 @@
     reg_schemas = [r.get("SchemaName") for r in registry]
     reg_set = set(s for s in reg_schemas if s)
-    missing = sorted(reg_set - set(catalog_schemas))
-    orphans = sorted(set(catalog_schemas) - reg_set)
-    expected_dumps = (reg_set & set(catalog_schemas)) | set(orphans)
+    catalog_set = set(catalog_schemas)
+    pending_unprovisioned = sorted({
+        r.get("SchemaName")
+        for r in registry
+        if r.get("SchemaName")
+        and r.get("Status") == "Pending"
+        and not r.get("IsActive")
+        and not r.get("ActivatedAt")
+        and r.get("SchemaName") not in catalog_set
+    })
+    provisioned_reg_set = reg_set - set(pending_unprovisioned)
+    missing = sorted(provisioned_reg_set - catalog_set)
+    orphans = sorted(catalog_set - reg_set)
+    expected_dumps = (provisioned_reg_set & catalog_set) | set(orphans)
...
-    if len(registry) < min_tenant_count:
+    if len(provisioned_reg_set) < min_tenant_count:
         problems.append("registry_below_minimum")
     warnings = []
+    if pending_unprovisioned:
+        warnings.append("pending_unprovisioned_tenant")
```

---

## 9. Controlled Backup Execution Results

- **Mechanism:** `sudo systemctl start acya-backup-runner.service`
- **Run ID / Tag:** `20261214T091404Z-2cd56ccd` / `run-20261214T091404Z-2cd56ccd`
- **Start Time:** `2026-12-14T09:14:04Z`
- **End Time:** `2026-12-14T09:14:41Z` (`36.019s` runner duration)
- **Exit Code:** `0` (`SUCCESS`)
- **PostgreSQL Dumps:**
  - `primary/wood-app-db`: `6,115,726` bytes
  - `primary/app-db-bo`: `833` bytes
  - `n8n/n8n_db`: `529,905` bytes
  - Per-tenant dumps: `15/15` provisioned tenant schemas dumped and verified against full-dump TOC (`pendingUnprovisionedSchemas: ["tenant_echo_sound"]`, non-blocking warning `pending_unprovisioned_tenant`).
- **Restic Transfer & Snapshot:**
  - Snapshot ID: `82cc4083bffbed5fefc0edec217db60576ecb9c7806973aa3fce2e82239be531` (short ID: `82cc4083`)
  - Total processed: `846,520,197` bytes (`807.305 MiB`), `103` files
  - Data added (packed): `14,965,038` bytes (`~14.3 MiB`)
  - Built-in runner verification: `verified` (`tagsVerified`, `pathsVerified`, `manifestTxtVerified`, `manifestJsonVerified`, `tenantRegistryVerified` all `true`).

---

## 10. Restic Snapshot Verification

Independent read-only verification of snapshot `82cc4083`:

1. **`restic snapshots --no-lock --latest 5 --compact`:** Confirmed `82cc4083` at `2026-12-14 09:14:30 UTC` (`807.305 MiB`, tags `automated`, `production`, `phase11b`, `run-20261214T091404Z-2cd56ccd`).
2. **`restic ls --no-lock 82cc4083`:** Confirmed presence of all expected source paths (`mobile-releases`, `n8n-data`, `docker-compose*.yml`, `/etc/nginx`, `/etc/letsencrypt`, `.env`, `.env.n8n`, `storage/secrets`), all 3 full database dumps (`wood-app-db.full.dump`, `app-db-bo.full.dump`, `n8n_db.full.dump`), globals SQL files, metadata (`manifest.txt`, `manifest.json`, `tenant-registry.json`, `tenant-registry.csv`), and all 15 per-tenant `.dump` files.
3. **Isolated Targeted Restore Verification:** Restored `wood-app-db.full.dump` (`5.9M`) and `manifest.txt` into `/tmp/acya-verify-82cc4083-958139`:
   - **SHA-256 Match:** `5ab83a51c9d39abecfa33c9cecd99198cc6e3abd777521a15a65b89551da4ad3` — `MATCH: OK`
   - **`pg_restore --list`:** Parsed cleanly and confirmed all 15 provisioned `tenant_*` schemas inside the archive TOC.
   - **Cleanup:** Temporary directory `/tmp/acya-verify-82cc4083-958139` removed cleanly.

---

## 11. Historical Snapshot Preservation

- Total snapshots in repository `8a269157` before recovery: **25** (from `2026-10-05` snapshot `5a78f673` through `2026-12-10` snapshot `2d16cdf8`).
- Total snapshots after recovery: **26** (all 25 historical snapshots intact + new snapshot `82cc4083`).
- No `restic unlock`, `restic prune`, or `restic forget` operations were executed.

---

## 12. Timer Verification

- **`acya-backup-runner.timer`:** `enabled`, `active (waiting)` since `2026-11-18 09:56:23 UTC` (not restarted).
- **Next Scheduled Trigger:** `Tue 2026-12-15 02:30:00 UTC` (`03:30:00 Africa/Tunis`) via drop-in `/etc/systemd/system/acya-backup-runner.timer.d/10-schedule.conf`.
- **Legacy Units & Crontab:** `acya-backup.timer` and `acya-backup.service` remain `disabled` and `inactive`. No duplicate root or `/etc/cron*` backup jobs exist. `acya-backup-sync.path` was inspected and confirmed unrelated; left untouched.

---

## 13. Remaining Risks

1. **Future Tenant Deletions vs. Static `minTenantCount`:** If a Super Admin permanently deletes another tenant in the future, `provisionedCount` will drop below `15` and re-trigger `registry_below_minimum` unless `guards.minTenantCount` is updated or made relative to expected active/paid tenants.
2. **Stale Shared Locks from 2026-10-13:** Four historical non-blocking stale shared locks (`3099b87ce1f8`, `6783de77a934`, `7a44ddbe78f0`, `b9a2973b8342`) remain in the repository. They do not block backups (`allowStaleShared: true`), but continue to emit warnings on every run.
3. **Unprovisioned `Pending` Signup (`echo-sound`):** Currently emits a non-blocking warning `pending_unprovisioned_tenant`. Once activated (or removed) in Backoffice, the warning will clear automatically.

---

## 14. Recommendations

1. **Update Backoffice Tenant Deletion Runbook / Workflow:** When permanently deleting a tenant in Backoffice, either update `guards.minTenantCount` in `/opt/acya-backup/config/backup.json` or set `minTenantCount` to a conservative floor (e.g., active paying tenant floor) rather than the exact total count of all trial/expired schemas.
2. **Add Unit Tests for `Pending` Unprovisioned Tenants:** Add a test case to `/opt/acya-backup/tests/test_backup_runner.py` covering `Pending` unprovisioned rows in `evaluate_coverage()` to lock in the fix.
3. **Alerting on Consecutive Backup Failures:** Ensure P1 alerting triggers immediately on the first failed nightly run rather than allowing 4 consecutive nights of silent failure before investigation.
4. **Optional Maintenance Window for Stale Locks:** During a planned maintenance window with explicit approval, clear the 4 October 13 stale shared locks via `restic unlock` to remove recurring lock warnings.
