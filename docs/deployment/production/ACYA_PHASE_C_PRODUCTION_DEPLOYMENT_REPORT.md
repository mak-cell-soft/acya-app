# ACYA / Élancé — Phase C Production Deployment Report
## GATE 7.1 — Controlled Production Deployment & Socobois UAT Handover

| Field | Value |
| :--- | :--- |
| **Final Status** | **`DEPLOYMENT COMPLETE — READY FOR PROJECT OWNER UAT`** |
| **Deployment Start (UTC)** | `2026-12-08T20:05:32Z` |
| **Deployment End (UTC)** | `2026-12-08T20:12:10Z` *(total duration: 6 min 38 s)* |
| **Release / Business Owner** | ACYA Project Owner |
| **Technical Executor** | Antigravity |
| **Git Source & Deployed Commit** | `main == origin/main == feat/phase-c-invoicing-kickoff == 378cdfb784f029fee2e969eb792cf77b15515f54` *(fast-forward from `2bcd9c5ae686e18cfbee4de66f567e5605fe57a3`)* |
| **Business Acceptance Status** | **PENDING PROJECT OWNER FUNCTIONAL UAT** *(deployment is live and healthy; business acceptance is NOT declared by this report)* |

---

## 1. Fresh Pre-Deployment Backup Evidence (Phase 2)

### 1.1 Automated Restic Snapshot (`acya-backup-runner.service`)
| Property | Value |
| :--- | :--- |
| **Run Tag** | `run-20261208T200550Z-26e4fb70` |
| **Snapshot ID** | `76b910b12a8ca773a9f903205a78b1516e70397127aeb1d42d925a812c1a7523` (`76b910b1`) |
| **Snapshot Timestamp** | `2026-12-08T20:06:17.050417441Z` |
| **Verification (`acya-backup-verify --snapshot last-success`)** | `verifiedAt: 2026-12-08T20:06:31Z` · `status: "verified"` · `IntegrityStatus: Verified` · `manifestArtifactCount: 23` · `registeredTenantCount: 16` · `tenantDumpCount: 16` |
| **Manifest SHA-256** | `fdd0e398c8cf892959f1f28218e5551a0998b7e1fd79a875ffdda2e1971f0bf0` |

### 1.2 PostgreSQL Custom-Format Logical Dump (`pg_dump -Fc`)
| Property | Value |
| :--- | :--- |
| **File Path** | `/home/ubuntu/acya-app/backups/wood-app-db_pre_v048_phase_c_20261208_200631Z.dump` (`0600`, gitignored) |
| **Size** | `6,252,611` bytes (`6.0 MB`) |
| **SHA-256** | `7b209ad61323fabd7b2d9517f518179216d63969af3b9b5a1e9352630debceac` (`sha256sum -c`: **OK**) |
| **`pg_restore --list` Validation** | **PASS** — `10,653` TOC entries; `17 / 17` schemas confirmed for `tbl_document`, `tbl_document_merchandise`, `tbl_payments`, and `tbl_account_ledger` |

---

## 2. Git Release Promotion (Phase 3)

- Verified `feat/phase-c-invoicing-kickoff == 378cdfb784f029fee2e969eb792cf77b15515f54` and `main == origin/main == 2bcd9c5ae686e18cfbee4de66f567e5605fe57a3`.
- Executed fast-forward promotion ONLY: `git checkout main && git merge --ff-only 378cdfb784f029fee2e969eb792cf77b15515f54 && git push origin main`.
- Post-push check: `HEAD == main == origin/main == 378cdfb784f029fee2e969eb792cf77b15515f54`, tracked working tree clean (`TRACKED_CLEAN`).

---

## 3. Authoritative Migration `v0.48` Results (Phase 4)

| Property | Value |
| :--- | :--- |
| **SQL Script** | [`wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql`](../../wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql) |
| **Verified SHA-256** | `a3fc92159c4768cfaf1a5a7e5e6bab864f351a6d04076df82b3507584cbff26d` |
| **Execution Window** | `2026-12-08T20:07:15Z` → `2026-12-08T20:07:16Z` (`~1 s`, `active_queries = 0`, `lock_timeout=10s`, `statement_timeout=120s`, `ON_ERROR_STOP=1`) |
| **Run #1 Outcome** | **`17 / 17` APPLIED, `0` SKIPPED** (`public`: 4 BL docs / 4 lines; `tenant_socobois`: 14 BL docs / 18 lines; `tenant_socofeb`: 1 BL doc / 1 line; remaining 14 schemas: 0 / 0) |
| **Run #2 Idempotency Outcome** | **`17 / 17` no-op** (`RUN2_NONZERO_BACKFILL=0`) |
| **Financial Snapshot Diff (Pre vs Post `v0.48` & Post Deploy)** | **`FINANCIAL_SNAPSHOT_IDENTICAL`** / **`POST_DEPLOY_SNAPSHOT_IDENTICAL`** (zero invoice, payment, or ledger modification) |

### Per-Schema Verification (`17 / 17` PASS)
| Schema | `tbl_invoice_bl_line_allocation` | Partial Indexes (`3/3`) | Constraints (`6/6`) | Backfilled BLs (`status=2`) | BL / Line Errors | Allocations |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `public` | `t` | `3` | `6` | `4` | `0 / 0` | `0` |
| `tenant_socobois` | `t` | `3` | `6` | `14` | `0 / 0` | `0` |
| `tenant_socofeb` | `t` | `3` | `6` | `1` | `0 / 0` | `0` |
| *Other 14 tenant schemas (incl. `tenant_oxylab`, `tenant_sotubois`)* | `t` | `3` | `6` | `0` | `0 / 0` | `0` |

---

## 4. Docker Build, Image IDs & Targeted Deployment (Phase 5)

| Service / Container | Pre-Phase-C Rollback Tag & Image ID | New Phase C Image ID | Started At (UTC) | Status / Restarts |
| :--- | :--- | :--- | :--- | :--- |
| `api` / `elance-app-api` | `acya-app-api:pre-phase-c-20261208` (`sha256:5fbf44cb8ed5`) | `sha256:73b42fc6cee4a3a222ff6197e10cea5d2732d4124e079bb77cb43dd793afef94` | `2026-12-08T20:08:27Z` | `running` / **`healthy`** / `0` |
| `elance-app-ui` / `elance-app-ui` | `acya-elance-app-ui:pre-phase-c-20261208` (`sha256:74fcc44bf5eb`) | `sha256:898d8d1f209813dbd0e29f3521a816a02b5883ad1265d4e6c1cbc9ec3f536ec3` | `2026-12-08T20:11:34Z` | `running` (`Next.js 16.4.6 Ready`) / `0` |

- **Untouched services verified:** `8cdff3364501_wood-app-postgres` (`Up 2 months (healthy)`), `postgres-n8n` (`Up 2 months (healthy)`), `n8n` (`Up 12 days`), `admin-elance-back` & `admin-elance-front` (`Up 8 days`), `acya-restore-test-pg` & `acya-restore-n8n-pg` (`Up 8 weeks`).
- **Host resources post-deploy:** Disk `/` `55G` free (`44%` used of `96G`), RAM `6.6Gi` available (`11Gi` total).
- **Phase C UI bundle confirmation:** Verified `Facturer le solde` and `invoiceable-bls` chunks inside running `elance-app-ui` (`/app/.next/static/chunks/`).

---

## 5. Post-Deployment Technical Verification (Phase 6 — Read-Only)

| Check | Result |
| :--- | :--- |
| `GET http://127.0.0.1:8080/api/ApiHealth/HealthCheck` | **HTTP 200** `{"status":"Healthy","database":"Connected"}` |
| `GET https://socobois.acya.site/api/ApiHealth/HealthCheck` & `socofeb.acya.site` | **HTTP 200** `{"status":"Healthy","database":"Connected"}` |
| Local UI routes (`/`, `/login`, `/sales`, `/purchases`, `/settings`, `/settings?tab=stock`, `/accounting/treasury`) | **HTTP 200** (`7 / 7`) |
| HTTPS UI routes (`https://socobois.acya.site/login`, `/sales`, `https://socofeb.acya.site/login`) | **HTTP 200** (`3 / 3`) |
| `GET /api/Document/invoiceable-bls` (no auth / bad JWT / unknown tenant) | **HTTP 401** / **HTTP 401** / **HTTP 404** (tenant isolation preserved) |
| `POST /api/Document/createinvoice` (no auth) & existing `/api/Document/1`, `/api/Stock` | **HTTP 401** / **HTTP 401** / **HTTP 401** (zero `500`) |
| Startup EF migration check (`elance-app-api` logs) | `20261208150000_AddPartialMerchandiseInvoicingFoundation` applied idempotently & recorded on healthy active tenants (e.g., `tenant_socobois`). Known pre-existing `42P07` (`tbl_vehicle_expense`) occurred on `tenant_sotubois`/`tenant_oxylab`, caught cleanly by `Program.cs`; API started and serves traffic with zero new critical errors. |

---

## 6. Remaining Warnings & Rollback Constraints

### Known Non-Blocking Warnings
1. Historical EF `42P07` (`20260831170000_AddVehicleExpenseTable`) on `tenant_oxylab` and `tenant_sotubois` (intentionally untouched; `v0.48` SQL already applied on both).
2. Q2 operational payment-cancellation/dissociation workflow and C-03b remainder handling remain to be validated during Project Owner UAT.

### Rollback Assets & Strict Constraints
- **Preserved Rollback Images:** `acya-app-api:pre-phase-c-20261208`, `acya-elance-app-ui:pre-phase-c-20261208` (plus prior `pre-phase-a1-20261208` and `pre-phase-a-20261208`).
- **Preserved DB Backups:** Restic `76b910b1` + dump `/home/ubuntu/acya-app/backups/wood-app-db_pre_v048_phase_c_20261208_200631Z.dump`.
- **Before the first Phase C invoice/allocation (`phase_c_allocations = 0`):** Targeted API/UI image rollback is safe while keeping the additive `v0.48` schema intact (**never run EF `Down()`**).
- **After the first Phase C invoice/allocation (`phase_c_allocations > 0`):** **Do NOT roll back to the previous API.** Freeze invoicing, preserve the Phase C API, collect logs/DB evidence, and apply a **forward-fix**. Never manually delete `tbl_invoice_bl_line_allocation` rows, never reset `quantity_invoiced`, and never restore the full DB without explicit written authorization and data-loss assessment.

---

## 7. Socobois UAT Handover (Phase 7)

- **UAT URL:** `https://socobois.acya.site` (Sales / BLs: `https://socobois.acya.site/sales`)
- **Deployed Code:** `main @ 378cdfb784f029fee2e969eb792cf77b15515f54` (`v0.48` applied on `tenant_socobois` + all 16 other schemas)
- **Available Socobois Test Data (Read-Only Snapshot — Zero Modifications Made):**
  - Open uninvoiced BLs (`invoicing_status = 0`): **`9`** BLs across **`5`** distinct customers
  - Partially invoiced BLs (`invoicing_status = 1`): **`0`**
  - Historical fully invoiced BLs (`invoicing_status = 2`): **`14`**
  - Existing customer invoices: **`10`**
  - Active merchandise: **`7`** invoiceable (`isinvoicible = true`), **`1`** non-invoiceable (`isinvoicible = false`)
  - Phase C allocations created so far: **`0`**
- **Diagnostic & Monitoring Commands (Read-Only):**
  ```bash
  # Live API & UI logs
  sudo docker logs -f --tail 100 elance-app-api
  sudo docker logs -f --tail 50 elance-app-ui
  # Inspect Socobois allocations & BL invoicing status (read-only)
  sudo docker exec -e PGOPTIONS='-c default_transaction_read_only=on' 8cdff3364501_wood-app-postgres \
    psql -U postgres -d wood-app-db -c "SELECT id, docnumber, isinvoiced, invoicing_status FROM tenant_socobois.tbl_document WHERE type=5 AND NOT isdeleted ORDER BY id DESC LIMIT 20;"
  ```
- **UAT Priorities for Project Owner:** Hierarchical BL→Merchandise→Quantity selection, eligible vs. non-invoiceable merchandise, partial quantity invoicing & remaining balance invoicing, VAT/stamp/header totals (`Q1`), customer grouped & daily grouped invoicing (`C-03b` cross-customer payment cap & remainder behavior), paid-invoice soft-delete `409 INVOICE_HAS_ACTIVE_PAYMENTS` (`Q2`), ledger/customer balance reconciliation, and tenant isolation/permissions.
