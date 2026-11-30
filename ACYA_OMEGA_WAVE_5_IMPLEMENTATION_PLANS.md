# ACYA OMEGA — Wave 5 Implementation Plans (5.1, 5.3, 5.4) & Wave 5.2 Execution Record

**Date:** 2026-11-30 (UTC)  
**Wave 5.2 Status:** **EXECUTED & VALIDATED**  
**Waves 5.1, 5.3, 5.4 Status:** **PLANS READY FOR AUTHORIZATION (ZERO CHANGES APPLIED)**

---

## 1. Wave 5.2 — Build Hygiene Execution Summary (COMPLETED)

- **Modified Files:**
  - `bo-acya-app/admin-elance-front/.dockerignore` (created)
  - `bo-acya-app/admin-elance-front/next.config.ts` (`output: "standalone"`, `poweredByHeader: false`)
  - `bo-acya-app/admin-elance-front/Dockerfile` (standalone runner, `npm ci`)
  - `elance-app.ui/.dockerignore` (created)
  - `elance-app.ui/next.config.ts` (`output: "standalone"`, `poweredByHeader: false`, `headers()` & `removeConsole` preserved)
  - `elance-app.ui/Dockerfile` (standalone runner, `npm ci`)
  - `wood-app.api/Dockerfile` (removed `-o APT::Get::AllowUnauthenticated=true` and `-o Acquire::Check-Valid-Until=false`; signed `apt-get install libnghttp2-14/bullseye curl/bullseye` verified in `mcr.microsoft.com/dotnet/aspnet:7.0`; `wood-app-api` container not restarted unnecessarily)
- **Measured Improvements:**
  - `admin-elance-front`: Build context `795.38 MB` → **`5.67 kB`**; Image size `973 MB` → **`204 MB`** (-79%); `env_files=0`, `static_maps=0`, `dev_dir=0`; direct `:5002` `X-Powered-By` **absent**; `https://admin.acya.site/` `HTTP 200 | TLS 0`.
  - `elance-app-ui`: Build context **`35.11 kB`**; Image size `1.58 GB` → **`238 MB`** (-85%); `env_files=0`, `static_maps=0`, `dev_dir=0`; direct `:5000` `X-Powered-By` **absent**; `headers()` preserved; `https://acya.site/`, `socobois`, `socofeb`, `/robots.txt`, `/sitemap.xml` `HTTP 200 | TLS 0`.
- **Rollback Images Preserved:** `acya-app-admin-ui:rollback-wave52` (`9c7f15cc503a`), `acya-elance-app-ui:rollback-wave52` (`dfd9e4ee968e`), `acya-app-api:rollback-wave52` (`917f409d40f1`).

---

## 2. Wave 5.1 — Default-Deny Firewall Implementation Plan (`HIGH-02`, READY FOR AUTHORIZATION)

### 2.1 Pre-Execution Safety Controls
1. Capture complete IPv4 and IPv6 backups:
   - `sudo iptables-save > /home/ubuntu/acya-app/backups/wave5/rules.v4.pre-wave51`
   - `sudo ip6tables-save > /home/ubuntu/acya-app/backups/wave5/rules.v6.pre-wave51`
   - `sudo cp -a /etc/iptables/rules.v4 /etc/iptables/rules.v6 /home/ubuntu/acya-app/backups/wave5/`
2. Arm a **60-second automatic rollback timer** in a detached `nohup` subshell before setting `INPUT DROP`:
   ```bash
   nohup sh -c 'sleep 60 && [ ! -f /tmp/wave51_firewall_confirmed ] && iptables-restore < /home/ubuntu/acya-app/backups/wave5/rules.v4.pre-wave51 && ip6tables-restore < /home/ubuntu/acya-app/backups/wave5/rules.v6.pre-wave51' >/dev/null 2>&1 &
   ```
   Only after ALL tests pass (including a second independent SSH session) do we `touch /tmp/wave51_firewall_confirmed` and run `sudo netfilter-persistent save`.

### 2.2 Exact IPv4 `INPUT` & `DOCKER-USER` Ruleset
- **`INPUT` chain (final policy: `DROP`):**
  1. `-A INPUT -i lo -j ACCEPT`
  2. `-A INPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT`
  3. `-A INPUT -i wg0 -j ACCEPT` *(WireGuard internal VPN traffic)*
  4. `-A INPUT -i ens3 -p udp --sport 67 --dport 68 -j ACCEPT` *(OVH DHCPv4 renewal)*
  5. `-A INPUT -p icmp --icmp-type fragmentation-needed -j ACCEPT` *(PMTUD)*
  6. `-A INPUT -p icmp --icmp-type destination-unreachable -j ACCEPT`
  7. `-A INPUT -p icmp --icmp-type time-exceeded -j ACCEPT`
  8. `-A INPUT -p icmp --icmp-type echo-request -m limit --limit 5/sec --limit-burst 10 -j ACCEPT`
  9. `-A INPUT -p tcp --dport 22 -j ACCEPT` *(OpenSSH; `fail2ban` `nftables` hook runs at `filter - 1` BEFORE `iptables` `INPUT`)*
  10. `-A INPUT -p tcp -m multiport --dports 80,443 -j ACCEPT` *(Nginx HTTP/HTTPS)*
  11. `-A INPUT -p udp --dport 49299 -j ACCEPT` *(WireGuard `wg0` tunnel endpoint)*
  12. `-A INPUT -s 51.254.216.8/32 -p tcp --dport 9100 -j ACCEPT` *(Prometheus `node_exporter`)*
  13. `-A INPUT -s 172.18.0.0/16 -p tcp --dport 9095 -j ACCEPT` *(Docker containers → Backup Scheduler)*
  14. `-A INPUT -s 51.254.216.8/32 -p tcp --dport 9095 -j ACCEPT` *(Admin/Storage VPS → Backup Scheduler)*
  15. Default policy: `-P INPUT DROP`
- **`DOCKER-USER` chain (IPv4 — defense-in-depth without breaking Docker bridges):**
  1. `-A DOCKER-USER -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN`
  2. `-A DOCKER-USER -i lo -j RETURN`
  3. `-A DOCKER-USER -i br-+ -j RETURN` *(allow outbound/inter-container traffic subject to Docker isolation chains)*
  4. `-A DOCKER-USER -i ens3 -j DROP` *(blocks any unsolicited external internet packet directly targeting a Docker container even if a future compose edit omits `127.0.0.1:`)*
  5. `-A DOCKER-USER -j RETURN`
  *(Note: All existing ACYA Docker ports are bound to `127.0.0.1`, so legitimate traffic enters via `ens3` → Nginx on host `INPUT` → `lo` → `127.0.0.1:5000/8080/5002/8082/5678`, NEVER via `-i ens3` in `FORWARD`/`DOCKER-USER`. We will verify live HTTP/HTTPS + Docker container outbound internet access before committing!)*

### 2.3 Exact IPv6 `INPUT` Ruleset
- **`ip6tables` `INPUT` (final policy: `DROP`):**
  1. `-A INPUT -i lo -j ACCEPT`
  2. `-A INPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT`
  3. `-A INPUT -p ipv6-icmp -j ACCEPT` *(Mandatory for IPv6 NDP, Router/Neighbor Advertisement/Solicitation, Packet Too Big / PMTUD)*
  4. `-A INPUT -p tcp --dport 22 -j ACCEPT`
  5. `-A INPUT -p tcp -m multiport --dports 80,443 -j ACCEPT`
  6. `-A INPUT -p udp --dport 49299 -j ACCEPT`
  7. Default policy: `-P INPUT DROP`

### 2.4 Validation Checklist (Before `netfilter-persistent save`)
- Verify `https://acya.site/`, `https://admin.acya.site/`, `https://socobois.acya.site/` → `HTTP/2 200`.
- Verify second independent SSH session connects cleanly.
- Verify WireGuard `wg show` handshake/keepalive unaffected.
- Verify `docker exec admin-elance-back curl -s http://host.docker.internal:9095/` reaches backup scheduler (not timed out).
- Verify `docker exec wood-app-api curl -sf http://localhost:80/api/ApiHealth/HealthCheck` + outbound DNS/HTTPS from container works.
- Verify `fail2ban-client status sshd` remains active.

---

## 3. Wave 5.3 — Container Hardening Preparation (`MED-02`, NOT YET AUTHORIZED)

### Compatibility Pre-Checks (To Execute Only When Authorized)
1. **Next.js Frontends (`elance-app-ui`, `admin-elance-front`):**
   - Switch Dockerfile runner to built-in `USER node` (UID `1000`), `chown -R node:node /app/.next`.
   - `docker-compose.yml`: `cap_drop: ["ALL"]`, `security_opt: ["no-new-privileges:true"]`, `read_only: true`, `tmpfs: ["/tmp", "/app/.next/cache:uid=1000,gid=1000"]`, `mem_limit: 1g` (`elance-app-ui`) / `512m` (`admin-elance-front`), `pids_limit: 128`.
2. **.NET APIs (`wood-app-api`, `admin-elance-back`):**
   - Create `appuser` (UID `10001`) in runtime stage; switch `ASPNETCORE_URLS=http://+:8080` (non-privileged port > 1024).
   - Update `docker-compose.yml` ports (`127.0.0.1:8080:8080`, `127.0.0.1:8082:8080`), `BACKEND_INTERNAL_URL=http://admin-api:8080/api/`, `CORE_INTERNAL_URL=http://api:8080/api/`, and `wood-app.api/Dockerfile` `HEALTHCHECK` (`http://localhost:8080/api/ApiHealth/HealthCheck`).
   - Host bind-mount permissions: `chown -R 10001:10001 /home/ubuntu/acya-app/storage/private/mobile` and ensure `storage/secrets/*.json` are readable by UID `10001` (group read `0640`).
   - `cap_drop: ["ALL"]`, `security_opt: ["no-new-privileges:true"]`, `read_only: true`, `tmpfs: ["/tmp"]`, `mem_limit: 2g` (`api`) / `1g` (`admin-api`), `pids_limit: 256`.
3. **Stale Restore Containers:** Confirm with operator whether `acya-restore-test-pg` and `acya-restore-n8n-pg` (Up 6 weeks) can be stopped (`docker stop`, NOT volume deletion).

---

## 4. Wave 5.4 — PostgreSQL Least Privilege Detailed Implementation Plan (`HIGH-03`, NOT YET AUTHORIZED)

### 4.1 Role Separation & Ownership Strategy

| Role | Attributes | Ownership / Grants | Used By |
| :--- | :--- | :--- | :--- |
| **`postgres`** | `SUPERUSER` (unchanged) | Cluster owner, `pg_dumpall --globals-only`, `pg_dump` | Break-glass DBA & `acya-backup-runner` |
| **`acya_migrator`** | `NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS` | `CREATE` on `wood-app-db`; **owner** of all 16 `tenant_*` schemas + all 1,067 tables/sequences (or member of `acya_schema_owner`), plus `CREATE` on `public` | EF Core startup `Database.Migrate()`, `admin-elance-back` `DbInitializer` & `TenantProvisioningService` (`CREATE/DROP SCHEMA`, `full_migration.sql`) |
| **`acya_core_app`** | `NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS` | **DML-only:** `CONNECT` on `wood-app-db`; `USAGE` on `public` & all 16 `tenant_*` schemas; `SELECT, INSERT, UPDATE, DELETE` on all tables; `USAGE, SELECT` on all sequences. **NO `CREATE`, NO `DROP`, NO `ALTER`, NO `TRUNCATE`** | `wood-app-api` runtime `WoodAppContext` & `MasterDbContext` |
| **`acya_admin_app`** | `NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS` + `GRANT pg_monitor` | **DML on `public`** (`SELECT, INSERT, UPDATE, DELETE` on master tables, `USAGE, SELECT` on sequences) + **read-only `SELECT`** on `tenant_*` (`tbl_app_user`, `tbl_person`, `tbl_user_permissions`, `tbl_support_tickets` for impersonation/monitoring/support; plus `UPDATE` only where `EnterpriseController` updates tenant admin/support rows) + `pg_monitor` for `pg_stat_activity` | `admin-elance-back` runtime `MasterDbContext` & monitoring/support queries |

### 4.2 Runtime vs Migration Connection-String Architecture
- Add `ConnectionStrings__MigrationConnection` (using `acya_migrator`) to `wood-app-api` and `admin-elance-back` in `docker-compose.yml` / `.env`.
- **`wood-app.api` `Program.cs`:** Startup migration loop (`masterContext.Database.Migrate()` and per-tenant `tenantDbContext.Database.Migrate()`) uses `MigrationConnection` (`acya_migrator`). All HTTP request scopes use `WoodAppContextConnection` / `MasterConnection` (`acya_core_app`, DML-only).
- **`admin-elance-back`:** `DbInitializer.Initialize()` and `TenantProvisioningService` (`CREATE SCHEMA`, `DROP SCHEMA`, `full_migration.sql`) use `MigrationConnection` (`acya_migrator`). Runtime controllers use `MasterConnection` (`acya_admin_app`).

### 4.3 Default Privileges Strategy (Critical for Future Migrations & New Tenants)
1. For every existing schema (`public` + 16 `tenant_*` schemas), set default privileges for objects created by **`acya_migrator`** AND **`postgres`**:
   ```sql
   ALTER DEFAULT PRIVILEGES FOR ROLE acya_migrator IN SCHEMA <schema>
       GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO acya_core_app;
   ALTER DEFAULT PRIVILEGES FOR ROLE acya_migrator IN SCHEMA <schema>
       GRANT USAGE, SELECT ON SEQUENCES TO acya_core_app;
   ```
2. Update `TenantProvisioningService.cs` so every newly provisioned `tenant_<slug>` schema automatically executes `GRANT USAGE`, table/sequence DML grants, and `ALTER DEFAULT PRIVILEGES` for `acya_core_app` and `acya_admin_app` immediately after `full_migration.sql`.

### 4.4 Backup & Restore Compatibility
- `acya-backup-runner` continues executing `pg_dump` / `pg_dumpall --globals-only` as `postgres` via local `docker exec`, preserving 100% compatibility with existing Restic snapshots and `dumpGlobals: true`.
- Because `dumpGlobals: true` is enabled, the new roles (`acya_migrator`, `acya_core_app`, `acya_admin_app`) and their encrypted password hashes are automatically captured in every daily Restic snapshot.

### 4.5 16-Tenant Verification & Rollback Plan
- **Pre-Cutover Verification (Read-Only `SET ROLE` test inside `BEGIN ... ROLLBACK`):**
  - Loop across all 16 `tenant_*` schemas as `acya_core_app`: verify `SELECT` succeeds on `tbl_article`, `tbl_document`, `tbl_app_user`, `tbl_enterprise`, and verify `CREATE TABLE` / `DROP TABLE` / `COPY ... TO PROGRAM` are **rejected** with `permission denied`.
  - Verify `acya_admin_app` can query `public.bo_tbl_enterprise`, `pg_stat_activity`, and impersonation query on all 16 tenants, while `CREATE SCHEMA` / `DROP TABLE` are **rejected**.
  - Verify `acya_migrator` can create & drop a temporary test schema `tenant_wave54_smoke_test` cleanly and cannot execute `COPY ... TO PROGRAM` or `ALTER ROLE ... SUPERUSER`.
- **Rollback:** Revert `Username=` in `.env` back to `postgres` and run `sudo docker compose up -d --no-deps api admin-api`. All objects remain intact; `postgres` superuser always retains full access regardless of object ownership.
