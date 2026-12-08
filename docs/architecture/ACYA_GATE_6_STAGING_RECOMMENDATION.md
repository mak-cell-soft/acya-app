# ACYA / Élancé — GATE 6 Staging Environment Recommendation

> **Prepared Date:** 2026-12-08  
> **Governing Plan:** [ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md](ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md) (**Revision 1.4**, Section 9.3 & GATE 6)  
> **Provisioning Status:** **`NOT PROVISIONED — ZERO CONTAINERS, NETWORKS, VOLUMES, OR DATABASES CREATED`**  
> **Purpose:** Compare Option A (Dedicated Non-Production VPS) vs Option B (Fully Isolated Docker Compose Project `acya-staging`) using verified host facts and recommend the safest feasible staging path for **GATE 6**.

---

## 1. Verified Infrastructure Baseline `[VERIFIED]`

Inspected non-destructively on `2026-12-08` and cross-referenced against [ELANCE_INFRASTRUCTURE_MASTER_DOSSIER.md](../infrastructure/ELANCE_INFRASTRUCTURE_MASTER_DOSSIER.md) and [ACYA_VPS_RAM_STORAGE_OPTIMIZATION_AUDIT.md](../infrastructure/ACYA_VPS_RAM_STORAGE_OPTIMIZATION_AUDIT.md):

| Infrastructure Asset | Verified Specification / Current State | Suitability for Staging |
| :--- | :--- | :--- |
| **Production VPS (`vps-1d2bffb5`, OVH SBG)** | `6` vCPU · `11 GiB` RAM (**`7.1 GiB` available**) · `4.0 GiB` Swap (`3.6 GiB` free) · `96 GiB` disk (**`66 GiB` free**, `32%` used) · Docker `28.2.2` · Hosts production stack (`wood-app-postgres`, `elance-app-api`, `elance-app-ui`, `admin-elance-back`, `admin-elance-front`, `n8n`, `postgres-n8n`) + 2 idle restore-test containers (`acya-restore-test-pg`, `acya-restore-n8n-pg`). | Has ample headroom (`7.1 GiB` RAM, `66 GiB` disk) for a short-lived, resource-capped, fully isolated `-p acya-staging` project (`~1.0–1.5 GiB` RAM), **provided** zero volumes/networks/ports/credentials are shared with production. |
| **Monitoring & Backup VPS (`vps-b92b4ae6`, OVH GRA)** | Hosts Grafana `v11.2.0`, Prometheus, and the offsite encrypted **Restic backup repository** (`/data/backups/restic`). | **NOT recommended for application staging** — mixing staging ERP tests onto the backup/monitoring vault degrades backup isolation. |
| **Dedicated Preprod / Staging VPS** | **No third VPS verified as currently provisioned.** *(Nginx excludes `preprod.acya.site` and a legacy host folder `wood-app.api/preprod-postgres-data` exists locally, indicating no active separate preprod VPS is currently connected.)* | Requires procuring and hardening a new OVH VPS (or confirming an existing unused non-prod VPS owned by the team). |
| **Production Database Footprint** | `wood-app-db` is compact (`~97 MB` total across all schemas per Nov 26 audit); daily Restic backups are operational (`run-20261126T023000Z` verified). | Restoring a sanitized `tenant_socobois` clone from Restic backup adds **zero load** to live `8cdff3364501_wood-app-postgres` and requires `< 500 MB` disk. |
| **Proposed Localhost Staging Ports** | Verified via `ss -tlnp`: **`127.0.0.1:5439`**, **`127.0.0.1:18080`**, and **`127.0.0.1:15000`** are all **free** (not listening). | Zero conflict with production ports (`5000`, `5002`, `5678`, `8080`, `8082`). |

---

## 2. Side-by-Side Comparison: Option A vs Option B

| Evaluation Criterion | Option A — Dedicated Non-Production VPS | Option B — Isolated Compose Project (`-p acya-staging`) on `vps-1d2bffb5` |
| :--- | :--- | :--- |
| **Host / Kernel Isolation** | **Maximum (Physical / VM Boundary).** Zero shared kernel, CPU, RAM, disk I/O, or Docker daemon with production. | **Container / Namespace Isolation.** Shares host kernel, Docker daemon, CPU, RAM, and root disk with production; mitigated by strict `mem_limit`, `cpus`, `pids_limit`, and separate Compose project. |
| **Data & Volume Safety** | **Maximum.** Production volumes are physically unreachable. | **High (Enforced by Architecture).** Dedicated named volume `acya_staging_pgdata`; **zero** bind-mounts to `./wood-app.api/postgres-data-new_2026_04_22` or any production volume; restored from Restic snapshot. |
| **Network & Port Isolation** | Separate VPS firewall / private IP. | Dedicated bridge network `acya-staging-network` (zero peering with `acya-app_wood-app-network` or `acya_n8n_network`); all ports bound strictly to `127.0.0.1` (`5439`, `18080`, `15000`); never exposed via Nginx or public internet. |
| **External Integration Safety (Email / TEJ / FCM / n8n)** | Disabled / mocked via staging env config. | Disabled / mocked identically via non-committed `.env.staging` (`chmod 600`), freshly generated staging secrets, no Firebase key mounts, no n8n network peering, blackhole SMTP/TEJ endpoints. |
| **Operational Blast Radius** | **Near Zero.** Even an accidental `docker compose down -v` on staging cannot affect production. | **Low (Disciplined Ops Required).** Running strictly with `-f docker-compose.staging.yml -p acya-staging` isolates Compose lifecycle; forbidden global commands (`docker system prune -a`, `docker volume prune`) remain strictly prohibited. |
| **GATE 6 Test Fidelity** *(v0.47/v0.48 idempotency, real PG `FOR UPDATE` concurrency, Section 7.3 financial reconciliation, PDF rendering, rollback drill)* | **100% Fidelity.** Exact `postgres:15-alpine`, `.NET 7`, `Next.js 16` stack. | **100% Fidelity.** Exact `postgres:15-alpine`, `.NET 7`, `Next.js 16` stack (matching host Docker environment identically). |
| **Cost & Lead Time** | Monthly VPS cost + OS/Docker/firewall/SSH/Restic read-only key provisioning (`~0.5–1.5 days` setup before GATE 6). | **$0 incremental infrastructure cost**; can be provisioned on-demand right before GATE 6 (`< 1 hour`) and cleanly torn down (`-p acya-staging down -v`) after GATE 6 sign-off. |
| **Host Resource Impact on Production** | `0%` | Estimated `~1.0–1.5 GiB` RAM (out of `7.1 GiB` available) and `< 2 GiB` disk (out of `66 GiB` free) during temporary GATE 6 test window; strictly bounded via Compose `mem_limit` (`PG 512m`, `API 1024m`, `UI 512m` = `2.0 GiB` hard ceiling). |

---

## 3. Mandatory Safeguards Required Under Option B (If Selected)

If **Option B** is approved for GATE 6, the staging Compose stack (`docker-compose.staging.yml`) MUST enforce every single control below:

1. **Dedicated Compose Project Name:** Always invoked with `sudo docker compose -f docker-compose.staging.yml -p acya-staging ...` — never merged into root `docker-compose.yml`.
2. **Dedicated Named Volume:** `acya_staging_pgdata` (isolated from `postgres-data-new_2026_04_22`, `preprod-postgres-data`, `postgres_n8n`, and `acya-restore-*`).
3. **Dedicated Bridge Network:** `acya-staging-network` (isolated — zero peering with `acya-app_wood-app-network` or `acya_n8n_network`).
4. **Dedicated Staging Credentials:** Stored in `.env.staging` (`chmod 600`, gitignored) with newly generated staging-only `POSTGRES_PASSWORD` and `JWT_SECRET_MAIN` (zero reuse of production secrets).
5. **Localhost-Only Ports:**
   - `acya-staging-postgres`: `127.0.0.1:5439:5432`
   - `acya-staging-api`: `127.0.0.1:18080:80`
   - `acya-staging-ui`: `127.0.0.1:15000:3000`
   - Zero public Nginx virtual host unless explicitly added behind IP-restricted HTTP Basic Auth later.
6. **External Integrations Hard-Disabled:**
   - No `n8n` network access (`N8nEmailService__BaseUrl=http://127.0.0.1:9` blackhole).
   - No Firebase service-account key files mounted.
   - Blank/dummy `SMTP_*` and `TEJ_*` variables (`TEJ` proxy unset).
   - `ASPNETCORE_ENVIRONMENT=Staging`.
7. **Hard Container Resource Caps:** `mem_limit` (`512m` PG / `1024m` API / `512m` UI), `cpus` (`0.5` / `1.0` / `0.5`), `pids_limit` (`128` / `256` / `128`) so staging load tests can never starve production containers.
8. **Sanitized `tenant_socobois` Clone From Restic Backup:** Restore from latest Restic snapshot (zero production DB load) and immediately run the staging-only PII anonymization script (anonymizing `tbl_counter_part` contact PII, `tbl_app_user` credentials/tokens, clearing `tbl_device_push_token`, while preserving exact numeric document/ledger/payment figures).
9. **Ephemeral Lifecycle:** Provision **only** when entering GATE 6 (after Phases A–E code is ready), capture all GATE 6 evidence, and tear down cleanly via `sudo docker compose -f docker-compose.staging.yml -p acya-staging down -v` (scoped strictly to `-p acya-staging`!) once GATE 6 is signed off.

---

## 4. Recommendation

### Safest Architectural Ideal
- **Option A (Dedicated Non-Production VPS)** is strictly the highest-isolation architecture because it eliminates shared-host blast radius entirely. **Choose Option A** if the stakeholder already has an available non-production VPS or wishes to provision a permanent OVH staging VPS (`preprod.acya.site`) for ACYA long-term releases.

### Recommended Safest Feasible Option Based on Current Verified Infrastructure
- **Option B (Ephemeral, Fully Isolated `-p acya-staging` Compose Project on `vps-1d2bffb5`)** is the **recommended practical choice** if no dedicated staging VPS is currently available, because:
  1. No third staging VPS is currently provisioned, and `vps-b92b4ae6` must remain exclusively dedicated to monitoring/Restic backups.
  2. `vps-1d2bffb5` has substantial verified headroom (`7.1 GiB` free RAM, `66 GiB` free disk, `6` vCPUs, 96–99% idle CPU) and free localhost ports (`5439`, `18080`, `15000`).
  3. With strict resource caps (`<= 2.0 GiB` total), dedicated volume/network/credentials, Restic snapshot restore, PII sanitization, disabled external integrations, and ephemeral teardown post-GATE 6, Option B delivers **100% GATE 6 verification fidelity** (`v0.47`/`v0.48` idempotency, real PostgreSQL `FOR UPDATE` concurrency, Section 7.3 financial reconciliation) with minimal operational risk and zero provisioning delay.

> **Decision Timing Note:** Staging provisioning is **NOT required for GATE 0 or GATE 1** (nor for Phase A/B development) — only the **strategic choice (Option A vs Option B)** needs stakeholder confirmation so GATE 6 preparation is aligned well ahead of Phase C/D/E.

---

*End of GATE 6 Staging Recommendation — Zero containers, networks, volumes, or databases were created.*
