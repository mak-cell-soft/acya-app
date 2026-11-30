# ACYA OMEGA — Production Security Remediation Checklist

**Audit Date:** 2026-11-30 (UTC)  
**Environment:** Production VPS `vps-1d2bffb5` (`51.210.10.108`)  
**Legend:** `CONFIRMED` | `FIXED` | `VALIDATED` | `DEFERRED` | `FALSE POSITIVE`

---

## Summary Matrix

| Finding ID | Priority | Severity | Component | Description | Status | Evidence / Notes |
| :--- | :---: | :---: | :--- | :--- | :---: | :--- |
| **INC-TLS-01** | P0 | CRITICAL | Nginx / Certbot | Expired TLS cert (`Nov 28 2026`) served due to missing Certbot deploy hook | **VALIDATED** | Reloaded Nginx; all 19 domains (`acya.site`, `admin`, `n8n`, 16 tenants) verified `HTTP/2 200 \| TLS 0` (`notAfter=Jan 28 2027`). Hook installed at `/etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh`. |
| **CRIT-01** | P0 | CRITICAL | `wood-app.api` | Missing `[Authorize]` on 38/55 Core ERP API controllers (`Article`, `Payslip`, `Document`, `Payments`, `Reports`, `ExchangeRate`, etc.) | **VALIDATED** | `[Authorize]` added to `BaseApiController`, `ReportsController`, `ExchangeRateController`. All 55 controllers verified. Unauthenticated GET/POST/PUT/DELETE probes return `401`. Public endpoints return `200`. |
| **CRIT-02** | P0 | CRITICAL | `wood-app.api` | Cross-tenant mobile admin access via tenant-local `Admin`/`SuperAdmin` JWTs on `/api/admin/mobile/*` | **VALIDATED** | Added `RequirePlatformAdmin` policy (signed `impersonator` claim) & hardened `AuthorizeAdminOrCiTokenAttribute` (constant-time CI token). Tenant `Admin` & `SuperAdmin` → `403`; Platform Admin → `200`; 4/4 CI endpoints verified independently. |
| **HIGH-01** | P1 | HIGH | OpenSSH (`sshd`) | `PasswordAuthentication yes`, `X11Forwarding yes`, `PermitRootLogin without-password` under active brute-force (260k+ attempts) | **VALIDATED** | Deployed `/etc/ssh/sshd_config.d/00-acya-hardening.conf` (preceding `50-cloud-init.conf`), validated `sshd -t`, reloaded `ssh`. Verified `Authentications that can continue: publickey`. |
| **HIGH-02** | P1 | HIGH | Host Firewall | No default-deny firewall (`ufw` absent; `iptables`/`ip6tables` `INPUT` policy `ACCEPT`) | **DEFERRED (OPEN)** | Explicitly kept OPEN per Wave 3/4 authorization. Requires scheduled window with OVH console & `DOCKER-USER` testing. |
| **HIGH-03** | P1 | HIGH | PostgreSQL | Both `wood-app-api` and `admin-elance-back` connect as `postgres` superuser | **DEFERRED (OPEN)** | Explicitly kept OPEN per Wave 3/4 authorization. Requires least-privilege roles + schema `GRANT`s across 16 tenants. |
| **HIGH-04** | P1 | HIGH | `admin-elance-front` | Outdated Next.js `16.4.3` deployed in production (`elance-app-ui` was already `16.4.6`) | **VALIDATED** | Upgraded `next` & `eslint-config-next` to `16.4.6`, `npm audit --omit=dev` = `0` vulns, `tsc --noEmit` = `0` errors, targeted rebuild deployed. Container verified `16.4.6`, `https://admin.acya.site/` `HTTP/2 200`. |
| **MED-01** | P2 | MEDIUM | Nginx / Headers | Missing HSTS/CORP/Admin headers, `server_tokens build` version leak, `X-Powered-By` leak, HTTP/2 disabled | **VALIDATED** | `server_tokens off;`, `http2 on;`, `/etc/nginx/snippets/acya-security-headers.conf` deployed and verified across `acya.site`, `admin.acya.site`, `n8n.acya.site`, and tenant subdomains. |
| **MED-02** | P2 | MEDIUM | Docker | Production containers run as `root` with `MemLimit=0`; stale restore-test containers running 6 weeks | **DEFERRED (OPEN)** | Non-root `USER`, memory limits, and cleanup of `acya-restore-*-pg` scheduled for next infra hardening wave. |
| **MED-03** | P2 | LOW/MED | Next.js Builds | Dev/server `.map` files present inside container images; `next.config.ts` not copied to `admin-elance-front` runner stage | **DEFERRED (OPEN)** | Add `.next` to `.dockerignore` and copy `next.config.ts` in runner stage during next frontend build update. |
| **CHK-01** | — | INFO | Public Surface | Swagger/OpenAPI, `/.env`, `/.git/HEAD`, and PostgreSQL port `5432` public exposure | **FALSE POSITIVE** | All Swagger/`.env`/`.git` paths confirmed `404`; PostgreSQL `5432` not published; all app ports bound strictly to `127.0.0.1`. |
| **CHK-02** | — | INFO | Host Compromise | Investigation for active intrusion, rogue processes, unauthorized SSH keys, or C2 traffic | **FALSE POSITIVE** | No indicators of compromise. Only 2 authorized ED25519 keys exist; all recent SSH logins verified from operator key; `:9095` and `:9100` confirmed legitimate and IP-restricted. |
| **CHK-03** | — | INFO | Tenant Isolation | Authenticated cross-tenant access via `X-Tenant-Slug` header manipulation | **VALIDATED** | `TenantMiddleware` cross-validates JWT `tenant_slug` against resolved tenant and checks session revocation; cross-tenant probes (`Article`, `Payslip`, `Enterprise`, `Reports`) confirmed `403 Forbidden`. |

---

## Rollback Artifacts Inventory

- `/home/ubuntu/acya-app/backups/security-incident-20261130/nginx/` (`nginx.conf.orig`, `default.orig`, `n8n.acya.site.orig`, `drop-unknown.orig`)
- `/home/ubuntu/acya-app/backups/security-incident-20261130/letsencrypt/acya.site.conf.orig`
- `/home/ubuntu/acya-app/backups/security-incident-20261130/ssh/` (`sshd_config.orig`, `sshd_config.d/`)
- `/home/ubuntu/acya-app/backups/security-incident-20261130/deploy/` (`docker-compose.yml.orig`, `docker-compose.n8n.yml.orig`, `git-head.txt`, `docker-ps.txt`)
- Docker rollback images: `acya-app-api:rollback-20261130`, `acya-app-admin-ui:rollback-20261130`
