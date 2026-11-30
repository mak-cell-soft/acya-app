# ACYA — Phase 2: Docker Logging & Memory Hardening Plan

**Date:** 2026-11-26  
**Repository:** `/home/ubuntu/acya-app` (`main`)  
**References:**
- `docs/infrastructure/ACYA_VPS_RAM_STORAGE_OPTIMIZATION_AUDIT.md`
- `docs/infrastructure/ACYA_PHASE_1_RAM_JOURNAL_OPTIMIZATION_REPORT.md`  
**Status:** Read-Only Investigation & Proposal — **Awaiting Explicit Approval Before Execution**

---

## 1. Current Docker Logging Configuration (Phase 2A)

- **Docker Daemon Default Driver:** `json-file` (`CgroupDriver=systemd`, `CgroupVersion=2`).
- **`/etc/docker/daemon.json`:** Does not exist (all defaults).
- **Available Root Disk Space:** `69 GiB` free on `/dev/sda1` (`28 GiB / 96 GiB` = `29%` used after Phase 1).

| Container | Compose File | Current Driver | Current Log Size | Rotation Configured? |
| :--- | :--- | :--- | ---: | :--- |
| `admin-elance-back` | `docker-compose.yml` | `json-file` | **`61.99 MB`** *(in 33h!)* | **No (`{}` — Unbounded)** |
| `wood-app-api` | `docker-compose.yml` | `json-file` | `1.47 MB` *(in 25m)* | **No (`{}` — Unbounded)** |
| `postgres-n8n` | `docker-compose.n8n.yml` | `json-file` | `1.18 MB` *(in 2m)* | Yes (`max-size: 20m`, `max-file: 3`) |
| `8cdff3364501_wood-app-postgres` | `docker-compose.yml` | `json-file` | `783 KB` *(in 2m)* | **No (`{}` — Unbounded)** |
| `n8n` | `docker-compose.n8n.yml` | `json-file` | `95 KB` *(in 2w)* | Yes (`max-size: 50m`, `max-file: 5`) |
| `acya-restore-test-pg` | *(standalone)* | `json-file` | `9.8 KB` *(in 6w)* | No (`{}`) |
| `acya-restore-n8n-pg` | *(standalone)* | `json-file` | `7.6 KB` *(in 6w)* | No (`{}`) |
| `admin-elance-front` | `docker-compose.yml` | `json-file` | `838 B` *(in 33h)* | **No (`{}` — Unbounded)** |
| `elance-app-ui` | `docker-compose.yml` | `json-file` | `837 B` *(in 25m)* | **No (`{}` — Unbounded)** |

### Key Finding: Compose-Level vs. Daemon-Wide Logging Configuration
**Recommendation: Use Compose-level `logging:` in `docker-compose.yml` (do NOT modify `/etc/docker/daemon.json`).**
- Modifying `/etc/docker/daemon.json` requires restarting the Docker daemon (`systemctl restart docker`), which simultaneously disrupts **all 9 containers**, including both PostgreSQL databases and `n8n`.
- Compose-level `logging:` is already the established pattern in `docker-compose.n8n.yml`, is Git-versioned, and allows **zero-downtime, one-service-at-a-time recreation** (`docker compose up -d --no-deps --no-build <service>`) without restarting PostgreSQL or `n8n`.
- **Containers requiring recreation for logging policy to take effect:** Only containers in `docker-compose.yml` (`admin-api`, `admin-ui`, `api`, `elance-app-ui` in Rollout Wave 1; `postgres` deferred to an approved maintenance window). `n8n` and `postgres-n8n` already have rotation active.

---

## 2. Current Memory Usage & Limits (Phase 2B)

**Host Baseline (post-Phase 1):** `11.4 GiB` RAM (`7.70 GiB` available), `4.0 GiB` Swap (`184 MiB` used, `swappiness=10`), `6 vCPU`.

| Container | Role / Workload | Current Mem | Mem % | CPU % | Current Limit | Restarts | OOMKilled |
| :--- | :--- | ---: | :-: | :-: | :--- | :-: | :-: |
| `wood-app-api` | .NET 7 Multi-Tenant ERP API (EF Core, QuestPDF, ClosedXML, SignalR) | `543.6 MiB` | 4.66% | 0.35% | **Unlimited (`0`)** | 0 | `false` |
| `n8n` | Workflow automation + task runner (`docker-compose.n8n.yml`) | `334.6 MiB` | 2.87% | 0.18% | **Unlimited (`0`)** | 0 | `false` |
| `admin-elance-back` | .NET 8 Backoffice SaaS API (tenant provisioning, billing, backup state) | `197.6 MiB` | 1.69% | 0.99% | **Unlimited (`0`)** | 0 | `false` |
| `8cdff3364501_wood-app-postgres` | Primary PostgreSQL 15 DB (`wood-app-db`: `97 MB`, `shared_buffers=128MB`) | `126.4 MiB` | 1.08% | 1.12% | **Unlimited (`0`)** | 0 | `false` |
| `acya-restore-test-pg` | Restore-drill PostgreSQL 15 (idle 6w) | `87.6 MiB` | 0.75% | 0.00% | `2.0 GiB` | 0 | `false` |
| `elance-app-ui` | Next.js 16.4.6 Main ERP Frontend (App Router / SSR) | `67.7 MiB` | 0.58% | 0.00% | **Unlimited (`0`)** | 0 | `false` |
| `admin-elance-front` | Next.js 16.4.3 Admin Backoffice Frontend | `60.0 MiB` | 0.51% | 0.00% | **Unlimited (`0`)** | 0 | `false` |
| `acya-restore-n8n-pg` | Restore-drill n8n PostgreSQL 15 (idle 6w) | `46.7 MiB` | 0.40% | 0.00% | `1.5 GiB` | 0 | `false` |
| `postgres-n8n` | Dedicated n8n PostgreSQL 15 (`docker-compose.n8n.yml`) | `42.1 MiB` | 0.36% | 3.62% | **Unlimited (`0`)** | 0 | `false` |

*(Historical note: Prometheus/Grafana run on the separate monitoring VPS; host kernel logs confirm `0` OOM kills over the last 7 days and `0` restarts across all 9 containers.)*

---

## 3. Proposed Logging Rotation Policy

Apply uniformly to all 5 services in `docker-compose.yml` using a reusable YAML anchor (`x-default-logging`) or explicit per-service blocks:

```yaml
logging:
  driver: json-file
  options:
    max-size: "10m"
    max-file: "5"
```

- **Max disk footprint per container:** `50 MB` (`5 × 10 MB`).
- **Max disk footprint across all 5 core services:** `250 MB` (eliminates unbounded log growth such as `admin-elance-back`'s current `62 MB` in 33 hours).

---

## 4. Proposed Memory Limits & Justifications

No CPU restrictions are introduced. Limits use `mem_limit` and `mem_reservation` (supported natively by `docker compose` on Cgroup v2 without requiring Swarm mode).

| Service (`Container`) | Current Usage | Proposed `mem_limit` | Proposed `mem_reservation` | Headroom Factor | Justification |
| :--- | ---: | ---: | ---: | :-: | :--- |
| `api` (`wood-app-api`) | `544 MiB` | **`2g`** | **`512m`** | `3.7×` | Accommodates .NET 7 GC spikes, QuestPDF invoice generation, ClosedXML Excel exports, and multi-tenant EF Core model caches. |
| `postgres` (`wood-app-postgres`) | `126 MiB` | **`2g`** | **`512m`** | `16.2×` | Preserves generous room for `shared_buffers`, `work_mem` sorts, `pg_dump` backup streams, and future multi-tenant DB growth (`97 MB` today). **Applied to file now; container recreation deferred until approved maintenance window.** |
| `admin-api` (`admin-elance-back`) | `198 MiB` | **`1g`** | **`256m`** | `5.2×` | Accommodates .NET 8 backoffice operations, tenant schema provisioning, and backup state queries. |
| `elance-app-ui` (`elance-app-ui`) | `68 MiB` | **`1g`** | **`256m`** | `15.1×` | Handles Next.js 16.4.6 SSR concurrency, API route spikes, and `npm start` parent overhead. |
| `admin-ui` (`admin-elance-front`) | `60 MiB` | **`768m`** | **`128m`** | `12.8×` | Lower traffic admin interface; `768m` provides >12× headroom. |
| *(Optional Wave 2 — `docker-compose.n8n.yml`)* `n8n` | `335 MiB` | **`1536m`** | **`384m`** | `4.6×` | Covers Node.js workflow execution bursts and task-runner memory. |
| *(Optional Wave 2 — `docker-compose.n8n.yml`)* `postgres-n8n` | `42 MiB` | **`512m`** | **`128m`** | `12.1×` | Dedicated small workflow DB; deferred until approved window. |

### Total Host RAM Budget Verification (`11.4 GiB` Physical RAM + `4.0 GiB` Swap)
- **Sum of `mem_limit` (5 services in `docker-compose.yml`):** `6.75 GiB`
- **Sum of `mem_limit` (all 7 production services including optional `n8n` stack):** `8.75 GiB`
- **Reserved for Ubuntu OS + `dockerd` + Linux filesystem page cache:** **`≥ 2.65 GiB` physical RAM** even under simultaneous worst-case peak across every container, plus `4.0 GiB` swap safety net.

---

## 5. Exact Proposed Diff for `docker-compose.yml` (Phase 2C)

All existing port bindings (`127.0.0.1:*`), environment variables, networks, volumes, healthchecks, restart policies, and `depends_on` rules are preserved 100% unchanged:

```diff
--- a/docker-compose.yml
+++ b/docker-compose.yml
@@ -6,6 +6,13 @@ services:
     image: postgres:15-alpine
     container_name: wood-app-postgres
     restart: unless-stopped
+    mem_limit: 2g
+    mem_reservation: 512m
+    logging:
+      driver: json-file
+      options:
+        max-size: "10m"
+        max-file: "5"
     environment:
       POSTGRES_USER: ${POSTGRES_USER:-postgres}
       POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
@@ -38,6 +45,13 @@ services:
       dockerfile: Dockerfile
     container_name: wood-app-api
     restart: unless-stopped
+    mem_limit: 2g
+    mem_reservation: 512m
+    logging:
+      driver: json-file
+      options:
+        max-size: "10m"
+        max-file: "5"
     environment:
       - ASPNETCORE_ENVIRONMENT=Production
       - ASPNETCORE_URLS=http://+:80
@@ -94,6 +108,13 @@ services:
         - NEXT_PUBLIC_API_URL=https://acya.site/api/
     container_name: elance-app-ui
     restart: unless-stopped
+    mem_limit: 1g
+    mem_reservation: 256m
+    logging:
+      driver: json-file
+      options:
+        max-size: "10m"
+        max-file: "5"
     environment:
       - PORT=3000
       - NODE_ENV=production
@@ -114,6 +135,13 @@ services:
       dockerfile: Dockerfile
     container_name: admin-elance-back
     restart: unless-stopped
+    mem_limit: 1g
+    mem_reservation: 256m
+    logging:
+      driver: json-file
+      options:
+        max-size: "10m"
+        max-file: "5"
     extra_hosts:
       - "host.docker.internal:host-gateway"
     environment:
@@ -153,6 +181,13 @@ services:
         - NEXT_PUBLIC_API_URL=https://admin.acya.site/api/
     container_name: admin-elance-front
     restart: unless-stopped
+    mem_limit: 768m
+    mem_reservation: 128m
+    logging:
+      driver: json-file
+      options:
+        max-size: "10m"
+        max-file: "5"
     environment:
       - PORT=3000
       - NODE_ENV=production
```

---

## 6. Service-by-Service Deployment Plan (Phase 2D — After Approval)

**Rules:**
- **NO** `docker compose down`, **NO** `docker compose down -v`, **NO** volume pruning, **NO** image rebuilds (`--no-build`).
- **`postgres` is NOT restarted** during Wave 1 (its new `logging` & `mem_limit` settings will take effect only during an explicitly approved PostgreSQL maintenance window).
- Validate `sudo docker compose config --quiet` before recreating any container.

### Wave 1 — Stateless Application Containers (One Service at a Time)
1. **`admin-api` (`admin-elance-back` — highest log growth at `62 MB`/33h):**
   - `sudo docker compose up -d --no-deps --no-build admin-api`
   - Verify: `docker ps`, `docker inspect` (`LogConfig`, `Memory=1073741824`), `docker logs --tail 30 admin-elance-back`, HTTP check via `https://admin.acya.site`.
2. **`admin-ui` (`admin-elance-front`):**
   - `sudo docker compose up -d --no-deps --no-build admin-ui`
   - Verify: `docker ps`, `docker inspect` (`Memory=805306368`), `docker logs --tail 20 admin-elance-front`, HTTP `200` on `https://admin.acya.site`.
3. **`api` (`wood-app-api`):**
   - `sudo docker compose up -d --no-deps --no-build api`
   - Verify: wait for `(healthy)`, `docker inspect` (`Memory=2147483648`), `docker logs --tail 30 wood-app-api`, `HTTP 401` on unauthenticated `/api/Analytics/unsold-merchandise`.
4. **`elance-app-ui` (`elance-app-ui`):**
   - `sudo docker compose up -d --no-deps --no-build elance-app-ui`
   - Verify: `docker ps`, `docker inspect` (`Memory=1073741824`), `docker logs --tail 20 elance-app-ui`, `HTTP 200` on `https://socofeb.acya.site/analytics`.

### Wave 2 — Deferred (Requires Separate Explicit Approval)
- `postgres` (`wood-app-postgres`): Recreate only during a scheduled low-traffic maintenance window after verifying a fresh backup.
- `n8n` / `postgres-n8n` (`docker-compose.n8n.yml`): Optional memory limit addition in a separate maintenance step.

---

## 7. Rollback Procedure

If any recreated container exhibits unexpected memory pressure or startup issues:
1. Revert `docker-compose.yml` to commit `53d685c1` (`git checkout -- docker-compose.yml` or remove the `mem_limit`/`mem_reservation`/`logging` block for the affected service).
2. Recreate ONLY the affected service using the existing image:
   ```bash
   sudo docker compose up -d --no-deps --no-build <service-name>
   ```
3. Verify container health and logs. Rollback takes `< 15 seconds` per service with zero data or image loss.

---

## 8. Risks & Expected Benefits

- **Expected Benefits:**
  - Caps worst-case container JSON logs at `50 MB` per service (`250 MB` total across core stack), immediately halting `admin-elance-back`'s unbounded `~43 MB/day` log growth.
  - Prevents any single runaway container from exhausting host RAM or triggering kernel OOM kills against PostgreSQL.
  - Zero downtime for PostgreSQL and `n8n` during Wave 1; < 5s brief recycle per stateless web/API service.
- **Residual Risks & Mitigations:**
  - *Brief connection reset (~2–5s) during `wood-app-api` / `elance-app-ui` recreate:* Mitigated by one-service-at-a-time rollout and verifying `wood-app-api` healthy before touching `elance-app-ui`.
  - *Under-estimated memory limit:* Mitigated by generous `3.7×–16×` headroom over observed working set and instant 15-second rollback.
