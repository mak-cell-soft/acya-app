# ACYA OMEGA — Wave 5.3 Phases C & D Final Execution Checklist (`wood-app-api` & `admin-elance-back`)

**Checklist ID:** ACYA-WAVE5-3-CD-CHECKLIST-20261130  
**Date:** 2026-11-30 (UTC)  
**Mode:** Strictly Read-Only Pre-Execution Assessment (Zero Production Changes Made)  
**Confirmed Architecture:** **Option 1** — Retain Kestrel on internal port `80` with per-container `sysctls: ["net.ipv4.ip_unprivileged_port_start=80"]`, `USER 10001:10001`, `cap_drop: ["ALL"]`, `no-new-privileges:true`, `read_only: true`, and persistent named Docker volumes.

---

## 1. Executive Summary

Following successful validation of Wave 5.3 Phases A (`elance-app-ui`) and B (`admin-elance-front`), this checklist prepares the final, zero-port-migration hardening plan for:
- **Phase C:** `wood-app-api` (Core ERP `.NET 7` API)
- **Phase D:** `admin-elance-back` (Administration `.NET 8` API)

Retaining internal port `80` via `net.ipv4.ip_unprivileged_port_start=80` preserves **100% of internal service-to-service dependencies** — including live active `n8n` WhatsApp & Mailgun webhook workflows, `admin-elance-back` `HealthController`, and `admin-elance-front` internal URLs — with zero workflow edits, zero Nginx edits, and zero firewall changes.

Read-only verification confirmed:
- Zero existing files exist inside the live ephemeral container directories (`/app/backups`, `/app/welcome-emails`, `/app/storage/private/support`, `/app/temp`), so mounting persistent named volumes/bind mounts will **not** hide any existing data.
- Historical mobile APKs (`740 MB` in `storage/private/mobile/`) are already `0644` (world-readable by UID `10001`) and immutable once uploaded; therefore **no recursive `chown` or `chmod` on historical `.apk` files is needed**.
- **Readiness Verdict:** **READY FOR PHASE C AUTHORIZATION** (followed by Phase D only after Phase C passes all 18 validation checks).

---

## 2. Current Infrastructure Observations (Verified Facts)

- **Docker Engine:** Client `28.2.2` / Server `28.2.2` on Ubuntu Linux `6.14.0-37-generic` (`6 vCPUs`, `11.4 GiB RAM`, `7.7 GiB` available, `4.0 GiB` swap).
- **Host Sysctl:** `net.ipv4.ip_unprivileged_port_start = 1024` (host default remains untouched; override is scoped strictly inside `wood-app-api` and `admin-elance-back` network namespaces).
- **Live API Containers:**
  - `wood-app-api` (`ea34d0ebfd5e`, image `917f409d40f1`): `509.5 MiB` RAM, `32` PIDs, `0.06%` CPU, running as `root`, port `127.0.0.1:8080->80/tcp`.
  - `admin-elance-back` (`724814187a6c`, image `acya-app-admin-api`): `218.8 MiB` RAM, `28` PIDs, `1.20%` CPU, running as `root`, port `127.0.0.1:8082->80/tcp`.
- **Live Ephemeral Directory Check (`docker exec ... ls -la`):**
  - `admin-elance-back`: `/app/backups` (absent), `/app/welcome-emails` (absent).
  - `wood-app-api`: `/app/storage/private/support` (absent), `/app/temp` (absent).
- **Host Secret Permissions (`storage/secrets/`):**
  - `/home/ubuntu/acya-app/storage/secrets/`: `drwx------ ubuntu:ubuntu` (`0700`)
  - `firebase-management-key.json`: `-rw------- root:root` (`0600`)
  - `firebase-service-account.json`: `-rw------- ubuntu:ubuntu` (`0600`)
- **Manual Full Restic Backup Command Verified (`acya-backup-runner.service`):**
  ```bash
  sudo /opt/acya-backup/bin/acya-backup-runner --config /opt/acya-backup/config/backup.json --mode full --trigger manual
  ```

---

## 3. Phase C Implementation Checklist — `wood-app-api`

- [ ] **C.1 Fresh Restic Backup:** Run manual full Restic backup and record `runId` / snapshot ID from `/opt/acya-backup/state/last-success.json`.
- [ ] **C.2 Preserve Rollback Artifacts:** Save `docker-compose.yml`, `wood-app.api/Dockerfile`, `docker inspect wood-app-api` JSON to `/home/ubuntu/acya-app/backups/wave53-cd/`; tag `acya-app-api:latest` as `acya-app-api:rollback-wave53c`.
- [ ] **C.3 Pre-Create & Initialize Persistent DataProtection Volume (`wood_app_api_dpkeys`):** Create volume and set root dir ownership to `10001:10001` (Section 6).
- [ ] **C.4 Apply Narrow Host Permissions (Section 7):**
  - Create `/home/ubuntu/acya-app/storage/private/support` (`chgrp 10001`, `chmod 2775`).
  - Apply non-recursive `chgrp 10001 && chmod 2775` ONLY to `storage/private/mobile` and its 3 top-level tenant directories (`mansour-construction`, `socofeb`, `zaiemtex`). **Leave all historical `{buildNumber}` dirs and `.apk` files untouched.**
  - Apply `chgrp 10001` + `chmod 750` on `storage/secrets/` and `chgrp 10001` + `chmod 640` on both Firebase JSON files (preserving `ubuntu`/`root` owners).
- [ ] **C.5 Update `wood-app.api/Dockerfile`:** Add `appuser` (`10001:10001`), pre-create `/home/appuser/.aspnet/DataProtection-Keys`, `/app/storage/private/mobile`, `/app/storage/private/support`, `/app/temp` owned by `10001:10001`; keep `ASPNETCORE_URLS=http://+:80` and `HEALTHCHECK` on `:80`; set `USER 10001:10001`.
- [ ] **C.6 Update `docker-compose.yml` (`api` block ONLY):** Add `sysctls`, `cap_drop`, `security_opt`, `read_only`, `tmpfs`, `wood_app_api_dpkeys` volume, `./storage/private/support` bind mount, and resource limits (Section 5).
- [ ] **C.7 Build & Deploy (`--no-deps`):** `sudo docker compose config --quiet && sudo docker compose build --no-cache api && sudo docker compose up -d --no-deps api`.
- [ ] **C.8 Run All Phase C Validations (Section 11):** Must pass 100% before starting Phase D.

---

## 4. Phase D Implementation Checklist — `admin-elance-back`

*(Gate: Do NOT start Phase D until 100% of Phase C validations pass.)*

- [ ] **D.1 Preserve Rollback Artifacts:** Save `bo-acya-app/admin-elance-back/Dockerfile`, `docker inspect admin-elance-back` JSON to `/home/ubuntu/acya-app/backups/wave53-cd/`; tag `acya-app-admin-api:latest` as `acya-app-admin-api:rollback-wave53d`.
- [ ] **D.2 Pre-Create & Initialize 3 Persistent Named Volumes:** `admin_api_dpkeys`, `admin_api_backups`, `admin_api_welcome_emails` owned by `10001:10001` (Section 6).
- [ ] **D.3 Update `bo-acya-app/admin-elance-back/Dockerfile`:** Add `appuser` (`10001:10001`), pre-create `/home/appuser/.aspnet/DataProtection-Keys`, `/app/backups`, `/app/welcome-emails` owned by `10001:10001`; keep `postgresql-client` (needed by `BackupService.cs`) and `EXPOSE 80`; set `USER 10001:10001`.
- [ ] **D.4 Update `docker-compose.yml` (`admin-api` block ONLY):** Add `sysctls`, `cap_drop`, `security_opt`, `read_only`, `tmpfs: [/tmp]`, the 3 persistent volumes, and resource limits (Section 5).
- [ ] **D.5 Build & Deploy (`--no-deps`):** `sudo docker compose config --quiet && sudo docker compose build --no-cache admin-api && sudo docker compose up -d --no-deps admin-api`.
- [ ] **D.6 Run All Phase D Validations (Section 11):** Verify admin login/session, `HealthController`, `/opt/acya-backup/state` readability, Backup Scheduler `:9095`, n8n webhook reachability, persistent `/app/backups`, `/app/welcome-emails`, and `admin_api_dpkeys`.

---

## 5. Docker Compose Changes Required (Proposed)

### `api` (`wood-app-api`)
```yaml
    sysctls:
      - net.ipv4.ip_unprivileged_port_start=80
    cap_drop:
      - ALL
    security_opt:
      - no-new-privileges:true
    read_only: true
    tmpfs:
      - /tmp:rw,nosuid,size=256m
      - /app/temp:rw,noexec,nosuid,uid=10001,gid=10001,size=32m
    mem_limit: 2048m
    mem_reservation: 512m
    cpus: 2.0
    pids_limit: 256
    volumes:
      - ./storage/private/mobile:/app/storage/private/mobile
      - ./storage/private/support:/app/storage/private/support
      - wood_app_api_dpkeys:/home/appuser/.aspnet/DataProtection-Keys
      - ./storage/secrets/firebase-service-account.json:/app/secrets/firebase-service-account.json:ro
      - ./storage/secrets/firebase-management-key.json:/app/secrets/firebase-management-key.json:ro
```

### `admin-api` (`admin-elance-back`)
```yaml
    sysctls:
      - net.ipv4.ip_unprivileged_port_start=80
    cap_drop:
      - ALL
    security_opt:
      - no-new-privileges:true
    read_only: true
    tmpfs:
      - /tmp:rw,nosuid,size=128m
    mem_limit: 1024m
    mem_reservation: 256m
    cpus: 1.5
    pids_limit: 256
    volumes:
      - ./wood-app.api/db:/app/db:ro
      - /opt/acya-backup/state:/opt/acya-backup/state:ro
      - admin_api_dpkeys:/home/appuser/.aspnet/DataProtection-Keys
      - admin_api_backups:/app/backups
      - admin_api_welcome_emails:/app/welcome-emails
```

### Top-Level `volumes:` Block (Explicit Deterministic Names)
```yaml
volumes:
  wood_app_api_dpkeys:
    name: acya-app_wood_app_api_dpkeys
  admin_api_dpkeys:
    name: acya-app_admin_api_dpkeys
  admin_api_backups:
    name: acya-app_admin_api_backups
  admin_api_welcome_emails:
    name: acya-app_admin_api_welcome_emails
```

---

## 6. Persistent Volumes & Ownership Initialization Strategy

Docker creates new named volumes owned by `root:root` (`0755`), which causes `EACCES` for `USER 10001:10001` unless initialized first. Before each phase, initialize the volume's root directory ownership cleanly inside a one-shot Alpine container (with both `chown` and `chmod` strictly inside `sh -c '...'`):
```bash
# Phase C
sudo docker volume create acya-app_wood_app_api_dpkeys
sudo docker run --rm \
  -v acya-app_wood_app_api_dpkeys:/vol \
  alpine:3.20 \
  sh -c 'chown 10001:10001 /vol && chmod 700 /vol'

# Phase D
for v in acya-app_admin_api_dpkeys acya-app_admin_api_backups acya-app_admin_api_welcome_emails; do
  sudo docker volume create "$v"
  sudo docker run --rm \
    -v "$v:/vol" \
    alpine:3.20 \
    sh -c 'chown 10001:10001 /vol && chmod 750 /vol'
done
```
*(Justification: Separates `wood_app_api_dpkeys` and `admin_api_dpkeys` to maintain strict application key-ring isolation; guarantees `/app/backups` and `/app/welcome-emails` persist across restarts and never consume container RAM.)*

---

## 7. Narrowest Mobile Storage & Secrets Permission Strategy

**Code Audit of [`LocalFileSystemMobileArtifactStorage.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/Mobile/LocalFileSystemMobileArtifactStorage.cs):**
- `GetArtifactStreamAsync` (line 73): `FileAccess.Read` only → existing `.apk` files (`-rw-r--r-- root:root`) are **already readable** by UID `10001`.
- `SaveArtifactAsync` (lines 81–91): Creates new `{tenantSlug}/{buildNumber}/{fileName}` where `buildNumber` increments monotonically → UID `10001` only needs write access on `mobile/` and the 3 immediate tenant directories to create new `{buildNumber}` folders (which will be owned by `10001:10001`).
- `DeleteArtifactAsync` (line 135): Only ever needed for newly created builds owned by `10001:10001` (historical published builds are immutable).

**Exact Non-Recursive Commands (Preserves 100% of Historical File Owners & Modes):**
```bash
# 1. Support attachments directory (new)
mkdir -p /home/ubuntu/acya-app/storage/private/support
sudo chgrp 10001 /home/ubuntu/acya-app/storage/private/support
sudo chmod 2775 /home/ubuntu/acya-app/storage/private/support

# 2. Mobile storage: ONLY top-level dir + 3 tenant dirs (NO recursive chown/chmod on 740MB APKs!)
sudo chgrp 10001 /home/ubuntu/acya-app/storage/private/mobile \
  /home/ubuntu/acya-app/storage/private/mobile/mansour-construction \
  /home/ubuntu/acya-app/storage/private/mobile/socofeb \
  /home/ubuntu/acya-app/storage/private/mobile/zaiemtex
sudo chmod 2775 /home/ubuntu/acya-app/storage/private/mobile \
  /home/ubuntu/acya-app/storage/private/mobile/mansour-construction \
  /home/ubuntu/acya-app/storage/private/mobile/socofeb \
  /home/ubuntu/acya-app/storage/private/mobile/zaiemtex

# 3. Firebase secrets: owner preserved, group 10001 read-only, zero world access
sudo chgrp 10001 /home/ubuntu/acya-app/storage/secrets \
  /home/ubuntu/acya-app/storage/secrets/firebase-service-account.json \
  /home/ubuntu/acya-app/storage/secrets/firebase-management-key.json
sudo chmod 750 /home/ubuntu/acya-app/storage/secrets
sudo chmod 640 /home/ubuntu/acya-app/storage/secrets/firebase-service-account.json \
  /home/ubuntu/acya-app/storage/secrets/firebase-management-key.json
```

---

## 8. Port 80 & Sysctl Validation

Retaining port `80` preserves all verified internal callers unchanged:
- `n8n` `Élancée AI — SOCOFEB — WhatsApp Production Agent` → `http://admin-api:80/api/webhooks/whatsapp/verify`
- `n8n` `ACYA - Email Events` → `http://admin-api:80/api/webhooks/email/mailgun`
- `admin-elance-back` `HealthController.cs:62` / `appsettings.json:26` → `http://wood-app-api:80/api/ApiHealth/HealthCheck`
- `admin-elance-front` `BACKEND_INTERNAL_URL=http://admin-api:80/api/` & `mobileBackend.ts:25` (`http://api:80/api/`)

**Required Live Validation During Deployment:**
1. `sudo docker exec <c> cat /proc/sys/net/ipv4/ip_unprivileged_port_start` → must return **`80`**.
2. `sudo docker exec <c> id` → must return **`uid=10001(appuser) gid=10001(appuser)`**.
3. `sudo docker inspect -f '{{.HostConfig.CapDrop}}' <c>` → must return **`[ALL]`**.
4. `curl -sf http://127.0.0.1:8080/api/ApiHealth/HealthCheck` (`wood-app-api`) and `https://admin.acya.site/api/auth/session` (`admin-elance-back`) → HTTP `200` / `401` (confirms Kestrel bound TCP `:80` as UID `10001` with zero capabilities).

---

## 9. Resource Limits & `tmpfs` Sizing

| Container | Observed Live Usage | `mem_limit` | `mem_reservation` | `cpus` | `pids_limit` | `tmpfs` |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **`wood-app-api`** | `509.5 MiB` / `32` PIDs | `2048m` | `512m` | `2.0` | `256` | `/tmp` (`256m`), `/app/temp` (`32m`) |
| **`admin-elance-back`** | `218.8 MiB` / `28` PIDs | `1024m` | `256m` | `1.5` | `256` | `/tmp` (`128m`) |

*Justification: `~4×` headroom above observed RAM and `~8×` headroom above observed PIDs for QuestPDF, ClosedXML, EF Core migrations, and `pg_dump`. Moving DataProtection, `/app/backups`, and `/app/welcome-emails` to persistent volumes eliminates `tmpfs` RAM pressure.*

---

## 10. Backup & Rollback Procedures

- **Pre-Phase C Fresh Backup:** Execute `sudo /opt/acya-backup/bin/acya-backup-runner --config /opt/acya-backup/config/backup.json --mode full --trigger manual` and confirm `exitCode=0`.
- **Rollback Triggers:** Container `unhealthy` after 60s, Kestrel bind failure (`EACCES` on `:80`), any `EACCES`/`EROFS` in logs, failed auth/tenant isolation, or broken n8n/admin internal connectivity.
- **Instant Phase C Rollback:**
  ```bash
  sudo cp /home/ubuntu/acya-app/backups/wave53-cd/docker-compose.yml.orig /home/ubuntu/acya-app/docker-compose.yml
  sudo docker tag acya-app-api:rollback-wave53c acya-app-api:latest
  cd /home/ubuntu/acya-app && sudo docker compose up -d --no-deps api
  ```
- **Instant Phase D Rollback:**
  ```bash
  sudo cp /home/ubuntu/acya-app/backups/wave53-cd/docker-compose.yml.phase-c-good /home/ubuntu/acya-app/docker-compose.yml
  sudo docker tag acya-app-admin-api:rollback-wave53d acya-app-admin-api:latest
  cd /home/ubuntu/acya-app && sudo docker compose up -d --no-deps admin-api
  ```
  *(Named volumes are additive and never deleted on rollback.)*

---

## 11. Functional & Security Validation Matrix

*(All items below are currently **Requires execution during deployment** — none are claimed passed prior to deployment.)*

| # | Test | Command | Expected Result | Current Status |
| :-: | :--- | :--- | :--- | :---: |
| 1 | Container user | `sudo docker exec <c> id` | `uid=10001(appuser) gid=10001(appuser)` | Requires execution |
| 2 | Root filesystem | `sudo docker inspect -f '{{.HostConfig.ReadonlyRootfs}}' <c>` + `touch /app/illegal` | `true` + `Read-only file system` | Requires execution |
| 3 | Linux capabilities | `sudo docker inspect -f '{{.HostConfig.CapDrop}}' <c>` | `[ALL]` | Requires execution |
| 4 | No-new-privileges | `sudo docker inspect -f '{{.HostConfig.SecurityOpt}}' <c>` | `[no-new-privileges:true]` | Requires execution |
| 5 | Internal port 80 | `curl -sf http://127.0.0.1:8080/api/ApiHealth/HealthCheck` & `curl -sI http://127.0.0.1:8082/` | Listening on `:80` inside container | Requires execution |
| 6 | Sysctl applied | `sudo docker exec <c> cat /proc/sys/net/ipv4/ip_unprivileged_port_start` | `80` | Requires execution |
| 7 | API health endpoint | `curl -sf https://acya.site/api/ApiHealth/HealthCheck` | `{"status":"Healthy","database":"Connected"}` (`200`) | Requires execution |
| 8 | Authentication (`CRIT-01`) | Unauth `GET /api/Article`, `/api/Payslip` | `HTTP 401` | Requires execution |
| 9 | Tenant isolation (`CRIT-02`) | Tenant `Admin` → other tenant `Article` & `/api/admin/mobile/releases` | `HTTP 403` | Requires execution |
| 10 | Database connectivity | `HealthCheck` + `https://socobois.acya.site/api/Enterprise/config` | `HTTP 200` | Requires execution |
| 11 | Internal service comms | `https://admin.acya.site/api/auth/session` (`401`) + `docker exec n8n wget -qO- http://admin-api:80/...` + Backup Scheduler `:9095` | All reachable on `:80` / `:9095` | Requires execution |
| 12 | Persistent DataProtection | Verify `key-*.xml` created in `/home/appuser/.aspnet/DataProtection-Keys` AND survives `docker compose up -d --force-recreate --no-deps <svc>` | Same `key-*.xml` filename persists | Requires execution |
| 13 | Admin backup storage | `sudo docker exec admin-elance-back sh -c 'touch /app/backups/.w53 && rm /app/backups/.w53'` | Writable persistent volume | Requires execution |
| 14 | Welcome email storage | `sudo docker exec admin-elance-back sh -c 'touch /app/welcome-emails/.w53 && rm /app/welcome-emails/.w53'` | Writable persistent volume | Requires execution |
| 15 | Mobile storage | `sudo docker exec wood-app-api sh -c 'test -r /app/storage/private/mobile/socofeb/6/SOCOFEB-1.0.3-6.apk && mkdir /app/storage/private/mobile/socofeb/.w53 && rmdir /app/storage/private/mobile/socofeb/.w53'` | Historical APK readable; new subdir creatable | Requires execution |
| 16 | TEJ temp processing | `sudo docker exec wood-app-api sh -c 'touch /app/temp/.w53 && rm /app/temp/.w53'` | Writable `tmpfs` (`32m`) | Requires execution |
| 17 | Resource limits | `sudo docker inspect -f '{{.HostConfig.Memory}} {{.HostConfig.MemoryReservation}} {{.HostConfig.NanoCpus}} {{.HostConfig.PidsLimit}}' <c>` | Matches Section 9 | Requires execution |
| 18 | Logs | `sudo docker logs <c> \| grep -ciE "EACCES\|EROFS\|Permission denied\|Read-only"` | `0` new errors | Requires execution |

---

## 12. Risks & Mitigations

1. **Docker `sysctls` + `cap_drop: ALL` interaction:** Verified supported on Docker `28.2.2` / Linux `6.14`, but explicitly validated via Test #5 and #6 immediately after Phase C startup (rollback in `< 10s` if Kestrel fails to bind).
2. **Firebase Secret Access (`wood-app-api`):** Explicitly verified via `sudo docker exec wood-app-api sh -c 'test -r /app/secrets/firebase-service-account.json && test -r /app/secrets/firebase-management-key.json'` before declaring Phase C complete.
3. **SkiaSharp / QuestPDF `/tmp` Execution:** `/tmp` on `.NET` containers omits `noexec` (`rw,nosuid`) to avoid blocking any native library temp execution if needed.
4. **Brief Container Swap Window:** Each `--no-deps` recreation has a `~2–5s` startup window (same as any normal API deploy), with Nginx serving custom `502` fallback only during those seconds.

---

## 13. Exact Deployment Sequence

1. Run fresh manual Restic backup → confirm `exitCode=0` and record `runId`.
2. Capture Phase C rollback backups & `:rollback-wave53c` tag.
3. Create & initialize `acya-app_wood_app_api_dpkeys` (`10001:10001`).
4. Apply narrow host permissions (Section 7) — zero recursive `chown` on historical APKs.
5. Update `wood-app.api/Dockerfile` + `docker-compose.yml` (`api` block only) → `docker compose config --quiet` → `docker compose build --no-cache api` → `docker compose up -d --no-deps api`.
6. Execute all 18 Phase C validations (including DataProtection persistence across `--force-recreate`). **Stop and rollback if any check fails.**
7. Snapshot known-good `docker-compose.yml.phase-c-good` + `:rollback-wave53d` tag.
8. Create & initialize `acya-app_admin_api_dpkeys`, `acya-app_admin_api_backups`, `acya-app_admin_api_welcome_emails` (`10001:10001`).
9. Update `bo-acya-app/admin-elance-back/Dockerfile` + `docker-compose.yml` (`admin-api` block only) → `docker compose config --quiet` → `docker compose build --no-cache admin-api` → `docker compose up -d --no-deps admin-api`.
10. Execute all 18 Phase D validations (including n8n webhook & Backup Scheduler `:9095` reachability).
11. Generate final Wave 5.3 Phases C & D execution report.

---

## 14. Final Review Corrections and Revalidation

### 14.1 Critical Command Correction — Phase C Volume Initialization
- **Correction Made:** Section 6 previously ran `alpine:3.20 chown 10001:10001 /vol && chmod 700 /vol` (executing `chmod` on the host). Corrected to execute both `chown` and `chmod` strictly inside `sh -c 'chown 10001:10001 /vol && chmod 700 /vol'`. Phase D loop verified already wrapped in `sh -c '...'`.

### 14.2 Verified Docker Compose Project & Volume Names *(Verified through read-only inspection)*
- `sudo docker compose ls`: Project name = **`acya-app`**, config = `/home/ubuntu/acya-app/docker-compose.yml`.
- `wood-app-api`: `com.docker.compose.project=acya-app`, `com.docker.compose.service=api`, image = `acya-app-api` (`917f409d40f1`).
- `admin-elance-back`: `com.docker.compose.project=acya-app`, `com.docker.compose.service=admin-api`, image = `acya-app-admin-api` (`0c577c1ab098`).
- Existing Compose-managed volume confirms `acya-app_` prefix (`acya-app_postgres_data`). To guarantee zero naming mismatch, explicit `name:` fields (`acya-app_wood_app_api_dpkeys`, `acya-app_admin_api_dpkeys`, `acya-app_admin_api_backups`, `acya-app_admin_api_welcome_emails`) are added to Section 5.
- **Post-Deployment Mount Verification Command *(Requires live validation)*:**
  ```bash
  sudo docker inspect -f '{{.Name}} -> {{range .Mounts}}[{{.Type}}:{{.Name}}{{.Source}}->{{.Destination}}] {{end}}' wood-app-api admin-elance-back
  ```

### 14.3 DataProtection Real Key Generation & Safe Validation *(Verified through read-only inspection)*
- **Verified Live Behavior:** Both APIs automatically generate a DataProtection XML key immediately upon container startup (no explicit `AddDataProtection` call required):
  - `wood-app-api`: `/root/.aspnet/DataProtection-Keys/key-2ac91eed-db66-45ad-a72c-3b322b0be9f0.xml` (created at startup `Nov 30 09:49`).
  - `admin-elance-back`: `/root/.aspnet/DataProtection-Keys/key-002570fd-44f5-476d-8285-df89ebba7a08.xml` (created at startup `Nov 26 19:22`).
- **4-Stage Safe Persistence Validation *(Requires live validation; NEVER prints key contents)*:**
  1. Confirm named volume mounted at `/home/appuser/.aspnet/DataProtection-Keys` (`docker inspect`).
  2. Confirm writable by UID `10001` (`sudo docker exec <c> test -w /home/appuser/.aspnet/DataProtection-Keys`).
  3. Capture generated filename ONLY: `KEY_BEFORE=$(sudo docker exec <c> sh -c 'ls -1 /home/appuser/.aspnet/DataProtection-Keys/key-*.xml 2>/dev/null | head -n 1')` — **FAIL if empty**.
  4. Force-recreate container (`sudo docker compose up -d --force-recreate --no-deps <service>`) and confirm `KEY_AFTER` equals `KEY_BEFORE`.

### 14.4 Log Baseline Comparison Procedure *(Recommended for deployment)*
- Never truncate or delete existing logs. Capture pre-deploy timestamp and inspect **only** post-deploy logs:
  ```bash
  # Before deployment:
  DEPLOY_TS=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
  sudo docker logs --tail 20 <container> > /home/ubuntu/acya-app/backups/wave53-cd/<container>.pre-deploy.log 2>&1

  # After deployment:
  sudo docker logs --since "$DEPLOY_TS" <container> 2>&1 | grep -iE "EACCES|EROFS|Permission denied|Read-only file system|Failed to bind|Address already in use" || echo "ZERO_NEW_ERRORS"
  ```

### 14.5 Mobile Storage Permission & Deletion Audit *(Verified through read-only inspection)*
- `grep -rn "DeleteArtifactAsync"` across the entire `wood-app.api/src/` confirms **zero callers** exist anywhere in the codebase (only interface + implementation). Historical `.apk` files (`740 MB`, `0644 root:root`) are strictly read-only in production.
- Non-recursive `chgrp 10001` + `chmod 2775` on `storage/private/mobile` and its 3 immediate tenant directories (`mansour-construction`, `socofeb`, `zaiemtex`) grants write access solely to create new `{buildNumber}` subdirectories (which automatically inherit GID `10001` via `setgid`) while leaving 100% of historical `.apk` files untouched.

### 14.6 Firebase Secret Access Verification *(Verified through read-only inspection)*
- Docker file bind mounts preserve host UID, GID, and permission bits (`0640 root:10001` and `0640 ubuntu:10001`); Docker creates the in-container `/app/secrets` mount parent (`0755`), allowing UID/GID `10001` to traverse and read both files while keeping host `storage/secrets/` at `0750 ubuntu:10001` (zero world access).
- **Live Verification *(never prints contents)*:** `sudo docker exec wood-app-api sh -c 'test -r /app/secrets/firebase-service-account.json && test -r /app/secrets/firebase-management-key.json && echo SECRETS_READABLE_OK'`.

### 14.7 Rollback Safety & Validation Matrix Refinements *(Verified)*
- Pre-tagging verifies current production image IDs (`wood-app-api`: `917f409d40f1`, `admin-elance-back`: `0c577c1ab098`) before tagging `:rollback-wave53c` / `:rollback-wave53d`.
- Phase C rollback restores `docker-compose.yml.orig` and runs `sudo docker compose up -d --no-deps api` ONLY; Phase D rollback restores `docker-compose.yml.phase-c-good` (preserving Phase C!) and runs `sudo docker compose up -d --no-deps admin-api` ONLY. Named volumes are never deleted.
- **Safe Non-Triggering n8n → `admin-api` Probe (Test #11):** Use `sudo docker exec n8n wget -qS -O /dev/null http://admin-api:80/api/webhooks/whatsapp/verify 2>&1 | head -n 5` (returns HTTP `400`/`403` without sending any customer WhatsApp message or email).
- **Controlled Auth / Tenant-Isolation Probes (Tests #8 & #9):** Read-only `GET /api/Article` & `GET /api/admin/mobile/releases` using short-lived synthetic test JWTs (no customer data printed, no mutations).

---

## 15. Final Verdict

1. **Phase C (`wood-app-api`):** **READY FOR AUTHORIZATION.**
2. **Phase D (`admin-elance-back`):** **READY CONDITIONALLY** — execute only after 100% of Phase C validations pass.
3. **Remaining Critical Blockers:** **None.** *(Minor runtime confirmation required during live execution: `net.ipv4.ip_unprivileged_port_start=80` inside container with `cap_drop: ALL`, and `KEY_BEFORE == KEY_AFTER` DataProtection persistence.)*
4. **Decisions Requiring Approval:**
   - Approval to execute the fresh manual Restic backup (`acya-backup-runner --mode full --trigger manual`).
   - Approval to create and initialize the 4 explicit persistent volumes (`acya-app_wood_app_api_dpkeys`, `acya-app_admin_api_dpkeys`, `acya-app_admin_api_backups`, `acya-app_admin_api_welcome_emails`).
   - Approval to apply the non-recursive `chgrp 10001` / `chmod 2775` / `0750` / `0640` permissions in Section 7.
5. **Exact Deployment Commands (Upon Authorization):**
   - **Pre-Phase C:** Manual Restic backup → snapshot `docker-compose.yml` + Dockerfiles + `docker inspect` → `docker tag acya-app-api:latest acya-app-api:rollback-wave53c` → volume init (Section 6) → host perms (Section 7).
   - **Phase C:** Edit `wood-app.api/Dockerfile` & `docker-compose.yml` (`api`) → `sudo docker compose config --quiet && sudo docker compose build --no-cache api && sudo docker compose up -d --no-deps api` → run all 18 Phase C validations.
   - **Phase D (after Phase C passes):** Snapshot `docker-compose.yml.phase-c-good` → `docker tag acya-app-admin-api:latest acya-app-admin-api:rollback-wave53d` → init 3 Phase D volumes (Section 6) → edit `bo-acya-app/admin-elance-back/Dockerfile` & `docker-compose.yml` (`admin-api`) → `sudo docker compose config --quiet && sudo docker compose build --no-cache admin-api && sudo docker compose up -d --no-deps admin-api` → run all 18 Phase D validations.
6. **Exact Rollback Commands:**
   - **Phase C:** `sudo cp /home/ubuntu/acya-app/backups/wave53-cd/docker-compose.yml.orig /home/ubuntu/acya-app/docker-compose.yml && sudo docker tag acya-app-api:rollback-wave53c acya-app-api:latest && cd /home/ubuntu/acya-app && sudo docker compose up -d --no-deps api`
   - **Phase D:** `sudo cp /home/ubuntu/acya-app/backups/wave53-cd/docker-compose.yml.phase-c-good /home/ubuntu/acya-app/docker-compose.yml && sudo docker tag acya-app-admin-api:rollback-wave53d acya-app-admin-api:latest && cd /home/ubuntu/acya-app && sudo docker compose up -d --no-deps admin-api`

