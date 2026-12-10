# ACYA — Production Deployment Report
## Supplier Invoice Update — Wave 1 + Wave 2 + Concurrency Hardening

- **Deployment Date / Timestamp (UTC):** `2026-12-10T11:00:01Z` (Completed & Verified: `2026-12-10T11:00:51Z`)
- **Production Host:** `vps-1d2bffb5`
- **Deployed Branch:** `feat/supplier-invoice-update-uat`
- **Deployed Commit SHA:** `9d55c0e726c78c07692974fd46ab7979c8bc4537`
- **Previous Production Commit (`main`):** `12840b001b95884694d35f6b66a8979a24392026`
- **Database Migration Status:** **NONE REQUIRED** (0 SQL scripts, 0 EF Core migrations, 0 schema modifications)
- **Final Production Status:** **DEPLOYED & HEALTHY**

---

## 1. Pre-Deployment Checks (Passed)

| Check | Result |
| :--- | :--- |
| Target commit on `origin` | Verified `9d55c0e726c78c07692974fd46ab7979c8bc4537` on `refs/heads/feat/supplier-invoice-update-uat` |
| Approved scope check | 12 files only (Wave 1 backend hardening, Wave 2 frontend edit UI, Step 1 `SELECT ... FOR UPDATE` concurrency hardening, tests) |
| Host resources | `6 vCPU`, `11 GiB RAM` (`7.7 GiB` available), `96 GB` disk (`53 GB` free / `45%` used) |
| Recent database backup | Verified `/opt/acya-backup/state/last-success.json` (`2026-12-10 02:30 UTC`) + `backups/wood-app-db_pre_v048_phase_c_20261208_200631Z.dump` |
| Database migrations needed | **None** — verified 0 SQL or EF Core migration files in commit `9d55c0e7` |
| Rollback tags preserved | `acya-app-api:rollback-pre-9d55c0e7` & `acya-elance-app-ui:rollback-pre-9d55c0e7` |

---

## 2. Image Tags, Container IDs & Digests

### Previous Production Images (Preserved for Instant Rollback)
| Service | Rollback Tag | Previous Container ID | Image Digest |
| :--- | :--- | :--- | :--- |
| `elance-app-api` | `acya-app-api:rollback-pre-9d55c0e7` | `1bb93cd356a7` | `sha256:73b42fc6cee4a3a222ff6197e10cea5d2732d4124e079bb77cb43dd793afef94` |
| `elance-app-ui` | `acya-elance-app-ui:rollback-pre-9d55c0e7` | `3a8d3d99646e` | `sha256:7c0fe3f8a2cbdfcd332d92ac1385e01804a04745ab86d138cc28bb0c3f08d186` |

### Newly Built & Deployed Production Images (`9d55c0e7`)
| Service | Immutable Tag | Build Duration | New Container ID | Image Digest |
| :--- | :--- | :---: | :--- | :--- |
| `elance-app-api` | `acya-api:9d55c0e7` (`acya-app-api:latest`) | `56.1s` (`--no-cache`) | `e84c88d4ce10` | `sha256:556dd1bd9889505f61d148b70a540587e4306a81cfcd1b57f8b2ec39bfd0b7ad` |
| `elance-app-ui` | `acya-ui:9d55c0e7` (`acya-elance-app-ui:latest`) | `158.6s` (`--no-cache`) | `090539445eea` | `sha256:c05fd9ea8218a93545c953d02d84a3f013b67193b915e9ce969e842ff1699c9b` |

### Services Restarted & Unrelated Services Verified Untouched
- **Restarted (targeted `--no-deps`, no `docker compose down`):** `api` (`elance-app-api`) and `elance-app-ui` ONLY.
- **Untouched & Healthy:**
  - `8cdff3364501_wood-app-postgres` (`Up 2 months (healthy)`)
  - `admin-elance-back` (`Up 9 days`)
  - `admin-elance-front` (`Up 9 days`)
  - `n8n` (`Up 13 days`)
  - `postgres-n8n` (`Up 2 months (healthy)`)
  - `acya-restore-test-pg` (`Up 8 weeks`)
  - `acya-restore-n8n-pg` (`Up 8 weeks`)

---

## 3. Post-Deployment Health & Validation Checks

| Check | Endpoint / Command | Result |
| :--- | :--- | :---: |
| **API Container Health** | `docker ps --filter name=elance-app-api` | **PASS — `Up (healthy)`** |
| **API Health & DB Connectivity** | `GET http://127.0.0.1:8080/api/ApiHealth/HealthCheck` | **PASS — `HTTP 200` (`{"status":"Healthy","database":"Connected"}`)** |
| **API Auth & Tenant Guard** | `PUT http://127.0.0.1:8080/api/Document/1` (`X-Tenant-Slug: socobois`, unauth) | **PASS — `HTTP 401`** (tenant resolved cleanly via `public.bo_tbl_enterprise`, unauthenticated write rejected) |
| **Frontend Container** | `docker ps --filter name=elance-app-ui` | **PASS — `Up` (`Next.js 16.4.6 Ready`)** |
| **Frontend Root Route** | `GET http://127.0.0.1:5000/` | **PASS — `HTTP 200`** |
| **Frontend Purchases Route** | `GET http://127.0.0.1:5000/purchases` | **PASS — `HTTP 200`** |
| **New Supplier Invoice Edit Route** | `GET http://127.0.0.1:5000/purchases/invoice/1/edit` | **PASS — `HTTP 200`** |
| **Backend & Frontend Logs** | `docker logs --tail 40 elance-app-api` & `elance-app-ui` | **PASS — Zero errors; multi-tenant DB queries healthy (`tenant_socobois`, `tenant_socofeb`, `tenant_sotubois`)** |

---

## 4. Regression & Concurrency Implementation Verification

- **Automated Test Suites Validated Prior to Build (Commit `9d55c0e7`):**
  - Backend Wave 1 + Concurrency + Payment suites: **29/29 PASSED**
  - Combined Backend Regression suites (`InvoicingFoundationTests`, `DeliveryNotePaymentStatusTests`, `MerchandiseSettingsTests`, `ServiceArticleTests`, `PaymentTreasuryAndAccountingTests`, `SupplierInvoiceUpdateWave1Tests`): **62/62 PASSED**
  - Frontend TypeScript (`tsc --noEmit`): **0 errors**
  - Frontend ESLint (Wave 2 files): **0 errors, 0 warnings**
  - Frontend Vitest domain & fixed-point math (`supplier-invoice-edit.vitest.ts`, `invoice-math.vitest.ts`): **11/11 PASSED**
  - Production Docker `next build` (`node:20-alpine` inside `elance-app-ui` builder): **Succeeded cleanly (`69.1s`)**
- **Concurrency Hardening Verified in Deployed Commit `9d55c0e7`:**
  - [`SupplierInvoiceUpdateService.LockDocumentsForUpdateAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/SupplierInvoiceUpdateService.cs#L85-L120) (`SELECT id FROM "{validatedSchema}".tbl_document WHERE id = {0} FOR UPDATE`, ascending ID order) is compiled into `acya-api:9d55c0e7` and invoked inside `BeginTransactionAsync()` in:
    1. `DocumentController.Update`
    2. `PaymentService.CreateAsync` (with post-lock re-read & revalidation)
    3. `PaymentService.UpdateAsync` (with deterministic ascending ID lock ordering & post-lock re-read/revalidation)
  - Per Section 6 rules, **no destructive concurrency tests were run against live production invoices or payments**.

---

## 5. Rollback Procedure (Verified Ready)

If any post-release issue is observed, execute the following targeted rollback without touching PostgreSQL, admin services, or n8n:

```bash
sudo docker tag acya-app-api:rollback-pre-9d55c0e7 acya-app-api:latest
sudo docker tag acya-elance-app-ui:rollback-pre-9d55c0e7 acya-elance-app-ui:latest
sudo docker compose up -d --no-deps api elance-app-ui
sudo docker ps --filter "name=elance-app-"
curl -fsS http://127.0.0.1:8080/api/ApiHealth/HealthCheck
```

---

## 6. Final Production Status

- **Status:** **RELEASE COMPLETE — PRODUCTION HEALTHY**
- Both `elance-app-api` (`acya-api:9d55c0e7`) and `elance-app-ui` (`acya-ui:9d55c0e7`) are live, healthy, and serving `socobois` and all tenants with zero downtime to unrelated services and zero database migrations.
- An authorized `socobois` user with `purchases.canUpdate` can now safely open **Achats → Factures → `FF-26-003` → Modifier** to correct the erroneous purchase price while preserving the `12,500.000 DT` payment and keeping stock untouched.
