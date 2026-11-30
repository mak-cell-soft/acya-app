# ACYA VPS — Phase 2 Wave 2: Read-Only Production Monitoring Report (T0 Baseline)

**Timestamp (T0 Baseline):** `2026-11-26T19:29:02Z`
**Environment:** Production VPS (Ubuntu, 6 vCPU, `11.4 GiB` RAM, `4.0 GiB` Swap, `96 GiB` root disk)
**Repository:** `/home/ubuntu/acya-app` (`main` @ `e8a385d629a41cd6da49051a920c28fb676c1a33`)
**Monitoring Window Status:** **T0 Baseline Completed — 24–48h Observation Period In Progress (T+6h through T+48h Pending)**

---

## Evidence Classification Legend

- **[Measured Fact — T0]:** Directly observed via read-only commands at `2026-11-26T19:29:02Z`.
- **[Kernel Cgroup Peak]:** Exact cumulative peak recorded by Linux Cgroup v2 (`memory.peak`) since each container's start timestamp.
- **[Missing Evidence]:** Historical or multi-day telemetry not locally accessible in this single execution session.
- **[Recommendation]:** Evidence-gated guidance; no changes applied.

---

## 1. Executive Summary

- **VPS Health [Measured Fact — T0]:** System is healthy and idle-dominated (`97–99%` CPU idle, **`7.9 GiB` / `11.4 GiB` RAM available (69.5%)**, PSI memory pressure `0.00`, `0` OOM events, `0` Docker daemon errors, `0` swap-in/swap-out).
- **Phase 2 Wave 1 Log Rotation [Measured Fact — T0]:** All 4 stateless services (`wood-app-api`, `elance-app-ui`, `admin-elance-back`, `admin-elance-front`) are verified running with `json-file` (`max-size: "10m"`, `max-file: "5"`), `0` restarts, and clean TLS/HTTPS responses.
- **Critical Memory Insight [Kernel Cgroup Peak]:** Cgroup v2 `memory.peak` revealed that **`n8n`** (currently idle at `335 MiB`) peaked at **`994.8 MiB`** (`1,043,140,608 B`) + `86.6 MiB` swap over its 15-day uptime, confirming why limits must never be derived from idle snapshots. Meanwhile, `8cdff3364501_wood-app-postgres` peaked at only **`311.3 MiB`** over 71 days of uptime.
- **48-Hour Monitoring Status [Missing Evidence]:** Because this execution occurred ~6 minutes after Wave 1 container recreation, the 4 recreated stateless services do not yet have 24–48 hours of production peak data. **Do not apply Docker memory limits until T+24h and T+48h observations (and/or remote Grafana 48h peak queries) are completed.**

---

## 2. Monitoring Period & Measurement Schedule

| Checkpoint | Target UTC Time | Status | Notes |
| :--- | :--- | :--- | :--- |
| **T0 (Baseline)** | `2026-11-26T19:29Z` | **Completed** | Full VPS, Cgroup v2, logging, and HTTPS checks recorded below |
| **T+6h** | `2026-11-27T01:29Z` | Pending | Captures overnight backup/batch activity |
| **T+12h** | `2026-11-27T07:29Z` | Pending | Captures morning ERP login/opening peak |
| **T+24h** | `2026-11-27T19:29Z` | Pending | Captures full business day + first log rotation evidence |
| **T+36h** | `2026-11-28T07:29Z` | Pending | Second overnight Restic backup cycle + morning traffic |
| **T+48h** | `2026-11-28T19:29Z` | Pending | Final 48h peak comparison & memory-limit sign-off |

*(No cron jobs, systemd timers, or background scripts were created.)*

---

## 3. Initial VPS Baseline & Git Safety `[Measured Fact — T0]`

- **Git Verification:**
  - `HEAD` == `origin/main` == `e8a385d629a41cd6da49051a920c28fb676c1a33`.
  - Zero tracked modifications.
  - The 3 pre-existing untracked infrastructure reports (`ACYA_VPS_RAM_STORAGE_OPTIMIZATION_AUDIT.md`, `ACYA_PHASE_1_RAM_JOURNAL_OPTIMIZATION_REPORT.md`, `ACYA_PHASE_2_DOCKER_RESOURCE_HARDENING_PLAN.md`) remain completely untouched.

---

## 4. Memory, PSI & Swap Observations `[Measured Fact — T0]`

| Metric | Value | Notes |
| :--- | ---: | :--- |
| **Total RAM** | `11.40 GiB` (`11,956,072 kB`) | Physical VPS RAM |
| **Used RAM (`free -h`)** | `3.5 GiB` | Non-cache working set |
| **Available RAM** | **`7.93 GiB` (`8,314,280 kB`)** | **69.5% of total RAM available** |
| **Free RAM** | `2.82 GiB` (`2,962,052 kB`) | Completely unallocated |
| **Application RSS (`AnonPages`)** | `2.35 GiB` (`2,469,308 kB`) | True application memory |
| **Shared / `tmpfs` (`Shmem`)** | `329.0 MiB` (`336,940 kB`) | Down from `1.14 GiB` pre-Phase 1 |
| **Buffers + Page Cache** | `4.23 GiB` (`4,439,704 kB`) | Reclaimable Linux filesystem cache (healthy, not pressure) |
| **Reclaimable Kernel Slab (`SReclaimable`)** | `1.50 GiB` (`1,577,692 kB`) | Reclaimable on demand |
| **Swap (`/swapfile`)** | `184.0 MiB` / `4.0 GiB` (`4.5%`) | `si=0 / so=0` across all 5 `vmstat 1 5` samples |
| **PSI (`/proc/pressure/memory`)** | `some: 0.00 / 0.00 / 0.00` · `full: 0.00 / 0.00 / 0.00` | **Zero current memory contention** |
| **OOM Events (Last 24h)** | `0` | `journalctl -k` clean |
| **Docker Daemon Errors (Last 24h)** | `0` | `journalctl -u docker.service -p err` returned `-- No entries --` |

---

## 5. Container-by-Container Measurements `[Measured Fact — T0]` & `[Kernel Cgroup Peak]`

| Container | Started (UTC) | Status | CPU % | Current Mem (`docker stats`) | Cgroup `memory.peak` | Cgroup Swap | Configured Limit | Restarts | OOM Events |
| :--- | :--- | :--- | :-: | ---: | ---: | ---: | :--- | :-: | :-: |
| `wood-app-api` | `2026-11-26 19:23` | `running (healthy)` | 8.20% | `415.7 MiB` (`3.56%`) | `417.9 MiB` *(6m window)* | `0 B` | Unlimited (`0`) | 0 | `0` |
| `n8n` | `2026-11-11 21:26` | `running` | 0.16% | `335.0 MiB` (`2.87%`) | **`994.8 MiB`** *(15d window)* | `86.6 MiB` | Unlimited (`0`) | 0 | `0` |
| `8cdff3364501_wood-app-postgres` | `2026-09-16 19:54` | `running (healthy)` | 1.99% | `128.1 MiB` (`1.10%`) | **`311.3 MiB`** *(71d window)* | `1.4 MiB` | Unlimited (`0`) | 0 | `0` |
| `admin-elance-back` | `2026-11-26 19:22` | `running` | 0.34% | `111.8 MiB` (`0.96%`) | `112.6 MiB` *(7m window)* | `0 B` | Unlimited (`0`) | 0 | `0` |
| `acya-restore-test-pg` | `2026-10-13 20:03` | `running` | 0.00% | `87.6 MiB` (`4.28%`) | **`277.9 MiB`** *(44d window)* | `9.5 MiB` | `2.0 GiB` | 0 | `0` |
| `elance-app-ui` | `2026-11-26 19:23` | `running` | 5.58% | `57.6 MiB` (`0.49%`) | `91.0 MiB` *(6m window)* | `0 B` | Unlimited (`0`) | 0 | `0` |
| `admin-elance-front` | `2026-11-26 19:22` | `running` | 0.00% | `49.5 MiB` (`0.42%`) | `89.6 MiB` *(7m window)* | `0 B` | Unlimited (`0`) | 0 | `0` |
| `acya-restore-n8n-pg` | `2026-10-13 20:10` | `running` | 0.00% | `46.7 MiB` (`3.04%`) | **`125.0 MiB`** *(44d window)* | `0 B` | `1.5 GiB` | 0 | `0` |
| `postgres-n8n` | `2026-09-13 20:53` | `running (healthy)` | 0.02% | `42.0 MiB` (`0.36%`) | **`103.1 MiB`** *(74d window)* | `0.6 MiB` | Unlimited (`0`) | 0 | `0` |

---

## 6. Docker Logging Verification `[Measured Fact — T0]`

| Container | Driver | Effective Options | Log Files | Current Total Log Size | Rotation Observed Yet? |
| :--- | :--- | :--- | :-: | ---: | :--- |
| `wood-app-api` | `json-file` | `max-size: "10m"`, `max-file: "5"` | 1 | `120.9 KiB` | Not yet (`< 10m`, 6m uptime) |
| `elance-app-ui` | `json-file` | `max-size: "10m"`, `max-file: "5"` | 1 | `14.3 KiB` | Not yet (`< 10m`, 6m uptime) |
| `admin-elance-back` | `json-file` | `max-size: "10m"`, `max-file: "5"` | 1 | `266.3 KiB` | Not yet (`< 10m`, 7m uptime — expected to rotate naturally within ~6–8h at prior rate) |
| `admin-elance-front` | `json-file` | `max-size: "10m"`, `max-file: "5"` | 1 | `838 B` | Not yet (`< 10m`, 7m uptime) |
| `n8n` | `json-file` | `max-size: "50m"`, `max-file: "5"` | 1 | `93.1 KiB` | Below threshold |
| `postgres-n8n` | `json-file` | `max-size: "20m"`, `max-file: "3"` | 1 | `1.12 MiB` | Below threshold |
| `8cdff3364501_wood-app-postgres` | `json-file` | `{}` *(unmodified)* | 1 | `769.8 KiB` | N/A (deferred) |

---

## 7. Application Health Checks `[Measured Fact — T0]`

All checks executed via read-only `curl` without credentials; `tls=0` confirms valid TLS certificate chain:

| Endpoint | Expected Behavior | Observed HTTP | Response Time | TLS | Result |
| :--- | :--- | :-: | ---: | :-: | :---: |
| `https://admin.acya.site` | Public Admin UI | **`200`** | `0.480s` | Valid (`0`) | **PASS** |
| `https://admin.acya.site/login` | Public Admin Login | **`200`** | `0.576s` | Valid (`0`) | **PASS** |
| `https://elance.acya.site/login` | Public ERP Login | **`200`** | `0.640s` | Valid (`0`) | **PASS** |
| `https://elance.acya.site/analytics` | Public ERP Analytics shell | **`200`** | `0.619s` | Valid (`0`) | **PASS** |
| `https://socofeb.acya.site/login` | Tenant ERP Login | **`200`** | `0.561s` | Valid (`0`) | **PASS** |
| `https://socofeb.acya.site/analytics` | Tenant ERP Analytics shell | **`200`** | `0.547s` | Valid (`0`) | **PASS** |
| `https://socofeb.acya.site/api/enterprise/public-settings?slug=socofeb` | Public ERP API | **`200`** | `0.522s` | Valid (`0`) | **PASS** |
| `https://socofeb.acya.site/api/Analytics/unsold-merchandise?months=6` | Auth-protected ERP API (`[Authorize]`) | **`401`** | `0.572s` | Valid (`0`) | **PASS** |
| `https://admin.acya.site/api/admin/Health/services` | Real Admin API (`HealthController`) | **`401`** | `0.558s` | Valid (`0`) | **PASS** |
| `https://admin.acya.site/api/admin/Dashboard/metrics` | Real Admin API (`DashboardController`) | **`401`** | `0.579s` | Valid (`0`) | **PASS** |
| `https://admin.acya.site/api/admin/Enterprise/pending` | Real Admin API (`EnterpriseController`) | **`401`** | `0.529s` | Valid (`0`) | **PASS** |

---

## 8. Disk & Journald Observations `[Measured Fact — T0]`

- **Root Disk (`/dev/sda1`):** `28 GiB` used / `96 GiB` total (`29%` used, **`69 GiB` available**).
- **`/tmp` (`tmpfs`):** `14 MiB` used / `5.8 GiB` (`1%`).
- **Docker Storage (`docker system df`):** Images `4.812 GB` (6 active), Containers `62.39 MB` (9 active), Local Volumes `477.5 MB` (8 volumes intact), Build Cache `0 B`.
- **Systemd Journal (`journalctl --disk-usage`):** **`258.5 MiB`** (within Phase 1 `SystemMaxUse=300M` cap).

---

## 9. Historical Metrics Availability `[Missing Evidence]`

- **Local Host:** Neither Prometheus nor Grafana runs on this VPS. Only `node_exporter` is listening on `<PROD_VPS_IP>:9100` (scraped remotely by the separate Monitoring/Admin VPS).
- **Limitation:** 24–48h Grafana/Prometheus time-series graphs (CPU, RAM, swap, response-time trends) are **not locally accessible** from this VPS without querying the remote Monitoring VPS.
- **Available Kernel History:** Cgroup v2 `memory.peak` provides exact kernel-recorded peak RAM for long-running containers (`wood-app-postgres`: 71d, `postgres-n8n`: 74d, `n8n`: 15d, restore-test PGs: 44d), but was reset to T0 for the 4 stateless services recreated during Wave 1.

---

## 10. Memory-Limit Risk Assessment `[Recommendation]`

*(No memory limits applied in this phase. `wood-app-postgres` remains protected; `docker-compose.n8n.yml` remains unmodified.)*

| Container | Current Mem | Observed Peak (`memory.peak`) | Current Limit | Risk Classification | Candidate Limit *(Provisional)* | Safety Margin vs. Peak | OOM Risk Under Candidate |
| :--- | ---: | ---: | :--- | :--- | :--- | :--- | :--- |
| `8cdff3364501_wood-app-postgres` | `128.1 MiB` | `311.3 MiB` *(71d)* | Unlimited | **Low risk** *(Protected)* | `2g` *(defer to maintenance window)* | `6.6×` | Very Low |
| `postgres-n8n` | `42.0 MiB` | `103.1 MiB` *(74d)* | Unlimited | **Low risk** | `512m` *(optional, do not modify `n8n` file yet)* | `5.0×` | Very Low |
| `n8n` | `335.0 MiB` | **`994.8 MiB`** *(15d)* | Unlimited | **Moderate risk** *(high burst ratio `3.0×`)* | `2g` *(raised from earlier `1.5g` estimate based on `995 MiB` peak!)* | `2.0×` | Low–Moderate (monitor 48h first) |
| `wood-app-api` | `415.7 MiB` | `417.9 MiB` *(6m only)* | Unlimited | **Insufficient evidence** | Hold until T+48h *(provisional `2g`)* | TBD at T+48h | Unknown until business-day peak observed |
| `admin-elance-back` | `111.8 MiB` | `112.6 MiB` *(7m only)* | Unlimited | **Insufficient evidence** | Hold until T+48h *(provisional `1g`)* | TBD at T+48h | Unknown until backup/billing peak observed |
| `elance-app-ui` | `57.6 MiB` | `91.0 MiB` *(6m only)* | Unlimited | **Insufficient evidence** | Hold until T+48h *(provisional `1g`)* | TBD at T+48h | Unknown until SSR peak observed |
| `admin-elance-front` | `49.5 MiB` | `89.6 MiB` *(7m only)* | Unlimited | **Insufficient evidence** | Hold until T+48h *(provisional `768m–1g`)* | TBD at T+48h | Unknown until admin traffic peak observed |
| `acya-restore-test-pg` | `87.6 MiB` | `277.9 MiB` *(44d)* | `2.0 GiB` | **Low risk** | Keep existing `2.0 GiB` | `7.4×` | Very Low |
| `acya-restore-n8n-pg` | `46.7 MiB` | `125.0 MiB` *(44d)* | `1.5 GiB` | **Low risk** | Keep existing `1.5 GiB` | `12.3×` | Very Low |

---

## 11. Recommended Next Actions

1. **Collect T+6h, T+12h, T+24h, T+36h, and T+48h Read-Only Snapshots:** Re-run the read-only Cgroup v2 `memory.peak`, log file count/size, and `free -h` checks over the next 48 hours to capture real business-day peaks for `wood-app-api`, `admin-elance-back`, `elance-app-ui`, and `admin-elance-front`, and confirm natural log rotation (`*-json.log.1`) on `admin-elance-back`.
2. **Export 48h Grafana Peaks from Monitoring VPS:** Correlate container and host memory peaks from the remote Monitoring VPS before finalizing any `mem_limit` values.
3. **Revise `n8n` Provisional Limit Upward:** Based on the real 15-day kernel peak of `994.8 MiB`, any future limit for `n8n` should be **`2g`** (not `1.5g`) to preserve safe headroom.

---

## 12. Explicit Safety Confirmation

- **Zero production modifications occurred.**
- No Docker Compose, Docker daemon, PostgreSQL, sysctl, swap, package, or Git changes were executed.
- No containers were restarted or recreated.
- No existing untracked infrastructure reports were touched.
- This report has **not** been committed or pushed.

---

## T+6h Follow-up Measurements

> [!WARNING]
> **Timing Deviation Notice (Recorded Honestly):**
> - **T0 Baseline Timestamp:** `2026-11-26T19:29:02Z`
> - **Target T+6h Checkpoint:** `2026-11-27T01:29:02Z`
> - **Actual Measurement Timestamp:** `2026-11-26T19:33:21Z`
> - **Deviation:** **5 hours 55 minutes 41 seconds EARLY** (only **4 minutes 19 seconds** elapsed since T0).
> - **Impact:** This snapshot records verified early post-T0 stability, **not** a 6-hour overnight window. A true T+6h checkpoint at `~2026-11-27T01:29Z` (followed by T+12h, T+24h, T+36h, T+48h) is still required before drawing 24–48h peak conclusions.

### 1. VPS Memory, PSI, Swap & CPU Comparison vs. T0 `[Measured Fact]`

| Metric | T0 (`19:29:02Z`) | Current (`19:33:21Z`) | Delta | Notes |
| :--- | ---: | ---: | ---: | :--- |
| **Total RAM** | `11.40 GiB` | `11.40 GiB` | `0` | — |
| **Used RAM (`free -h`)** | `3.5 GiB` | `3.5 GiB` | `0` | Stable |
| **Available RAM** | `7.93 GiB` (`8,314,280 kB`) | **`7.90 GiB`** (`8,288,340 kB`) | `-25.3 MiB` | Healthy (`69.3%` available) |
| **Free RAM** | `2.82 GiB` (`2,962,052 kB`) | `2.76 GiB` (`2,892,252 kB`) | `-68.2 MiB` | Absorbed into page cache |
| **AnonPages (App RSS)** | `2.35 GiB` (`2,469,308 kB`) | `2.37 GiB` (`2,490,328 kB`) | `+20.5 MiB` | Normal minor variance |
| **Shmem** | `329.0 MiB` (`336,940 kB`) | `330.4 MiB` (`338,280 kB`) | `+1.3 MiB` | Stable |
| **Buffers + Page Cache** | `4.23 GiB` (`4,439,704 kB`) | `4.28 GiB` (`4,484,740 kB`) | `+44.0 MiB` | Reclaimable filesystem cache |
| **Swap Used (`/swapfile`)** | `184.0 MiB` (`188,456 kB`) | `184.0 MiB` (`188,428 kB`) | `-28 kB` | `si=0 / so=0` (zero swap activity) |
| **Memory PSI (`some` / `full`)** | `0.00 / 0.00 / 0.00` | `0.00 / 0.00 / 0.00` | `0.00` | Zero memory pressure |
| **CPU Idle / Load Avg** | `97–99%` idle | `91–99%` idle · Load `0.07, 0.10, 0.18` | Lower load | Healthy |
| **OOM Events (since T0)** | `0` | **`0`** | `0` | Clean |

### 2. Container Measurements & Peak Comparison vs. T0 `[Measured Fact]` & `[Kernel Cgroup Peak]`

| Container | Status | CPU % | `docker stats` Mem | Cgroup `memory.current` | T0 `memory.peak` | Current `memory.peak` | Peak Delta | Limit | Restarts | OOM |
| :--- | :--- | :-: | ---: | ---: | ---: | ---: | ---: | :--- | :-: | :-: |
| `wood-app-api` | `running (healthy)` | 0.05% | `418.7 MiB` (`3.59%`) | `418.7 MiB` | `417.9 MiB` | **`424.4 MiB`** | `+6.5 MiB` | Unlimited | 0 | `false` |
| `n8n` | `running` | 0.35% | `335.0 MiB` (`2.87%`) | `344.2 MiB` | `994.8 MiB` | `994.8 MiB` | `0` | Unlimited | 0 | `false` |
| `8cdff3364501_wood-app-postgres` | `running (healthy)` | 0.00% | `126.1 MiB` (`1.08%`) | `199.3 MiB` | `311.3 MiB` | `311.3 MiB` | `0` | Unlimited | 0 | `false` |
| `admin-elance-back` | `running` | 0.45% | `120.0 MiB` (`1.03%`) | `120.2 MiB` | `112.6 MiB` | **`121.4 MiB`** | `+8.8 MiB` | Unlimited | 0 | `false` |
| `acya-restore-test-pg` | `running` | 0.00% | `87.6 MiB` (`4.28%`) | `88.3 MiB` | `277.9 MiB` | `277.9 MiB` | `0` | `2.0 GiB` | 0 | `false` |
| `elance-app-ui` | `running` | 0.00% | `57.2 MiB` (`0.49%`) | `57.6 MiB` | `91.0 MiB` | `91.0 MiB` | `0` | Unlimited | 0 | `false` |
| `admin-elance-front` | `running` | 0.00% | `49.5 MiB` (`0.42%`) | `55.5 MiB` | `89.6 MiB` | `89.6 MiB` | `0` | Unlimited | 0 | `false` |
| `acya-restore-n8n-pg` | `running` | 0.00% | `46.7 MiB` (`3.04%`) | `47.2 MiB` | `125.0 MiB` | `125.0 MiB` | `0` | `1.5 GiB` | 0 | `false` |
| `postgres-n8n` | `running (healthy)` | 0.23% | `42.0 MiB` (`0.36%`) | `47.6 MiB` | `103.1 MiB` | `103.1 MiB` | `0` | Unlimited | 0 | `false` |

- **Combined Container Memory Accounting (Method Explicitly Distinguished):**
  - Sum of `docker stats` (`memory.current - inactive_file`): **`1,282.8 MiB` (`1.25 GiB`)** across all 9 containers (~`11.0%` of `11.4 GiB` physical RAM).
  - Sum of raw Cgroup v2 `memory.current` (includes per-cgroup reclaimable file cache + kernel slabs): **`1,378.5 MiB` (`1.35 GiB`)**.
  - Host `MemAvailable` remains **`7.90 GiB`** (`69.3%` free headroom).

### 3. Docker Logging Verification `[Measured Fact]`

All 4 Wave 1 containers retain `driver: json-file`, `max-size: "10m"`, `max-file: "5"`:

| Container | Log Files | T0 Size | Current Size | Delta (+4m) | Natural Rotation Occurred? |
| :--- | :-: | ---: | ---: | ---: | :--- |
| `admin-elance-back` | 1 | `266.3 KiB` | **`394.5 KiB`** | `+128.2 KiB` | Not yet (`< 10m`; at `~1.9 MiB/h`, natural rotation expected in ~5h) |
| `wood-app-api` | 1 | `120.9 KiB` | **`130.6 KiB`** | `+9.7 KiB` | Not yet (`< 10m`) |
| `elance-app-ui` | 1 | `14.3 KiB` | `14.3 KiB` | `0 B` | Not yet (`< 10m`) |
| `admin-elance-front` | 1 | `838 B` | `838 B` | `0 B` | Not yet (`< 10m`) |

### 4. Application Health Checks (All 11 HTTPS Checks) `[Measured Fact]`

All 11 endpoints matched expected status codes with valid TLS (`tls=0`, zero connection or TLS errors):

| Endpoint | Expected | Observed | T0 Time | Current Time | Result |
| :--- | :-: | :-: | ---: | ---: | :---: |
| `https://admin.acya.site` | `200` | **`200`** | `0.480s` | `0.588s` | **PASS** |
| `https://admin.acya.site/login` | `200` | **`200`** | `0.576s` | `0.529s` | **PASS** |
| `https://elance.acya.site/login` | `200` | **`200`** | `0.640s` | `0.617s` | **PASS** |
| `https://elance.acya.site/analytics` | `200` | **`200`** | `0.619s` | `0.640s` | **PASS** |
| `https://socofeb.acya.site/login` | `200` | **`200`** | `0.561s` | `0.698s` | **PASS** |
| `https://socofeb.acya.site/analytics` | `200` | **`200`** | `0.547s` | `0.658s` | **PASS** |
| `https://socofeb.acya.site/api/enterprise/public-settings?slug=socofeb` | `200` | **`200`** | `0.522s` | `0.569s` | **PASS** |
| `https://socofeb.acya.site/api/Analytics/unsold-merchandise?months=6` | `401` | **`401`** | `0.572s` | `0.648s` | **PASS** |
| `https://admin.acya.site/api/admin/Health/services` | `401` | **`401`** | `0.558s` | `0.574s` | **PASS** |
| `https://admin.acya.site/api/admin/Dashboard/metrics` | `401` | **`401`** | `0.579s` | `0.659s` | **PASS** |
| `https://admin.acya.site/api/admin/Enterprise/pending` | `401` | **`401`** | `0.529s` | `0.543s` | **PASS** |

### 5. Disk, Stability, Missing Evidence & Anomalies

- **Disk & Journald:** `/` unchanged at `28 GiB / 96 GiB` (`29%`, `69 GiB` avail); `/tmp` unchanged at `14 MiB`; Docker storage stable (`Images: 4.812 GB`, `Containers: 62.68 MB`, `Volumes: 477.5 MB`, `Build Cache: 0 B`); `journald` unchanged at `258.5 MiB`.
- **Stability:** `0` container restarts, `0` OOM kills, `0` Docker daemon errors since T0.
- **Anomalies:** None in system/application health. The only procedural anomaly is the **5h 56m early execution timing** relative to the `2026-11-27T01:29:02Z` T+6h target.
- **Missing Evidence:** Overnight Restic backup cycle, business-day peak memory for the 4 Wave 1 services, and natural `10m` log rotation (`*-json.log.1`) remain unobserved until real T+6h..T+48h elapsed time passes. No memory limits are proposed from this snapshot.
