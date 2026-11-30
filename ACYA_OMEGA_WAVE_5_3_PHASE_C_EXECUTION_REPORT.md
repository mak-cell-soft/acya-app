# ACYA OMEGA — Wave 5.3 Phase C Execution Report (`wood-app-api`)

**Execution ID:** ACYA-WAVE5-3-C-20261130  
**Date:** 2026-11-30 (UTC)  
**Target Service:** `wood-app-api` (Compose service `api`, project `acya-app`)  
**Architecture Applied:** Option 1 — Kestrel `:80` + `net.ipv4.ip_unprivileged_port_start=80`, `USER 10001:10001`, `ENV HOME=/home/appuser`, `cap_drop: ALL`, `no-new-privileges: true`, `read_only: true`, explicit persistent volume `acya-app_wood_app_api_dpkeys`  
**Phase D Status:** **NOT EXECUTED** (strictly deferred pending separate authorization)

---

## 1. Executive Summary

Wave 5.3 Phase C hardened the ACYA Core ERP API (`wood-app-api`) in production with zero downtime to unrelated services and zero regressions. A fresh manual Restic full backup succeeded prior to any modification, rollback artifacts (`:rollback-wave53c` and Compose/Dockerfile backups) were preserved, and `wood-app-api` was rebuilt and deployed (`--no-deps`) as non-root `UID/GID 10001:10001` binding internal port `80` with all Linux capabilities dropped and a read-only root filesystem.

Both initial validation and full post-recreation revalidation (following the `--force-recreate` DataProtection persistence test) passed **100%**. All unrelated containers (`admin-elance-back`, `admin-elance-front`, `elance-app-ui`, `n8n`, `postgres-n8n`, `8cdff3364501_wood-app-postgres`) remained running without interruption.

---

## 2. Backup Evidence & Restic Snapshot ID

- **Command Executed:** `sudo /opt/acya-backup/bin/acya-backup-runner --config /opt/acya-backup/config/backup.json --mode full --trigger manual`
- **Start / End (UTC):** `2026-11-30T11:19:01Z` → `2026-11-30T11:19:38Z`
- **Run ID / Tag:** `20261130T111901Z-be549410` (`run-20261130T111901Z-be549410`)
- **Restic Snapshot ID:** `45451085d0d78d39c385bde0da71585ba6a4fb7af5b92936bc330963c8aceec8` (`2026-11-30T11:19:28Z`)
- **Outcome:** `outcome=success`, `exit_code=0` (exported `wood-app-db`, `app-db-bo`, `n8n_db`, `mobile-releases` 13 files / 774 MB, `docker-compose`, `nginx-config`, `letsencrypt-tls`, `.env`s, `storage-secrets`).

---

## 3. Pre-Deployment Infrastructure State (`2026-11-30T11:18:59Z`)

- **Host:** `vps-1d2bffb5` (`8.0 GiB` RAM available, `57 GiB` free disk on `/`).
- **Compose Project:** `acya-app` (`/home/ubuntu/acya-app/docker-compose.yml`).
- **Pre-Deploy `wood-app-api`:** Container `ea34d0ebfd5e`, image `acya-app-api` (`917f409d40f1`), status `running (healthy)`, `507.7 MiB` RAM, `29` PIDs, `0.07%` CPU.
- **Evidence Saved:** `/home/ubuntu/acya-app/backups/wave53-cd/` (`docker-compose.yml.orig`, `wood-app-api.Dockerfile.orig`, `wood-app-api.inspect.orig.json`, `wood-app-api.pre-deploy.log`).

---

## 4. Rollback Preparation

- **Rollback Image Tagged:** `acya-app-api:rollback-wave53c` → `917f409d40f1` (`346 MB`, alongside `:rollback-wave52` and `:rollback-20261130`).
- **Known-Good Post-Phase-C Compose Saved:** `/home/ubuntu/acya-app/backups/wave53-cd/docker-compose.yml.phase-c-good`.
- **Exact Rollback Command (if ever required):**
  ```bash
  sudo cp /home/ubuntu/acya-app/backups/wave53-cd/docker-compose.yml.orig /home/ubuntu/acya-app/docker-compose.yml
  sudo docker tag acya-app-api:rollback-wave53c acya-app-api:latest
  cd /home/ubuntu/acya-app && sudo docker compose up -d --no-deps api
  ```

---

## 5. Files Modified

1. [`wood-app.api/Dockerfile`](file:///home/ubuntu/acya-app/wood-app.api/Dockerfile): Created `appuser` (`10001:10001`), pre-created `/home/appuser/.aspnet/DataProtection-Keys`, `/app/storage/private/mobile`, `/app/storage/private/support`, `/app/temp` owned by `10001:10001`, set `ENV HOME=/home/appuser`, kept `ASPNETCORE_URLS=http://+:80` and `HEALTHCHECK` on `:80`, set `USER 10001:10001`.
2. [`docker-compose.yml`](file:///home/ubuntu/acya-app/docker-compose.yml): Hardened `api` service block ONLY and declared explicit top-level volume `wood_app_api_dpkeys` (`name: acya-app_wood_app_api_dpkeys`).

---

## 6. Docker Compose Changes (`api` Service Only)

Added to `services.api`:
- `sysctls: ["net.ipv4.ip_unprivileged_port_start=80"]`
- `cap_drop: ["ALL"]`, `security_opt: ["no-new-privileges:true"]`, `read_only: true`
- `tmpfs: ["/tmp:rw,nosuid,size=256m", "/app/temp:rw,noexec,nosuid,uid=10001,gid=10001,size=32m"]`
- `mem_limit: 2048m`, `mem_reservation: 512m`, `cpus: 2.0`, `pids_limit: 256`
- Volumes: added `./storage/private/support:/app/storage/private/support` and `wood_app_api_dpkeys:/home/appuser/.aspnet/DataProtection-Keys` (preserving existing mobile & read-only Firebase mounts).

---

## 7. Volume Initialization & Host Permissions

- **Persistent Volume Initialized:** `acya-app_wood_app_api_dpkeys` via `alpine:3.20 sh -c 'chown 10001:10001 /vol && chmod 700 /vol'` → verified `drwx------ 2 10001 10001`.
- **Non-Recursive Host Permissions Verified Independently:**
  - `/home/ubuntu/acya-app/storage/private/support`: `drwxrwsr-x ubuntu 10001` (`2775`)
  - `/home/ubuntu/acya-app/storage/private/mobile` & 3 immediate tenant dirs (`mansour-construction`, `socofeb`, `zaiemtex`): `drwxrwsr-x` (`2775`, group `10001`, original owners preserved)
  - Historical APK verified untouched: `SOCOFEB-1.0.3-6.apk` remains `-rw-r--r-- 1 root root`
  - `/home/ubuntu/acya-app/storage/secrets/`: `drwxr-x--- ubuntu 10001` (`0750`); both Firebase JSON files `-rw-r-----` (`0640`, group `10001`, original owners `root`/`ubuntu` preserved, zero world access).

---

## 8. Deployment Timestamps & Container IDs

- **Build & Initial Deploy:** `2026-11-30T11:20:38Z` → `2026-11-30T11:21:28Z` (`sudo docker compose build --no-cache api && sudo docker compose up -d --no-deps api`, exit `0`).
  - Old Container ID: `ea34d0ebfd5e` (image `917f409d40f1`)
  - Initial Hardened Container ID: `002ece5803bc` (new image `f75befbe9622`)
- **Force-Recreate Persistence Test:** `2026-11-30T11:22:25Z` (`sudo docker compose up -d --force-recreate --no-deps api`, exit `0`).
  - Final Running Container ID: **`2bf0975cfd96`** (image `f75befbe9622`, status `Up (healthy)`).

---

## 9. Runtime Security Validation & 10. Complete 18-Point Validation Matrix

| # | Control / Check | Expected | Actual | Status |
| :-: | :--- | :--- | :--- | :---: |
| 1 | Runtime UID / GID | `10001:10001` | `uid=10001(appuser) gid=10001(appuser)`, `HOME=/home/appuser` | **PASS** |
| 2 | Root filesystem | `RO=true`, write denied | `RO=true`; `touch /app/illegal` → `Read-only file system` | **PASS** |
| 3 | Linux capabilities | `[ALL]` dropped | `CapDrop=[ALL]` | **PASS** |
| 4 | No-new-privileges | Enabled | `SecOpt=[no-new-privileges:true]` | **PASS** |
| 5 | Internal port 80 | Kestrel bound `:80` | `http://127.0.0.1:8080/api/ApiHealth/HealthCheck` → `HTTP 200` | **PASS** |
| 6 | Unprivileged port sysctl | `80` inside container | `cat /proc/sys/net/ipv4/ip_unprivileged_port_start` → `80` | **PASS** |
| 7 | API health (local & HTTPS) | `HTTP 200`, `Connected` | `{"status":"Healthy","database":"Connected"}` (`200` local & HTTPS) | **PASS** |
| 8 | `CRIT-01` regression | Unauth → `401` | `GET /api/Article` → `401`; `GET /api/Payslip` → `401` | **PASS** |
| 9 | `CRIT-02` & tenant isolation | Synthetic tenant Admin → `403` | `/api/admin/mobile/releases` → `403`; `/firebase-apps` → `403`; cross-tenant `Article` → `403` | **PASS** |
| 10 | Database connectivity | `Connected` & tenant config `200` | `https://socobois.acya.site/api/Enterprise/config` → `HTTP 200 \| TLS 0` | **PASS** |
| 11 | Internal service comms | Port `:80` & `:9095` preserved | `admin-elance-back` → `wood-app-api:80` `HTTP 200`; `admin.acya.site/api/auth/session` `401`; `n8n` → `admin-api:80` `403` (non-triggering); Backup Scheduler `:9095` `404` | **PASS** |
| 12 | Persistent DataProtection | Same `key-*.xml` survives `--force-recreate` | `key-dc7de050-2eb9-47ae-8f59-b4417aea2b91.xml` (`-rw------- appuser appuser`) identical before & after recreate | **PASS** |
| 13 | Admin backup storage | Phase D scope | Deferred to Phase D (untouched) | **NOT TESTED** *(Phase D)* |
| 14 | Welcome email storage | Phase D scope | Deferred to Phase D (untouched) | **NOT TESTED** *(Phase D)* |
| 15 | Mobile & support storage + secrets | APK readable, new subdir setgid, support writable, secrets `r` not `w` | APK readable; new subdir `drwxr-sr-x appuser appuser`; support writable; Firebase secrets readable & `rw=false` | **PASS** |
| 16 | TEJ temp storage (`/app/temp`) | Writable `tmpfs` (`32m`) | `touch /app/temp/.w53 && rm` → `PASS` | **PASS** |
| 17 | Resource limits | `2048m` / `512m` / `2.0` / `256` | `Mem=2147483648`, `MemRes=536870912`, `NanoCpus=2000000000`, `Pids=256` | **PASS** |
| 18 | Post-deploy & post-recreate logs | Zero `EACCES`/`EROFS`/bind errors | `ZERO_PERMISSION_OR_BIND_ERRORS` & `ZERO_POST_RECREATE_ERRORS` | **PASS** |

---

## 11. CRIT-01 & CRIT-02 Regression Results
- Verified **both** after initial deploy (`002ece5803bc`) and after `--force-recreate` (`2bf0975cfd96`):
  - `CRIT-01`: Unauthenticated `GET /api/Article` (`401`), `GET /api/Payslip` (`401`).
  - `CRIT-02`: Synthetic 60s Tenant `Admin` JWT (`socobois`, no `impersonator`) → `GET /api/admin/mobile/releases` (`403`), `GET /api/admin/mobile/firebase-apps` (`403`), cross-tenant `GET /api/Article` (`socofeb`) (`403`).

## 12. DataProtection Persistence Evidence
- Volume mounted: `acya-app_wood_app_api_dpkeys` → `/home/appuser/.aspnet/DataProtection-Keys` (`rw=true`).
- Key filename before `--force-recreate` (`002ece5803bc`): `key-dc7de050-2eb9-47ae-8f59-b4417aea2b91.xml` (`-rw------- appuser appuser`).
- Key filename after `--force-recreate` (`2bf0975cfd96`): **`key-dc7de050-2eb9-47ae-8f59-b4417aea2b91.xml`** (`DP_PERSISTENCE=PASS`). Key contents were never read or displayed.

## 13. Complete Post-Recreation Validation (`2026-11-30T11:23:00Z`)
All 12 post-recreation checks on container `2bf0975cfd96` (`Up 37 seconds (healthy)`) passed: local & public `HealthCheck` (`200`), `socobois` config (`200`), Admin UI → Admin API (`401`), Admin API → Core API `:80` (`200`), n8n → `admin-api:80` (`403`), Backup Scheduler `:9095` (`404`), Storage/TEJ/Secrets (`PASS`), `CRIT-01` (`401`), `CRIT-02` & cross-tenant (`403`), and `ZERO_POST_RECREATE_ERRORS`.

## 14. Log Analysis & 15. Issues Encountered
- **Log Analysis:** `docker logs --since "2026-11-30T11:20:38Z"` and `--since "2026-11-30T11:22:25Z"` showed **0** `EACCES`, `EROFS`, `Permission denied`, `Read-only file system`, or Kestrel bind failures.
- **Minor Operational Observation:** Immediately after `--force-recreate`, `wood-app-api` requires ~8–10 seconds for its startup tenant migration check before Kestrel opens port `80` (an initial probe at `t+5s` returned `HTTP 000`, followed by `HTTP 200 (healthy)` once initialized).
- **Compose Note:** Compose printed a benign warning `volume "acya-app_wood_app_api_dpkeys" already exists but was not created by Docker Compose` because the volume was pre-created for ownership initialization; it mounted cleanly (`rw=true`) and can optionally be marked `external: true` in a future tidy-up.

## 16. Rollback Status
- **Rollback Triggered:** **No.** All Phase C gates passed; all unrelated containers remained untouched (`admin-elance-back` Up 3 days, `admin-elance-front` Up 45m, `elance-app-ui` Up 48m, `n8n` Up 3 days, `postgres` Up 2 months).

## 17. Final Phase C Verdict

`PHASE C — SUCCESSFULLY COMPLETED`

## 18. Phase D Readiness Recommendation
Based on live Phase C proof that Option 1 (`net.ipv4.ip_unprivileged_port_start=80` + `USER 10001:10001` + `cap_drop: ALL` + `read_only: true` + `ENV HOME=/home/appuser` + explicit persistent volumes) works cleanly on Docker `28.2.2` / Linux `6.14`, **Phase D (`admin-elance-back`) is READY FOR AUTHORIZATION**. Phase D has not been started and awaits your explicit authorization.
