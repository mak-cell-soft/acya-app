# ACYA — Controlled Production Deployment Report
## Tenant Branding Assets & Subscription Invoice

**Final Status:** `DEPLOYED — VISUAL UAT PENDING`  
**Date (UTC):** `2026-12-14`  
**Target Platform:** `admin.acya.site` (`admin-api` / `admin-elance-back` & `admin-ui` / `admin-elance-front`)  
**Host:** `vps-1d2bffb5` (`51.210.10.108`)  
**Git Branch:** `fix/settings-excel-export-401`

---

## 1. Phase 0 — Production Preflight Findings

| Check | Result |
| :--- | :--- |
| **Git Branch & Working Tree** | Branch `fix/settings-excel-export-401`. Only the exact 12 modified + 11 added files from `ACYA_TENANT_BRANDING_AND_INVOICE_IMPLEMENTATION_REPORT.md` plus pre-existing untracked documentation reports. Zero unexplained changes. |
| **Disk Space** | `/` (`/dev/sda1`): `46G / 96G` used (`48%`), **`51G` available**. |
| **Production Backup Health** | Healthy. Last run `20261214T095256Z-88671cb0` succeeded (`exitCode: 0`, `outcome: success`, snapshot `d78b050d`, `status: verified`, 15 provisioned tenants dumped, 1 pending unprovisioned). |
| **Nginx `admin.acya.site`** | Proxies `/api/admin/` -> `http://localhost:8082/api/admin/` and `/` -> `http://localhost:5002`. Included `/etc/nginx/snippets/acya-security-headers.conf` (`Cross-Origin-Resource-Policy: same-site`, `X-Content-Type-Options: nosniff`). No `client_max_body_size` override (default 1 MB). |
| **Backup Sandbox (`acya-backup-runner.service`)** | `ProtectSystem=strict` with explicit `ReadOnlyPaths=` (did not yet include `/data/acya/tenant-assets`). `manifest.py` supports `"nonEmpty": false` for initially empty directories. |

---

## 2. Phase 1 — Host Storage Preparation

Created persistent host storage outside Git and outside ephemeral container filesystems:

```text
drwxr-xr-x 3 root  root  4096 Dec 14 11:22 /data
drwxr-xr-x 3 root  root  4096 Dec 14 11:22 /data/acya
drwxr-x--- 2 10001 10001 4096 Dec 14 11:22 /data/acya/tenant-assets
```

- Verified Docker Compose bind mount on `admin-elance-back`:
  `/data/acya/tenant-assets -> /data/acya/tenant-assets (RW=true)`
- Verified `admin-elance-back` (UID `10001`, `read_only: true` rootfs) successfully created a subdirectory and wrote a `0644` PNG file inside `/data/acya/tenant-assets`, then cleaned up the probe directory.

---

## 3. Phase 2 — Nginx Configuration Changes

- Backup created: `/etc/nginx/sites-available/default.bak.20261214T112200Z`
- Applied `client_max_body_size 5M;` **only** inside the `admin.acya.site` server block (zero changes to `acya.site`, `*.acya.site`, TLS, security headers, or proxy rules):

```diff
--- /etc/nginx/sites-available/default.bak.20261214T112200Z
+++ /etc/nginx/sites-available/default
@@ -163,6 +163,7 @@
     http2 on;
     server_name admin.acya.site;
     include /etc/nginx/snippets/acya-security-headers.conf;
+    client_max_body_size 5M;
 
     error_log /var/log/nginx/woodapp-admin-error.log;
     access_log /var/log/nginx/woodapp-admin-access.log;
```

- Validation: `sudo nginx -t` -> `syntax is ok`, `test is successful`.
- Reloaded cleanly: `sudo systemctl reload nginx` -> `active`.

---

## 4. Phase 3 — Restic Backup Configuration Changes

- Backups created:
  - `/opt/acya-backup/config/backup.json.bak.20261214T112300Z`
  - `/etc/systemd/system/acya-backup-runner.service.bak.20261214T112300Z`
- Added `tenant-assets` source to `/opt/acya-backup/config/backup.json` (preserving all existing paths, tenant lifecycle guards, and Restic policies; mode `0600` maintained):

```diff
--- /opt/acya-backup/config/backup.json.bak.20261214T112300Z
+++ /opt/acya-backup/config/backup.json
@@ -68,6 +68,14 @@
       "nonEmpty": true
     },
     {
+      "id": "tenant-assets",
+      "kind": "dir",
+      "class": "data",
+      "path": "/data/acya/tenant-assets",
+      "required": true,
+      "nonEmpty": false
+    },
+    {
       "id": "n8n-data",
       "kind": "dir",
       "class": "data",
```

- Added `/data/acya/tenant-assets` to `ReadOnlyPaths=` in `/etc/systemd/system/acya-backup-runner.service` and ran `sudo systemctl daemon-reload`.
- Validated via `acya_backup.config.load_config('/opt/acya-backup/config/backup.json')` -> `CONFIG_VALID=OK`.

---

## 5. Backup Run & Snapshot Verification

Executed a controlled production backup via `sudo systemctl start acya-backup-runner.service` (inside the hardened systemd sandbox):

- **Run ID:** `20261214T112325Z-0e1d250a`
- **Outcome:** `success` (`exitCode: 0`, duration `35.478s`)
- **New Restic Snapshot ID:** `8fd26a40fe5f0dadc561abc20a090efc592aa58183d536cc959e7db4550b4eff` (`8fd26a40`)
- **Snapshot Verification:**
  - `status: verified` (`presenceStatus: Present`, `readabilityStatus: Readable`, `parsingStatus: Parsed`, `integrityStatus: Verified`)
  - `tagsVerified: true`, `pathsVerified: true`, `manifestTxtVerified: true`, `manifestJsonVerified: true`, `tenantRegistryVerified: true`
  - `manifestTxtSha256`: `1f4f11fba78a62e8d58f279ce73942377e8da800c80a6c883949d60b7a490ea8`
  - `tenants.status: complete` (`dumpedCount: 15`)
  - `nonSecretSources` explicitly includes:
    ```json
    { "id": "tenant-assets", "class": "data", "files": 0, "bytes": 0 }
    ```
- **Repository Safety:** Zero `forget`, `prune`, `unlock`, or `repair` commands executed; all historical snapshots remain untouched.

---

## 6. Docker Deployment Details & Image IDs

Deployed **only** `admin-api` and `admin-ui` via:
```bash
sudo docker compose build admin-api admin-ui
sudo docker compose up -d --no-deps admin-api admin-ui
```

| Service / Container | Baseline Container ID | Post-Deploy Container ID | Baseline Image SHA | Deployed Image SHA | Restarts | Status |
| :--- | :--- | :--- | :--- | :--- | :---: | :--- |
| **`admin-elance-back`** (`admin-api`) | `e0ec09d19367` | `6b999ce099a1` *(after Phase 5 recreate)* | `sha256:14922c6e697a...` | `sha256:68bcd4802a13...` | `0` | `running` |
| **`admin-elance-front`** (`admin-ui`) | `de0a1218972d` | `f2b5d182fb4f` | `sha256:3ac5a53e41b6...` | `sha256:8d61ad847528...` | `0` | `running` |
| `elance-app-api` | `cf473eb2dda5` | `cf473eb2dda5` *(unchanged)* | `sha256:0a90618e489b...` | `sha256:0a90618e489b...` | `0` | `running` |
| `elance-app-ui` | `340c829ce38e` | `340c829ce38e` *(unchanged)* | `sha256:3229062d666b...` | `sha256:3229062d666b...` | `0` | `running` |
| `8cdff3364501_wood-app-postgres` | `8cdff3364501` | `8cdff3364501` *(unchanged)* | `sha256:9943612906a8...` | `sha256:9943612906a8...` | `0` | `running` |
| `n8n` | `8ac832b8d388` | `8ac832b8d388` *(unchanged)* | `sha256:0aa1fc653181...` | `sha256:0aa1fc653181...` | `0` | `running` |
| `postgres-n8n` | `4961379b4090` | `4961379b4090` *(unchanged)* | `sha256:9943612906a8...` | `sha256:9943612906a8...` | `0` | `running` |
| `acya-restore-test-pg` | `49175c52551f` | `49175c52551f` *(unchanged)* | `sha256:9943612906a8...` | `sha256:9943612906a8...` | `0` | `running` |
| `acya-restore-n8n-pg` | `b1b71d371f89` | `b1b71d371f89` *(unchanged)* | `sha256:9943612906a8...` | `sha256:9943612906a8...` | `0` | `running` |

---

## 7. API & UI Health Checks

- **`admin-elance-back` logs:** Clean startup, active EF Core queries against `public.bo_tbl_*`, zero storage or runtime errors.
- **`admin-elance-front` logs:** `Next.js 16.4.6 — Ready in 0ms`.
- **HTTPS Endpoint Verification (`admin.acya.site`):**
  - `GET https://admin.acya.site/login` -> `200 text/html; charset=utf-8`
  - `GET https://admin.acya.site/enterprises` -> `200 text/html; charset=utf-8`
  - `GET https://admin.acya.site/billing` -> `200 text/html; charset=utf-8`
  - `GET https://admin.acya.site/images/logo-reva-navbar.png` -> `200 image/png`
  - `GET https://admin.acya.site/api/admin/tenant-assets/nonexistent/logo-000000000000.png` -> `404`
  - `POST https://admin.acya.site/api/admin/tenant-assets/upload` (unauthenticated) -> `401 Unauthorized`
  - `GET https://admin.acya.site/api/admin/billing/issuer-profile` (unauthenticated) -> `401 Unauthorized`
  - `GET https://admin.acya.site/api/admin/billing/invoices/1/1/printable` (unauthenticated) -> `401 Unauthorized`

---

## 8. Feature A — Logo & Favicon Storage & Persistence Validation

No real tenant's branding or DB record was modified. Using an isolated temporary probe file written from inside `admin-elance-back` (`uid=10001`):

1. **Writable Bind Mount:** `admin-elance-back` created `/data/acya/tenant-assets/deploy-verify-probe/logo-a1b2c3d4e5f6.png` (`-rw-r--r-- 1 10001 10001`), SHA-256 `c620751158a66dbaa8cfd0cb29a70d8a06cf97a40f032e480bafd1c1b99a8cd7`.
2. **HTTPS Serving & Security Headers (`GET`):**
   - `HTTP/2 200`
   - `content-type: image/png`
   - `cache-control: public, max-age=86400, stale-while-revalidate=3600`
   - `x-content-type-options: nosniff`
   - `cross-origin-resource-policy: same-site`
   - Downloaded SHA-256 matched host file identically.
3. **Persistence Across Container Recreation:**
   - Executed `sudo docker compose up -d --force-recreate --no-deps admin-api` (`bd73f5caeeea` -> `6b999ce099a1`).
   - Re-fetched `https://admin.acya.site/api/admin/tenant-assets/deploy-verify-probe/logo-a1b2c3d4e5f6.png` -> **`HTTP/2 200`** with identical SHA-256 `c620751158a66dbaa8cfd0cb29a70d8a06cf97a40f032e480bafd1c1b99a8cd7`.
4. **Cleanup:** Removed `/data/acya/tenant-assets/deploy-verify-probe`; `/data/acya/tenant-assets` is clean and ready for production uploads.

---

## 9. Feature B — Printable Subscription Invoice Validation

- Confirmed `/images/logo-reva-navbar.png` serves with `200 image/png` from `https://admin.acya.site/images/logo-reva-navbar.png`.
- Confirmed `GET /api/admin/billing/issuer-profile` and `GET /api/admin/billing/invoices/{tenantId}/{invoiceId}/printable` enforce `401 Unauthorized` without Super Admin JWT.
- Confirmed zero ACYA legal/tax/VAT/bank values were fabricated or persisted during deployment.
- **Pending Browser UAT:** Interactive browser login, previewing an existing tenant invoice on `https://admin.acya.site/billing`, and verifying Chrome/Edge Print & Save as PDF A4 layout cannot be executed headlessly on the VPS (no Chromium/Playwright binary installed) and must be completed by a Super Admin in a browser.

---

## 10. Tests & UAT Status

| Scope | Status |
| :--- | :--- |
| Backend unit & integration tests (`239/239`) | **PASSED** |
| Frontend TypeScript, ESLint, Next.js build | **PASSED** |
| Host storage, Nginx `5M`, Restic backup snapshot `8fd26a40` | **VERIFIED IN PRODUCTION** |
| Targeted `admin-api` & `admin-ui` deployment + recreate persistence | **VERIFIED IN PRODUCTION** |
| Super Admin browser UAT (upload PNG logo/ICO favicon on test tenant + A4 invoice Print/PDF visual check) | **PENDING VISUAL UAT** |

---

## 11. Production Impact

- **Zero downtime** for tenant ERP (`elance-app-api`, `elance-app-ui`), PostgreSQL (`8cdff3364501_wood-app-postgres`), and automation (`n8n`, `postgres-n8n`).
- **Zero database schema or data modifications.**
- **Zero changes to tenant commercial invoice generation.**
- Brief (~1s) rolling recreate of `admin-elance-back` and `admin-elance-front` only.

---

## 12. Rollback Instructions

If rollback is ever required:

1. **Revert Containers to Previous Images (immediate):**
   ```bash
   sudo docker tag sha256:14922c6e697a027ceb892da7d28e3e97eafe20ab224b397bed5209f9d78642fc acya-app-admin-api:latest
   sudo docker tag sha256:3ac5a53e41b60fd5099721d8e69223b5c6f0e16f033d75460fe25a927dac3364 acya-app-admin-ui:latest
   sudo docker compose up -d --no-build --no-deps admin-api admin-ui
   ```
2. **Revert Nginx (if desired):**
   ```bash
   sudo cp -a /etc/nginx/sites-available/default.bak.20261214T112200Z /etc/nginx/sites-available/default
   sudo nginx -t && sudo systemctl reload nginx
   ```
3. **Revert Backup Config (only if removing `/data/acya/tenant-assets`):**
   ```bash
   sudo cp -a /opt/acya-backup/config/backup.json.bak.20261214T112300Z /opt/acya-backup/config/backup.json
   sudo cp -a /etc/systemd/system/acya-backup-runner.service.bak.20261214T112300Z /etc/systemd/system/acya-backup-runner.service
   sudo systemctl daemon-reload
   ```
   *(Never delete `/data/acya/tenant-assets` once real tenant logos/favicons have been uploaded.)*

---

## 13. Remaining Manual Configuration & Visual UAT Checklist

1. **Configure ACYA Issuer Profile** on `https://admin.acya.site/billing` -> **Émetteur ACYA**:
   - Raison sociale ACYA, Adresse du siège social, Matricule Fiscal, RNE/RC, Email & Téléphone de facturation, Banque / RIB / IBAN / BIC, Taux de TVA applicable (%), Conditions & instructions de paiement, Mentions légales.
2. **Browser UAT — Feature A:** Log in to `https://admin.acya.site/enterprises`, open an authorized test tenant (or create a test tenant), upload a PNG logo & ICO/PNG favicon, verify preview and public URL rendering, and verify external URL input still works.
3. **Browser UAT — Feature B:** Log in to `https://admin.acya.site/billing`, open an existing invoice -> **Facture A4**, verify Élancé logo, TND 3-decimal totals, paid/remaining balances, Print, and Save as PDF A4 portrait formatting.
