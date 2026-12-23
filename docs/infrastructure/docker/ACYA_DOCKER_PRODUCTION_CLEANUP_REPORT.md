# ACYA Production — Docker Storage Cleanup Report

**Date (UTC):** `2026-12-16T15:21:00Z`  
**Environment:** Production VPS (`acya.site`)  
**Deployed Commit Preserved:** `fb741d80` (`release/security-stock-timeline-2026-12`)  
**Final Status:** `CLEANUP SUCCESSFUL`

---

## 1. Storage Summary (Before vs After)

| Resource | Before Cleanup | After Cleanup | Delta / Reclaimed |
| :--- | :---: | :---: | :---: |
| **Host Root Filesystem (`/`)** | `37 GB` used (`38%`), `60 GB` free | `30 GB` used (`32%`), `66 GB` free | **~6.4 GB freed** |
| **Docker Images** | `25` images (`8.793 GB`) | `15` images (`4.232 GB`) | **`-4.561 GB`** (`-10` images) |
| **Docker Build Cache** | `88` items (`4.761 GB`) | `79` items (`2.971 GB`) | **`-1.790 GB`** (`1.903 GB` pruned older than 1h; recent cache preserved) |
| **Docker Containers** | `10` active (`62.24 MB`) | `10` active (`62.24 MB`) | `0` (untouched) |
| **Local Volumes** | `9` active (`300.3 MB`) | `9` active (`300.3 MB`) | `0` (untouched) |

---

## 2. Images Removed (Verified Obsolete)

### Temporary Validation Tags (4 removed)
| Repository | Tag | Image ID | Created At | Container Refs | Rollback Needed? |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `acya-elance-app-ui` | `release-validation` | `c674b5a81848` | `2026-12-16 14:59:45 UTC` | None | No |
| `acya-api` | `release-validation` | `00ec18870757` | `2026-12-16 14:59:05 UTC` | None | No |
| `acya-elance-app-ui` | `rbac-validation` | `eae5e11fac08` | `2026-12-16 13:11:52 UTC` | None | No |
| `acya-api` | `rbac-validation` | `586890554010` | `2026-12-16 13:09:48 UTC` | None | No |

### Dangling Untagged & Orphaned Multi-Stage Builder Images (`docker image prune -f`)
- Removed 6 dangling `<none>:<none>` top-level images (`836e853467cf`, `2fb3c076376f`, `3f2bb3745412`, `d33383e67cb4`, `4c5d9981d7e7`, `e311f727ed45`) and their unreferenced intermediate layers.
- Reported reclaimed space from `docker image prune -f`: **`3.939 GB`**.

---

## 3. Build Cache Reclaimed

- Executed selective cleanup: `sudo docker builder prune -f --filter "until=1h"`
- Removed 9 stale build cache objects older than 1 hour (**`1.903 GB`** reclaimed).
- Preserved `79` recent build cache objects (`2.971 GB`) from the `fb741d80` deployment to maintain fast production rebuild capability.

---

## 4. Images Preserved (15 Images)

| Category | Repository:Tag | Image ID | Size | Purpose |
| :--- | :--- | :---: | :---: | :--- |
| **Current Prod** | `acya-app-api:latest` | `df9f2dd69b0d` | `350 MB` | Running in `elance-app-api` (`fb741d80`) |
| **Current Prod** | `acya-elance-app-ui:latest` | `62989c49203d` | `263 MB` | Running in `elance-app-ui` (`fb741d80`) |
| **Rollback (Mandatory)** | `acya-app-api:pre-fb741d80` | `0a90618e489b` | `350 MB` | Rollback image for API (also tagged `acya-api:825ac528`) |
| **Rollback (Mandatory)** | `acya-elance-app-ui:pre-fb741d80` | `1e0cb96e41bd` | `263 MB` | Rollback image for Frontend |
| **Admin Services** | `acya-app-admin-api:latest` | `68bcd4802a13` | `286 MB` | Running in `admin-elance-back` |
| **Admin Services** | `acya-app-admin-ui:latest` | `8d61ad847528` | `209 MB` | Running in `admin-elance-front` |
| **Infrastructure** | `postgres:15-alpine` | `9943612906a8` | `292 MB` | Running in all 4 PostgreSQL containers |
| **Infrastructure** | `docker.n8n.io/n8nio/n8n:latest` | `0aa1fc653181` | `1.52 GB` | Running in `n8n` |
| **Infrastructure** | `portainer/portainer-ce:lts` | `73ebb6233525` | `156 MB` | Running in `portainer` |
| **Base Images** | `node:20-alpine` | `11cedc39e663` | `136 MB` | Base image for `elance-app-ui` |
| **Base Images** | `node:22-alpine` | `c96c11305a41` | `168 MB` | Preserved base image |
| **Base Images** | `mcr.microsoft.com/dotnet/sdk:7.0` | `ea4f5eec2095` | `819 MB` | Build base for `api` |
| **Base Images** | `mcr.microsoft.com/dotnet/aspnet:7.0` | `ec861be01768` | `212 MB` | Runtime base for `api` |
| **Historical (Preserved)** | `acya-elance-app-ui:rollback-20261216` | `f270754279b4` | `263 MB` | Prior rollback tag — preserved conservatively |
| **Historical (Preserved)** | `acya-ui:bd0a40ad` | `3229062d666b` | `262 MB` | Prior release tag — preserved conservatively |

---

## 5. Post-Cleanup Container & Service Verification

All 10 containers remained running without any restart or recreation:
- `elance-app-api`: `Up 8 minutes (healthy)` — `https://socobois.acya.site/api/ApiHealth/HealthCheck` returned **HTTP 200** (`{"status":"Healthy","database":"Connected"}`).
- `elance-app-ui`: `Up 8 minutes`.
- `8cdff3364501_wood-app-postgres`: `Up 3 months (healthy)`.
- `postgres-n8n`: `Up 3 months (healthy)`.
- `n8n`: `Up 2 weeks`.
- `admin-elance-back` & `admin-elance-front`: `Up 2 days`.
- `portainer`: `Up 30 hours`.
- `acya-restore-n8n-pg` & `acya-restore-test-pg`: `Up 2 months`.

**Rollback Confirmation:** Both `acya-app-api:pre-fb741d80` (`0a90618e489b`) and `acya-elance-app-ui:pre-fb741d80` (`1e0cb96e41bd`) remain present and ready for instant rollback, and the PostgreSQL backup `/home/ubuntu/backups/pre-deploy-fb741d80/wood-app-db_20261216_150828Z.sql.gz` is untouched.
