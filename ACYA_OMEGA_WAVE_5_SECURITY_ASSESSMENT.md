# ACYA OMEGA — Wave 5 Infrastructure Defense-in-Depth Security Assessment

**Assessment ID:** ACYA-WAVE5-20261130  
**Date:** 2026-11-30 (UTC)  
**Mode:** Strictly Read-Only Investigation & Architecture Design (Zero Production Changes Applied)  
**Scope:** `HIGH-02` (Default-Deny Firewall), `HIGH-03` (PostgreSQL Least Privilege), `MED-02` (Docker Container Hardening), `MED-03` (Docker Build & Artifact Hygiene)

---

## 1. Current Architecture

### 1.1 Network & Interface Topology (`vps-1d2bffb5`)
- **Public Interface (`ens3`):** IPv4 `51.210.10.108/32` (GW `51.210.8.1`), IPv6 `2001:41d0:404:200::3e9a/128`.
- **WireGuard VPN (`wg0`):** `10.200.0.2/24`, listening on **`0.0.0.0:49299/udp` & `[::]:49299/udp`**, peer `41.230.32.173:51820` (`allowed ips: 10.200.0.1/32`, persistent keepalive `25s`).
- **Docker Bridge Networks:**
  - `br-667ea0710721` (`acya-app_wood-app-network`, `172.18.0.0/16`): `8cdff3364501_wood-app-postgres` (`.2`), `wood-app-api` (`.3`), `admin-elance-back` (`.4`), `admin-elance-front` (`.5`), `elance-app-ui` (`.6`), `n8n` (`.7`).
  - `br-3f53c95f0e4d` (`acya_n8n_network`, `172.19.0.0/16`): `postgres-n8n` (`.2`), `n8n` (`.3`).
  - `br-71b7e4167b1c` (`acya-restore-net`, `172.20.0.0/16`): `acya-restore-test-pg` (`.2`).
  - `br-56f3c088190f` (`acya-restore-n8n-net`, `172.21.0.0/16`): `acya-restore-n8n-pg` (`.2`).
  - `docker0` (`172.17.0.0/16`): unused (`DOWN`).
- **Firewall Stack:** `ufw` is **not installed**. `netfilter-persistent.service` is **enabled** (`/etc/iptables/rules.v4`, `/etc/iptables/rules.v6`) using `iptables-nft` (`v1.8.11`). `fail2ban.service` is **enabled** using native `nftables` (`table inet f2b-table`, priority `filter - 1`).

### 1.2 PostgreSQL Topology
- **Primary (`8cdff3364501_wood-app-postgres`, `postgres:15-alpine`):**
  - Databases: `wood-app-db` (`public` + 16 `tenant_*` schemas, `1,067` tables), `app-db-bo` (`0` tables, legacy), `postgres`.
  - Roles: Single role `postgres` (`SUPERUSER, CREATEROLE, CREATEDB, REPLICATION, BYPASSRLS`), owning all 16 tenant schemas and all `1,067` tables. Default privileges (`\ddp`): none.
- **n8n (`postgres-n8n`, `postgres:15-alpine`):**
  - Role: Single role `n8n_user` (`SUPERUSER, CREATEROLE, CREATEDB, REPLICATION, BYPASSRLS`).

### 1.3 Container & Build Topology
- **Runtime Users:** All 4 ACYA application containers (`wood-app-api`, `elance-app-ui`, `admin-elance-back`, `admin-elance-front`) run as **`root`** (`User=` empty) with **no memory or PID limits** (`MemLimit=0`, host RAM `11.4 GiB`). Only `n8n` runs non-root (`User=node`).
- **Build Hygiene:** Both Next.js apps lack `.dockerignore`, do not use `output: 'standalone'`, and copy full `node_modules` (including `devDependencies`) into runtime images (`admin-elance-front`: `945 MB`, build context `795 MB`).

---

## 2. Findings and Objective Evidence

### Phase 5A — Firewall Investigation (`HIGH-02`)

#### Current Firewall Gaps
1. **IPv4 `INPUT` policy is `ACCEPT`** (`73.8M` packets accepted by default). Only ports `9100` and `9095` have explicit `DROP` rules.
2. **IPv6 `INPUT` and `FORWARD` policies are `ACCEPT`** with **zero rules**. Because `ens3` has a live public IPv6 address (`2001:41d0:404:200::3e9a/128`), any future dual-stack listener is exposed over IPv6 even if blocked on IPv4.
3. **`DOCKER-USER` chain is empty** (safe today only because all Docker ports are bound to `127.0.0.1`, but offers zero defense-in-depth if a future `docker-compose.yml` edit accidentally publishes `0.0.0.0:xxxx`).
4. **Critical Dependency Discovered — WireGuard (`wg0`):** UDP port **`49299`** is an active WireGuard interface (`10.200.0.2/24` ↔ `41.230.32.173:51820`). A naive default-deny firewall that forgets `49299/udp` (and `wg0`) would sever VPN connectivity.

#### Complete Network Access Matrix

| Service | Bind Address & Port | Protocol | Required Access | Current Protection | Target Policy |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **Nginx HTTPS** | `0.0.0.0:443` | TCP | Public Internet (IPv4/IPv6) | Open (`ACCEPT`) | **ALLOW** from `any` |
| **Nginx HTTP** | `0.0.0.0:80` | TCP | Public Internet (301 redirect) | Open (`ACCEPT`) | **ALLOW** from `any` |
| **OpenSSH (`sshd`)** | `0.0.0.0:22`, `[::]:22` | TCP | Admin SSH (`publickey` only) | `fail2ban` + key-only | **ALLOW** from `any` (IPv4/IPv6; optionally restrict by IP later) |
| **WireGuard (`wg0`)** | `0.0.0.0:49299`, `[::]:49299` | UDP | VPN peer `41.230.32.173` | Open (`ACCEPT`) | **ALLOW** `49299/udp` (ideally scoped to peer or `any` if peer IP is dynamic) + allow `wg0` interface |
| **Node Exporter** | `51.210.10.108:9100` | TCP | Monitoring VPS `51.254.216.8` | `iptables` allow `51.254.216.8`, drop others | **ALLOW** `51.254.216.8` only |
| **Backup Scheduler** | `0.0.0.0:9095` | TCP | `lo`, `172.18.0.0/16` (Docker), `51.254.216.8` | `iptables` allow those 3, drop others | **ALLOW** `lo`, `172.18.0.0/16`, `51.254.216.8` only |
| **Core API (`wood-app-api`)** | `127.0.0.1:8080` | TCP | Localhost (Nginx) + `172.18.0.0/16` | Loopback bind | **INTERNAL ONLY** (`lo` + Docker bridge) |
| **Main UI (`elance-app-ui`)** | `127.0.0.1:5000` | TCP | Localhost (Nginx) | Loopback bind | **INTERNAL ONLY** (`lo`) |
| **Admin API (`admin-elance-back`)** | `127.0.0.1:8082` | TCP | Localhost (Nginx) + `172.18.0.0/16` | Loopback bind | **INTERNAL ONLY** (`lo` + Docker bridge) |
| **Admin UI (`admin-elance-front`)** | `127.0.0.1:5002` | TCP | Localhost (Nginx) | Loopback bind | **INTERNAL ONLY** (`lo`) |
| **n8n** | `127.0.0.1:5678` | TCP | Localhost (Nginx) + `172.18.0.0/16` | Loopback bind | **INTERNAL ONLY** (`lo` + Docker bridge) |
| **PostgreSQL (Main & n8n)** | Container `:5432` only | TCP | Docker bridges (`172.18/19.0.0/16`) | Not published | **INTERNAL ONLY** (never publish) |
| **DHCP Client (`ens3`)** | `51.210.10.108:68` | UDP | OVH DHCP renewal | `ACCEPT` | **ALLOW** `ESTABLISHED,RELATED` + `68/udp` on `ens3` |
| **ICMP / ICMPv6** | Host | ICMP | Path MTU, NDP (IPv6 required!) | `ACCEPT` | **ALLOW** safe ICMPv4 + essential ICMPv6 (NDP/RA/NA/NS/echo) |
| **All Other Inbound** | `any` | Any | None | `ACCEPT` (**GAP**) | **DROP (Default-Deny)** on both IPv4 & IPv6 |

---

### Phase 5B — PostgreSQL Least Privilege Investigation (`HIGH-03`)

#### Key Evidence & Runtime DDL Dependencies
1. **Single Superuser Everywhere:** `wood-app-api` and `admin-elance-back` both connect as `postgres` (`SUPERUSER, BYPASSRLS, CREATEROLE, CREATEDB, REPLICATION`).
2. **Startup Migration Coupling (Critical Compatibility Finding):**
   - `wood-app.api` [`Program.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Program.cs#L127-L164) executes `masterContext.Database.Migrate()` and loops over all active tenants calling `tenantDbContext.Database.Migrate()` on **every container startup**.
   - `admin-elance-back` [`Program.cs`](file:///home/ubuntu/acya-app/bo-acya-app/admin-elance-back/src/ms.admin.api.acya/Program.cs#L151) executes `DbInitializer.Initialize(context)` (raw `CREATE TABLE IF NOT EXISTS` / `ALTER TABLE` in `public`) on startup, AND [`TenantProvisioningService.cs`](file:///home/ubuntu/acya-app/bo-acya-app/admin-elance-back/src/ms.admin.api.acya.infrastructure/Services/TenantProvisioningService.cs#L87-L104) executes `CREATE SCHEMA`, `DROP SCHEMA`, and `full_migration.sql` when provisioning tenants.
3. **Backup Runner Dependency:** `/opt/acya-backup/config/backup.json` runs `pg_dump` and `pg_dumpall --globals-only` (`dumpGlobals: true`) via `docker exec` using role `postgres` (which must remain able to read all schemas and cluster globals).
4. **n8n Isolation:** `postgres-n8n` runs in an isolated container/network (`acya_n8n_network`); its role `n8n_user` is superuser only inside that isolated instance (not connected to `wood-app-db`).

---

### Phase 5C — Docker Hardening Investigation (`MED-02`)

| Container | Current User | Privileged | Mem Usage / Limit | Write Paths Required at Runtime | Non-Root Safe? | Read-Only Rootfs Safe? |
| :--- | :---: | :---: | :---: | :--- | :---: | :---: |
| `wood-app-api` | `root` | `false` | `458 MiB / 11.4 GiB` | `/app/storage/private/mobile` (bind rw), `/tmp` (PDF/Excel temp) | **Yes** (after `chown` on `storage/private/mobile` + non-root port `8080`) | **Yes** with `tmpfs: /tmp` |
| `admin-elance-back` | `root` | `false` | `210 MiB / 11.4 GiB` | `/tmp` (temp files) | **Yes** (non-root port `8080`) | **Yes** with `tmpfs: /tmp` |
| `elance-app-ui` | `root` | `false` | `108 MiB / 11.4 GiB` | `/app/.next/cache`, `/tmp` | **Yes** (built-in `node` UID 1000) | **Yes** with `tmpfs: [/tmp, /app/.next/cache]` |
| `admin-elance-front` | `root` | `false` | `51 MiB / 11.4 GiB` | `/app/.next/cache`, `/tmp` | **Yes** (built-in `node` UID 1000) | **Yes** with `tmpfs: [/tmp, /app/.next/cache]` |
| `n8n` | `node` | `false` | `364 MiB / 11.4 GiB` | `/home/node/.n8n` (volume), `/tmp` | Already non-root | Keep default (managed upstream) |
| `wood-app-postgres` | `postgres` (entrypoint drops from root) | `false` | `131 MiB / 11.4 GiB` | `/var/lib/postgresql/data`, `/var/run/postgresql`, `/tmp` | Standard postgres image | Keep default |
| `acya-restore-test-pg` / `acya-restore-n8n-pg` | Standard | `false` | `88 MiB / 2 GiB`, `47 MiB / 1.5 GiB` | Restore test volumes (`224 MB`) | **Stale (Up 6 weeks)** | Candidate for archival/stop |

- **Docker Socket:** `/var/run/docker.sock` is `srw-rw---- root:docker`, `docker` group has **0 members**, and **no container mounts `docker.sock`**. (Good baseline.)
- **Unused Volumes (`LINKS = 0`):** `acya-app_postgres_data` (`49.8 MB`) and 3 anonymous volumes (`~121 MB` total). **Do not delete** until verified not needed for historical recovery.

---

### Phase 5D — Docker Build & Artifact Hygiene Investigation (`MED-03`)

1. **Missing `.dockerignore` in Both Next.js Frontends:**
   - `elance-app.ui/.dockerignore`: **MISSING**
   - `bo-acya-app/admin-elance-front/.dockerignore`: **MISSING**
   - **Impact:** `COPY . .` uploads host `node_modules/` and `.next/` (including `.next/dev/static/chunks/*.map` dev source maps!), inflating `admin-elance-front` build context to **`795.38 MB`** and leaking stale dev artifacts into production images.
2. **Why `next.config.ts` Is Not Copied Into `admin-elance-front` Runner Stage:**
   - Both [`elance-app.ui/Dockerfile`](file:///home/ubuntu/acya-app/elance-app.ui/Dockerfile#L24-L27) and [`bo-acya-app/admin-elance-front/Dockerfile`](file:///home/ubuntu/acya-app/bo-acya-app/admin-elance-front/Dockerfile#L24-L27) share the same minimal 4-line copy template (`public`, `.next`, `node_modules`, `package.json`) and omit `next.config.ts`.
   - **Conclusion:** This was **NOT intentional** — it was a boilerplate omission. `headers()` in `elance-app.ui/next.config.ts` still worked because Next.js bakes `headers()` into `.next/routes-manifest.json` during `npm run build`, whereas runtime options like `poweredByHeader: false` were not reflected on direct port `:5002` (though Nginx strips `X-Powered-By` externally).
3. **Full `node_modules` Shipped in Production (No `standalone` Output):**
   - Both Next.js runtime images copy the entire `node_modules` including `devDependencies` (`typescript`, `eslint`, `@types/*`), producing a **`945 MB`** image for `admin-elance-front` instead of ~`180–220 MB` with `output: 'standalone'`.
4. **APT Signature Bypass in `wood-app.api/Dockerfile`:**
   - [`wood-app.api/Dockerfile`](file:///home/ubuntu/acya-app/wood-app.api/Dockerfile#L7-L10) passes `-o APT::Get::AllowUnauthenticated=true` and `-o Acquire::Check-Valid-Until=false` when installing `curl` on Debian Bullseye. This disables APT package authenticity checks during image builds.

---

## 3. Attack Scenarios

1. **Accidental Port Exposure (`HIGH-02`):** A future `docker-compose.yml` edit omitting `127.0.0.1:` (e.g., `"5432:5432"` or `"8080:80"`) or a dual-stack IPv6 service binding would be immediately reachable from the public internet because `INPUT` and `ip6tables INPUT` default to `ACCEPT` and `DOCKER-USER` is empty.
2. **SQL Injection → Host/Cluster Compromise (`HIGH-03`):** If any SQL injection or compromised credential occurs in `wood-app-api` or `admin-elance-back`, connecting as PostgreSQL `SUPERUSER` allows `COPY ... TO PROGRAM` (arbitrary OS command execution inside the DB container), reading/modifying `pg_authid` hashes, bypassing RLS, and dropping all 16 tenant schemas.
3. **Container Breakout / Resource Exhaustion (`MED-02`):** A vulnerability in a `root`-running container (`wood-app-api` or Next.js) gives UID `0` inside the container, allowing modification of `/app` binaries/configs and host bind-mounted files; unbounded memory (`MemLimit=0`) allows a single runaway PDF/Excel job or memory leak to trigger the host OOM killer and take down `postgres`.
4. **Supply-Chain & Build Context Leakage (`MED-03`):** Missing `.dockerignore` risks baking local `.env*` files or dev source maps into Docker layers; `APT::Get::AllowUnauthenticated=true` permits MITM package tampering during API image builds.

---

## 4. Proposed Architecture

### 4.1 Firewall Architecture (`HIGH-02`) — Native `iptables-nft` + `netfilter-persistent` (No UFW Conflict)
Keep `netfilter-persistent` (already enabled and compatible with `fail2ban` `nftables` + Docker) rather than introducing `ufw`:
- **IPv4 `INPUT` (Policy: `DROP`):**
  1. `ACCEPT` `-i lo`
  2. `ACCEPT` `-m conntrack --ctstate ESTABLISHED,RELATED`
  3. `ACCEPT` `-i wg0` (WireGuard VPN interface)
  4. `ACCEPT` `-p icmp --icmp-type echo-request` (rate-limited) + `destination-unreachable`, `time-exceeded`
  5. `ACCEPT` `-p tcp --dport 22` (SSH, protected by `fail2ban` + `publickey`-only)
  6. `ACCEPT` `-p tcp -m multiport --dports 80,443` (Nginx)
  7. `ACCEPT` `-p udp --dport 49299` (WireGuard `wg0` tunnel)
  8. `ACCEPT` `-s 51.254.216.8/32 -p tcp --dport 9100` (Prometheus `node_exporter`)
  9. `ACCEPT` `-s 172.18.0.0/16 -p tcp --dport 9095` & `-s 51.254.216.8/32 -p tcp --dport 9095` (Backup Scheduler)
  10. `DROP` everything else (default policy `DROP`).
- **IPv6 `INPUT` (Policy: `DROP`):**
  1. `ACCEPT` `-i lo`, `ESTABLISHED,RELATED`, essential `icmpv6` (NDP/RA/NA/NS/echo-request — **mandatory for IPv6 routing**).
  2. `ACCEPT` `22/tcp`, `80/tcp`, `443/tcp`, `49299/udp`.
  3. Default policy `DROP`.
- **`DOCKER-USER` Chain (IPv4):**
  - Allow `ESTABLISHED,RELATED` and intra-bridge traffic; `DROP` any unsolicited external traffic (`-i ens3`) forwarded to Docker containers on non-public ports (defense-in-depth even if a port is accidentally bound to `0.0.0.0`).

### 4.2 PostgreSQL Least-Privilege Role Architecture (`HIGH-03`)

| Role | Privileges | Purpose |
| :--- | :--- | :--- |
| `postgres` | `SUPERUSER` (unchanged) | Break-glass DBA & `acya-backup-runner` (`pg_dumpall --globals-only` / `pg_dump` over local `docker exec`) |
| `acya_migrator` | `NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION` + `CREATE` on `wood-app-db` + ownership/DDL on schemas | Dedicated role for EF Core migrations & `TenantProvisioningService` (`CREATE SCHEMA` / `full_migration.sql`) |
| `acya_core_app` | `NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS` + `USAGE` on `public` & all `tenant_*` schemas + `SELECT, INSERT, UPDATE, DELETE` on tables + `USAGE, SELECT` on sequences + `ALTER DEFAULT PRIVILEGES` | Runtime role for `wood-app-api` (requires disabling auto-`Database.Migrate()` on runtime startup OR passing separate `MigrationConnection` for `acya_migrator`) |
| `acya_admin_app` | `NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS` + `USAGE` & DML on `public` + read-only `SELECT` on `tenant_*` (for impersonation/monitoring/support) + `EXECUTE` on `pg_stat_activity` (`pg_monitor` role) | Runtime role for `admin-elance-back` (with `acya_migrator` used only for `TenantProvisioningService` & `DbInitializer`) |
| `n8n_app` (in `postgres-n8n`) | `NOSUPERUSER` owner of `n8n` DB | Least-privilege role inside isolated `postgres-n8n` container |

### 4.3 Docker Hardening Architecture (`MED-02`)
- **Non-Root Users:**
  - `elance-app-ui` & `admin-elance-front`: `USER node` (UID `1000`, built into `node:20-alpine`).
  - `wood-app-api` & `admin-elance-back`: Create dedicated `appuser` (UID `10001`), bind Kestrel to port `8080` (`ASPNETCORE_URLS=http://+:8080`), update `docker-compose.yml` port mappings (`127.0.0.1:8080:8080`, `127.0.0.1:8082:8080`) and internal URL (`BACKEND_INTERNAL_URL=http://admin-api:8080/api/`), and `chown` host `./storage/private/mobile` to `10001:10001`.
- **Capabilities & Security Options:** `security_opt: ["no-new-privileges:true"]`, `cap_drop: ["ALL"]` on all 4 app containers.
- **Resource Limits (based on observed usage + generous headroom on 11.4 GiB host):**
  - `wood-app-api`: `mem_limit: 2g`, `pids_limit: 256` (currently `458 MiB`)
  - `admin-elance-back`: `mem_limit: 1g`, `pids_limit: 256` (currently `210 MiB`)
  - `elance-app-ui`: `mem_limit: 1g`, `pids_limit: 128` (currently `108 MiB`)
  - `admin-elance-front`: `mem_limit: 512m`, `pids_limit: 128` (currently `51 MiB`)
  - `wood-app-postgres`: `mem_limit: 2g`, `pids_limit: 256` (currently `131 MiB`)
  - `n8n`: `mem_limit: 1.5g` (currently `364 MiB`)
- **Read-Only Rootfs:** Enable `read_only: true` with `tmpfs: ["/tmp"]` (and `/app/.next/cache` for Next.js) after validating write paths in a staging/canary check.

### 4.4 Docker Build Hygiene Architecture (`MED-03`)
- Create `.dockerignore` in both `elance-app.ui/` and `bo-acya-app/admin-elance-front/` excluding `node_modules`, `.next`, `.git`, `.env*`, `*.log`, `*.md`.
- Enable `output: 'standalone'` in `next.config.ts` for both frontends (embeds resolved `next.config.ts` including `poweredByHeader: false`, eliminates `devDependencies`, shrinks images by ~75%, eliminates dev `.map` files).
- Remove `-o APT::Get::AllowUnauthenticated=true` from `wood-app.api/Dockerfile` (use standard signed Debian archive keys or upgrade base image when migrating off .NET 7 EOL).

---

## 5. Migration Strategy

1. **Zero-Downtime, Phased Rollout:** Execute one sub-wave at a time, validating health after each step, with a fresh Restic backup verified before any DB or container change.
2. **Firewall (`HIGH-02`) Safety Guard:** Apply rules using an automatic **60-second rollback timer** (`at` / background `sleep 60 && iptables-restore < backup.v4`) before persisting with `netfilter-persistent save`, ensuring SSH, HTTPS, WireGuard (`wg0`), monitoring (`9100`), and Docker-to-scheduler (`9095`) remain reachable.
3. **PostgreSQL (`HIGH-03`) Dual-Connection Transition:**
   - Phase A: Create `acya_core_app`, `acya_admin_app`, `acya_migrator` and grant permissions across `public` + all 16 `tenant_*` schemas + `ALTER DEFAULT PRIVILEGES` (zero downtime, existing `postgres` connections unaffected).
   - Phase B: Update `wood-app.api` and `admin-elance-back` to use `MigrationConnection` (or `acya_migrator`) for startup migrations / tenant provisioning and `acya_core_app` / `acya_admin_app` for runtime queries, test via `psql` role impersonation (`SET ROLE`), then switch `.env` and targeted-rebuild `api` and `admin-api` one at a time.
4. **Build Hygiene (`MED-03`) + Container Hardening (`MED-02`):** Combine into a single clean rebuild per service (`admin-ui` → `elance-app-ui` → `admin-api` → `api`), preserving `:rollback-*` tags before each swap.

---

## 6. Rollback Procedures

- **Firewall (`HIGH-02`):** `sudo iptables-restore < backups/wave5/rules.v4.orig && sudo ip6tables-restore < backups/wave5/rules.v6.orig && sudo netfilter-persistent save` (plus 60s dead-man switch during live cutover).
- **PostgreSQL (`HIGH-03`):** Revert `.env` connection strings to `Username=postgres` and redeploy `api` / `admin-api` (`--no-deps`). Created roles are additive and non-destructive.
- **Containers / Builds (`MED-02`, `MED-03`):** `sudo docker tag <image>:rollback-wave5 <image>:latest` + restore `docker-compose.yml.orig` + `sudo docker compose up -d --no-deps <service>`.

---

## 7. Potential Compatibility Issues & Mitigations

| Risk | Affected Component | Mitigation |
| :--- | :--- | :--- |
| **WireGuard VPN disruption** | `wg0` (`49299/udp`) | Explicitly allow `49299/udp` and `-i wg0` before setting `INPUT DROP`. |
| **IPv6 connectivity loss** | `ens3` IPv6 | Allow ICMPv6 Neighbor Discovery (`133–136`) in `ip6tables` before `INPUT DROP`. |
| **EF Core startup `Migrate()` failure** | `wood-app-api` | Separate runtime role (`acya_core_app`, DML-only) from migration role (`acya_migrator`, DDL) in `Program.cs`. |
| **Tenant provisioning failure** | `admin-elance-back` | Use `acya_migrator` for `TenantProvisioningService` (`CREATE SCHEMA` / `full_migration.sql`) and `DbInitializer`; grant `pg_monitor` to `acya_admin_app` for `pg_stat_activity` in `MonitoringController`. |
| **Non-root bind-mount `EACCES`** | `wood-app-api` `/app/storage/private/mobile` | `chown -R 10001:10001 storage/private/mobile` and ensure `storage/secrets/*.json` are readable by UID `10001` (`chmod 640` + group `10001`). |
| **Internal Docker port mismatch** | `admin-ui` → `admin-api` & `elance-app-ui` | If switching .NET containers from port `80` to `8080` for non-root, update `BACKEND_INTERNAL_URL`, `CORE_INTERNAL_URL`, `HEALTHCHECK`, and `docker-compose.yml` ports together in lockstep. |
| **Next.js `standalone` static assets** | `elance-app-ui`, `admin-elance-front` | `output: 'standalone'` requires explicitly copying `.next/static` and `public` into `.next/standalone/`; test both UIs thoroughly before cutover. |

---

## 8. Recommended Implementation Order

| Order | Sub-Wave | Risk Level | Scope |
| :---: | :--- | :---: | :--- |
| **1** | **Wave 5.1 — Firewall (`HIGH-02`)** | Medium (protected by 60s dead-man switch) | IPv4 + IPv6 default-deny `INPUT`, `wg0`/`49299/udp`, `DOCKER-USER`, `netfilter-persistent save`. Zero container restarts. |
| **2** | **Wave 5.2 — Build Hygiene (`MED-03`)** | Low | Add `.dockerignore` to both Next.js apps, enable `output: 'standalone'` (or copy `next.config.ts`), fix `wood-app.api/Dockerfile` APT flags. |
| **3** | **Wave 5.3 — Container Hardening (`MED-02`)** | Low-Medium | Add `cap_drop: [ALL]`, `no-new-privileges`, `mem_limit`/`pids_limit`, non-root `USER` per service (one container at a time), optional cleanup of stale restore-test containers after confirmation. |
| **4** | **Wave 5.4 — PostgreSQL Least Privilege (`HIGH-03`)** | Medium-High (requires app connection split) | Create roles + schema grants (`acya_core_app`, `acya_admin_app`, `acya_migrator`), wire runtime vs migration connection strings, verify all 16 tenants + provisioning + backups. |

---

*End of Read-Only Assessment. Awaiting explicit authorization on which sub-waves (5.1 – 5.4) to execute.*
