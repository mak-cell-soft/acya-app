# ACYA — Docker Deep Cleanup Report (BuildKit Cache Optimization)

**Date (UTC):** `2026-12-16`  
**Host:** `vps-1d2bffb5` (ACYA Production VPS)  
**Final Status:** **`BUILDKIT CACHE OPTIMIZED — DISK SPACE RECLAIMED — PRODUCTION HEALTHY`**

---

## 1. Executive Summary

Following Stage 1 (`sudo docker image prune -f`, which removed 3 dangling images with `0B` reclaimed because their layers remained pinned by BuildKit cache), a targeted Stage 2 BuildKit cache audit and conservative cleanup (`sudo docker builder prune -f --filter "until=12h"`) was executed.

- **BuildKit Cache Pruned:** `64` stale, unshared cache objects older than 12 hours (`116` → `52` entries; `10.28GB` → `1.47GB` BuildKit cache).
- **Docker Reported Reclaimed Space:** **`8.81GB`**
- **Verified Host Filesystem Reclaimed Space (`df -h` / `df -B1 /`):** **`11.29 GB` (`10.52 GiB`)** freed on `/dev/sda1` (`39G` / `40%` used → `28G` / `29%` used; available space increased from `58G` → `69G`).
- **Recent Build Cache Preserved:** `1.47GB` (`52` entries, including the latest `elance-app-ui` build from `2026-12-16 07:55 UTC`) preserved for fast incremental rebuilds.
- **Zero Impact on Production:** All `10/10` containers remained running with `RestartCount=0`, all `9/9` volumes preserved, all `9/9` tagged images preserved (including `acya-elance-app-ui:rollback-20261216`).

---

## 2. Phase 1 — BuildKit Cache Investigation (Pre-Cleanup)

### Command Availability Note
- `sudo docker builder du --verbose` and `sudo docker buildx du` are unavailable on this host because the standalone `buildx` plugin is not installed (`docker: unknown command`).
- Full BuildKit cache inventory was collected via `sudo docker system df -v` (`116` total entries, `0` active, `10.28GB` reclaimable).

### Pre-Cleanup BuildKit Cache Breakdown by Age (`LAST USED`)

| Last Used Bucket | Entries | Total Size (MB) | Unshared Size (MB) | Origin / Purpose | Action |
| :--- | :-: | :-: | :-: | :--- | :--- |
| `22 hours ago` | 27 | `4,737.68` | `4,737.68` | 3 already-pruned dangling `elance-app-ui` builds (`2026-12-15 10:31–10:48 UTC`) | **Pruned (`until=12h`)** |
| `4 days ago` | 17 | `1,683.92` | `1,419.59` | `2026-12-11` builds (`acya-ui:bd0a40ad`, `acya-api:825ac528`) | **Pruned (`until=12h`)** |
| `21 hours ago` | 9 | `1,579.10` | `1,451.69` | Intermediate builder stage of `rollback-20261216` (`2026-12-15 11:05 UTC`); runtime layers shared with image remain intact | **Pruned (`until=12h`)** |
| `45 hours ago` | 37 | `1,353.00` | `1,212.18` | `2026-12-14` Backoffice builds (`admin-ui`, `admin-api`) | **Pruned (`until=12h`)** |
| `30 minutes ago` | 13 | `1,597.84` | `1,470.59` | Latest production `elance-app-ui:latest` build (`2026-12-16 07:55 UTC`) | **Preserved** |
| `7 days ago` | 1 | `0.00` | `0.00` | Metadata-only cache entry | **Pruned (`until=12h`)** |
| `2 weeks ago` | 12 | `0.00` | `0.00` | Metadata-only shared cache entries | **Retained/Shared** |
| **Total** | **116** | **10,951.54** | **10,291.74** | — | — |

*Finding:* A `until=168h` (7-day) filter would have reclaimed **`0B`** because all non-zero stale cache layers were between `21 hours` and `4 days` old (primarily `4.74GB` from the 3 dangling builds pruned in Stage 1). Selecting `--filter "until=12h"` (without `-a`) conservatively targeted all stale unshared cache from `2026-12-15` and earlier while preserving today's `2026-12-16` build cache (`1.47GB`).

---

## 3. Phase 2 — Image Investigation (`acya-ui:bd0a40ad`)

| Attribute | Verified Value |
| :--- | :--- |
| **Repository:Tag** | `acya-ui:bd0a40ad` |
| **Image ID** | `sha256:3229062d666bfccca9948c2ed44cce7790d30df0cde4fa981999f66d9cf3499e` (`3229062d666b`) |
| **Created (UTC)** | `2026-12-11T10:42:36Z` |
| **Size** | `262MB` virtual (`126.8MB` unique, `135.7MB` shared with `node:20-alpine`) |
| **Entrypoint / Cmd** | `["docker-entrypoint.sh"]` / `["node", "server.js"]` |
| **Labels** | `com.docker.compose.project=acya-app`, `com.docker.compose.service=elance-app-ui`, `com.docker.compose.version=2.37.1` |
| **Container References** | `0` (no running or stopped containers) |
| **Compose / Script References** | `0` references in `docker-compose*.yml` or `scripts/` |
| **Historical Context** | Commit-tagged frontend image from `2026-12-11` deployment of commit `bd0a40ad` (*Settings Excel Export 401 fix*; see `docs/deployment/production/ACYA_SETTINGS_EXCEL_EXPORT_401_DEPLOYMENT_REPORT.md`). Not referenced by current rollback procedures (`acya-elance-app-ui:rollback-20261216` is the active rollback image). |
| **Disposition** | **Retained intact** — deleting it would only save `126.8MB`, whereas BuildKit cache cleanup alone reclaimed `10.52 GiB`. Eligible for optional manual removal (`sudo docker rmi acya-ui:bd0a40ad`) if desired later. |

---

## 4. Phase 4 — Cleanup Executed

```bash
sudo docker builder prune -f --filter "until=12h"
```

- **Objects Removed:** `64` stale BuildKit cache records.
- **Forbidden Commands Avoided:** No `docker system prune -a`, no `--volumes`, no `volume prune`, no `container prune`, no `builder prune -a`.
- **Docker Output:** `Total reclaimed space: 8.81GB`.

---

## 5. Phase 5 — Before / After Measurements & Validation

### Docker Disk Usage (`sudo docker system df`)

| Resource Type | Before Cleanup | After Cleanup | Delta |
| :--- | :--- | :--- | :--- |
| **Images** | `9` (`3.192GB`, `389.9MB` reclaimable) | `9` (`3.192GB`, `389.9MB` reclaimable) | `0B` (all 9 preserved) |
| **Containers** | `10` (`62.23MB`) | `10` (`62.23MB`) | `0B` (all 10 untouched) |
| **Local Volumes** | `9` (`300.2MB`) | `9` (`300.2MB`) | `0B` (all 9 preserved) |
| **Build Cache** | `116` (`10.28GB` reclaimable) | `52` (`1.47GB` reclaimable) | **`-64 entries / -8.81GB`** |

### Host Filesystem Verification (`df -h /` & `df -B1 /`)

| Metric (`/dev/sda1`, `96G` total) | Before Cleanup | After Cleanup | Verified Delta |
| :--- | :--- | :--- | :--- |
| **Used (human)** | `39G` (`40%`) | `28G` (`29%`) | **`-11G` (`-11%`)** |
| **Available (human)** | `58G` | `69G` | **`+11G`** |
| **Used (exact bytes)** | `40,850,477,056 B` | `29,558,607,872 B` | **`-11,291,869,184 B` (`10.52 GiB` / `11.29 GB`)** |
| **Available (exact bytes)** | `62,048,235,520 B` | `73,340,104,704 B` | **`+11,291,869,184 B` (`+10.52 GiB`)** |

### Production Container Health & Rollback Verification

All **10/10** production containers remained running continuously with **`RestartCount=0`**:

| Container | Image | Status | RestartCount | Live Health Check |
| :--- | :--- | :--- | :-: | :--- |
| `elance-app-ui` | `acya-elance-app-ui` (`e311f727ed45`) | `Up 31 minutes` | `0` | `GET http://127.0.0.1:5000/` → **`HTTP 200`** |
| `elance-app-api` | `acya-app-api` (`0a90618e489b`) | `Up 4 days (healthy)` | `0` | `GET /api/ApiHealth/HealthCheck` → **`HTTP 200 {"status":"Healthy","database":"Connected"}`** |
| `8cdff3364501_wood-app-postgres` | `postgres:15-alpine` | `Up 3 months (healthy)` | `0` | `pg_isready` → **`OK`** |
| `postgres-n8n` | `postgres:15-alpine` | `Up 3 months (healthy)` | `0` | `pg_isready` → **`OK`** |
| `n8n` | `docker.n8n.io/n8nio/n8n:latest` | `Up 2 weeks` | `0` | `GET http://127.0.0.1:5678/healthz` → **`HTTP 200`** |
| `portainer` | `portainer/portainer-ce:lts` | `Up 23 hours` | `0` | `GET http://127.0.0.1:9000/api/status` → **`HTTP 200`** |
| `admin-elance-back` | `acya-app-admin-api` | `Up 45 hours` | `0` | Running |
| `admin-elance-front` | `acya-app-admin-ui` | `Up 45 hours` | `0` | Running |
| `acya-restore-test-pg` | `postgres:15-alpine` | `Up 2 months` | `0` | Running |
| `acya-restore-n8n-pg` | `postgres:15-alpine` | `Up 2 months` | `0` | Running |

- **Rollback Image Verified Intact:** `acya-elance-app-ui:rollback-20261216` (`sha256:f270754279b4b5c8ab79986b1f2d181c9b51b5c2a6fabfa1eee68ffa58d8aa49`).
- **Docker Volumes Verified Intact (`9/9`):** `acya-app_admin_api_backups`, `acya-app_admin_api_dpkeys`, `acya-app_admin_api_welcome_emails`, `acya-app_wood_app_api_dpkeys`, `acya-restore-n8n-data`, `acya-restore-test-data`, `n8n_data`, `portainer_data`, `postgres_n8n`.
