# ACYA — Production VPS RAM & Storage Optimization Audit

**Date:** 2026-11-26  
**Scope:** Strictly read-only production VPS memory, Docker, PostgreSQL, swap, and disk space audit  
**Status:** Audit Complete — No Changes Applied (Awaiting Approval for Any Optimization)

---

## 1. VPS Hardware Resources

| Resource | Specification | Current Utilization | Health Status |
| :--- | :--- | :--- | :---: |
| **CPU** | 6 vCPU | 96–99% idle · Load avg `0.41, 0.20, 0.40` (uptime: 140 days) | **Healthy** |
| **RAM** | `11.4 GiB` (`11,956,072 kB`) | `4.7 GiB` used · **`6.7 GiB` available (58.8%)** | **Healthy** |
| **Swap** | `4.0 GiB` (`/swapfile`, `vm.swappiness=10`) | `200.9 MiB` used (5.0%) · `si=0 / so=0` | **Healthy** |
| **Root Disk (`/dev/sda1`)** | `96 GiB` (`100G` disk) | `29 GiB` used (30%) · **`68 GiB` free** · Inodes: 6% | **Healthy** |
| **`/tmp` (`tmpfs`)** | `5.8 GiB` (RAM-backed) | **`834 MiB` used (15%)** | **Optimization Opportunity** |
| **OOM Events (Last 7 Days)** | `journalctl -k` | **0 events** | **Clean** |

---

## 2. RAM Breakdown (Application Memory vs. Linux Cache)

From `free -h` and `/proc/meminfo`:

| Metric | Value | % of Total RAM | Interpretation |
| :--- | ---: | :-: | :--- |
| **MemTotal** | `11.40 GiB` (`11,956,072 kB`) | 100.0% | Total physical RAM |
| **MemAvailable** | **`6.70 GiB`** (`7,030,384 kB`) | **58.8%** | Immediately available for applications without swapping |
| **MemFree** | `2.19 GiB` (`2,295,088 kB`) | 19.2% | Completely unused physical pages |
| **AnonPages (App RSS)** | **`2.53 GiB`** (`2,649,104 kB`) | **22.2%** | True non-cache application memory across all host + container processes |
| **Shmem (Shared + `tmpfs`)** | **`1.14 GiB`** (`1,196,944 kB`) | **10.0%** | Includes **`834 MiB` of files sitting in RAM-backed `/tmp` (`tmpfs`)** + PostgreSQL shared memory |
| **Buffers + Page Cache** | `4.68 GiB` (`4,906,112 kB`) | 41.0% | Healthy Linux filesystem cache (reclaimed automatically on demand — **not wasted RAM**) |
| **SReclaimable (Slab Cache)** | `1.51 GiB` (`1,580,684 kB`) | 13.2% | Reclaimable kernel dentry/inode cache |
| **SUnreclaim (Kernel Slab)** | `343 MiB` (`351,076 kB`) | 2.9% | Non-reclaimable kernel structures |
| **Committed_AS** | `7.80 GiB` (`8,180,344 kB`) | 68.4% | Well below Total RAM + Swap (`15.4 GiB`) |

### Key Assessment
Current memory utilization is **healthy and cache-dominated** (`58.8%` available, `0` OOM kills, `0` active swap-in/swap-out). Actual Docker production workloads consume only **`1.50 GiB` (`13.2%`)** of total RAM. The largest non-production RAM consumers are **RAM-backed `/tmp` build artifacts (`834 MiB`)** and **IDE/remote agent host processes (`~1.5 GiB`)**.

---

## 3. Top Memory-Consuming Processes (Top 25 Snapshot — Tokens Redacted)

| Rank | Process | User | RSS | % RAM | Category |
| :-: | :--- | :--- | ---: | :-: | :--- |
| 1 | `dotnet ms.webapp.api.acya.dll` (`wood-app-api`) | root | `603 MiB` | 5.1% | **Production ERP API** |
| 2 | `/usr/bin/dockerd` | root | `506 MiB` | 4.3% | Docker daemon |
| 3 | `agy --hub` (active IDE agent hub) | ubuntu | `366 MiB` | 3.1% | Dev/IDE tooling |
| 4 | `antigravity-ide-server` (`extensionHost`) | ubuntu | `288 MiB` | 2.4% | Dev/IDE tooling |
| 5 | `node /usr/local/bin/n8n` (`n8n`) | ubuntu | `287 MiB` | 2.4% | **Production Automation** |
| 6 | `dotnet ms.admin.api.acya.dll` (`admin-elance-back`) | root | `261 MiB` | 2.2% | **Production Admin API** |
| 7 | `agy --hub` (older hub running since Nov 24) | ubuntu | `208 MiB` | 1.7% | **Stale Dev/IDE process** |
| 8 | `antigravity-ide-server` (`fileWatcher`) | ubuntu | `178 MiB` | 1.5% | Dev/IDE tooling |
| 9 | `antigravity-ide-server` (`server-main.js`) | ubuntu | `136 MiB` | 1.1% | Dev/IDE tooling |
| 10 | `systemd-journald` | root | `120 MiB` | 1.0% | System logging |
| 11 | `next-server (v16.4.6)` (`elance-app-ui`) | root | `91 MiB` | 0.7% | **Production ERP UI** |
| 12 | `next-server (v16.4.3)` (`admin-elance-front`) | root | `85 MiB` | 0.7% | **Production Admin UI** |
| 13 | `n8n task-runner` | ubuntu | `77 MiB` | 0.6% | **Production Automation** |
| 14–15 | `antigravity-ide-server` (`ptyHost`, `markdown` LS) | ubuntu | `140 MiB` | 1.1% | Dev/IDE tooling |
| 16 | `postgres: checkpointer` | 70 | `66 MiB` | 0.5% | PostgreSQL |
| 17 | `fail2ban-server` | root | `64 MiB` | 0.5% | Host security |
| 18 | `antigravity-ide-server` (`jsonServerMain`) | ubuntu | `62 MiB` | 0.5% | Dev/IDE tooling |
| 19–25 | `postgres` checkpointers (×3), `npm start` wrappers (×2, `61 MiB` each), `containerd` (`44 MiB`), `multipathd` (`26 MiB`) | — | `~315 MiB` | 2.6% | Infra / Runtime |

*(Note: Running Next.js containers via `CMD ["npm", "start"]` keeps an extra `npm` parent process alive at `~61 MiB` RSS per frontend container = `~122 MiB` total overhead compared to running `next start` directly.)*

---

## 4. Docker Memory Breakdown & Container Audit

*(Note: Prometheus and Grafana do not run as containers on this VPS; they are hosted on the separate monitoring/admin VPS. Only `node_exporter` runs on this host.)*

| Container | Status | Mem Usage | Mem % | Mem Limit | Restarts | OOMKilled | Assessment |
| :--- | :--- | ---: | :-: | :--- | :-: | :-: | :--- |
| `wood-app-api` | Up 25m (healthy) | `541.7 MiB` | 4.64% | **Unlimited (`0`)** | 0 | `false` | Normal for .NET 7 multi-tenant API; add safety cap |
| `n8n` | Up 2w | `334.2 MiB` | 2.86% | **Unlimited (`0`)** | 0 | `false` | Normal; add safety cap |
| `admin-elance-back` | Up 33h | `197.6 MiB` | 1.69% | **Unlimited (`0`)** | 0 | `false` | Normal; **JSON log growing fast (`59 MB` in 33h)** |
| `8cdff3364501_wood-app-postgres` | Up 2m (healthy) | `125.0 MiB` | 1.07% | **Unlimited (`0`)** | 0 | `false` | Very healthy; DB is `97 MB` |
| `acya-restore-test-pg` | Up 6w | `87.6 MiB` | 0.75% | `2.0 GiB` | 0 | `false` | Idle restore-test container running 6 weeks |
| `elance-app-ui` | Up 24m | `67.7 MiB` | 0.58% | **Unlimited (`0`)** | 0 | `false` | Very lean on Next.js 16.4.6 |
| `admin-elance-front` | Up 33h | `60.0 MiB` | 0.51% | **Unlimited (`0`)** | 0 | `false` | Very lean (still on Next.js 16.4.3) |
| `acya-restore-n8n-pg` | Up 6w | `46.7 MiB` | 0.40% | `1.5 GiB` | 0 | `false` | Idle restore-test container running 6 weeks |
| `postgres-n8n` | Up 2m (healthy) | `42.1 MiB` | 0.36% | **Unlimited (`0`)** | 0 | `false` | Very healthy |
| **Total (9 Containers)** | All healthy | **`1.50 GiB`** | **12.9%** | **7 of 9 unlimited** | **0** | **0** | **No leaks or abnormal memory usage detected** |

---

## 5. PostgreSQL Memory Analysis (Read-Only)

Target container: `8cdff3364501_wood-app-postgres` (`wood-app-db`)

| Parameter | Current Value | Source | Assessment |
| :--- | :--- | :--- | :--- |
| `shared_buffers` | `128 MB` (`16384 × 8kB`) | `configuration file` | Sufficient today (`wood-app-db` is `97 MB` total) |
| `work_mem` | `4 MB` (`4096 kB`) | `default` | Appropriate for current concurrency |
| `maintenance_work_mem` | `64 MB` (`65536 kB`) | `default` | Appropriate for current DB size |
| `effective_cache_size` | `4 GB` (`524288 × 8kB`) | `default` | Appropriate for `11.4 GiB` VPS |
| `max_connections` | `100` | `configuration file` | Appropriate (current usage: `16 / 100`) |
| `wal_buffers` | `4 MB` (`512 × 8kB`) | `default` | Appropriate |
| `checkpoint_completion_target` | `0.9` | `default` | Optimal |

- **Connection States:** `1 active`, `10 idle`, `5 background` (`16 / 100` total — no connection leak).
- **Database Sizes:** `wood-app-db` = `97 MB`, `app-db-bo` = `7.5 MB`, system DBs = `~22 MB` (total `~127 MB`).
- **Conclusion:** PostgreSQL memory configuration is well-balanced for the current `97 MB` dataset and `11.4 GiB` VPS. No urgent tuning required.

---

## 6. Swap Analysis

- **Device:** `/swapfile` (`4.0 GiB`), priority `-2`, `vm.swappiness = 10`.
- **Usage:** `200.9 MiB` used (`5.0%`), `3.8 GiB` free (`SwapCached = 88.6 MiB`).
- **Paging Activity (`vmstat 1 5`):** `si = 0`, `so = 0` across all 5 intervals.
- **Conclusion:** Swap configuration from Phase D is working as designed (cold pages parked safely with zero active thrashing).

---

## 7. Disk Utilization Breakdown

- **Root Partition (`/dev/sda1`):** `29 GiB` used / `96 GiB` total (**30% used**, `68 GiB` available; inodes `6%` used).
- **Top Disk Consumers:**
  - `/home/ubuntu`: **`14.0 GiB`**
    - `.vscode-server`: **`4.1 GiB`** (historical remote VS Code server versions/extensions)
    - `acya-app`: `3.8 GiB` (git repo + local `node_modules` + `.next`)
    - `.gemini`: `1.8 GiB` (agent state/logs)
    - `.nuget`: **`1.4 GiB`** (host .NET package cache; Docker builds use container caches)
    - `.npm`: **`946 MiB`** (host npm cache)
    - `.dotnet`: `670 MiB` (host .NET SDK)
    - `.antigravity-server` + `.antigravity-ide-server`: `572 MiB`
  - `/var`: **`8.0 GiB`**
    - `/var/lib/docker`: `~5.3 GiB` (`4.81 GiB` active images, `477.5 MiB` volumes, `0 B` build cache)
    - `/var/log`: **`1.6 GiB`** (including **`1.4 GiB` systemd journal**!)
    - `admin-elance-back` JSON log: **`59 MiB` in 33 hours** (~43 MB/day — **unbounded**!)
  - `/swapfile`: `4.1 GiB` (active swap — do not touch)
  - `/usr`: `3.1 GiB` (OS packages)
  - `/root/.cache/restic`: `308 KiB` (tiny — healthy)
  - `/var/cache/apt/archives`: `136 KiB` (clean)
- **RAM-Backed `/tmp` (`tmpfs`):** **`834 MiB`** (consumes RAM, not disk!):
  - `/tmp/acya_root_obj_bak` (`456 MiB`)
  - `/tmp/wood-artifacts` (`270 MiB`)
  - `/tmp/next-16.4.6-pkgs` (`76 MiB`)
  - `/tmp/npm10` (`20 MiB`)
  - `/tmp/node-compile-cache` (`4.7 MiB`)

---

## 8. Identified Risks

1. **No Docker Log Rotation Configured (Medium Risk — Disk Growth):** `admin-elance-back` wrote `59 MiB` of JSON logs in 33 hours (~1.3 GB/month per container if unbounded). Without `max-size` / `max-file` limits, verbose container logs can grow indefinitely over months.
2. **Unbounded Container Memory (`MemLimit=0` on 7/9 Containers — Medium Risk):** A future memory leak in `wood-app-api`, `n8n`, or `admin-elance-back` could consume all host RAM and trigger the kernel OOM killer against PostgreSQL.
3. **RAM Consumed by Stale `/tmp` Build Artifacts (`834 MiB` — Low/Medium Risk):** Because `/tmp` is mounted on `tmpfs`, forgotten build directories directly reduce available RAM.
4. **Idle Restore-Test Containers & Stale IDE Hub (`~342 MiB` RAM — Low Risk):** `acya-restore-test-pg` + `acya-restore-n8n-pg` (Up 6 weeks, `134 MiB`) and a stale `agy --hub` process from Nov 24 (`208 MiB`).
5. **Unbounded Systemd Journal (`1.4 GiB` — Low Risk):** Currently `1.4 GiB` in `/var/log/journal`.

---

## 9. Prioritized Optimization Recommendations

### P0 — Critical Memory Pressure or OOM Risks
- **None.** No active memory pressure, no swap thrashing, and 0 OOM kills in the last 7 days (`6.7 GiB` RAM available, `68 GiB` disk free).

### P1 — Safe, High-Value Optimization Opportunities

| # | Target | Type | Current Situation | Proposed Action | Expected Savings | Risk | Restart Required? | Rollback Procedure |
| :-: | :--- | :--- | :--- | :--- | :--- | :-: | :-: | :--- |
| **1** | **Stale `/tmp` build folders** | **RAM (`tmpfs`)** | `834 MiB` of old build artifacts in RAM-backed `/tmp` (`/tmp/acya_root_obj_bak`, `/tmp/wood-artifacts`, `/tmp/next-16.4.6-pkgs`, `/tmp/npm10`) | Remove only those 4 verified temporary build directories | **`~822 MiB` RAM** immediately reclaimed | **Very Low** | No | Directories are reproducible build artifacts; re-run build if ever needed |
| **2** | **Docker JSON log rotation** | **Disk protection** | No `max-size`/`max-file` cap; `admin-elance-back` grew to `59 MiB` in 33h | Configure `log-opts` (`max-size: "10m"`, `max-file: "5"`) in `/etc/docker/daemon.json` or per-service `logging:` in `docker-compose.yml` | Prevents multi-GB unbounded log growth | **Low** | Container recreate (when convenient) | Revert `logging:` / `daemon.json` change |
| **3** | **Systemd journal cap & vacuum** | **Disk** | `1.4 GiB` archived journals | Set `SystemMaxUse=300M` in `/etc/systemd/journald.conf.d/size.conf` and run `journalctl --vacuum-size=300M` | **`~1.1 GiB` disk** | **Very Low** | `systemctl reload systemd-journald` | Remove drop-in file |
| **4** | **Container memory limits** | **RAM stability** | 7 of 9 containers have `MemLimit=0` | Add generous `mem_limit` in `docker-compose.yml` (e.g., `api: 2g`, `postgres: 2g`, `admin-api: 1g`, `elance-app-ui: 1g`, `admin-ui: 1g`, `n8n: 1.5g`) | Protects PostgreSQL from OOM | **Low** | Single-service `up -d --no-deps` | Remove `mem_limit` lines |
| **5** | **Host dev package caches** | **Disk** | `/home/ubuntu/.nuget` (`1.4 GiB`) + `/home/ubuntu/.npm` (`946 MiB`) unused by Docker production | Clear `.nuget/packages` and `.npm/_cacache` if host local builds aren't needed | **`~2.3 GiB` disk** | **Very Low** | No | Re-populated automatically by `dotnet restore` / `npm ci` |

### P2 — Optional Cleanup & Long-Term Improvements

| # | Target | Type | Current Situation | Proposed Action | Expected Savings | Risk | Restart Required? | Rollback Procedure |
| :-: | :--- | :--- | :--- | :--- | :--- | :-: | :-: | :--- |
| **6** | **Old `.vscode-server` versions** | **Disk** | `/home/ubuntu/.vscode-server` is `4.1 GiB` | Prune obsolete VS Code server commit dirs while keeping the active version | **`~2–3 GiB` disk** | **Low** | No | VS Code re-downloads automatically on reconnect |
| **7** | **Idle restore-test PG containers** | **RAM** | `acya-restore-test-pg` + `acya-restore-n8n-pg` running 6 weeks (`134 MiB`) | Stop (do **not** delete volumes) if restore testing is finished, or keep stopped between restore drills | **`~134 MiB` RAM** | **Low** | Only those 2 test containers | `docker start acya-restore-test-pg acya-restore-n8n-pg` |
| **8** | **Stale `agy --hub` process (Nov 24)** | **RAM** | Older hub process (`208 MiB`) from Nov 24 running alongside current hub | Gracefully stop stale IDE session when no longer attached | **`~208 MiB` RAM** | **Low** | No | Reconnect IDE |
| **9** | **Next.js `CMD ["npx", "next", "start"]` / `output: 'standalone'`** | **RAM + Image size** | `npm start` wrapper uses `~61 MiB` RAM per frontend (`122 MiB` total); `acya-elance-app-ui` image is `1.56 GiB` | Invoke `node_modules/.bin/next start` directly in Dockerfile (or adopt `output: 'standalone'`) in a future release | **`~120 MiB` RAM** + **`~1 GiB` image size** | **Low** | Next frontend build | Revert Dockerfile `CMD` |
| **10** | **PostgreSQL `shared_buffers`** | **Performance** | `128 MB` (`wood-app-db` is `97 MB`) | Keep at `128 MB` today; revisit to `256 MB` once `wood-app-db` exceeds `200 MB` | Better cache hit ratio at scale | **Low** | PostgreSQL restart (future) | Revert `shared_buffers` |

---

## 10. Expected Savings Summary

| Category | P1 Safe Savings | P2 Optional Savings | Combined Potential |
| :--- | ---: | ---: | ---: |
| **RAM Reclaimed** | **`~822 MiB`** (from `tmpfs` `/tmp` cleanup) | **`~462 MiB`** (idle test PG + stale hub + `npm` wrapper) | **`~1.28 GiB` RAM** |
| **Disk Reclaimed** | **`~3.4 GiB`** (`journald` + `.nuget`/`.npm` caches) | **`~3.0–4.0 GiB`** (`.vscode-server` + standalone image) | **`~6.4–7.4 GiB` disk** |
| **Long-Term Risk Prevention** | Bounded Docker JSON logs + container `mem_limit` guards | — | Prevents future disk-full & OOM incidents |

---

## 11. Recommended Next Steps (Awaiting Approval)

1. **Approve P1 #1 & P1 #3 (Zero-restart quick wins):** Clean the 4 stale build directories in RAM-backed `/tmp` (`~822 MiB` RAM freed immediately) and cap/vacuum `systemd-journald` to `300M` (`~1.1 GiB` disk freed).
2. **Approve P1 #2 & P1 #4 (Hardening PR):** Add Docker `logging` rotation (`10m` × `5`) and generous `mem_limit` guardrails to `docker-compose.yml` during a planned maintenance window.
3. **Optional:** Confirm whether `acya-restore-test-pg` / `acya-restore-n8n-pg` should be stopped between restore drills and whether host `.nuget`/`.npm`/`.vscode-server` caches should be pruned.
