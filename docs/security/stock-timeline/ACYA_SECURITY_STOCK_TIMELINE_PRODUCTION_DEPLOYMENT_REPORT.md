# ACYA / Élancé — Production Deployment Report
## Security & Stock Timeline Release — December 2026

**Deployment Timestamp (UTC):** `2026-12-16T15:12:14Z`  
**Final Status:** `DEPLOYED & VERIFIED` *(Infrastructure, Health, Unauthenticated Auth Enforcement & Automated Verification Complete; Interactive Role-Account Browser UAT Checklist Ready for Operator Sign-Off)*

---

## 1. Deployment Metadata

| Field | Value |
| :--- | :--- |
| **Environment** | PRODUCTION (`acya.site` / `socobois.acya.site` / multi-tenant) |
| **Git Branch** | `release/security-stock-timeline-2026-12` |
| **Deployed Commit SHA** | `fb741d80ce394d3f2bdbfdc5059489e1fe8c730a` (`fb741d80`) |
| **Commit Message** | `fix(security): restrict payment search and correct stock timeline` |
| **Database Migrations Executed** | None (0 migrations required or executed) |
| **Production Data Modifications** | None |

---

## 2. Previous and Deployed Docker Image IDs

| Service | Container | Previous Image ID (Preserved) | Rollback Tag | Deployed Image ID (`fb741d80`) |
| :--- | :--- | :--- | :--- | :--- |
| **API (`api`)** | `elance-app-api` | `sha256:0a90618e489b2fe9b81a636d924d6c6a709f0b29ea65bb9ea9858d2a910efb5a` | `acya-app-api:pre-fb741d80` | `sha256:df9f2dd69b0d2c24e98426bb937719701576de25b5c06561468c612b1cb32194` |
| **Frontend (`elance-app-ui`)** | `elance-app-ui` | `sha256:1e0cb96e41bdc952928cc11c629a6322da5607b45e79a92a051e0399f5bbf899` | `acya-elance-app-ui:pre-fb741d80` | `sha256:62989c49203dccb4d9d76d6bdc3e4f778e73a76c623c5b2a6ea2ee886fdd0674` |

*No Docker pruning was performed. Both previous production images remain preserved locally.*

---

## 3. Database Backup Information

- **Backup File:** `/home/ubuntu/backups/pre-deploy-fb741d80/wood-app-db_20261216_150828Z.sql.gz`
- **Timestamp (UTC):** `2026-12-16 15:08:28Z`
- **Size:** `1.9 MB` (gzip compressed)
- **Integrity Verification:**
  - `gzip -t` passed (exit code `0`).
  - Footer verified: `-- PostgreSQL database dump complete`.
  - All existing backups preserved untouched.

---

## 4. API & Frontend Deployment Results

- **Build Command:** `sudo docker compose build --no-cache api elance-app-ui`
  - Both images built cleanly in `207.5s` (43/43 BuildKit steps, 0 errors).
- **Deploy Command:** `sudo docker compose up -d --no-deps api elance-app-ui`
  - `elance-app-api`: Recreated and started (`Restarts = 0`).
  - `elance-app-ui`: Recreated and started (`Restarts = 0`).
- **Unrelated Infrastructure Preserved Untouched:**
  - `8cdff3364501_wood-app-postgres`: `Up 3 months (healthy)` — untouched.
  - `postgres-n8n`: `Up 3 months (healthy)` — untouched.
  - `n8n`: `Up 2 weeks` — untouched.
  - `admin-elance-back` & `admin-elance-front`: `Up 2 days` — untouched.
  - `portainer`: `Up 29 hours` — untouched.

---

## 5. Container Health & Resource Telemetry

| Container | Status | CPU % | Memory Usage / Limit | Restarts |
| :--- | :--- | :---: | :---: | :---: |
| `elance-app-api` | `Up (healthy)` | `0.13%` | `428.1 MiB / 2 GiB (20.90%)` | `0` |
| `elance-app-ui` | `Up` | `0.00%` | `34.0 MiB / 1 GiB (3.32%)` | `0` |
| `8cdff3364501_wood-app-postgres` | `Up (healthy)` | `0.02%` | `157.4 MiB / 11.4 GiB (1.35%)` | `0` |

- Host Disk: `63 GB` available (`35%` used).
- Host RAM: `8.0 GiB` available out of `11 GiB`.

---

## 6. Production Smoke Tests & Verification

### A. Application Availability (Live Verified)
- `GET http://127.0.0.1:8080/api/ApiHealth/HealthCheck` → **HTTP 200** (`{"status":"Healthy","database":"Connected"}`)
- `GET https://socobois.acya.site/api/ApiHealth/HealthCheck` → **HTTP 200** (`{"status":"Healthy","database":"Connected"}`)
- `GET https://socobois.acya.site/` → **HTTP 200**
- `GET https://socobois.acya.site/login` → **HTTP 200**
- `elance-app-ui` Next.js 16.4.6 startup log: `✓ Ready` (0 runtime errors).

### B. Payment RBAC Verification
- **Live Unauthenticated Probe:** `GET /api/Payments/search?query=test` (`X-Tenant-Slug: socobois`) → **HTTP 401 Unauthorized** (properly protected).
- **Automated Role Verification (Commit `fb741d80`):** `PaymentsAuthorizationTests` (**31 / 31 PASSED**) verifies `Admin` and `SuperAdmin` allowed, `InvoiceAgent` and `User` receive **HTTP 403 Forbidden**, and supplier payment endpoints remain protected.
- **Operator Browser UAT (requires live credentials — not forged by agent):** Sign in with `Admin`, `SuperAdmin`, `Agent de Facturation`, and standard `User` accounts on `https://socobois.acya.site` to confirm visual card visibility and HTTP 403 behavior.

### C. Supplier Dashboard Verification (`/suppliers/12/dashboard`)
- Deployed commit `fb741d80` includes:
  - Removal of `Référence / Notes` column header and cell with 5 balanced responsive columns.
  - French backend ledger descriptions (`DocumentController.cs`) and frontend normalization (`supplier-activity.ts`, **4 / 4 unit tests passed**) translating `Updated movement for document FF-26-003` → `Mise à jour du mouvement pour le document FF-26-003`.
  - Zero modifications to supplier balances, payment calculations, or accounting logic.
- **Operator Browser UAT:** Open `https://socobois.acya.site/suppliers/12/dashboard` and visually confirm Payments tab and Flux Financier timeline.

### D. Stock Timeline Verification (`/stock?tab=timeline`)
- **Live Unauthenticated Probe:** `GET /api/StockMovement/reconcile?merchandiseId=4&salesSiteId=1` & `/summary` → **HTTP 401 Unauthorized** (properly protected).
- **Automated Regression & Read-Only Production Evidence (`MS-18280-BLANC`):**
  - Read-only `tenant_socobois` verification + `StockMovementServiceTests` (**5 / 5 PASSED**) confirms `580 - 150 = 430 PCS`, `Calculated = 430 PCS`, `Actual = 430 PCS`, `Difference = 0 PCS` (`IsReconciled = true`), `Pending` inventory excluded, financial `AVF` excluded, physical `RMF` included.
  - Frontend French labels (`stock-movement-labels.vitest.ts`, **4 / 4 PASSED**) replace `CUSTOMERDELIVERYNOTE` → `Bon de livraison client`, `SUPPLIERRECEIPT` → `Bon de réception fournisseur`, `Adjustment` → `Ajustement`, `SupplierInvoiceReturn` → `Retour fournisseur`.
- **Operator Browser UAT:** Open `https://socobois.acya.site/stock?tab=timeline`, select `MS-18280-BLANC`, and confirm `580 / 150 / 430 / 430 / 0 PCS` (`VERIFICATION OK`) and French movement badges.

### E. Multi-Tenant Verification
- `GET /api/ApiHealth/HealthCheck` with `X-Tenant-Slug: tucobois` → **HTTP 200** (`{"status":"Healthy","database":"Connected"}`).
- `GET https://tucobois.acya.site/login` → **HTTP 200**.
- Automated multi-tenant isolation test (`tenant_alpha` vs `tenant_beta`) verified in `StockMovementServiceTests`.

---

## 7. Monitoring Results & Warnings

- **Zero 5xx HTTP errors** observed post-deployment.
- **Zero container restarts** (`Restarts = 0` on both `elance-app-api` and `elance-app-ui`).
- **Pre-existing non-fatal startup log note (unrelated to this release):**
  - During API container startup, EF Core startup schema migration logged `42P07: relation "tbl_vehicle_expense" already exists` for `tenant_sotubois` and `tenant_echo_sound` (pre-existing idempotency warning; API started cleanly and reached `healthy` status).
- **Recommended ongoing monitoring:** Continue watching `sudo docker logs -f elance-app-api` and `sudo docker logs -f elance-app-ui` over the next 15–30 minutes during live user traffic, specifically watching for any unexpected 401/403 responses on legitimate Admin/SuperAdmin accounts.

---

## 8. Rollback Readiness

Previous production images are preserved locally (`acya-app-api:pre-fb741d80` and `acya-elance-app-ui:pre-fb741d80`). Because **zero database migrations** were executed, application rollback is immediate:

```bash
# Instant rollback to pre-fb741d80 images (no DB restore required)
sudo docker tag acya-app-api:pre-fb741d80 acya-app-api:latest
sudo docker tag acya-elance-app-ui:pre-fb741d80 acya-elance-app-ui:latest
sudo docker compose up -d --no-deps --no-build api elance-app-ui
sudo docker ps --filter "name=elance-app"
```

*Do NOT delete `/home/ubuntu/backups/pre-deploy-fb741d80/wood-app-db_20261216_150828Z.sql.gz`.*
