# ACYA OMEGA — Wave 5.3 Phases C & D Final Readiness Verification

**Verification ID:** ACYA-WAVE5-3-FRV-20261130  
**Date:** 2026-11-30 (UTC)  
**Mode:** Strictly READ-ONLY Pre-Execution Verification (Zero Production Modifications)  
**Architecture:** Option 1 (`Kestrel :80` + `net.ipv4.ip_unprivileged_port_start=80`, `USER 10001:10001`, `cap_drop: ALL`, `no-new-privileges: true`, `read_only: true`, explicit persistent named volumes)

---

## 1. Executive Summary

A strictly read-only final readiness verification was executed to resolve **Clarification A (`CRIT-01` & `CRIT-02` deployed state)**, **Clarification B (DataProtection persistence & post-recreation revalidation)**, and perform a full consistency audit of [`ACYA_OMEGA_WAVE_5_3_PHASE_CD_FINAL_EXECUTION_CHECKLIST.md`](file:///home/ubuntu/acya-app/ACYA_OMEGA_WAVE_5_3_PHASE_CD_FINAL_EXECUTION_CHECKLIST.md).

- **`CRIT-01` Classification:** **`REMEDIATED AND DEPLOYED`** — verified live against running `wood-app-api` (`ea34d0ebfd5e`, image `917f409d40f1`).
- **`CRIT-02` Classification:** **`REMEDIATED AND DEPLOYED`** — verified live against running `wood-app-api` (`917f409d40f1`) using a non-destructive synthetic Tenant `Admin` JWT.
- **DataProtection Persistence:** Both APIs automatically generate a startup key file (`key-*.xml`). Using explicit persistent volumes (`acya-app_wood_app_api_dpkeys`, `acya-app_admin_api_dpkeys`) with `ENV HOME=/home/appuser` and full post-recreation API revalidation is technically sound and causes zero customer session disruption.
- **Checklist Consistency:** Zero critical blockers found. Three minor operational notes are documented (explicit `ENV HOME=/home/appuser`, uncommitted Git working tree from prior waves, and `admin-elance-back` lacking a Dockerfile `HEALTHCHECK`).

---

## 2. Scope and READ-ONLY Confirmation

- **Confirmed:** Zero production files, Dockerfiles, `docker-compose.yml`, permissions, Docker volumes, containers, firewall rules, Nginx configs, PostgreSQL roles, or n8n workflows were modified or restarted.
- **Confirmed:** `ACYA_OMEGA_WAVE_5_3_PHASE_CD_FINAL_EXECUTION_CHECKLIST.md` was inspected read-only and NOT modified.
- **Only file created:** This verification report (`ACYA_OMEGA_WAVE_5_3_FINAL_READINESS_VERIFICATION.md`).

---

## 3. CRIT-01 Investigation and Verdict

- **Original Finding & Reports Inspected:**
  - [`ACYA_PRODUCTION_SECURITY_AUDIT_REPORT.md`](file:///home/ubuntu/acya-app/ACYA_PRODUCTION_SECURITY_AUDIT_REPORT.md) & [`ACYA_PRODUCTION_SECURITY_REMEDIATION_CHECKLIST.md`](file:///home/ubuntu/acya-app/ACYA_PRODUCTION_SECURITY_REMEDIATION_CHECKLIST.md): 38 of 55 Core API controllers lacked `[Authorize]`; pre-fix live probes `GET /api/Article` and `GET /api/Payslip` returned `HTTP 200`.
- **Verified Facts (Source + Deployed Binary + Live Probes):**
  - Source remediation present in [`BaseApiController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/BaseApiController.cs) (`[Authorize]`), [`ReportsController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/ReportsController.cs) (`[Authorize]`), [`ExchangeRateController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/ExchangeRateController.cs) (`[Authorize]`), and [`ApiHealthController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/ApiHealthController.cs) (`[AllowAnonymous]`).
  - Live container `wood-app-api` (`ea34d0ebfd5e`) runs image `acya-app-api:latest` (`917f409d40f1`), built `2026-11-30T09:48:56Z` and started `2026-11-30T09:48:57Z` (after Wave 2 remediation).
  - **Live Read-Only Verification (`2026-11-30T11:03Z` against `127.0.0.1:8080`, `X-Tenant-Slug: socobois`, no `Authorization` header):**
    - `GET /api/Article` → **`HTTP 401`**
    - `GET /api/Payslip` → **`HTTP 401`**
    - `GET /api/Enterprise/1` → **`HTTP 401`**
- **Classification:** **`REMEDIATED AND DEPLOYED`**
- **Safe Validation During Phase C:** Unauthenticated `GET` probes against `/api/Article`, `/api/Payslip`, `/api/Enterprise/1` (expected `401`) and public `GET /api/ApiHealth/HealthCheck` + `GET /api/Enterprise/config` (expected `200`). Zero customer data accessed or modified.
- **Risk Level:** Low (regression-check only during Phase C; note uncommitted Git state in Section 7).

---

## 4. CRIT-02 Investigation and Verdict

- **Original Finding & Reports Inspected:**
  - [`ACYA_PRODUCTION_SECURITY_AUDIT_REPORT.md`](file:///home/ubuntu/acya-app/ACYA_PRODUCTION_SECURITY_AUDIT_REPORT.md): `AdminMobileBuildsController`, `AdminMobileReleasesController`, `AdminMobileFirebaseController`, and `AuthorizeAdminOrCiTokenAttribute` accepted any tenant-local `Admin`/`SuperAdmin` JWT while `TenantMiddleware` bypassed tenant validation for `/api/admin/mobile/*`.
- **Verified Facts (Source + Unit Tests + Deployed Binary + Live Probes):**
  - Source remediation present in [`IdentityServiceExtentions.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Extentions/IdentityServiceExtentions.cs) (`RequirePlatformAdmin` policy requiring authenticated role `Admin`/`SuperAdmin` + signed `impersonator` claim), [`AdminMobileBuildsController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/AdminMobileBuildsController.cs), [`AdminMobileReleasesController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/AdminMobileReleasesController.cs), [`AdminMobileFirebaseController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/AdminMobileFirebaseController.cs), and [`AuthorizeAdminOrCiTokenAttribute.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Attributes/AuthorizeAdminOrCiTokenAttribute.cs) (constant-time CI token check + `403` for tenant JWTs). Updated tests in `MobileReleasesTests.cs` & `FirebaseAppManagementServiceTests.cs` (`32/32` passed in Wave 2).
  - **Live Read-Only Verification (`2026-11-30T11:03Z` against `127.0.0.1:8080` using short-lived 60s synthetic Tenant `Admin` JWT for `socobois`, no `impersonator` claim):**
    - `GET /api/admin/mobile/releases` → **`HTTP 403`**
    - `GET /api/admin/mobile/firebase-apps` → **`HTTP 403`**
    - `GET /api/admin/mobile/builds/1` → **`HTTP 403`**
- **Classification:** **`REMEDIATED AND DEPLOYED`**
- **Safe Validation During Phase C:** Use a 60-second in-memory synthetic Tenant `Admin` JWT (`role=Admin`, `tenant_slug=socobois`, no `impersonator` claim) on read-only `GET` probes against `/api/admin/mobile/releases` (`403`), `/api/admin/mobile/firebase-apps` (`403`), and cross-tenant `GET /api/Article` with `X-Tenant-Slug: socofeb` (`403`). Zero customer data returned or mutated.
- **Risk Level:** Low (regression-check only during Phase C).

---

## 5. DataProtection Persistence Review

- **Verified Facts:**
  - Live `wood-app-api` (`HOME=/root`, `XDG_DATA_HOME=unset`) automatically created `/root/.aspnet/DataProtection-Keys/key-2ac91eed-db66-45ad-a72c-3b322b0be9f0.xml` at startup (`Nov 30 09:49`).
  - Live `admin-elance-back` (`HOME=/root`, `XDG_DATA_HOME=unset`) automatically created `/root/.aspnet/DataProtection-Keys/key-002570fd-44f5-476d-8285-df89ebba7a08.xml` at startup (`Nov 26 19:22`).
  - Neither API uses DataProtection for JWT authentication, cookie encryption, or password reset tokens; therefore, migrating to fresh persistent volumes (`acya-app_wood_app_api_dpkeys` and `acya-app_admin_api_dpkeys`) will **not** invalidate existing customer sessions or lose critical key material.
  - Explicit volume names (`acya-app_wood_app_api_dpkeys`, `acya-app_admin_api_dpkeys`) match Compose project `acya-app` and are initialized inside Alpine via `sh -c 'chown 10001:10001 /vol && chmod 700 /vol'` (Phase C) and `chmod 750` (Phase D).
- **Recommended Enhancement for Phase C/D Dockerfiles:** Explicitly set `ENV HOME=/home/appuser` in both `.NET` Dockerfiles alongside `USER 10001:10001` so ASP.NET Core deterministically resolves `/home/appuser/.aspnet/DataProtection-Keys` regardless of runtime `/etc/passwd` lookup behavior.
- **Verification Status:** Volume compatibility and startup key generation are **verified**; live persistence across `--force-recreate` **requires execution during Phase C/D**.

---

## 6. Complete Post-Recreation Revalidation Requirements

### Why Checking Only the DataProtection Key Filename Is Insufficient
Executing `docker compose up -d --force-recreate --no-deps <service>` destroys and recreates the entire container instance (new container ID, PID 1, network namespace, fresh `tmpfs` mounts, fresh Kestrel TCP `:80` socket bind, fresh EF Core DB connection pool, and fresh background hosted services). Checking only that `key-*.xml` still exists proves volume persistence, **not** that the recreated API is healthy or serving production traffic.

### Mandatory Full Post-Recreation Revalidation Gate (After `--force-recreate`)
Immediately after verifying `KEY_AFTER == KEY_BEFORE`, **both** Phase C and Phase D MUST re-execute the complete functional suite:
1. **API Health & Port 80 Bind:** `curl -sf http://127.0.0.1:8080/api/ApiHealth/HealthCheck` (`200`) / `https://acya.site/api/ApiHealth/HealthCheck` (`200`); `admin-elance-back` `https://admin.acya.site/api/auth/session` (`401`).
2. **Authentication & Authorization (`CRIT-01`/`CRIT-02`):** Unauth `GET /api/Article` (`401`), synthetic tenant `Admin` → `/api/admin/mobile/releases` (`403`) & cross-tenant `/api/Article` (`403`).
3. **Database Connectivity:** `HealthCheck` (`database: Connected`) + `https://socobois.acya.site/api/Enterprise/config` (`200`).
4. **Internal API & Admin UI/API Communication:** `https://admin.acya.site/` (`200`), `/login` (`200`), `/api/mobile/builds` (`401`).
5. **n8n Integration (Non-Triggering):** `sudo docker exec n8n wget -qS -O /dev/null http://admin-api:80/api/webhooks/whatsapp/verify` (`400`/`403` — confirms port `:80` connectivity without sending emails/WhatsApp messages).
6. **Backup Scheduler Integration:** Verify `172.18.0.1:9095` reachability from container + `/opt/acya-backup/state/last-success.json` readability on `admin-elance-back`.
7. **TEJ Temp & Mobile/Support Storage:** Verify `/app/temp` writable (`tmpfs`), historical APK readable, new subdir creatable in `mobile/socofeb`, and Firebase secrets readable (Phase C); verify `/app/backups` & `/app/welcome-emails` writable (Phase D).
8. **Post-Recreation Logs:** `docker logs --since "$RECREATE_TS" <container>` must show **0** `EACCES|EROFS|Permission denied|Read-only file system|Failed to bind` errors.

---

## 7. Additional Checklist Consistency Findings

| # | Area | Verification Status | Finding & Recommendation | Risk |
| :-: | :--- | :---: | :--- | :---: |
| 1 | **`ENV HOME=/home/appuser`** | Verified gap | Checklist relies on implicit `/etc/passwd` lookup for numeric `USER 10001:10001`. Add explicit `ENV HOME=/home/appuser` in both `.NET` Dockerfiles when executing Phases C & D. | Low |
| 2 | **Uncommitted Git Working Tree** | Verified fact | `git status -s` shows Waves 2, 3A, 5.2, and 5.3 A/B changes are deployed live but uncommitted (`HEAD` is `52018f61`). Not a Phase C blocker, but recommend committing verified changes to Git after Wave 5.3 completes so future pulls/CI cannot regress `CRIT-01`/`CRIT-02`. | Medium |
| 3 | **`admin-elance-back` Healthcheck** | Verified fact | `bo-acya-app/admin-elance-back/Dockerfile` has no `HEALTHCHECK` instruction (unlike `wood-app.api`). Phase D readiness must be confirmed via HTTP probes (`127.0.0.1:8082` + `https://admin.acya.site/api/auth/session`) rather than Docker `(healthy)` status. | Low |
| 4 | **All Other Checklist Controls** | Verified consistent | Compose project `acya-app`, explicit volume names, resource limits (`2048m`/`1024m`), non-recursive mobile permissions (`DeleteArtifactAsync` has 0 callers), Firebase secret perms (`0750`/`0640`), `tmpfs` sizing, persistent `/app/backups` & `/app/welcome-emails`, port-80 dependencies, rollback IDs (`917f409d40f1`, `0c577c1ab098`), and fresh Restic backup command are all 100% consistent. | None |

---

## 8. Remaining Risks and Dependencies

- **Unverified Runtime Assumption (Requires Live Validation in Phase C):** Per-container `sysctls: ["net.ipv4.ip_unprivileged_port_start=80"]` combined with `cap_drop: ALL` and `USER 10001:10001` is supported by Docker `28.2.2` / Linux `6.14.0-37-generic` *(inference from kernel/engine docs)*, but must be verified live via `cat /proc/sys/net/ipv4/ip_unprivileged_port_start` (`80`) and Kestrel `:80` bind test immediately upon Phase C startup.
- **Brief Container Swap Window:** Each `--no-deps` recreation incurs a `~2–5s` startup window (covered by Nginx `502` fallback).
- **Phase D Dependency:** Phase D (`admin-elance-back`) remains strictly conditional on 100% pass of Phase C (including post-recreation full revalidation).

---

## 9. Phase C Readiness Verdict (`wood-app-api`)
**READY FOR AUTHORIZATION.** All prerequisites, permissions, volume names, `CRIT-01`/`CRIT-02` deployed baselines, and rollback artifacts (`917f409d40f1`) are verified. Include `ENV HOME=/home/appuser` in `wood-app.api/Dockerfile` and run full post-recreation revalidation after the DataProtection persistence test.

## 10. Phase D Readiness Verdict (`admin-elance-back`)
**CONDITIONALLY READY** — authorized to proceed **only after** Phase C passes 100% of its 18 validations + full post-recreation revalidation. Include `ENV HOME=/home/appuser` in `admin-elance-back/Dockerfile` and validate readiness via HTTP probes.

## 11. Recommended Next Steps
1. Authorize execution of **Phase C (`wood-app-api`)** (starting with fresh manual Restic backup, `:rollback-wave53c` tag, `acya-app_wood_app_api_dpkeys` init, non-recursive host permissions, `ENV HOME=/home/appuser`, deployment, DataProtection `--force-recreate` test, and complete post-recreation revalidation).
2. Upon 100% Phase C pass, proceed to **Phase D (`admin-elance-back`)** with the same full post-recreation revalidation gate.
3. After Wave 5.3 completes, commit the verified Waves 2–5.3 repository changes cleanly to Git.

---

## Final Overall Verdict

`READY FOR PHASE C EXECUTION`
