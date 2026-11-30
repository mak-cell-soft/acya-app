# ACYA OMEGA — Wave 5.3 Container Hardening Plan (`MED-02`)

**Plan ID:** ACYA-WAVE5-3-PLAN-20261130  
**Date:** 2026-11-30 (UTC)  
**Mode:** Strictly Read-Only Assessment & Implementation Plan (Zero Production Changes Made)  
**Scope:** Non-root execution, capability dropping, `no-new-privileges`, `read_only` root filesystems with explicit `tmpfs`, and CPU/memory/PID resource limits across ACYA application containers.  
**Out of Scope:** Wave 5.4 (`HIGH-03` PostgreSQL Least Privilege), Wave 5.1 firewall rules, Nginx configs, and database roles/migrations.

---

## 1. Executive Summary

All four ACYA application containers (`elance-app-ui`, `admin-elance-front`, `wood-app-api`, `admin-elance-back`) currently execute as **`root` (UID 0)** with default Linux capabilities, writable root filesystems, and **no CPU, memory, or PID limits** on a `6 vCPU / 11 GiB RAM` host.

Read-only runtime forensics (`docker diff`), bind-mount permission audits, and source-code write-path inspection revealed **five critical compatibility dependencies** that must be accounted for before hardening:
1. **Next.js 16 App Router Runtime Writes:** Both standalone frontends write to `/app/.next/server/route-cache` (verified via `docker diff`) in addition to `/app/.next/cache` (`next/image`) and `/tmp`.
2. **ASP.NET Core DataProtection & Temp Writes:** Both `.NET` APIs write keys to `$HOME/.aspnet/DataProtection-Keys` and diagnostic sockets to `/tmp`.
3. **Application Write Directories:** `wood-app-api` writes to `/app/storage/private/mobile` (host bind mount with `root:root` subdirectories) and `/app/storage/private/support` (`SupportTicketService.cs`); `admin-elance-back` writes to `/app/backups` (`BackupService.cs`) and `/app/welcome-emails` (`EnterpriseController.cs`).
4. **Secret File Permissions:** Host secret bind mounts `storage/secrets/firebase-management-key.json` (`0600 root:root`) and `firebase-service-account.json` (`0600 ubuntu:ubuntu`) are currently unreadable by UID `10001`.
5. **Hardcoded Internal Port `:80`:** `admin-elance-front` defaults `CORE_INTERNAL_URL` to `http://api:80/api/` (`src/lib/mobileBackend.ts:25`, not currently set in `docker-compose.yml`) and sets `BACKEND_INTERNAL_URL=http://admin-api:80/api/`. Moving `.NET` Kestrel to unprivileged port `8080` requires lockstep updates to both env vars.

**Overall Readiness Verdict:** **READY FOR AUTHORIZATION** (phased, one service at a time: Phase A → Phase B → Phase C → Phase D, with explicit preflight permission adjustments before Phases C and D).

---

## 2. Current Production Container Inventory (Verified Facts)

**Host Capacity (Verified):** `6 vCPUs`, `11 GiB RAM` (`3.7 GiB` used, `7.7 GiB` available), `4.0 GiB` swap (`77 MiB` used), `59 GiB` free on `/`.

| Container | Image (`ID`) | User | Published Ports | Exposed | Networks | Mounts | Healthcheck | Live Usage (CPU / Mem / PIDs) | Limits |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **`elance-app-ui`** | `acya-elance-app-ui` (`18019eaa1383`) | `root` | `127.0.0.1:5000->3000` | `3000` | `acya-app_wood-app-network` | None | None | `0.00%` / `48.4 MiB` / `11` | None |
| **`admin-elance-front`** | `acya-app-admin-ui` (`394603156e34`) | `root` | `127.0.0.1:5002->3000` | `3000` | `acya-app_wood-app-network` | None | None | `0.00%` / `40.8 MiB` / `11` | None |
| **`wood-app-api`** | `acya-app-api` (`917f409d40f1`) | `root` | `127.0.0.1:8080->80` | `80, 443` | `acya-app_wood-app-network` | `storage/private/mobile` (rw), 2× Firebase JSON (ro) | `curl -f :80/api/ApiHealth/HealthCheck` | `0.06%` / `469 MiB` / `29` | None |
| **`admin-elance-back`** | `acya-app-admin-api` (`latest`) | `root` | `127.0.0.1:8082->80` | `80` | `acya-app_wood-app-network` | `wood-app.api/db` (ro), `/opt/acya-backup/state` (ro) | None | `0.39%` / `214.7 MiB` / `28` | None |
| **`8cdff3364501_wood-app-postgres`** | `postgres:15-alpine` (`9943612906a8`) | `postgres` (dropped by entrypoint) | None | `5432` | `acya-app_wood-app-network` | `postgres-data-new_2026_04_22` (rw), `db` (ro) | `pg_isready` | `0.00%` / `144.5 MiB` / `24` | None |
| **`n8n`** | `n8nio/n8n:latest` | `node` | `127.0.0.1:5678->5678` | `5678` | `acya_n8n_network`, `acya-app_wood-app-network` | `n8n_data` (rw) | None | `0.21%` / `364 MiB` / `20` | None |
| **`postgres-n8n`** | `postgres:15-alpine` (`9943612906a8`) | `postgres` | None | `5432` | `acya_n8n_network` | `postgres_n8n` (rw) | `pg_isready` | `0.03%` / `42.8 MiB` / `7` | None |
| **`acya-restore-test-pg`** | `postgres:15-alpine` | `postgres` | None | `5432` | `acya-restore-net` | `acya-restore-test-data` | None | `0.00%` / `87.7 MiB` / `6` | `2 GiB` |
| **`acya-restore-n8n-pg`** | `postgres:15-alpine` | `postgres` | None | `5432` | `acya-restore-n8n-net` | `acya-restore-n8n-data` | None | `0.00%` / `46.7 MiB` / `6` | `1.5 GiB` |

*Supporting containers (`wood-app-postgres`, `n8n`, `postgres-n8n`, `acya-restore-*-pg`) are intentionally excluded from Wave 5.3 runtime changes to avoid unnecessary database/automation restarts.*

---

## 3. Current Security Weaknesses (Verified Facts)

1. **Root Execution in All 4 Application Containers:** Compromise of Node.js or ASP.NET Core grants UID `0` inside the container, enabling modification of `/app` binaries/configs and root-owned file creation on host bind mounts (evidenced by `root:root` subdirectories in `/home/ubuntu/acya-app/storage/private/mobile/`).
2. **Default Linux Capabilities Retained:** None of the 4 containers drop Linux capabilities (`CapDrop=<no value>`) or enable `no-new-privileges` (`SecOpt=<no value>`).
3. **Writable Root Filesystems:** Attackers can drop webshells, binaries, or modified scripts anywhere in `/app` or `/usr`.
4. **Unbounded Resources:** All 4 app containers have `Mem=0`, `NanoCpus=0`, `Pids=<no value>`, allowing a runaway PDF/Excel export, memory leak, or fork loop to trigger the host OOM killer and impact PostgreSQL.

---

## 4. Proposed Hardened Architecture (Recommendations)

| Control | `elance-app-ui` | `admin-elance-front` | `wood-app-api` | `admin-elance-back` |
| :--- | :--- | :--- | :--- | :--- |
| **Runtime User** | `node` (`1000:1000`) | `node` (`1000:1000`) | `appuser` (`10001:10001`) | `appuser` (`10001:10001`) |
| **Internal Port** | `3000` (unchanged) | `3000` (unchanged) | `8080` (was `80`) | `8080` (was `80`) |
| **Published Port** | `127.0.0.1:5000:3000` | `127.0.0.1:5002:3000` | `127.0.0.1:8080:8080` | `127.0.0.1:8082:8080` |
| **`cap_drop`** | `["ALL"]` | `["ALL"]` | `["ALL"]` | `["ALL"]` |
| **`security_opt`** | `["no-new-privileges:true"]` | `["no-new-privileges:true"]` | `["no-new-privileges:true"]` | `["no-new-privileges:true"]` |
| **`read_only`** | `true` | `true` | `true` | `true` |
| **Writable `tmpfs`** | `/tmp:rw,noexec,nosuid,size=128m`<br>`/app/.next/cache:rw,noexec,nosuid,uid=1000,gid=1000,size=256m`<br>`/app/.next/server/route-cache:rw,noexec,nosuid,uid=1000,gid=1000,size=128m` | `/tmp:rw,noexec,nosuid,size=64m`<br>`/app/.next/cache:rw,noexec,nosuid,uid=1000,gid=1000,size=128m`<br>`/app/.next/server/route-cache:rw,noexec,nosuid,uid=1000,gid=1000,size=64m` | `/tmp:rw,nosuid,size=256m`<br>`/home/appuser/.aspnet/DataProtection-Keys:rw,noexec,nosuid,uid=10001,gid=10001,size=16m` | `/tmp:rw,nosuid,size=256m`<br>`/home/appuser/.aspnet/DataProtection-Keys:rw,noexec,nosuid,uid=10001,gid=10001,size=16m`<br>`/app/backups:rw,noexec,nosuid,uid=10001,gid=10001,size=256m`<br>`/app/welcome-emails:rw,noexec,nosuid,uid=10001,gid=10001,size=32m` |
| **Writable Bind Mounts** | None | None | `./storage/private/mobile:/app/storage/private/mobile:rw`<br>`./storage/private/support:/app/storage/private/support:rw` | None (`db` and `/opt/acya-backup/state` remain `:ro`) |

*(Note: `/tmp` on `.NET` containers omits `noexec` only if native JIT/QuestPDF SkiaSharp requires shared-memory/temp execution; we will verify during Phase C/D testing.)*

---

## 5. Per-Container Configuration Changes (Proposed)

### 5.1 `elance-app.ui/Dockerfile` & `bo-acya-app/admin-elance-front/Dockerfile`
In the `runner` stage (after `COPY` instructions):
```dockerfile
RUN mkdir -p /app/.next/cache /app/.next/server/route-cache \
    && chown -R node:node /app/.next
USER node
```
- **Next.js Feature Verification:** `next/image` writes to `/app/.next/cache/images` (writable tmpfs), App Router SSR/prerender writes to `/app/.next/server/route-cache` (writable tmpfs), fonts & static assets are served read-only from `.next/static` and `public`.
- **Known Edge Case (`POST /api/print-locale` in `elance-app.ui`):** `src/app/api/print-locale/route.ts:50` attempts `fs.writeFileSync('/app/src/locales/print-ar.json')`. That path already does not exist in standalone images; `GET /api/print-locale` falls back cleanly to bundled `defaultLocale`. If runtime editing of `print-ar.json` is used in production, it should be migrated to DB/API storage or a dedicated bind mount (flagged in Section 12).

### 5.2 `wood-app.api/Dockerfile`
In `base` / `final` stages:
```dockerfile
RUN groupadd -g 10001 appuser && useradd -u 10001 -g 10001 -m -s /usr/sbin/nologin appuser \
    && mkdir -p /home/appuser/.aspnet/DataProtection-Keys /app/storage/private/mobile /app/storage/private/support \
    && chown -R 10001:10001 /home/appuser /app/storage
...
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:8080/api/ApiHealth/HealthCheck || exit 1
USER 10001:10001
```
**Host Preflight Permissions Required Before Phase C:**
- `mkdir -p /home/ubuntu/acya-app/storage/private/support`
- `sudo chown -R 10001:10001 /home/ubuntu/acya-app/storage/private/mobile /home/ubuntu/acya-app/storage/private/support`
- `sudo chgrp 10001 /home/ubuntu/acya-app/storage/secrets /home/ubuntu/acya-app/storage/secrets/firebase-service-account.json /home/ubuntu/acya-app/storage/secrets/firebase-management-key.json`
- `sudo chmod 750 /home/ubuntu/acya-app/storage/secrets && sudo chmod 640 /home/ubuntu/acya-app/storage/secrets/*.json`

### 5.3 `bo-acya-app/admin-elance-back/Dockerfile`
In `runtime` stage:
```dockerfile
RUN groupadd -g 10001 appuser && useradd -u 10001 -g 10001 -m -s /usr/sbin/nologin appuser \
    && mkdir -p /home/appuser/.aspnet/DataProtection-Keys /app/backups /app/welcome-emails \
    && chown -R 10001:10001 /home/appuser /app/backups /app/welcome-emails
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
USER 10001:10001
```
*(Note: Keep `postgresql-client` installed because `BackupService.cs` invokes `pg_dump`. `/opt/acya-backup/state` is `0755 root:root` and JSON state files are `0644`, already readable by UID `10001`.)*

---

## 6. Docker Compose Changes (Proposed)

For each of the 4 services in `docker-compose.yml`:
- Add `cap_drop: ["ALL"]`, `security_opt: ["no-new-privileges:true"]`, `read_only: true`, `tmpfs: [...]`, `pids_limit`, and `deploy.resources` (`limits` + `reservations`) or compose v2 `mem_limit`/`mem_reservation`/`cpus`.
- **`api`:** Change `ASPNETCORE_URLS=http://+:8080`, `ports: ["127.0.0.1:8080:8080"]`, add `./storage/private/support:/app/storage/private/support`.
- **`admin-api`:** Change `ASPNETCORE_URLS=http://+:8080`, `ports: ["127.0.0.1:8082:8080"]`.
- **`admin-ui`:** Update `BACKEND_INTERNAL_URL=http://admin-api:8080/api/` and add **`CORE_INTERNAL_URL=http://api:8080/api/`** (critical: `mobileBackend.ts:25` otherwise falls back to `http://api:80/api/`!).
- **Nginx & Firewall Untouched:** Host published ports remain `127.0.0.1:5000`, `127.0.0.1:5002`, `127.0.0.1:8080`, `127.0.0.1:8082`, so **zero Nginx or Wave 5.1 firewall changes are required**.

### Preserved Service-to-Service Connectivity Matrix
- Main UI → Core API: browser calls `https://acya.site/api/` → Nginx → `127.0.0.1:8080` → `wood-app-api:8080` (**preserved**).
- Admin UI → Admin API: `BACKEND_INTERNAL_URL=http://admin-api:8080/api/` (**preserved**).
- Admin UI → Core API (Mobile management): `CORE_INTERNAL_URL=http://api:8080/api/` (**preserved**).
- Core API & Admin API → PostgreSQL (`postgres:5432`): internal bridge `acya-app_wood-app-network` (**preserved**).
- Admin API → Backup Scheduler (`host.docker.internal:9095`): `extra_hosts` + Wave 5.1 rule `172.18.0.0/16 -> 9095` (**preserved**).
- n8n ↔ `postgres-n8n` & Core/Admin API → `http://n8n:5678`: (**preserved**, untouched).

---

## 7. Resource Limit Recommendations (Grounded in Host Capacity & Observed Usage)

Host total: **6 vCPUs / 11.4 GiB RAM** (`7.7 GiB` currently available). Combined app memory limits = `4.5 GiB` (leaving ~`7 GiB` for PostgreSQL, n8n, OS page cache, and backups).

| Container | Observed Mem / PIDs | Memory Limit | Memory Reservation | CPU Limit | PID Limit | Justification & Monitoring Indicators |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **`wood-app-api`** | `469 MiB` / `29` | **`2048m`** | `512m` | `2.0` | `256` | Headroom (~4.3× baseline) for QuestPDF, ClosedXML Excel exports, EF Core migrations, and 4 background services. Watch `container_memory_working_set_bytes` & OOM events. |
| **`admin-elance-back`** | `215 MiB` / `28` | **`1024m`** | `256m` | `1.5` | `256` | Headroom (~4.7× baseline) for `pg_dump` subprocesses, provisioning, and SaaS lifecycle scheduler. |
| **`elance-app-ui`** | `48 MiB` / `11` | **`1024m`** | `128m` | `1.5` | `128` | Generous headroom for Next.js 16 SSR bursts and `next/image` sharp resizing. |
| **`admin-elance-front`** | `41 MiB` / `11` | **`512m`** | `128m` | `1.0` | `128` | Low-concurrency internal backoffice UI (~12× current baseline). |

---

## 8. Compatibility and Regression Risks

1. **Port `80` → `8080` Cutover Window (`admin-ui` ↔ `api`/`admin-api`):** Deploying `api` on `8080` before `admin-ui` has `CORE_INTERNAL_URL=http://api:8080/api/` would temporarily break Admin Backoffice Mobile Builds/Releases until `admin-ui` is updated. **Mitigation:** Update `admin-ui` env vars in lockstep with Phase C/D (or temporarily add a brief cutover window during low traffic).
2. **Firebase Secrets `EACCES` on `wood-app-api`:** If `storage/secrets/*.json` stay `0600 root:root` / `ubuntu:ubuntu`, FCM push notifications and Firebase app provisioning will fail under UID `10001`. **Mitigation:** Apply group `10001` + `chmod 640` preflight and verify `sudo docker exec wood-app-api test -r /app/secrets/firebase-service-account.json && test -r /app/secrets/firebase-management-key.json`.
3. **Ephemeral DataProtection Keys on `tmpfs`:** Placing `.aspnet/DataProtection-Keys` on `tmpfs` rotates DataProtection keys on container restart (same as current ephemeral container rootfs — JWT auth uses `JWT_SECRET_MAIN`/`JWT_SECRET_ADMIN`, NOT DataProtection, so customer JWT sessions are unaffected).
4. **QuestPDF / ClosedXML / `pg_dump` Temp Writes:** Verified `/tmp` `tmpfs` (`256m`) provides ample space; if a tenant schema `pg_dump` exceeds `256m`, `/app/backups` can be sized to `512m` or bind-mounted.

---

## 9. Security Validation Matrix (16 Concrete Tests)

| # | Check | Command | Expected Result |
| :-: | :--- | :--- | :--- |
| 1 | Non-root inspect | `sudo docker inspect -f '{{.Name}} User={{.Config.User}}' elance-app-ui admin-elance-front wood-app-api admin-elance-back` | `node` / `10001:10001` (never empty or `0`) |
| 2 | Live `id` | `sudo docker exec <c> id` | `uid=1000(node)` (UIs) / `uid=10001(appuser)` (APIs) |
| 3 | Read-only rootfs | `sudo docker inspect -f '{{.Name}} RO={{.HostConfig.ReadonlyRootfs}}' <c>` | `RO=true` |
| 4 | `tmpfs` writable | `sudo docker exec <c> sh -c 'touch /tmp/w53 && rm /tmp/w53'` | Exit `0` |
| 5 | Rootfs write denied | `sudo docker exec <c> sh -c 'touch /app/illegal_write'` | Exit non-zero (`Read-only file system`) |
| 6 | Capabilities dropped | `sudo docker inspect -f '{{.HostConfig.CapDrop}}' <c>` | `[ALL]` |
| 7 | `no-new-privileges` | `sudo docker inspect -f '{{.HostConfig.SecurityOpt}}' <c>` | `[no-new-privileges:true]` |
| 8 | Resource limits | `sudo docker inspect -f '{{.HostConfig.Memory}} {{.HostConfig.NanoCpus}} {{.HostConfig.PidsLimit}}' <c>` | Non-zero values matching Section 7 |
| 9 | Healthcheck | `curl -sf http://127.0.0.1:8080/api/ApiHealth/HealthCheck` + `docker ps` | `{"status":"Healthy","database":"Connected"}`, `(healthy)` |
| 10 | Frontend & API routes | `curl -sSI https://acya.site/ https://admin.acya.site/ https://socobois.acya.site/` | `HTTP/2 200` on all |
| 11 | Auth & RBAC (`CRIT-01`/`02`) | Unauth `GET /api/Article` (`401`); tenant Admin → `/api/admin/mobile/releases` (`403`) | `401` / `403` preserved |
| 12 | Uploads & secrets readability | `sudo docker exec wood-app-api sh -c 'test -w /app/storage/private/mobile && test -w /app/storage/private/support && test -r /app/secrets/firebase-service-account.json && test -r /app/secrets/firebase-management-key.json'` | Exit `0` |
| 13 | Database connectivity | `HealthCheck` + `GET /api/Enterprise/config` (`socobois`) | `HTTP 200` |
| 14 | Backup & Scheduler | `sudo docker exec admin-elance-back test -r /opt/acya-backup/state/last-success.json` + scheduler `:9095` reachability | Exit `0`, scheduler reachable |
| 15 | Monitoring | `curl -sS http://51.210.10.108:9100/metrics` (from allowed IP) & `iptables -L INPUT -n -v \| grep 9100` | Rule intact, counters incrementing |
| 16 | Log cleanliness | `sudo docker logs --tail 50 <c> \| grep -iE "EACCES\|EROFS\|Permission denied\|Read-only"` | Zero matches |

---

## 10. Rollback Strategy

1. **Pre-Change Preservation:** Verify latest Restic backup (`last-success.json`), copy `docker-compose.yml` and all 4 Dockerfiles to `backups/wave53/`, save `docker inspect` JSON snapshot, and tag current images as `:rollback-wave53` (preserving `:rollback-wave52` and `:rollback-20261130`).
2. **Instant Per-Service Rollback:**
   ```bash
   sudo cp /home/ubuntu/acya-app/backups/wave53/docker-compose.yml.orig /home/ubuntu/acya-app/docker-compose.yml
   sudo docker tag <image>:rollback-wave53 <image>:latest
   cd /home/ubuntu/acya-app && sudo docker compose up -d --no-deps <service>
   ```
3. **Host File Permissions:** `storage/secrets` group `10001` (`640`) remains readable by `root` and `ubuntu`, so rollback to root container requires zero permission reversal. Never delete Docker volumes.

---

## 11. Staged Deployment Plan (One Service at a Time)

- **Phase A — `elance-app-ui`:** Update `elance-app.ui/Dockerfile` (`USER node`) + `docker-compose.yml` (`elance-app-ui` block) → build & deploy `--no-deps` → run Tests 1–10 & 16 (including `next/image` and `/robots.txt`, `/sitemap.xml`). Rollback trigger: any `502`/`500` or `EROFS` in logs.
- **Phase B — `admin-elance-front`:** Update `bo-acya-app/admin-elance-front/Dockerfile` (`USER node`) + `docker-compose.yml` (`admin-ui` block) → build & deploy `--no-deps` → run Tests 1–10 & 16 (`https://admin.acya.site/`, `/login`, `/api/auth/session`). Rollback trigger: any `502`/`500` or `EROFS`.
- **Phase C — `wood-app-api`:** Apply host preflight permissions on `storage/private/{mobile,support}` & `storage/secrets` → update `wood-app.api/Dockerfile` (`USER 10001:10001`, port `8080`, `HEALTHCHECK`) + `docker-compose.yml` (`api` block + add `CORE_INTERNAL_URL=http://api:8080/api/` to `admin-ui`) → build & deploy `api`, then recreate `admin-ui` (`--no-deps`) → run Tests 1–16 (including `CRIT-01`/`CRIT-02` & PDF generation). Rollback trigger: `unhealthy` status, `EACCES`, or mobile admin proxy failure.
- **Phase D — `admin-elance-back`:** Update `bo-acya-app/admin-elance-back/Dockerfile` (`USER 10001:10001`, port `8080`) + `docker-compose.yml` (`admin-api` block + `admin-ui` `BACKEND_INTERNAL_URL=http://admin-api:8080/api/`) → build & deploy `admin-api`, then recreate `admin-ui` (`--no-deps`) → run Tests 1–16 (including `/opt/acya-backup/state` readability and Backup Scheduler `:9095`). Rollback trigger: admin login failure, `EACCES`, or scheduler error.

---

## 12. Unresolved Questions & Open Decisions

1. **`POST /api/print-locale` in `elance-app.ui`:** Does any tenant use runtime editing of `print-ar.json` via `POST /api/print-locale`? (Read-only fallback works cleanly; if runtime writes are needed, a small writable mount or DB persistence is required.)
2. **Stale Restore Containers (`acya-restore-test-pg`, `acya-restore-n8n-pg`):** Up 6 weeks (`134 MiB` RAM combined). Confirm whether to leave running or stop (`docker stop`, keeping volumes intact) in a separate cleanup step.
3. **TEJ XML Export (`TejIntegration.cs:491`):** Verify whether `outputDirectory` passed to `TejIntegration` points to `/tmp` or a path inside `/app` (if `/app/...`, add that path to `tmpfs` or a writable bind mount before Phase C).

---

## 13. Final Recommendation (Updated After Technical Review)

- **Phases A & B (`elance-app-ui`, `admin-elance-front`):** **READY FOR PHASE A/B AUTHORIZATION.** All runtime write paths (`/tmp`, `/app/.next/cache`, `/app/.next/server/route-cache`) are verified via `docker diff`, current cache usage is `< 3 MB`, zero host permission changes are needed, and zero internal port changes are involved.
- **Phases C & D (`wood-app-api`, `admin-elance-back`):** **NOT READY** until the required corrections in **Section 14** are approved — specifically: (1) approving persistent named volumes for DataProtection keys and `/app/backups` instead of `tmpfs`, (2) approving group/setgid permission strategy (preserving file owners), and (3) selecting between **Option 1 (`net.ipv4.ip_unprivileged_port_start=80`, zero n8n/code churn)** vs **Option 2 (port `8080` migration requiring updates to 2 live n8n workflows + `HealthController.cs`)**.

---

## 14. Review Findings and Required Corrections

### 14.1 ASP.NET Core DataProtection Key Persistence
- **Original Proposal:** Mount `/home/appuser/.aspnet/DataProtection-Keys` on `tmpfs` (`16m`).
- **Investigation Performed:** Searched both `wood-app.api` and `admin-elance-back` for `IDataProtectionProvider`, `AddDataProtection`, `PersistKeysTo*`, `ValidateAntiForgeryToken`, `AddCookie`, `AddIdentity`, and inspected password reset token generation (`AccountController.cs:403-408`) and admin cookie handling (`admin-elance-back/Program.cs:54`).
- **Verified Evidence:**
  - Neither API explicitly uses `IDataProtectionProvider`, antiforgery tokens, or ASP.NET Core cookie encryption. Password reset tokens use `SHA256` hashes stored in PostgreSQL; auth uses stateless HS256 JWTs (`JWT_SECRET_MAIN` / `JWT_SECRET_ADMIN`), with `admin_session_token` storing the raw JWT.
  - However, ASP.NET Core automatically initializes a default key ring on startup (confirmed via `docker diff`: `/root/.aspnet/DataProtection-Keys/key-*.xml` in both containers). Unlike the current container writable layer (which survives `docker restart`), `tmpfs` wipes keys on **every** restart.
- **Risk:** Silent key regeneration on every restart; future breakage if antiforgery, OAuth state, or DataProtection is ever introduced.
- **Corrected Recommendation:** Replace `tmpfs` with **two separate persistent named Docker volumes** — `wood_app_api_dpkeys` and `admin_api_dpkeys` (preserving strict key-ring isolation between the two APIs, owned by `10001:10001`) mounted at `/home/appuser/.aspnet/DataProtection-Keys`.
- **Implementation Prerequisites:** Pre-initialize volume ownership to `10001:10001` before Phase C/D startup.
- **Rollback Implications:** Additive volumes; reverting Compose leaves old container behavior untouched.

### 14.2 Host File Permissions (Preserve Existing Ownership)
- **Original Proposal:** `chown -R 10001:10001 storage/private/mobile storage/private/support`.
- **Investigation Performed:** Checked `storage/private/mobile` (`740 MB` across `mansour-construction` `398 MB`, `socofeb` `284 MB`, `zaiemtex` `58 MB`), `storage/secrets/` exact modes, filesystem type (`ext4` on `/dev/sda1`), and `setfacl`/`getfacl` availability (`acl` package not installed).
- **Verified Evidence:**
  - `storage/private/mobile/` subdirs are `drwxr-xr-x root:root`.
  - `storage/secrets/` is `drwx------ ubuntu:ubuntu`; `firebase-management-key.json` is `-rw------- root:root`; `firebase-service-account.json` is `-rw------- ubuntu:ubuntu`.
- **Risk:** Recursive `chown -R 10001:10001` mutates ownership of historical customer mobile artifacts unnecessarily.
- **Corrected Recommendation:** Preserve all existing file owners (`root` / `ubuntu`) and use a **dedicated group GID `10001` + `setgid` (`2775`)**:
  - `storage/private/mobile` & `storage/private/support`:
    - **Before:** `drwxr-xr-x root:root` (dirs), `-rw-r--r-- root:root` (files)
    - **After:** `drwxrwsr-x root:10001` (`chmod 2775`, setgid ensures new uploads inherit group `10001`), `-rw-rw-r-- root:10001` (`chmod 664`) — original owners preserved!
  - `storage/secrets/`:
    - **Before:** `drwx------ ubuntu:ubuntu` (`0700`); `firebase-management-key.json` `-rw------- root:root` (`0600`); `firebase-service-account.json` `-rw------- ubuntu:ubuntu` (`0600`)
    - **After:** `drwxr-x--- ubuntu:10001` (`0750`); `firebase-management-key.json` `-rw-r----- root:10001` (`0640`); `firebase-service-account.json` `-rw-r----- ubuntu:10001` (`0640`) — zero world access (`o-rwx`), original owners preserved!
  - *(Alternative if preferred: install `acl` and apply `setfacl -R -m u:10001:rwX,d:u:10001:rwX` on `mobile`/`support` and `u:10001:r` on `secrets` without touching any owner or group.)*
- **Rollback Implications:** `root` and `ubuntu` retain full access under both approaches; rollback requires zero permission reversal.

### 14.3 Backup Service (`/app/backups` and `/app/welcome-emails`)
- **Original Proposal:** Mount `/app/backups` (`256m`) and `/app/welcome-emails` (`32m`) on `tmpfs`.
- **Investigation Performed:** Inspected `BackupService.cs`, `BackupController.cs:209-245`, `SaaSLifecycleScheduler.cs:296`, `TenantProvisioningService.cs:368`, and queried actual PostgreSQL sizes (`wood-app-db` = `97 MB`, largest schema `tenant_socofeb` = `11 MB`).
- **Verified Evidence:** `BackupController.RequestBackup` and `SaaSLifecycleScheduler` generate persistent `backup_{slug}_{timestamp}.dump` files in `/app/backups` that remain on disk for later download via `GET /api/admin/backup/download/{jobId}` (not deleted after generation).
- **Risk:** Placing `/app/backups` on `tmpfs` would **wipe tenant backup dumps on container restart** and consume container cgroup RAM as multiple dumps accumulate.
- **Corrected Recommendation:** Mount `/app/backups` and `/app/welcome-emails` on **persistent named Docker volumes** (`admin_api_backups` and `admin_api_welcome_emails`, owned by `10001:10001`) — **never `tmpfs`**.
- **Rollback Implications:** Additive persistent volumes; backup integrity is preserved across restarts and rollbacks.

### 14.4 Internal Port `80` → `8080` Migration (Critical Discovery)
- **Original Proposal:** Change Kestrel inside `wood-app-api` and `admin-elance-back` from port `80` to `8080` and update `admin-ui` env vars.
- **Investigation Performed:** Audited all repository files AND queried live `n8n` `workflow_entity` in `postgres-n8n`.
- **Verified Evidence — Complete List of Internal `:80` Callers:**
  1. **Live active n8n workflow `Élancée AI — SOCOFEB — WhatsApp Production Agent` (`active=t`):** calls **`http://admin-api:80/api/webhooks/whatsapp/verify`**
  2. **Live active n8n workflow `ACYA - Email Events` (`active=t`):** calls **`http://admin-api:80/api/webhooks/email/mailgun`**
  3. **`admin-elance-back` [`appsettings.json:26`](file:///home/ubuntu/acya-app/bo-acya-app/admin-elance-back/src/ms.admin.api.acya/appsettings.json#L26) & [`HealthController.cs:62`](file:///home/ubuntu/acya-app/bo-acya-app/admin-elance-back/src/ms.admin.api.acya/Controllers/HealthController.cs#L62):** calls **`http://wood-app-api:80/api/ApiHealth/HealthCheck`**
  4. **`admin-elance-front`:** `docker-compose.yml:180` (`BACKEND_INTERNAL_URL=http://admin-api:80/api/`), `login/route.ts:13`, `update-username/route.ts:18`, `mobileBackend.ts:22,25` (`CORE_INTERNAL_URL` fallback `http://api:80/api/`).
- **Risk:** Moving `.NET` containers to port `8080` without updating both active n8n workflows and `HealthController.cs` would **break live WhatsApp & Mailgun webhooks and Admin API health monitoring**. Even with coordinated updates, port `80 → 8080` introduces a brief (`~5–15s`) cutover window (NOT zero downtime).
- **Corrected Recommendation (Two Options):**
  - **Option 1 (Strongly Recommended — Preserves Port `80` Safely as Non-Root):** Keep Kestrel on internal port `80` while running as **`USER 10001:10001`** with **`cap_drop: ["ALL"]`** and **`no-new-privileges:true`** by setting `sysctls: ["net.ipv4.ip_unprivileged_port_start=80"]` on `api` and `admin-api` in `docker-compose.yml` (supported natively on Linux kernel `6.14.0-37-generic`). Result: **zero port migration, zero n8n workflow edits, zero `HealthController` edits, zero cutover outage between services**.
  - **Option 2 (Explicit Port `8080` Migration):** Only if Option 1 is rejected — requires updating `appsettings.json` + `HealthController.cs`, editing both live n8n workflows in n8n UI/DB, updating `admin-ui` (`BACKEND_INTERNAL_URL` + `CORE_INTERNAL_URL`), and accepting a `~5–15s` brief unavailability window during each API+UI swap.

### 14.5 Unresolved Application Questions — Resolved With Evidence
- **A. `PUT /api/print-locale` (`elance-app.ui`):**
  - **Verified Evidence:** [`src/components/settings/print-tab.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/settings/print-tab.tsx#L369) calls `PUT /api/print-locale`, which attempts `fs.writeFileSync('/app/src/locales/print-ar.json')`. Current Nginx access logs (`woodapp-access.log`, `woodapp-tenant-access.log`) show **0 hits** for `print-locale`. Furthermore, `/app/src/locales/print-ar.json` does not exist in standalone images, so `GET` safely returns bundled `defaultLocale`.
  - **Corrected Recommendation:** Safe for Phase A `read_only: true` as-is (`GET` unaffected). If runtime editing of Arabic print labels is later needed, migrate persistence to the Core API database.
- **B. TEJ XML Export (`TejIntegration.cs:491 & 715`):**
  - **Verified Evidence:** `UploadDeclarationAsync` defaults `tempDirectory = "temp"` (resolving to **`/app/temp`**), writes the XML, uploads it, and deletes it in `finally { File.Delete(path); }`.
  - **Corrected Recommendation:** Add `/app/temp:rw,noexec,nosuid,uid=10001,gid=10001,size=32m` to `wood-app-api`'s `tmpfs` list (or refactor `tempDirectory` to `Path.GetTempPath()`).

### 14.6 Resource & `tmpfs` Sizing Corrections
- **Verified Evidence:** Live `elance-app-ui` cache = `208 KB` (`.next/cache`) + `2.5 MB` (`route-cache`) + `4 KB` (`/tmp`); `admin-elance-front` = `716 KB` (`route-cache`) + `4 KB` (`/tmp`). Because Linux cgroups charge `tmpfs` usage directly against container `mem_limit`, oversized `tmpfs` allocations risk OOM if filled.
- **Corrected Sizing:**
  - `elance-app-ui` (`mem_limit: 1024m`): `/tmp` `64m`, `/app/.next/cache` `128m`, `/app/.next/server/route-cache` `64m` (max `256m` total `tmpfs`, leaving `768m` guaranteed for Node heap).
  - `admin-elance-front` (`mem_limit: 512m`): `/tmp` `32m`, `/app/.next/cache` `64m`, `/app/.next/server/route-cache` `32m` (max `128m` total `tmpfs`, leaving `384m` guaranteed for Node heap).
  - `wood-app-api` (`mem_limit: 2048m`): `/tmp` `256m`, `/app/temp` `32m` (DataProtection moved to persistent volume `wood_app_api_dpkeys`; `storage/private/{mobile,support}` on host bind mounts).
  - `admin-elance-back` (`mem_limit: 1024m`): `/tmp` `128m` (DataProtection, `/app/backups`, and `/app/welcome-emails` all moved to persistent named volumes — zero RAM pressure from `pg_dump`!).

