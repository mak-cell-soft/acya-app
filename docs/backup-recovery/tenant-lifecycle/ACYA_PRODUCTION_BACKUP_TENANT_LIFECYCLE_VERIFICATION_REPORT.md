# ACYA — Production Backup Tenant Lifecycle Verification Report

**Status:** `VERIFIED — NO CODE MODIFICATIONS REQUIRED`  
**Target:** Production VPS (`vps-1d2bffb5`, `51.210.10.108`)  
**Scope:** `/opt/acya-backup/` (PROD VPS only — Admin VPS untouched)  
**Date:** `2026-12-14`

---

## 1. Executive Summary

A focused, read-only audit and isolated end-to-end verification of the deployed Phase B production backup stack (`/opt/acya-backup/`) confirmed that all five required dynamic multi-tenant lifecycle scenarios are handled accurately, deterministically, and safely:

1. **Newly added tenant:** Automatically discovered inside `SynchronizedSnapshot`, exported to both `wood-app-db.full.dump` and per-tenant `.dump`, hashed in `manifest.txt` / `manifest.json`, and reflected in `acya_backup_tenant_*` Prometheus gauges.
2. **Deleted tenant:** Legitimate permanent deletions via Backoffice are reconciled strictly via `public.bo_tbl_master_audit_logs` (`Action = 'Tenant Deleted'`, regex-validated `Details`, within `[last-success.startedAt - 60s, now + 60s]`) without causing false failures; unexplained disappearances fail hard (`unexplained_tenant_disappearance`, exit `21`); all 27 historical Restic snapshots remain untouched.
3. **Pending tenant:** Unprovisioned `Pending` registrations (`IsActive=false`, `ActivatedAt=NULL`, absent from catalog) emit a non-blocking warning (`pending_unprovisioned_tenant`) and are never counted as missing mandatory schemas.
4. **Orphan schema:** Unregistered `tenant_*` schemas in PostgreSQL are detected, unconditionally dumped and TOC-verified, included in backup manifests, and reported via `orphan_tenant_schema` warning + `acya_backup_tenant_orphan_schemas_count` metric without ever deleting anything.
5. **Existing mandatory tenants:** All mandatory lifecycle states (`Active`, `Trial`, `Suspended`, `Expired`, `Archived`) enforce strict schema presence, per-tenant dump TOC verification, and full-dump TOC verification; missing mandatory schemas fail hard (`registry_schema_missing`, exit `21`).

**No defects were found. No production code, configuration, database, container, or Restic modifications were necessary.**

---

## 2. Production Environment Inspected

- **Host:** `vps-1d2bffb5` (`51.210.10.108`), Ubuntu 25.04, Linux `6.14.0-37-generic`
- **Deployed Code Checksums Verified (exact match to Phase B baseline):**
  - `/opt/acya-backup/config/backup.json`: `437c2b271d4b26d703574d260281ad3a2e85d3d72c079b0aaf88593448240bb9`
  - `/opt/acya-backup/lib/acya_backup/config.py`: `8e75dfc9ddd0418ab06186a432930aeee53c1715e0a7ad3264df7a0016c9c91d`
  - `/opt/acya-backup/lib/acya_backup/postgres.py`: `a7c87bd03c9280faa5d31574e352e63e940fc894b642157a18010af7e060c742`
  - `/opt/acya-backup/lib/acya_backup/pipeline.py`: `e488a2b596a8bcb6fbaa125e737161fa52f0482f030547d50cba15e5f07bd469`
  - `/opt/acya-backup/lib/acya_backup/metrics.py`: `4da2f5830b247d0860c71841c91b0240e656cd3da5bbd788efe5bc394d27b6be`
  - `/opt/acya-backup/lib/acya_backup/manifest.py`: `2e8c1ea39ece756e6708cd127d4c9b75af4d7f21ccbae789186671691b9d8b75`
- **Live Production Tenant Inventory (Read-Only):**
  - `public.bo_tbl_enterprise`: **16 rows** (`4` Active, `3` Trial, `1` Suspended, `7` Expired, `1` Pending unprovisioned `tenant_echo_sound`)
  - `information_schema.schemata` (`tenant_%`): **15 schemas**
  - Historical `Tenant Deleted` audit rows in `public.bo_tbl_master_audit_logs`: **26/26** matched `TENANT_DELETED_DETAILS_RE` and `expected_schema_for_slug(slug) == schema` with **0 mismatches**.
- **Latest Production Backup State (`last-run.json` & `last-success.json`):**
  - Run `20261214T095256Z-88671cb0`, snapshot `d78b050d`, `outcome=success`, `provisionedCount=15`, `dumpedCount=15`, `pendingUnprovisionedSchemas=["tenant_echo_sound"]`, `missingSchemas=[]`, `orphanSchemas=[]`.
- **Live Prometheus Metrics (`http://10.10.0.2:9100/metrics`):**
  - `acya_backup_coverage_status 1`, `acya_backup_tenant_registry_count 16`, `acya_backup_tenant_provisioned_count 15`, `acya_backup_tenant_dumped_count 15`, `acya_backup_tenant_pending_unprovisioned_count 1`, `acya_backup_tenant_missing_schemas_count 0`, `acya_backup_tenant_orphan_schemas_count 0`.

---

## 3. Scenario-by-Scenario Verification Results

All five scenarios were executed end-to-end against an isolated temporary database (`acya_lifecycle_verify_db`) on the dedicated test container `acya-restore-test-pg` using the deployed production functions (`SynchronizedSnapshot`, `PostgresInstance.dump_database`, `archive_toc`, `evaluate_coverage`, `build_and_verify_manifest`, `render_prometheus_metrics`), and cleaned up afterward:

| Scenario | Test Case | Result | Verified Behavior |
| :--- | :--- | :---: | :--- |
| **1. Newly Added Tenant** | Added `tenant_new_corp` (`Active`) after baseline | **PASS** | Auto-detected in `SynchronizedSnapshot`; dumped to `tenants/tenant_new_corp.dump` + `full.dump`; hashed in `manifest.txt` and listed in `manifest.json` (`tenantSchemas`); Prometheus gauges updated (`provisioned_count=6`, `dumped_count=6`). |
| **2A. Authorized Deleted Tenant** | Dropped `tenant_new_corp`, inserted `Tenant Deleted` audit row, deleted registry row | **PASS** | Reconciled cleanly (`status=complete`, `authorizedDeletions=["tenant_new_corp"]`, `unexplainedDisappearances=[]`); no false backup failure; historical Restic snapshots untouched. |
| **2B. Unexplained Disappearance** | Dropped `tenant_s_archived` + deleted registry row **without** audit log | **PASS** | Hard failure (`status=incomplete`, `problems=["unexplained_tenant_disappearance"]`, `unexplainedDisappearances=["tenant_s_archived"]`). |
| **3. Pending Unprovisioned Tenant** | Inserted `tenant_pending_co` (`Status=Pending`, `IsActive=false`, `ActivatedAt=NULL`, no schema) | **PASS** | Non-blocking (`status=complete`, `pendingUnprovisionedSchemas=["tenant_pending_co"]`, `missingSchemas=[]`, warning `pending_unprovisioned_tenant`); metrics `pending_unprovisioned_count=1`, `missing_schemas_count=0`. |
| **4. Orphan PostgreSQL Schema** | Created `tenant_orphan_preserved` schema with no registry row | **PASS** | Detected (`orphanSchemas=["tenant_orphan_preserved"]`, warning `orphan_tenant_schema`), preserved via `tenants/tenant_orphan_preserved.dump`, hashed in `manifest.txt` & `manifest.json`, metric `orphan_schemas_count=1`, schema untouched. |
| **5A. Existing Mandatory States** | `Active`, `Trial`, `Suspended`, `Expired`, `Archived` with schemas | **PASS** | All 5/5 mandatory schemas covered, dumped, TOC-verified, and manifested (`status=complete`). |
| **5B. Missing Mandatory Schema** | Dropped `tenant_s_suspended` while registry row remained | **PASS** | Hard failure (`status=incomplete`, `problems=["registry_schema_missing"]`, `missingSchemas=["tenant_s_suspended"]`). |

---

## 4. Automated Test Suite Evidence

Full production test suite executed without modification:
```text
sudo PYTHONPATH=/opt/acya-backup/lib python3 -m unittest discover -s /opt/acya-backup/tests -v
Ran 58 tests in 6.467s
OK
```
- **Passed:** `58` | **Failed:** `0` | **Skipped:** `0`

---

## 5. Defects Discovered & Corrections Made

- **Defects discovered:** **None.**
- **Corrections made:** **None.** No production files, configurations, databases, containers, Restic snapshots, or Admin VPS settings were modified during this verification.

---

## 6. Remaining Limitations (Documented — Non-Blocking)

1. **Backoffice Deletion Atomicity:** `EnterpriseController.Delete` still runs `DROP SCHEMA CASCADE` and `DELETE FROM bo_tbl_enterprise` on separate connections. The backup runner's bounded retry (`snapshotRaceRetries: 1`, `5s`) handles normal in-progress deletions, while a Backoffice crash mid-deletion intentionally fails backup with `registry_schema_missing` for operator review.
2. **Manual DBA Removal of an Orphan Schema:** Because orphan schemas are preserved and recorded in `last-success.json` (`tenants.schemas`), manually dropping an orphan schema without a `Tenant Deleted` audit entry will intentionally trigger `unexplained_tenant_disappearance` on the next run (fail-safe by design).

---

## 7. Production Deployment Recommendation

**APPROVED FOR PRODUCTION OPERATION AS DEPLOYED.**  
No further PROD backup code changes are required. The deployed Phase B implementation reliably supports dynamic tenant additions, authorized deletions, pending signups, orphan schemas, and mandatory existing tenants while preserving full data-loss protection and historical Restic snapshots. Proceed to Phase C (Admin VPS Prometheus alerting & Grafana dashboard) when ready.
