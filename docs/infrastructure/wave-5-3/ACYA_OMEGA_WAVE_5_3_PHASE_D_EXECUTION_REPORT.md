# ACYA OMEGA — Wave 5.3 Phase D Execution Report (`admin-elance-back`)

**Execution ID:** ACYA-WAVE5-3-D-20261130  
**Date:** 2026-11-30 (UTC)  
**Target Service:** `admin-elance-back` (Compose service `admin-api`, project `acya-app`)  
**Architecture Applied:** Option 1 — Kestrel `:80` + `net.ipv4.ip_unprivileged_port_start=80`, `USER 10001:10001`, `ENV HOME=/home/appuser`, `cap_drop: ALL`, `no-new-privileges: true`, `read_only: true`, explicit persistent volumes `acya-app_admin_api_dpkeys`, `acya-app_admin_api_backups`, and `acya-app_admin_api_welcome_emails`

---

## 1. Executive Summary

Wave 5.3 Phase D hardened the ACYA Administration API (`admin-elance-back`) in production, completing **all four phases (A, B, C, D)** of Wave 5.3 Container Hardening (`MED-02`). A fresh manual Restic full backup succeeded prior to any modification, rollback artifacts (`:rollback-wave53d` and Compose/Dockerfile/inspect snapshots) were preserved, and `admin-elance-back` was rebuilt and deployed (`--no-deps`) as non-root `UID/GID 10001:10001` binding internal port `80` with all Linux capabilities dropped and a read-only root filesystem.

Both initial validation and full post-recreation revalidation (following the `--force-recreate` DataProtection persistence test) passed **100%**. All unrelated containers (`wood-app-api`, `admin-elance-front`, `elance-app-ui`, `n8n`, `postgres-n8n`, `8cdff3364501_wood-app-postgres`) remained running without interruption.

---

## 2. Backup Evidence & Restic Snapshot ID

- **Command Executed:** `sudo /opt/acya-backup/bin/acya-backup-runner --config /opt/acya-backup/config/backup.json --mode full --trigger manual`
- **Start / End (UTC):** `2026-11-30T11:28:02Z` → `2026-11-30T11:28:38Z`
- **Run ID / Tag:** `20261130T112802Z-41b9149d` (`run-20261130T112802Z-41b9149d`)
- **Restic Snapshot ID:** `839c920ba144b5098621b4c484288e3d127eb4c14d967faf5eacca17d7950004` (`2026-11-30T11:28:28Z`)
- **Outcome:** `outcome=success`, `exit_code=0`.

---

## 3. Pre-Deployment State & Rollback Preparation (`2026-11-30T11:28:00Z`)

- **Phase C Health Confirmed:** `wood-app-api` (`2bf0975cfd96`, image `f75befbe9622`) running & `{"status":"Healthy","database":"Connected"}`.
- **Pre-Deploy `admin-elance-back`:** Container `724814187a6c`, image `acya-app-admin-api` (`0c577c1ab098`), `206.5 MiB` RAM, `29` PIDs, `0.46%` CPU.
- **Rollback Image Tagged:** `acya-app-admin-api:rollback-wave53d` → `0c577c1ab098` (`286 MB`).
- **Backups Saved (`/home/ubuntu/acya-app/backups/wave53-cd/`):** `docker-compose.yml.pre-phase-d` (and `docker-compose.yml.phase-c-good`), `admin-elance-back.Dockerfile.orig`, `admin-elance-back.inspect.orig.json`, `admin-elance-back.pre-deploy.log`.
- **Exact Rollback Command (if ever required):**
  ```bash
  sudo cp /home/ubuntu/acya-app/backups/wave53-cd/docker-compose.yml.phase-c-good /home/ubuntu/acya-app/docker-compose.yml
  sudo docker tag acya-app-admin-api:rollback-wave53d acya-app-admin-api:latest
  cd /home/ubuntu/acya-app && sudo docker compose up -d --no-deps admin-api
  ```

---

## 4. Files Modified & Persistent Volumes Initialized

- **Modified Files:**
  1. [`bo-acya-app/admin-elance-back/Dockerfile`](file:///home/ubuntu/acya-app/bo-acya-app/admin-elance-back/Dockerfile): Added `appuser` (`10001:10001`), pre-created `/home/appuser/.aspnet/DataProtection-Keys`, `/app/backups`, `/app/welcome-emails` owned by `10001:10001`, set `ENV HOME=/home/appuser`, `USER 10001:10001`, kept `postgresql-client` (`pg_dump 15.20`) and `EXPOSE 80`.
  2. [`docker-compose.yml`](file:///home/ubuntu/acya-app/docker-compose.yml): Hardened `admin-api` block ONLY (`sysctls`, `cap_drop: ALL`, `no-new-privileges:true`, `read_only: true`, `tmpfs: [/tmp:rw,nosuid,size=128m]`, `mem_limit: 1024m`, `mem_reservation: 256m`, `cpus: 1.5`, `pids_limit: 256`) and declared explicit top-level volumes `admin_api_dpkeys`, `admin_api_backups`, `admin_api_welcome_emails`.
- **Persistent Volumes Initialized (inside `alpine:3.20 sh -c '...'`):**
  - `acya-app_admin_api_dpkeys`: `drwx------ 2 10001 10001` (`0700`)
  - `acya-app_admin_api_backups`: `drwxr-x--- 2 10001 10001` (`0750`)
  - `acya-app_admin_api_welcome_emails`: `drwxr-x--- 2 10001 10001` (`0750`)

---

## 5. Deployment Timestamps & Container IDs

- **Build & Initial Deploy:** `2026-11-30T11:29:24Z` → `2026-11-30T11:29:51Z` (`sudo docker compose build --no-cache admin-api && sudo docker compose up -d --no-deps admin-api`, exit `0`).
  - Old Container ID: `724814187a6c` (image `0c577c1ab098`)
  - Initial Hardened Container ID: `131f2ef1683c` (new image `14922c6e697a`)
- **Force-Recreate Persistence Test:** `2026-11-30T11:30:43Z` (`sudo docker compose up -d --force-recreate --no-deps admin-api`, exit `0`).
  - Final Running Container ID: **`e0ec09d19367`** (image `14922c6e697a`, status `Up`).

---

## 6. Runtime Security & Complete Phase D Validation Matrix

| # | Check | Expected | Actual | Status |
| :-: | :--- | :--- | :--- | :---: |
| 1 | Runtime UID / GID & `HOME` | `10001:10001`, `/home/appuser` | `uid=10001(appuser) gid=10001(appuser)`, `HOME=/home/appuser` | **PASS** |
| 2 | Root filesystem | `RO=true`, write denied | `RO=true`; `touch /app/illegal` → `Read-only file system` | **PASS** |
| 3 | Linux capabilities | `[ALL]` dropped | `CapDrop=[ALL]` | **PASS** |
| 4 | No-new-privileges | Enabled | `SecOpt=[no-new-privileges:true]` | **PASS** |
| 5 | Internal port 80 & sysctl | `sysctl=80`, Kestrel bound `:80` | `cat /proc/sys/net/ipv4/ip_unprivileged_port_start` → `80`; logs confirm `Now listening on: http://[::]:80` | **PASS** |
| 6 | Direct HTTP probes (no Docker `HEALTHCHECK`) | Responsive on `:8082` | `/api/webhooks/whatsapp/verify` → `403`; `/api/admin/enterprise` → `401`; `/api/admin/health/services` → `401` | **PASS** |
| 7 | Auth & RBAC enforcement | Unauth `401`; unauthorized role `403` | Unauth → `401`; synthetic non-matching role JWT → `403` | **PASS** |
| 8 | Database connectivity | Live PostgreSQL queries succeed | `SaaSLifecycleScheduler` executed `SELECT b."Id", ...` against `wood-app-db` cleanly on startup | **PASS** |
| 9 | Admin UI ↔ Admin API | HTTPS routes functional | `https://admin.acya.site/api/auth/session` → `401 \| TLS 0`; `/api/mobile/builds` → `401 \| TLS 0` | **PASS** |
| 10 | Admin API → Core API (`:80`) | `HTTP 200` | `wood-app-api:80/api/ApiHealth/HealthCheck` → `HTTP/1.1 200 OK` | **PASS** |
| 11 | n8n → `admin-api:80` (non-triggering) | Reachable without sending emails/WA | `wget http://admin-api:80/api/webhooks/whatsapp/verify` → `HTTP/1.1 403 Forbidden` | **PASS** |
| 12 | Backup Scheduler (`:9095`) & `pg_dump` | Reachable & `pg_dump` present | `host.docker.internal:9095` → `HTTP/1.0 404` (daemon reached); `pg_dump (PostgreSQL) 15.20`; `/opt/acya-backup/state` readable (`rw=false`) | **PASS** |
| 13 | Persistent `/app/backups` | Mounted `acya-app_admin_api_backups` (`rw`) | Writable by UID `10001` (`touch && rm` → `PASS`) | **PASS** |
| 14 | Persistent `/app/welcome-emails` | Mounted `acya-app_admin_api_welcome_emails` (`rw`) | Writable by UID `10001` (`touch && rm` → `PASS`) | **PASS** |
| 15 | Persistent DataProtection | Same `key-*.xml` survives `--force-recreate` | `key-9d47e673-1ce9-435a-af24-f1982a0171e2.xml` (`-rw------- appuser appuser`) identical before & after recreate (`DP_PERSISTENCE=PASS`) | **PASS** |
| 16 | Resource limits & `tmpfs` | `1024m` / `256m` / `1.5` / `256`, `/tmp` writable | `Mem=1073741824`, `MemRes=268435456`, `NanoCpus=1500000000`, `Pids=256`; `/tmp` writable | **PASS** |
| 17 | Post-deploy & post-recreate logs | Zero `EACCES`/`EROFS`/bind errors | `ZERO_PERMISSION_OR_BIND_ERRORS` & `ZERO_POST_RECREATE_ERRORS` | **PASS** |

---

## 7. DataProtection Persistence & Complete Post-Recreation Validation (`2026-11-30T11:30:43Z`)

- **Key Filename Before Recreate (`131f2ef1683c`):** `key-9d47e673-1ce9-435a-af24-f1982a0171e2.xml`
- **Key Filename After Recreate (`e0ec09d19367`):** **`key-9d47e673-1ce9-435a-af24-f1982a0171e2.xml`** (`DP_PERSISTENCE=PASS`, contents never read/exposed).
- **Post-Recreation Functional Suite (10/10 Passed):** Direct HTTP probes (`403`/`401`), Admin UI → Admin API (`401 \| TLS 0`), Admin API → Core API `:80` (`200`), n8n → `admin-api:80` (`403`), Backup Scheduler `:9095` (`404`), persistent `/app/backups`, `/app/welcome-emails`, `/tmp`, RO mounts (`PASS`), Core API still healthy (`200`), and `ZERO_POST_RECREATE_ERRORS`.

---

## 8. Log Analysis & Unrelated Services Integrity

- **Hardening Errors:** **0** (`EACCES`, `EROFS`, `Permission denied`, `Read-only file system`, or Kestrel bind failures).
- **Pre-Existing Non-Hardening Note:** `DbInitializer.Initialize()` logged a pre-existing `System.FormatException: Input string was not in a correct format` (raw SQL string-formatting brace issue in `DbInitializer.cs`), which is caught by `Program.cs` and unrelated to Wave 5.3; Kestrel started cleanly (`Now listening on: http://[::]:80`) and `SaaSLifecycleScheduler` queried PostgreSQL normally.
- **Unrelated Containers Untouched:** `wood-app-api` (`2bf0975cfd96`, Up 8m, healthy), `admin-elance-front` (`6830957b7aee`, Up 53m), `elance-app-ui` (`8c61ec119a0b`, Up 55m), `n8n` (`8ac832b8d388`, Up 3 days), `postgres-n8n` & `8cdff3364501_wood-app-postgres` (Up 2 months, healthy).
- **Rollback Triggered:** **No.**

---

## Final Verdict

`PHASE D — SUCCESSFULLY COMPLETED`
