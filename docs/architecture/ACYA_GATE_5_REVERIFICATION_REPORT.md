# ACYA / Élancé — GATE 5 Independent Re-Verification Report
## Post-Remediation Verification (F5-01 to F5-06) & Real PostgreSQL 15 Staging Audit

**Date:** 2026-12-08  
**Branch Verified:** `feat/phase-c-invoicing-kickoff`  
**Production Baseline (Verified Untouched):** `main == origin/main == 2bcd9c5ae686e18cfbee4de66f567e5605fe57a3`  
**Staging Engine:** Ephemeral `postgres:15-alpine` (`acya-gate5-pg15-staging`, bound strictly to `127.0.0.1:55489`, destroyed immediately post-verification)  
**Final Verdict:** **`PASS — READY FOR GATE 6 REVIEW`**

---

## 1. Finding Re-Verification Summary

| Finding ID | Severity | Original Defect | Re-Verification Evidence | Final Classification |
| :---: | :---: | :--- | :--- | :---: |
| **F5-01** | **HIGH** | `v0.48` re-run overwrote excluded non-invoiceable line `quantity_invoiced` on mixed BLs | Real PG15 **Probe C PASS** (`nonInvLine10007: 0.0000 -> 0.0000`, `histLine9001: 10.0000 -> 10.0000`) + xUnit `F5_01_MigrationV048BackfillGuard_IsPresentInSqlAndEfMigration` **PASS** | **RESOLVED** |
| **F5-02** | **HIGH** | `/convert` on `PartiallyInvoiced` BL triggered legacy ghost check and wrote inverted relationship | Real PG15 **Probe A PASS** (`HTTP=200`, `qtyInv=10.0000`, `status=FullyInvoiced`, `inverted=0`, `canonical=2`) + xUnit `F5_02_ConvertEndpoint_PartiallyInvoicedBl_InvoicesRemainingQuantityWithCanonicalLinksOnly` **PASS** | **RESOLVED** |
| **F5-03** | **MEDIUM** | `PUT /api/Document/{id}` on allocated customer invoice crashed with PG `23503` FK violation | Real PG15 **Probe B PASS** (`HTTP=409`, `INVOICE_ALLOCATED_FROM_BL_IMMUTABLE`, zero `23503` errors) + xUnit `F5_03_UpdateEndpoint_BlocksAllocatedCustomerInvoiceWith409_PreservesUnallocatedAndSupplier` **PASS** | **RESOLVED** |
| **F5-04** | **MEDIUM** | `FOR UPDATE` lacked `ORDER BY id` (potential `40P01` deadlock on overlapping multi-BLs) | Real PG15 **F5-04 Stress Test PASS** (`6/6` `200 OK` across reversed-order overlapping waves `[1020,1021]` vs `[1021,1020]`, `0` deadlocks, `l20=6.0000`, `l21=6.0000`) + PG15 SQL log (`26` `ORDER BY id FOR UPDATE` locks) | **RESOLVED** |
| **F5-05** | **MEDIUM** | Split transaction between invoice creation & ledger/balance sync; unlocked reversal | Real PG15 **F5-05 A/B/C/D PASS** (`4/4` failure injections rolled back with exact `before == after` snapshots) + PG15 `ORDER BY id FOR UPDATE` confirmed on `DeleteSoft` reversal + xUnit `F5_05_...` **PASS** | **RESOLVED** |
| **F5-06** | **LOW** | Frontend combined discount midpoint rounded `8.33%` vs C# `8.34%` | Vitest **29 / 29 PASS** (`3% + 5.5% = 8.34%`, `5% + 5.5% = 10.23%`, `0%`, `100%`) matching `InvoiceCalculationEngine` | **RESOLVED** |

---

## 2. Real PostgreSQL 15 Staging Verification Results (`FAILURES: 0`)

An isolated `postgres:15-alpine` instance (`log_statement=all`, `log_lock_waits=on`, `deadlock_timeout=100ms`) was provisioned with multi-tenant schemas (`public`, `tenant_socobois`, `tenant_piqbit`) and historical pre-Phase-C data.

### 2.1 Remediated Migration `v0.48` Double-Execution Audit
- **Script:** [`wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql)
- **SHA-256:** `a3fc92159c4768cfaf1a5a7e5e6bab864f351a6d04076df82b3507584cbff26d`
- **Run #1 (Pre-Phase-C state):** Backfilled `tenant_piqbit (1, 1)` and `tenant_socobois (1, 1)` cleanly (`EXIT 0`).
- **Run #2 (Idempotency check):** `(0, 0)` across all schemas (`EXIT 0`).
- **Run #3 (Probe C — Post-Phase-C mixed BL re-run):** Non-invoiceable excluded line `10007` remained **`0.0000 -> 0.0000`**, while historical pre-Phase-C BL line `9001` remained **`10.0000 -> 10.0000`** (**PASS**).

### 2.2 Concurrency, Deadlock-Freedom & Failure-Injection Execution Transcript
All scenarios executed against real `WoodAppContext` + Npgsql + `DocumentController` + `InvoicingService` + `AccountService` + `BalanceService`:

| Suite / Scenario | Verification Target | Real PG15 Outcome |
| :--- | :--- | :--- |
| **Scenario 1** | Parallel same BL, same line, same quantity (`10 + 10` on qty `10`) | **PASS** — `Statuses=[409, 200]`, `allocCount=1`, `sumQty=10.0000`, `status=FullyInvoiced` |
| **Scenario 2** | Parallel same line, overlapping partial quantities (`7 + 6 > 10`) | **PASS** — `Statuses=[409, 200]`, `qtyInv=6.0000` (never over-invoiced) |
| **Scenario 3** | Parallel distinct BLs & cross-tenant (`tenant_socobois` + `tenant_piqbit`) | **PASS** — `Statuses=[200, 200, 200]` |
| **F5-04 Stress Test** | 6 concurrent overlapping multi-BL pairs in reversed lock order (`[1020,1021]` vs `[1021,1020]`) | **PASS** — `Statuses=[200,200,200,200,200,200]`, `l20=6.0000`, `l21=6.0000`, **`0` deadlocks** |
| **F5-05A** | Controlled failure before ledger sync | **PASS** — `HTTP=500`, `before=(10, 0, 0.0000, 13, 9525)` == `after=(10, 0, 0.0000, 13, 9525)` |
| **F5-05B** | Controlled failure during `SyncLedgerForInvoiceAsync` | **PASS** — `HTTP=500`, `before=(10, 0, 0.0000, 13, 9525)` == `after=(10, 0, 0.0000, 13, 9525)` (zero orphan invoice/alloc) |
| **F5-05C** | Controlled failure during `UpdateCustomerBalanceAsync` | **PASS** — `HTTP=500`, `before=(10, 0, 0.0000, 13, 9525)` == `after=(10, 0, 0.0000, 13, 9525)` (ledger rolled back too) |
| **F5-05D** | Controlled failure during `DeleteSoft` reversal | **PASS** — `HTTP=500`, `before=(11, 1, 4.0000, 14, 10716)` == `after=(11, 1, 4.0000, 14, 10716)` (invoice & allocations preserved) |
| **Scenario 5 + Q2** | Paid invoice delete blocked (`409`), unpaid reversal with BL lock (`200`), BL restored, re-invoice `10/10` | **PASS** — `409 INVOICE_HAS_ACTIVE_PAYMENTS` → `200 OK` → `status=NotInvoiced, qtyInv=0, ledger=1190` → `FC-26-012` (`1191 DT`) |
| **Financial D1–D7** | Mixed BL remainder, D7 transfer guard, C-03b synthetic payment cap, `ResyncAllLedgerAsync` parity | **PASS** — `p8101Doc=1006`, `synthAmt=1190`, live vs resync variance **`0.000 DT`** (`1006: 1190.000/1190.000`, `1007: 2380/2380`) |
| **Probe A (F5-02)** | `POST /api/Document/{id}/convert` on `PartiallyInvoiced` BL | **PASS** — `HTTP=200`, `qtyInv=10.0000`, `status=FullyInvoiced`, `inverted=0`, `canonical=2` |
| **Probe B (F5-03)** | `PUT /api/Document/{id}` on BL-allocated customer invoice | **PASS** — `HTTP=409`, `INVOICE_ALLOCATED_FROM_BL_IMMUTABLE` |
| **Probe C (F5-01)** | Re-execute `v0.48` after Phase C mixed-BL invoicing | **PASS** — `nonInvLine10007: 0.0000->0.0000`, `histLine9001: 10.0000->10.0000` |

### 2.3 PostgreSQL 15 Server Log Audit
Direct inspection of `acya-gate5-pg15-staging` server logs confirmed:
- **`SELECT id FROM "tenant_*".tbl_document WHERE id = ANY($1) ORDER BY id FOR UPDATE`:** Executed **26 times** across both invoice creation and `DeleteSoft` reversal, with real `ShareLock` contention serialization (`process 139 still waiting for ShareLock on transaction 1198 ... acquired ShareLock after 973.633 ms`).
- **PostgreSQL Deadlocks (`40P01`):** **`0`**.
- **PostgreSQL Execution Errors (`ERROR:`):** **`0`** (the 3 log occurrences of `fk_tbl_invoice_bl_line_allocation_invoice_line` were strictly the initial `CREATE TABLE` DDL statements across `public`, `tenant_socobois`, and `tenant_piqbit`).
- **Explicit PostgreSQL `ROLLBACK` Statements:** **8** (covering conflict rollbacks + all 4 failure-injection scenarios A/B/C/D).

---

## 3. Automated Validation Suites

| Suite | Command / Environment | Result |
| :--- | :--- | :--- |
| **Backend xUnit** | `dotnet test tests/ms.webapp.api.acya.tests.csproj --verbosity minimal` | **PASS — 509 / 509 passed, 0 failed, 0 skipped** (`7 s`) |
| **Frontend Vitest** | Isolated Docker `node:20-alpine` (`:ro` mount) `npx vitest run` | **PASS — 4 / 4 files, 29 / 29 tests passed** (`10.33 s`) |
| **Frontend TypeScript** | `npx tsc --noEmit` | **PASS — 0 errors** |
| **Frontend ESLint** | `npx eslint` on all touched Phase C & GATE 5 files | **PASS — 0 errors, 0 warnings** |
| **Frontend Production Build** | `docker build --target builder` (Next.js 16.4.6; temporary tag deleted) | **PASS — 54 / 54 pages built cleanly** |

---

## 4. Production Safety & Baseline Integrity Verification

- **Git Production Baseline:** `main == origin/main == 2bcd9c5ae686e18cfbee4de66f567e5605fe57a3` (**100% untouched**).
- **Production Containers:** All 9 live containers (`elance-app-ui`, `elance-app-api`, `admin-elance-front`, `admin-elance-back`, `8cdff3364501_wood-app-postgres`, `postgres-n8n`, `n8n`, `acya-restore-test-pg`, `acya-restore-n8n-pg`) verified running & completely untouched.
- **Staging Container Cleanup:** Ephemeral `acya-gate5-pg15-staging` was destroyed immediately after verification (`docker rm -f acya-gate5-pg15-staging`).
- **Production Database & `v0.48`:** Zero production DB writes; `v0.48` has **NOT** been executed on production.
- **Dependencies & Rollback Images:** `package-lock.json` untouched; all pre-existing rollback images preserved.

---

## 5. Final GATE 5 Verdict

### **`PASS — READY FOR GATE 6 REVIEW`**

All 6 targeted findings (`F5-01` through `F5-06`) from GATE 5 have been surgically remediated, covered by automated regression tests, and independently re-verified on real PostgreSQL 15 with `0` failures, `0` deadlocks, `4/4` proven atomic rollbacks, and `0.000 DT` financial ledger variance. Phase C on branch `feat/phase-c-invoicing-kickoff` is cleared to advance to **GATE 6 production deployment review** (production deployment remains unauthorized until explicit GATE 6 approval).
