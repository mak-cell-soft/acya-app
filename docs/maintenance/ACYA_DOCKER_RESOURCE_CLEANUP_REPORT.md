# ACYA — Docker Resource Audit & Safe Cleanup Report

**Date (UTC):** `2026-12-16`  
**Host:** `vps-1d2bffb5` (ACYA Production VPS)  
**Final Status:** **`SAFE IMAGE PRUNE COMPLETED — PRODUCTION HEALTHY`**

---

## 1. Initial Docker Disk Usage (Pre-Prune)

Measured via `sudo docker system df`:

| Type | Total | Active | Size | Reclaimable |
| :--- | :-: | :-: | :-: | :-: |
| **Images** | 12 | 7 | `3.574GB` | `772.5MB (21%)` |
| **Containers** | 10 | 10 | `62.23MB` | `0B (0%)` |
| **Local Volumes** | 9 | 9 | `300.2MB` | `0B (0%)` |
| **Build Cache** | 116 | 0 | `9.897GB` | `9.897GB` |

---

## 2. Complete Image Inventory (Pre-Prune)

| Repository | Tag | Image ID | Created (UTC) | Virtual Size | Unique Size | Containers | Classification |
| :--- | :--- | :--- | :--- | :-: | :-: | :-: | :--- |
| `acya-elance-app-ui` | `latest` | `e311f727ed45` | `2026-12-16 07:55:02` | `263MB` | `127.2MB` | 1 (`elance-app-ui`) | **PROTECTED (Mandatory + Active)** |
| `acya-elance-app-ui` | `rollback-20261216` | `f270754279b4` | `2026-12-15 11:05:34` | `263MB` | `127.5MB` | 0 | **PROTECTED (Mandatory Rollback)** |
| `<none>` | `<none>` | `a2daff931bd9` | `2026-12-15 10:48:44` | `263MB` | `127.5MB` | 0 | **Dangling — Safe to Prune** |
| `<none>` | `<none>` | `8b9f510fa287` | `2026-12-15 10:37:30` | `263MB` | `127.5MB` | 0 | **Dangling — Safe to Prune** |
| `<none>` | `<none>` | `717e1f07e074` | `2026-12-15 10:31:16` | `263MB` | `127.5MB` | 0 | **Dangling — Safe to Prune** |
| `acya-app-admin-ui` | `latest` | `8d61ad847528` | `2026-12-14 11:26:11` | `209MB` | `73.13MB` | 1 (`admin-elance-front`) | **PROTECTED (Mandatory + Active)** |
| `acya-app-admin-api` | `latest` | `68bcd4802a13` | `2026-12-14 11:24:41` | `286MB` | `285.6MB` | 1 (`admin-elance-back`) | **PROTECTED (Mandatory + Active)** |
| `acya-ui` | `bd0a40ad` | `3229062d666b` | `2026-12-11 10:42:36` | `262MB` | `126.8MB` | 0 | **Unused Tagged — Retained (Separate Assessment Required)** |
| `acya-app-api` / `acya-api` | `latest` / `825ac528` | `0a90618e489b` | `2026-12-11 09:01:52` | `350MB` | `349.8MB` | 1 (`elance-app-api`) | **PROTECTED (Mandatory + Active)** |
| `portainer/portainer-ce` | `lts` | `73ebb6233525` | `2026-12-09 23:02:32` | `156MB` | `156.3MB` | 1 (`portainer`) | **PROTECTED (Portainer + Active)** |
| `docker.n8n.io/n8nio/n8n` | `latest` | `0aa1fc653181` | `2026-07-31 07:24:57` | `1.52GB` | `1.518GB` | 1 (`n8n`) | **PROTECTED (n8n + Active)** |
| `postgres` | `15-alpine` | `9943612906a8` | `2026-06-16 23:02:02` | `292MB` | `292MB` | 4 (PG prod/n8n/restore) | **PROTECTED (PostgreSQL + Active)** |

---

## 3. Protected Images Verified Intact

All mandatory and operational images remain present and untouched:
- `acya-elance-app-ui:latest` (`e311f727ed45`)
- `acya-elance-app-ui:rollback-20261216` (`sha256:f270754279b4b5c8ab79986b1f2d181c9b51b5c2a6fabfa1eee68ffa58d8aa49`) — **verified via `docker image inspect`**
- `acya-app-api:latest` / `acya-api:825ac528` (`0a90618e489b`)
- `acya-app-admin-api:latest` (`68bcd4802a13`)
- `acya-app-admin-ui:latest` (`8d61ad847528`)
- `postgres:15-alpine` (`9943612906a8`)
- `docker.n8n.io/n8nio/n8n:latest` (`0aa1fc653181`)
- `portainer/portainer-ce:lts` (`73ebb6233525`)

---

## 4. Cleanup Executed & Images Removed

Executed strictly conservative dangling-image prune:

```bash
sudo docker image prune -f
```

### Dangling Images Removed (3)
1. `sha256:717e1f07e07457c665c2456a598acf42437eea2bd967670246caac0fbeee7eb3` (`717e1f07e074`, `263MB` virtual / `127.5MB` unique)
2. `sha256:8b9f510fa28766d237e1cc48f6cfb752e52664968a91832052660e17c232220b` (`8b9f510fa287`, `263MB` virtual / `127.5MB` unique)
3. `sha256:a2daff931bd90f91b9f9145923bf940080ae99c1fd51035c8db1b0e925ef3c74` (`a2daff931bd9`, `263MB` virtual / `127.5MB` unique)

### Additional Unused Tagged Image (NOT Deleted — For Separate Assessment)
- `acya-ui:bd0a40ad` (`3229062d666b`, `262MB` virtual / `126.8MB` unique, created `2026-12-11`, `0` containers) — retained intentionally as a historical commit-tagged image; remove only after explicit operator confirmation.

---

## 5. Disk Usage Comparison & Build Cache Status

| Type | Before Prune | After Prune | Delta |
| :--- | :--- | :--- | :--- |
| **Images** | 12 (`3.574GB`, `772.5MB` reclaimable) | 9 (`3.192GB`, `389.9MB` reclaimable) | **-3 images / -382MB image metadata** |
| **Containers** | 10 (`62.23MB`) | 10 (`62.23MB`) | `0B` |
| **Local Volumes** | 9 (`300.2MB`) | 9 (`300.2MB`) | `0B` |
| **Build Cache** | 116 (`9.897GB` reclaimable) | 116 (`10.28GB` reclaimable) | **+383MB shifted to build cache** |

### Measured Reclaimed Space
- **Actual Host Disk Space Reclaimed:** **`0B`** (`Total reclaimed space: 0B`).
- **Root Cause Explanation:** Deleting the 3 dangling images removed `382MB` from the `Images` category (`3.574GB` → `3.192GB`), but their underlying filesystem layers remain referenced by BuildKit build cache entries (which correspondingly rose from `9.897GB` to `10.28GB`).
- **Build Cache Note:** `sudo docker builder du` is unavailable on this host because the `buildx` plugin is not installed; cache totals were measured via `sudo docker system df -v`. Per safety policy, no build cache pruning was executed automatically. If disk reclamation is desired later, a separate approved `sudo docker builder prune --filter "until=168h"` can safely reclaim stale build cache without touching any running container, image, or volume.

---

## 6. Volumes Preserved (9 / 9 Intact)

No Docker volume was pruned or modified:
- `acya-app_admin_api_backups`
- `acya-app_admin_api_dpkeys`
- `acya-app_admin_api_welcome_emails`
- `acya-app_wood_app_api_dpkeys`
- `acya-restore-n8n-data`
- `acya-restore-test-data`
- `n8n_data`
- `portainer_data`
- `postgres_n8n`

---

## 7. Production Container Health & Post-Prune Verification

All **10/10** containers remained running continuously with zero restarts or recreations:

| Container | Image | Status | Health Check |
| :--- | :--- | :--- | :--- |
| `elance-app-ui` | `acya-elance-app-ui` | `Up 26 minutes` | `GET http://127.0.0.1:5000/` → `HTTP 200` |
| `elance-app-api` | `acya-app-api` | `Up 4 days (healthy)` | `GET /api/ApiHealth/HealthCheck` → `HTTP 200 {"status":"Healthy","database":"Connected"}` |
| `8cdff3364501_wood-app-postgres` | `postgres:15-alpine` | `Up 3 months (healthy)` | `pg_isready` → `OK` |
| `postgres-n8n` | `postgres:15-alpine` | `Up 3 months (healthy)` | Docker healthy |
| `n8n` | `docker.n8n.io/n8nio/n8n:latest` | `Up 2 weeks` | Running |
| `admin-elance-back` | `acya-app-admin-api` | `Up 45 hours` | Running |
| `admin-elance-front` | `acya-app-admin-ui` | `Up 45 hours` | Running |
| `portainer` | `portainer/portainer-ce:lts` | `Up 23 hours` | Running |
| `acya-restore-test-pg` | `postgres:15-alpine` | `Up 2 months` | Running |
| `acya-restore-n8n-pg` | `postgres:15-alpine` | `Up 2 months` | Running |

- **Rollback Image Verification:** `acya-elance-app-ui:rollback-20261216` (`sha256:f270754279b4b5c8ab79986b1f2d181c9b51b5c2a6fabfa1eee68ffa58d8aa49`) confirmed present.
