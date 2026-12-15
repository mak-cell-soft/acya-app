# ACYA Backoffice Enhancement — Tenant Branding Assets & Subscription Invoice Implementation Report

**Target Platform:** `admin.acya.site` (`bo-acya-app`)  
**Date:** 2026-12-14  
**Scope:** Feature A (Tenant Logo & Favicon Upload) & Feature B (ACYA Printable A4 Subscription Invoice)  
**Production Impact:** Zero production changes executed (no production DB modifications, no production container restarts, no tenant commercial invoice changes).

---

## 1. Phase 0 — Read-Only Architecture Audit

### 1.1 Backoffice Stack & Provisioning Architecture
- **Backend (`bo-acya-app/admin-elance-back`, .NET 8):**
  - Connects to `wood-app-db` `public` master schema via `MasterDbContext` (EF Core 8 + Npgsql).
  - Admin endpoints are protected by `[Authorize(Roles = "SUPER_ADMIN")]` using `JWT_SECRET_ADMIN` (Bearer header or `admin_session_token` cookie).
  - Enterprise persistence: `public.bo_tbl_enterprise` (`MasterEnterprise`), where `LogoUrl` and `FaviconUrl` are `VARCHAR(255)` columns synced to `{tenant_schema}.tbl_enterprise` during provisioning (`TenantProvisioningService.cs`) and updates (`EnterpriseController.Update`).
  - Container hardening (`docker-compose.yml` -> `admin-api`): runs as non-root `appuser` (`uid=10001, gid=10001`), `read_only: true`, `cap_drop: ALL`, `no-new-privileges:true`, port `127.0.0.1:8082:80`.
- **Frontend (`bo-acya-app/admin-elance-front`, Next.js 16.4.6 + React 19.2.4 + Tailwind CSS 4):**
  - Standalone output (`output: "standalone"`), `read_only: true`, port `127.0.0.1:5002:3000`.
  - Provisioning UI: `src/components/ProvisionEnterpriseModal.tsx` (used in `src/app/enterprises/page.tsx`).
  - Billing UI: `src/app/billing/page.tsx` (previously only supported a plain `.txt` invoice download via `handleExportInvoice`).
- **ERP Tenant Consumption (`elance-app.ui`):**
  - `TenantProvider.tsx` fetches `/Enterprise/config` and applies `logoUrl` and `faviconUrl` directly to login/suspended/mobile views and document favicon.

### 1.2 Storage, Nginx & Backup Audit
- **Host Storage:** `/data/acya/tenant-assets/` does **not** yet exist on the production host (51 GB free on `/`).
- **Nginx (`/etc/nginx/sites-available/default` & `/etc/nginx/snippets/acya-security-headers.conf`):**
  - `admin.acya.site` proxies `/api/admin/` -> `http://localhost:8082/api/admin/` and `/` -> `http://localhost:5002`.
  - Security headers include `Cross-Origin-Resource-Policy: same-site`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`. Because `Cross-Origin-Resource-Policy` is `same-site`, tenant subdomains (`{slug}.acya.site`) can load images served from `https://admin.acya.site/api/admin/tenant-assets/{slug}/{file}`.
  - **Gap Identified:** `admin.acya.site` does not override Nginx's default `client_max_body_size` (1 MB). While favicons (max 512 KB) fit under 1 MB, logos up to 2 MB require `client_max_body_size 5M;` on `admin.acya.site` in Nginx.
- **Backup Coverage (`/opt/acya-backup/`):**
  - Nightly Restic backups (`sftp:backup@51.254.216.8:/data/backups/restic`) currently cover PostgreSQL dumps and secret files (`.env`, `.env.n8n`, `letsencrypt`, `storage/secrets`).
  - **Gap Identified:** `/data/acya/tenant-assets/` is **not yet included** in `/opt/acya-backup/config/backup.json` and must be added when enabled in production.

### 1.3 Billing Engine & Missing ACYA Issuer Configuration
- **Existing Billing Model (`public.bo_tbl_tenant_invoices`, `bo_tbl_tenant_payments`, `bo_tbl_tenant_subscriptions`):**
  - `TenantInvoice` persists a single authoritative `Amount` (3-decimal precision for `TND`, official currency), `Currency`, `Status`, `BillingDate`, `DueDate`.
  - `BillingController` calculates `PaidAmount = Math.Round(sum(completed payments), 3)` and `RemainingBalance = Math.Max(0, Math.Round(Amount - PaidAmount, 3))`.
  - No separate line-item table or persisted VAT columns exist in `bo_tbl_tenant_invoices`.
  - No external PDF library is installed in `admin-elance-back` or `admin-elance-front` (QuestPDF exists only in `wood-app.api`).
- **Missing ACYA Issuer Business Information (Intentionally NOT Invented):**
  - Legal company name / Raison sociale (e.g., SUARL / SARL)
  - Registered headquarters address
  - Matricule Fiscal (Tax ID)
  - Registre National des Entreprises (RNE / RC)
  - Official billing email & phone
  - Bank details (Bank name, RIB, IBAN, BIC/SWIFT)
  - Applicable VAT (TVA) rate & fiscal stamp policy
  - Official sequential invoice numbering rule (currently `INV-yyyyMMdd-{id}` on provisioning and `INV-{year}-{random8}` on manual creation)
  - Payment terms & legal footer notice

---

## 2. Implementation Details

### 2.1 Feature A — Tenant Logo & Favicon Upload

#### Backend Storage & Validation (`bo-acya-app/admin-elance-back`)
- **Zero-Dependency Binary Image Validator (`ImageContentValidator.cs`):**
  - Inspects actual magic bytes and image header dimensions (PNG `IHDR`, JPEG `SOF0/1/2`, WebP `VP8/VP8L/VP8X`, ICO `ICONDIR`).
  - Explicitly rejects SVG (`<svg`, `<?xml`), HTML/JS, PHP, PDFs (`%PDF`), ZIP archives (`PK`), and binaries (`MZ`, `\x7FELF`, `#!`).
  - Enforces strict allow-lists and limits:
    - **Logo:** PNG, JPEG, WebP • max **2 MB** • dimensions `32×32` to `2048×2048` px.
    - **Favicon:** PNG, ICO, WebP • max **512 KB** • dimensions `16×16` to `512×512` px.
- **Persistent Host Storage Service (`TenantAssetStorageService.cs`):**
  - Configured via `TenantAssets:StorageRoot` (`/data/acya/tenant-assets`) and `TenantAssets:PublicBaseUrl` (`https://admin.acya.site/api/admin/tenant-assets`).
  - Validates tenant slugs against `^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$` and rejects reserved slugs.
  - Generates cryptographically random server-side filenames: `{assetType}-{12-hex}.{ext}` (never trusts client filenames).
  - Enforces canonical path containment (`Path.GetFullPath()` + trailing directory separator check) to block path traversal.
  - Performs atomic writes (`tmp` -> `chmod 0644` -> `File.Move`) and removes superseded assets of the same type for that tenant.
- **Authenticated Upload & Serving Controller (`TenantAssetsController.cs`):**
  - `POST /api/admin/tenant-assets/upload` (`[Authorize(Roles = "SUPER_ADMIN")]`): uploads directly to `{tenantSlug}/` when `enterpriseId` is provided (with `MasterAuditLog` entry), or to `_staging/{stagingId}/` during new-tenant creation.
  - `GET /api/admin/tenant-assets/{tenantSlug}/{fileName}` (`[AllowAnonymous]`): serves public tenant branding images with `X-Content-Type-Options: nosniff`, `Cache-Control: public, max-age=86400`, and validated `Content-Type`.
  - `GET /api/admin/tenant-assets/staging/{stagingId}/{fileName}` & `DELETE /api/admin/tenant-assets/staging/{stagingId}` (`[Authorize(Roles = "SUPER_ADMIN")]`): authenticated preview and cancel cleanup for staged uploads.
- **Orphan-Free Provisioning Integration (`EnterpriseController.cs`):**
  - On `Create`: promotes staged assets into the resolved `{slug}/` directory before provisioning so `MasterEnterprise` and `{schema}.tbl_enterprise` store the final permanent URLs (well within `VARCHAR(255)`).
  - On provisioning failure: rolls back and deletes all newly promoted files and staging folders so **zero orphaned files** remain.
  - On permanent tenant deletion (`Delete`): cleans up `/data/acya/tenant-assets/{slug}`.
- **Docker Persistence (`docker-compose.yml` & `bo-acya-app/admin-elance-back/Dockerfile`):**
  - Added bind volume `/data/acya/tenant-assets:/data/acya/tenant-assets` and `TenantAssets__*` environment variables to `admin-api`.
  - Created mount directory owned by `10001:10001` (`appuser`) in `Dockerfile`.

#### Backoffice UI (`bo-acya-app/admin-elance-front`)
- Created reusable `src/components/TenantAssetField.tsx` integrated into `src/components/ProvisionEnterpriseModal.tsx` for both Logo URL and Favicon URL:
  - Preserves the existing URL text input for external URLs.
  - Adds **Téléverser / Remplacer** upload button with client-side size/format/SVG checks and progress indicator.
  - Displays a live image preview (local object URL or remote URL with graceful error fallback), source badge (`Téléversé` vs `URL externe`), dimensions/size metadata, and a clear button.
  - Cleans up staged uploads automatically if the creation modal is cancelled.

---

### 2.2 Feature B — ACYA Printable A4 Subscription Invoice

#### Branding Asset
- Copied `elance-app.ui/public/logo-reva-navbar.png` (`2103×748` RGBA PNG) to `bo-acya-app/admin-elance-front/public/images/logo-reva-navbar.png` and referenced it via `/images/logo-reva-navbar.png` (bundled cleanly in Next.js standalone builds with no developer filesystem paths).

#### Backend Printable Invoice & Issuer Profile (`BillingController.cs`, `BillingDtos.cs`)
- **`GET /api/admin/billing/invoices/{tenantId}/{invoiceId}/printable` (`[Authorize(Roles = "SUPER_ADMIN")]`):**
  - Strictly scopes lookup by **both** `invoiceId` and `tenantId` — cross-tenant invoice requests return `404 NotFound`.
  - Reuses the exact billing engine calculation (`Math.Round(..., 3)` for `TND`):
    - `TotalTTC` = exact persisted `invoice.Amount` (never mutated or silently rounded differently).
    - `PaidAmount` = exact sum of completed payments on that invoice.
    - `RemainingBalance` = `Math.Max(0, Math.Round(TotalTTC - PaidAmount, 3))`.
    - When `VatRatePercent` is configured (e.g. `19%`), `TotalHT = Math.Round(TotalTTC / (1 + rate/100), 3)` and `VatAmount = Math.Round(TotalTTC - TotalHT, 3)`, guaranteeing `TotalHT + VatAmount == TotalTTC`.
    - When `VatRatePercent` is not configured, `VatRatePercent` and `VatAmount` remain `null` (no fabricated VAT rate) and `MissingIssuerFields` flags `"Taux de TVA applicable"`.
  - Extracts customer statutory metadata (`matriculeFiscal`, `siegeAddress`, `commercialRegister`) from `MasterEnterprise.Notes` JSON when available, along with active business modules (`Gestion du bois`, `Gestion des chantiers`, `Gestion de production`).
- **`GET` / `PUT /api/admin/billing/issuer-profile` (`[Authorize(Roles = "SUPER_ADMIN")]`):**
  - Persists ACYA's real legal/tax/bank/payment details in `public.bo_tbl_platform_settings` under key `"BillingIssuerProfile"` with audit logging (`MasterAuditLog`). Defaults to empty (zero fabricated legal data).

#### Backoffice UI & Print CSS (`bo-acya-app/admin-elance-front`)
- Created `src/components/SubscriptionInvoiceModal.tsx`:
  - French A4 invoice layout (`210mm` preview width) with Élancé logo, ACYA issuer block, invoice number/dates/status, customer block, itemized subscription table, totals block (`Total HT`, `TVA`, `Total TTC`, `Montant déjà payé`, `Reste à payer`), payment history table, and footer (payment instructions, bank details when configured, payment terms, legal notice).
  - Non-printable admin warning banner when ACYA issuer fields are not yet configured.
  - Actions: **Imprimer** and **Télécharger PDF** (sets clean filename `Facture_{invoiceNumber}_{tenantSlug}` and triggers native vector A4 print/PDF without adding heavy external PDF dependencies).
- Created `src/components/IssuerProfileModal.tsx` accessible directly from `/billing` (`Émetteur ACYA` button) and from the invoice preview banner.
- Updated `src/app/globals.css` with `@page { size: A4 portrait; margin: 12mm; }` and `@media print` rules that hide Backoffice sidebar, header, and controls (`.no-print`) and enforce `break-inside: avoid` on invoice rows, totals, payment history, and footer.

---

## 3. Modified & Added Files

### Modified Files (12)
1. `bo-acya-app/admin-elance-back/Dockerfile`
2. `bo-acya-app/admin-elance-back/src/ms.admin.api.acya.core/DTOs/BillingDtos.cs`
3. `bo-acya-app/admin-elance-back/src/ms.admin.api.acya/Controllers/BillingController.cs`
4. `bo-acya-app/admin-elance-back/src/ms.admin.api.acya/Controllers/EnterpriseController.cs`
5. `bo-acya-app/admin-elance-back/src/ms.admin.api.acya/Program.cs`
6. `bo-acya-app/admin-elance-back/src/ms.admin.api.acya/appsettings.json`
7. `bo-acya-app/admin-elance-front/src/app/billing/page.tsx`
8. `bo-acya-app/admin-elance-front/src/app/globals.css`
9. `bo-acya-app/admin-elance-front/src/components/ProvisionEnterpriseModal.tsx`
10. `bo-acya-app/admin-elance-front/src/i18n/dictionaries/billing.ts`
11. `bo-acya-app/admin-elance-front/src/i18n/dictionaries/enterprises.ts`
12. `docker-compose.yml`

### Added Files (11)
1. `bo-acya-app/admin-elance-back/src/ms.admin.api.acya.core/DTOs/TenantAssetDtos.cs`
2. `bo-acya-app/admin-elance-back/src/ms.admin.api.acya.core/Interfaces/ITenantAssetStorageService.cs`
3. `bo-acya-app/admin-elance-back/src/ms.admin.api.acya.infrastructure/Services/ImageContentValidator.cs`
4. `bo-acya-app/admin-elance-back/src/ms.admin.api.acya.infrastructure/Services/TenantAssetStorageService.cs`
5. `bo-acya-app/admin-elance-back/src/ms.admin.api.acya/Controllers/TenantAssetsController.cs`
6. `bo-acya-app/admin-elance-back/tests/ms.admin.api.acya.tests/TenantAssetStorageTests.cs`
7. `bo-acya-app/admin-elance-back/tests/ms.admin.api.acya.tests/SubscriptionInvoicePrintableTests.cs`
8. `bo-acya-app/admin-elance-front/public/images/logo-reva-navbar.png`
9. `bo-acya-app/admin-elance-front/src/components/TenantAssetField.tsx`
10. `bo-acya-app/admin-elance-front/src/components/SubscriptionInvoiceModal.tsx`
11. `bo-acya-app/admin-elance-front/src/components/IssuerProfileModal.tsx`

*(Zero files in `wood-app.api/` or `elance-app.ui/` were modified; tenant commercial invoice generation is completely untouched.)*

---

## 4. Storage & Backup Implications

1. **Host Directory Provisioning (Required Before Deploying `admin-api`):**
   ```bash
   sudo mkdir -p /data/acya/tenant-assets
   sudo chown -R 10001:10001 /data/acya/tenant-assets
   sudo chmod 0750 /data/acya/tenant-assets
   ```
   Files are written by `admin-api` (`uid=10001`) with non-executable mode `0644`, outside Git and outside the ephemeral container rootfs (`read_only: true`).
2. **Nginx Upload Size Limit (Recommended):**
   Add `client_max_body_size 5M;` inside `server { server_name admin.acya.site; ... }` in `/etc/nginx/sites-available/default` (or specifically on `location /api/admin/tenant-assets/upload`) so logos between 1 MB and 2 MB are not rejected with HTTP 413 by Nginx's default 1 MB limit.
3. **Backup Coverage Update (Required After Enabling):**
   Add `/data/acya/tenant-assets` to the Restic backup source paths in `/opt/acya-backup/config/backup.json` (and `ReadOnlyPaths=` if needed in `acya-backup-runner.service`) so uploaded tenant logos and favicons are included in nightly off-site Restic snapshots.

---

## 5. Tests & Verification Results

| Verification Check | Command / Scope | Result |
| :--- | :--- | :--- |
| **Backend Unit & Integration Tests** | `dotnet test --no-restore --verbosity minimal` | **PASSED — 239/239** (217 existing + 18 Feature A + 4 Feature B, 0 failures) |
| **TypeScript Typecheck** | `npx tsc --noEmit` (`admin-elance-front`) | **PASSED — 0 errors** |
| **ESLint** | `npm run lint` (`admin-elance-front`) | **PASSED — 0 errors, 0 warnings** |
| **Next.js Production Build** | `npm run build` (`admin-elance-front`) | **PASSED — 27/27 pages compiled cleanly** |
| **Tenant Asset Security Tests** | `TenantAssetStorageTests.cs` | Verified PNG/ICO parsing, SVG/HTML/EXE/PDF/script rejection, size/dimension caps, path traversal & reserved slug blocking, replacement cleanup, staging promotion on success, and zero-orphan rollback on failed provisioning. |
| **Billing Integrity & Isolation Tests** | `SubscriptionInvoicePrintableTests.cs` | Verified exact 3-decimal TND totals matching `GetInvoices`, zero-drift VAT calculation when configured, unconfigured VAT honesty (null), and `404` on cross-tenant invoice access. |
| **Browser Screenshots & Live Docker Recreation** | Host environment audit | **Pending Deployment/Local Browser:** No headless browser (`chromium`/`playwright`) is installed on this VPS, and the unprivileged `ubuntu` user cannot access `/var/run/docker.sock` without `sudo`. Capture live UI screenshots & A4 PDF verification after staging/production deployment. |

---

## 6. Remaining Configuration Requirements

Before sending official invoices to ACYA SaaS customers, a Super Admin must configure the following real business details via **`admin.acya.site/billing` -> `Émetteur ACYA`** (`PUT /api/admin/billing/issuer-profile`):
1. **Raison sociale ACYA** (exact legal entity name and form)
2. **Adresse du siège social**
3. **Matricule Fiscal** & **RNE / Registre de commerce**
4. **Email & téléphone de facturation**
5. **Coordonnées bancaires** (Banque, RIB, IBAN, BIC/SWIFT)
6. **Taux de TVA applicable (%)** (e.g., `19` or `0` depending on ACYA's fiscal status)
7. **Conditions & instructions de paiement** + **Mentions légales**
8. *(Optional future enhancement)* Confirm official sequential invoice numbering rules if Tunisian fiscal regulations require a strict gapless sequence instead of the existing `INV-yyyyMMdd-{id}` / `INV-{year}-{random8}` format.

---

## 7. Deployment Recommendation

When ready to deploy to production (after reviewing this report and `git diff`):

1. **Prepare persistent host storage:**
   ```bash
   sudo mkdir -p /data/acya/tenant-assets
   sudo chown -R 10001:10001 /data/acya/tenant-assets
   sudo chmod 0750 /data/acya/tenant-assets
   ```
2. **Update Nginx for 2 MB logo uploads** (`client_max_body_size 5M;` in `admin.acya.site`), test with `sudo nginx -t`, and reload with `sudo systemctl reload nginx`.
3. **Targeted container rebuild & restart (safe workflow — never run `docker compose down`):**
   ```bash
   sudo docker compose build --no-cache admin-api admin-ui
   sudo docker compose up -d --no-deps admin-api admin-ui
   sudo docker ps --filter "name=admin-elance"
   sudo docker logs --tail 100 admin-elance-back
   sudo docker logs --tail 100 admin-elance-front
   ```
4. **Post-deploy verification:**
   - Upload a PNG logo & ICO/PNG favicon in `admin.acya.site/enterprises` -> verify preview, public URL accessibility, and file presence in `/data/acya/tenant-assets/{slug}/`.
   - Recreate `admin-api` (`sudo docker compose up -d --force-recreate --no-deps admin-api`) and confirm the uploaded image still loads with HTTP 200.
   - Configure ACYA's real legal/bank/VAT details via `admin.acya.site/billing` -> **Émetteur ACYA**.
   - Open an invoice -> **Facture A4** -> verify A4 layout, TND totals, Print / Save as PDF output, and capture screenshots for release documentation.
   - Add `/data/acya/tenant-assets` to `/opt/acya-backup/config/backup.json` Restic backup paths.
