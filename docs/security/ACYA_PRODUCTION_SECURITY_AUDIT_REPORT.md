# ACYA OMEGA — Production Security Audit & Remediation Report

**Incident / Audit ID:** ACYA-SEC-20261130  
**Date:** 2026-11-30 (UTC)  
**Target Environment:** Production VPS `vps-1d2bffb5` (`51.210.10.108`), `acya.site`, `admin.acya.site`, `n8n.acya.site`, and 16 tenant subdomains (`*.acya.site`)  
**Status:** Waves 1, 2, 3A, 3B & 4 Complete — All P0 Critical Findings Remediated & Validated; `HIGH-02` & `HIGH-03` Explicitly Open

---

## 1. Executive Summary

On 2026-11-30, a full-stack production security investigation was conducted across ACYA's Linux VPS, Nginx reverse proxy, TLS/PKI automation, Docker infrastructure, PostgreSQL databases, .NET Core ERP & Admin Backoffice APIs, and Next.js frontends.

The audit identified and resolved **three P0 critical issues** and **two P1 high-severity issues** without disrupting customer availability, active sessions, or database integrity:

1. **`INC-TLS-01` (P0 — Active HTTPS Outage, RESOLVED & VALIDATED):** Nginx was serving an expired Let's Encrypt certificate (`notAfter=Nov 28 22:26:24 2026 GMT`) even though Certbot had successfully renewed the wildcard certificate on disk on Oct 30 (valid until `Jan 28 2027`). Root cause was a missing Certbot deploy hook (`authenticator = manual` / `dns-01`). Resolved via zero-downtime `nginx` reload and installation of `/etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh`.
2. **`CRIT-01` (P0 — Unauthenticated Core ERP API Access, RESOLVED & VALIDATED):** 38 of 55 Core ERP API controllers lacked `[Authorize]`, allowing unauthenticated access to tenant articles, payslips, documents, payments, accounting, and enterprise records (confirmed live `HTTP 200` on `/api/Article` and `/api/Payslip`). Resolved by enforcing `[Authorize]` by default on `BaseApiController`, `ReportsController`, and `ExchangeRateController`, with an audited `[AllowAnonymous]` allowlist.
3. **`CRIT-02` (P0 — Cross-Tenant Mobile Admin Privilege Escalation, RESOLVED & VALIDATED):** `AdminMobileBuildsController`, `AdminMobileReleasesController`, `AdminMobileFirebaseController`, and `AuthorizeAdminOrCiTokenAttribute` accepted any tenant-local `Admin`/`SuperAdmin` JWT while `TenantMiddleware` bypassed tenant checks for `/api/admin/mobile/*`. Resolved via a new `RequirePlatformAdmin` policy requiring the cryptographically signed `impersonator` claim minted exclusively by `admin-elance-back`, plus constant-time CI token verification.
4. **`HIGH-01` (P1 — SSH Password Authentication Under Active Brute-Force, RESOLVED & VALIDATED):** Disabled `PasswordAuthentication`, `KbdInteractiveAuthentication`, `PermitRootLogin`, and `X11Forwarding` via `/etc/ssh/sshd_config.d/00-acya-hardening.conf` (evaluated before `50-cloud-init.conf`), verified `publickey`-only authentication.
5. **`HIGH-04` (P1 — Outdated Admin Frontend Next.js Version, RESOLVED & VALIDATED):** Upgraded `admin-elance-front` from Next.js `16.4.3` to `16.4.6` (matching `elance-app-ui`), verified `npm audit --omit=dev` reports **0 vulnerabilities**, and performed a targeted container rebuild.
6. **`MED-01` (P2 — HTTP Security Headers, Version Leakage & HTTP/2, RESOLVED & VALIDATED):** Set `server_tokens off;`, enabled `http2 on;`, hid `X-Powered-By`, and deployed consistent security headers (`HSTS`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Resource-Policy`) across all HTTPS virtual hosts.

**No indicators of active host compromise were observed.** All recent SSH logins originated from the authorized operator's ED25519 key, no unauthorized processes or outbound C2 connections were detected, Swagger/OpenAPI and `.env`/`.git` endpoints returned `404`, and Restic backups succeeded cleanly (`2026-11-30T02:30:37Z`).

**Explicitly Open High-Severity Risks (Deferred for Scheduled Maintenance):**
- **`HIGH-02`:** No default-deny host firewall (`ufw` not installed; `iptables INPUT` and `ip6tables INPUT` policies are `ACCEPT`).
- **`HIGH-03`:** Both `wood-app-api` and `admin-elance-back` connect to PostgreSQL using the `postgres` superuser role.

---

## 2. Incident Description

Users attempting to access `https://acya.site/`, `https://admin.acya.site/`, `https://n8n.acya.site/`, and all 16 tenant subdomains (`https://<tenant>.acya.site/`) encountered TLS certificate expiration errors starting `2026-11-28T22:26:24Z`. Because production security incidents must not be assumed to be limited to TLS, a full multi-layer audit was executed across infrastructure, reverse proxy, containers, database, and application source code, uncovering unpatched P0 authorization vulnerabilities (`CRIT-01` and `CRIT-02`) alongside host and dependency hardening gaps.

---

## 3. Infrastructure Architecture

- **Host:** Ubuntu Linux `6.14.0-37-generic` (`vps-1d2bffb5`, IPv4 `51.210.10.108`), uptime 144 days.
- **Reverse Proxy:** Nginx `1.26.3` listening on `0.0.0.0:80` (301 redirect to HTTPS) and `0.0.0.0:443` (TLS 1.2 / 1.3 + HTTP/2), with `drop-unknown` default server returning `444`.
- **Application Containers (all published ports bound strictly to `127.0.0.1`):**
  - `elance-app-ui` (`acya-elance-app-ui`, Next.js `16.4.6`) → `127.0.0.1:5000->3000/tcp`
  - `wood-app-api` (`acya-app-api`, ASP.NET Core `.NET 7`) → `127.0.0.1:8080->80/tcp`
  - `admin-elance-front` (`acya-app-admin-ui`, Next.js `16.4.6`) → `127.0.0.1:5002->3000/tcp`
  - `admin-elance-back` (`acya-app-admin-api`, ASP.NET Core `.NET 8`) → `127.0.0.1:8082->80/tcp`
  - `n8n` (`docker.n8n.io/n8nio/n8n:latest`) → `127.0.0.1:5678->5678/tcp`
- **Database Containers (internal Docker bridge only, port `5432` NOT published):**
  - `8cdff3364501_wood-app-postgres` (`postgres:15-alpine`): `wood-app-db` (`public` + 16 `tenant_*` schemas), `app-db-bo`
  - `postgres-n8n` (`postgres:15-alpine`): dedicated n8n database
  - Auxiliary restore-test containers: `acya-restore-test-pg`, `acya-restore-n8n-pg` (isolated networks, no published ports)
- **Supporting Host Services:**
  - `node_exporter` (`51.210.10.108:9100`, restricted by `iptables` to monitoring VPS `51.254.216.8`)
  - ACYA Backup Scheduler daemon (`0.0.0.0:9095`, restricted by `iptables` to `lo`, `172.18.0.0/16`, and `51.254.216.8`)
  - `acya-backup-runner.timer` / Restic daily full backups (last success: `2026-11-30T02:30:37Z`, `runId: 20261130T023000Z-840c3dcb`)
  - `fail2ban` (`sshd` jail active via `nftables`)

---

## 4. Confirmed Vulnerabilities & Root Cause Analysis

### `INC-TLS-01` — CRITICAL (P0) — Expired TLS Certificate Served in Production
- **Affected Component:** Nginx reverse proxy & Certbot renewal configuration (`/etc/letsencrypt/renewal/acya.site.conf`)
- **Evidence:** `openssl s_client -connect acya.site:443` returned `notAfter=Nov 28 22:26:24 2026 GMT` (`curl (60) certificate has expired`), whereas `/etc/letsencrypt/live/acya.site/fullchain.pem` on disk showed `notAfter=Jan 28 01:18:51 2027 GMT`.
- **Root Cause:** Certbot uses `authenticator = manual` (`dns-01` via `acme-dns-auth.py`) with no `deploy_hook` and an empty `/etc/letsencrypt/renewal-hooks/deploy/`. Nginx master PID `1106` was never reloaded after the Oct 30 renewal.
- **Exploitability / Business Impact:** Immediate production outage affecting 100% of web, admin, API, and tenant traffic.
- **Status:** **VALIDATED (FIXED)** — Nginx reloaded (zero downtime) and `/etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh` installed.

### `CRIT-01` — CRITICAL (P0) — Missing Authentication on 38+ Core ERP API Controllers
- **Affected Component:** `wood-app.api` (`BaseApiController.cs`, `ReportsController.cs`, `ExchangeRateController.cs`, and 38 inheriting controllers)
- **Evidence:** Pre-fix live probes `GET http://127.0.0.1:8080/api/Article` and `GET /api/Payslip` with `X-Tenant-Slug: socobois` and no `Authorization` header returned **`HTTP 200 OK`**.
- **Root Cause:** `BaseApiController` had no `[Authorize]` attribute, `Program.cs` configured no fallback authorization policy, and `ReportsController` / `ExchangeRateController` inherited `ControllerBase` without `[Authorize]`.
- **Exploitability / Business Impact:** Trivial unauthenticated read/write exposure of tenant payroll, invoices, payments, accounting ledgers, inventory, and customer records across all 16 tenants.
- **Status:** **VALIDATED (FIXED)** — `[Authorize]` applied to `BaseApiController`, `ReportsController`, and `ExchangeRateController`; all 55 controllers verified covered; all tested unauthenticated GET/POST/PUT/DELETE endpoints now return `HTTP 401`.

### `CRIT-02` — CRITICAL (P0) — Cross-Tenant Mobile Administrator Privilege Escalation
- **Affected Component:** `AdminMobileBuildsController.cs`, `AdminMobileReleasesController.cs`, `AdminMobileFirebaseController.cs`, `AuthorizeAdminOrCiTokenAttribute.cs`, `IdentityServiceExtentions.cs`, `TenantMiddleware.cs`
- **Evidence:** All platform-wide mobile admin endpoints required only `RequireAdminRole` (`SuperAdmin` or `Admin`), while `TenantMiddleware.cs` line 42 bypassed tenant validation for `/api/admin/mobile/*`. Any tenant-local `Admin` could enumerate users of other tenants (`/api/admin/mobile/releases/tenants/{tenantId}/users`), trigger GitHub Actions builds, send app invitations, and register Firebase apps for other tenants.
- **Root Cause:** Conflation of tenant-local `Admin`/`SuperAdmin` roles with SaaS platform administrator authority.
- **Exploitability / Business Impact:** High — any authenticated tenant admin could access cross-tenant PII and trigger cross-tenant mobile builds/releases.
- **Status:** **VALIDATED (FIXED)** — New `RequirePlatformAdmin` policy enforces authenticated JWT + `Admin`/`SuperAdmin` role + cryptographically signed `impersonator` claim (minted exclusively by `admin-elance-back`). `AuthorizeAdminOrCiTokenAttribute` hardened identically + constant-time `CryptographicOperations.FixedTimeEquals` for `MobileBuild:CiToken`. Verified `403 Forbidden` for tenant `Admin` and tenant `SuperAdmin`, `401` for unauthenticated/invalid CI token, and `200` for verified Platform Admin.

### `HIGH-01` — HIGH (P1) — SSH Password Authentication Enabled Under Active Brute-Force
- **Affected Component:** OpenSSH server (`/etc/ssh/sshd_config.d/50-cloud-init.conf`)
- **Evidence:** `sshd -T` showed `passwordauthentication yes`, `x11forwarding yes`, `permitrootlogin without-password`. `fail2ban` recorded `260,186` failed SSH logins (`1,744` in 24h; `20,159` bans).
- **Root Cause:** Cloud-init drop-in `50-cloud-init.conf` set `PasswordAuthentication yes`, overriding `60-cloudimg-settings.conf` (`PasswordAuthentication no`) due to OpenSSH first-match-wins precedence.
- **Status:** **VALIDATED (FIXED)** — Created `/etc/ssh/sshd_config.d/00-acya-hardening.conf` (`PubkeyAuthentication yes`, `PasswordAuthentication no`, `KbdInteractiveAuthentication no`, `PermitRootLogin no`, `X11Forwarding no`), validated via `sshd -t`, reloaded `ssh`, verified `Authentications that can continue: publickey`.

### `HIGH-02` — HIGH (P1) — No Default-Deny Host Firewall (IPv4 & IPv6)
- **Affected Component:** VPS host networking (`iptables` / `ip6tables` / `nftables`)
- **Evidence:** `ufw` is not installed; `iptables INPUT` and `ip6tables INPUT` default policies are `ACCEPT` (only IPv4 ports `9100` and `9095` have explicit `DROP` rules).
- **Root Cause:** Host relies on service-level loopback bindings and per-port rules rather than a default-deny firewall policy.
- **Status:** **OPEN (DEFERRED)** — Explicitly excluded from Wave 3; schedule maintenance window with OVH console access and Docker `DOCKER-USER` compatibility testing.

### `HIGH-03` — HIGH (P1) — PostgreSQL Superuser Used by Application Services
- **Affected Component:** `8cdff3364501_wood-app-postgres`, `docker-compose.yml`
- **Evidence:** `\du` lists only a single role (`postgres`: `Superuser, Create role, Create DB, Replication, Bypass RLS`), used by both `wood-app-api` and `admin-elance-back`.
- **Root Cause:** Initial provisioning used the default `postgres` superuser across all application connection strings.
- **Status:** **OPEN (DEFERRED)** — Explicitly excluded from Wave 3; requires coordinated creation of least-privilege application roles, schema/table `GRANT`s across all 16 tenant schemas + `public`, and controlled `.env` rotation.

### `HIGH-04` — HIGH (P1) — Admin Backoffice Frontend Running Outdated Next.js (`16.4.3`)
- **Affected Component:** `bo-acya-app/admin-elance-front` (`admin-elance-front` container)
- **Evidence:** Container inspection confirmed `elance-app-ui` ran `16.4.6` while `admin-elance-front` still ran `16.4.3`.
- **Root Cause:** Previous Next.js security upgrade was applied only to `elance-app.ui`.
- **Status:** **VALIDATED (FIXED)** — Upgraded `next` and `eslint-config-next` to `16.4.6`, verified `npm audit --omit=dev` = **0 vulnerabilities**, `tsc --noEmit` = **0 errors**, rebuilt and redeployed `admin-elance-front` (`--no-deps`).

### `MED-01` — MEDIUM (P2) — Missing HTTP Security Headers, Version Disclosure & No HTTP/2
- **Affected Component:** `/etc/nginx/nginx.conf`, `/etc/nginx/sites-available/default`, `/etc/nginx/sites-available/n8n.acya.site`
- **Evidence:** `server_tokens build` exposed `nginx/1.26.3 (Ubuntu)`; `admin.acya.site` had zero security headers; `acya.site`/`*.acya.site` lacked HSTS, CORP, and `/api/` headers; `X-Powered-By: Next.js` exposed; HTTP/2 disabled.
- **Status:** **VALIDATED (FIXED)** — `server_tokens off;`, `http2 on;`, and `/etc/nginx/snippets/acya-security-headers.conf` deployed and verified across all domains. *(Note: `admin-elance-front/Dockerfile` does not copy `next.config.ts` into the runner stage, so direct `:5002` still emits `X-Powered-By`, which Nginx strips externally via `proxy_hide_header X-Powered-By;`.)*

### `MED-02` — MEDIUM (P2) — Containers Running as `root`, Unbounded Memory & Stale Restore Containers
- **Affected Component:** Production Dockerfiles & `docker-compose.yml`
- **Evidence:** `elance-app-ui`, `wood-app-api`, `admin-elance-front`, `admin-elance-back` run as `root` (`User=` empty) with `MemLimit=0`. `acya-restore-test-pg` and `acya-restore-n8n-pg` have been running for 6 weeks.
- **Status:** **OPEN (DEFERRED)** — Recommended for next infrastructure hardening sprint.

### `MED-03` — LOW/MEDIUM (P2) — Dev/Server Source Maps Inside Production Container Images
- **Affected Component:** `elance-app-ui` (`/app/.next/dev/.../*.map`), `admin-elance-front` (`/app/.next/server/.../*.map`)
- **Evidence:** `.map` files exist in build artifacts inside containers (not publicly served via `.next/static` for `admin-elance-front`, and `elance-app-ui` has leftover `.next/dev` directory from build context).
- **Status:** **OPEN (DEFERRED)** — Add `.next` to `.dockerignore` in both frontends during next UI maintenance cycle.

---

## 5. Remediation Performed — Files & Services Modified

### Host Configuration Files Modified (Originals Preserved in `backups/security-incident-20261130/`)
- `/etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh` (created, `0755`)
- `/etc/nginx/snippets/acya-security-headers.conf` (created)
- `/etc/nginx/nginx.conf` (`server_tokens off;`)
- `/etc/nginx/sites-available/default` (`http2 on;` + security headers include across all 3 HTTPS server blocks)
- `/etc/nginx/sites-available/n8n.acya.site` (`http2 on;`)
- `/etc/ssh/sshd_config.d/00-acya-hardening.conf` (created, `0600`)

### Repository Files Modified
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/BaseApiController.cs`
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/ApiHealthController.cs`
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/ReportsController.cs`
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/ExchangeRateController.cs`
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/AdminMobileBuildsController.cs`
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/AdminMobileReleasesController.cs`
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/AdminMobileFirebaseController.cs`
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Attributes/AuthorizeAdminOrCiTokenAttribute.cs`
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Extentions/IdentityServiceExtentions.cs`
- `wood-app.api/tests/MobileReleasesTests.cs`
- `wood-app.api/tests/FirebaseAppManagementServiceTests.cs`
- `bo-acya-app/admin-elance-front/package.json` & `package-lock.json`
- `bo-acya-app/admin-elance-front/next.config.ts`

### Services Modified (Targeted, Zero Unrelated Restarts)
- `nginx` — graceful reload (`systemctl reload nginx`)
- `ssh` — graceful reload (`systemctl reload ssh`)
- `wood-app-api` — targeted rebuild & restart (`docker compose build --no-cache api && docker compose up -d --no-deps api`)
- `admin-elance-front` — targeted rebuild & restart (`docker compose build --no-cache admin-ui && docker compose up -d --no-deps admin-ui`)
- **Untouched services:** `elance-app-ui`, `admin-elance-back`, `n8n`, `postgres-n8n`, `8cdff3364501_wood-app-postgres`.

---

## 6. Before / After Security Posture Comparison

| Control / Check | Before Remediation | After Remediation |
| :--- | :--- | :--- |
| HTTPS (`acya.site`, `admin`, `n8n`, 16 tenants) | **EXPIRED** (`Nov 28 2026`, `curl 60`) | **VALID** (`Jan 28 2027`, `TLS 0`, `HTTP/2 200` on all 19 hosts) |
| Certbot auto-reload hook | Missing | Installed (`/etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh`) |
| HTTP Security Headers & Server Banner | Missing HSTS/CORP; `admin` had 0 headers; `nginx/1.26.3 (Ubuntu)` + `X-Powered-By` leaked | Full headers on all domains; `server: nginx`; `X-Powered-By` stripped |
| Core ERP API Default Auth (`CRIT-01`) | 38/55 controllers unauthenticated (`GET /api/Article`, `/api/Payslip` → `200`) | **55/55 controllers covered**; unauthenticated GET/POST/PUT/DELETE → **`401`** |
| Mobile Admin Cross-Tenant Auth (`CRIT-02`) | Any tenant `Admin` allowed (`200`) | Tenant `Admin` & `SuperAdmin` → **`403`**; Platform Admin (`impersonator`) → **`200`**; 4/4 CI endpoints verified (`unauth=401`, `badCI=401`, `tenantAdmin=403`, `validCI=404`) |
| JWT Cryptographic Validation | Verified | Bad signature, wrong issuer, wrong audience, expired, forged `impersonator` → **`401`** |
| `admin-elance-front` Next.js Version | `16.4.3` | **`16.4.6`** (`npm audit --omit=dev`: **0 vulnerabilities**; `tsc --noEmit`: **0 errors**) |
| SSH Authentication | `PasswordAuthentication yes`, `X11Forwarding yes` | **`publickey`-only**, `PermitRootLogin no`, `X11Forwarding no` |
| Host Firewall (`HIGH-02`) | Default `ACCEPT` (IPv4 & IPv6) | **OPEN (Deferred)** |
| PostgreSQL App Role (`HIGH-03`) | `postgres` superuser | **OPEN (Deferred)** |

---

## 7. Rollback Procedures

All backups are stored in `/home/ubuntu/acya-app/backups/security-incident-20261130/`.

1. **Nginx:**
   ```bash
   sudo cp /home/ubuntu/acya-app/backups/security-incident-20261130/nginx/nginx.conf.orig /etc/nginx/nginx.conf
   sudo cp /home/ubuntu/acya-app/backups/security-incident-20261130/nginx/default.orig /etc/nginx/sites-available/default
   sudo cp /home/ubuntu/acya-app/backups/security-incident-20261130/nginx/n8n.acya.site.orig /etc/nginx/sites-available/n8n.acya.site
   sudo nginx -t && sudo systemctl reload nginx
   ```
2. **Core API (`wood-app-api`):**
   ```bash
   sudo docker tag acya-app-api:rollback-20261130 acya-app-api:latest
   cd /home/ubuntu/acya-app && sudo docker compose up -d --no-deps api
   ```
3. **Admin Frontend (`admin-elance-front`):**
   ```bash
   sudo docker tag acya-app-admin-ui:rollback-20261130 acya-app-admin-ui:latest
   cd /home/ubuntu/acya-app && sudo docker compose up -d --no-deps admin-ui
   ```
4. **SSH:**
   ```bash
   sudo rm -f /etc/ssh/sshd_config.d/00-acya-hardening.conf
   sudo sshd -t && sudo systemctl reload ssh
   ```

---

## 8. Remaining Risks & Next-Phase Recommendations

1. **`HIGH-02` (Open):** Implement a default-deny host firewall (`ufw` or `nftables`) permitting only `22/tcp`, `80/tcp`, `443/tcp`, and restricted monitoring/backup IPs (`51.254.216.8` on `9100`/`9095`), including IPv6 rules and `DOCKER-USER` protection, with out-of-band OVH KVM console ready.
2. **`HIGH-03` (Open):** Provision dedicated non-superuser PostgreSQL roles (`acya_core_app`, `acya_admin_app`) with least-privilege grants per schema, and update connection strings during a planned maintenance window.
3. **`MED-02` (Open):** Add non-root `USER` directives and explicit `mem_limit` / `pids_limit` constraints to production containers; decommission stale 6-week-old restore-test containers (`acya-restore-test-pg`, `acya-restore-n8n-pg`) if no longer needed.
4. **`MED-03` (Open):** Add `.next` to `.dockerignore` in `elance-app.ui` and `admin-elance-front` and copy `next.config.ts` into the `admin-elance-front` runner image so `poweredByHeader: false` takes effect directly on port `5002` as well.
5. **Code Quality Note:** `admin-elance-front` has 51 pre-existing ESLint errors (`@typescript-eslint/no-explicit-any`, `react/no-unescaped-entities`, `react-hooks/set-state-in-effect`) and `wood-app.api` has 3 pre-existing unrelated unit test failures (`SendMobileAppInvitation_HtmlEncodes_InterpolatedData`, `ResendTransfer_OldPinRejected_NewPinAccepted`, `ConfirmTransfer_ShouldUseStockRepositoryWithCorrectIds`) that should be cleaned up in a regular engineering sprint.
