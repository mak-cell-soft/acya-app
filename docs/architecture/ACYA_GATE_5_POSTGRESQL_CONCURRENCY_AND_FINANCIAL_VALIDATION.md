# ACYA / Élancé — GATE 5
## Real PostgreSQL 15 Concurrency & Financial Integrity Validation Report

**Audit Date (UTC):** 2026-12-08  
**Audited Branch & Commit:** `feat/phase-c-invoicing-kickoff @ 1a31af0767c21dd1b07fde2e19025cb889dcea23`  
**Production Baseline (Untouched):** `main == origin/main == 2bcd9c5ae686e18cfbee4de66f567e5605fe57a3`  
**Verdict (GATE 5C + 5D):** **CORE CONCURRENCY & FINANCIAL RECONCILIATION PASSED — 3 ADVERSARIAL PROBE DEFECTS CONFIRMED ON REAL POSTGRESQL 15 (`F5-01`, `F5-02`, `F5-03`)**

---

## 1. Dedicated Isolated Staging PostgreSQL 15 Environment

> **Strict Production Isolation Verified:** Production PostgreSQL (`8cdff3364501_wood-app-postgres`), live application containers (`elance-app-api`, `elance-app-ui`, `admin-elance-back`, `admin-elance-front`), and rollback images (`pre-phase-a1-20261208`, `pre-phase-a-20261208`) were NEVER contacted, modified, or restarted.

| Parameter | Verified Value |
| :--- | :--- |
| Staging Container | `acya-gate5-pg15-staging` (ephemeral, removed immediately after tests) |
| Image | `postgres:15-alpine` (`9943612906a8`) |
| Exact PostgreSQL Version | `PostgreSQL 15.18 on x86_64-pc-linux-musl, compiled by gcc (Alpine 15.2.0) 15.2.0, 64-bit` |
| Transaction Isolation Level | `read committed` (`SHOW default_transaction_isolation;`) |
| Network Binding | `127.0.0.1:55489 -> 5432/tcp` (localhost-only, zero shared volumes/networks with production) |
| PostgreSQL Telemetry | `log_statement=all`, `log_lock_waits=on`, `deadlock_timeout=100ms` |
| Schemas Provisioned | `public`, `tenant_socobois`, `tenant_piqbit` — initialized from **exact pre-v0.48 production baseline** (`git show main:wood-app.api/db/FullDb_Migration/full_migration.sql`) |
| Harness Location | Ephemeral scratch runner (`Gate5PgRunner`) referencing compiled `ms.webapp.api.acya.dll` + real `Npgsql` (zero repo modifications) |

---

## 2. Migration `v0.48` Validation on Real PostgreSQL 15 (GATE 5B)

### 2.1 Pre-Phase C Upgrade & Idempotency Execution

Before running `v0.48`, one pre-Phase C historical invoiced BL (`id = 900`, `docnumber = BL-HIST-001`, `type = 5`, `isinvoiced = true`, line `9001` qty `10.0000`) was seeded into both `tenant_socobois` and `tenant_piqbit`.

**Execution #1 (`v0.48/01_partial_merchandise_invoicing.sql`):**
```text
NOTICE:  [v0.48] Schema=public | APPLIED (backfilled_bl_docs=0, backfilled_bl_lines=0)
NOTICE:  [v0.48] Schema=tenant_piqbit | APPLIED (backfilled_bl_docs=1, backfilled_bl_lines=1)
NOTICE:  [v0.48] Schema=tenant_socobois | APPLIED (backfilled_bl_docs=1, backfilled_bl_lines=1)
```

**Execution #2 (Pre-Phase C Idempotency Re-Run):**
```text
NOTICE:  [v0.48] Schema=public | APPLIED (backfilled_bl_docs=0, backfilled_bl_lines=0)
NOTICE:  [v0.48] Schema=tenant_piqbit | APPLIED (backfilled_bl_docs=0, backfilled_bl_lines=0)
NOTICE:  [v0.48] Schema=tenant_socobois | APPLIED (backfilled_bl_docs=0, backfilled_bl_lines=0)
```

**Verified Schema Objects (`pg_indexes` & `pg_constraint`):**
- `tbl_document.invoicing_status`: `integer NOT NULL DEFAULT 0`; historical BL `900` backfilled to `2` (`FullyInvoiced`).
- `tbl_document_merchandise.quantity_invoiced`: `numeric(19,4) NOT NULL DEFAULT 0`; historical line `9001` backfilled to `10.0000`.
- `tbl_invoice_bl_line_allocation`:
  - `PK_tbl_invoice_bl_line_allocation` (`PRIMARY KEY (id)`)
  - `chk_tbl_invoice_bl_line_allocation_qty_positive` (`CHECK ((invoiced_quantity > (0)::numeric))`)
  - 4 Foreign Keys (`invoice_document_id`, `invoice_line_id`, `source_bl_document_id`, `source_bl_line_id`), all **`ON DELETE RESTRICT`**
  - 3 Partial Active Indexes across all 3 schemas (`WHERE (is_deleted = false)`):
    - `idx_tbl_invoice_bl_line_allocation_source_line_active`
    - `idx_tbl_invoice_bl_line_allocation_source_bl_active`
    - `idx_tbl_invoice_bl_line_allocation_invoice_active`

### 2.2 Confirmed Migration Defect — Finding `F5-01` (HIGH) — Post-Phase C Re-Run Corruption

After Phase C created an invoice (`FC-26-007`) for the mixed BL `1006` (`BL-FIN-MIX`, line `10006` invoicible qty `10` + line `10007` non-invoicible qty `5`), `BL-FIN-MIX` legitimately transitioned to `isinvoiced = TRUE`, `invoicing_status = 2`, while excluded non-invoicible line `10007` remained at `quantity_invoiced = 0.0000`.

Re-running `v0.48/01_partial_merchandise_invoicing.sql` at that point produced:
```text
[PROBE C - Re-run v0.48 after Phase C mixed BL 1006] Non-invoicible line 10007 qty_invoiced BEFORE=0.0000, AFTER=5.0000
```
**Root Cause:** Lines 109–117 of [`01_partial_merchandise_invoicing.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql#L109-L117) (and EF migration [`20261208150000_AddPartialMerchandiseInvoicingFoundation.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/20261208150000_AddPartialMerchandiseInvoicingFoundation.cs#L90-L98)) lack `AND NOT EXISTS (SELECT 1 FROM %I.tbl_invoice_bl_line_allocation a WHERE a.source_bl_document_id = d.id)`. Re-running `v0.48` after Phase C goes live corrupts `quantity_invoiced` on excluded non-invoiceable lines of Phase C mixed BLs (which also distorts `ReportService` uninvoiced BL quantities!).

---

## 3. GATE 5C — Real PostgreSQL 15 Concurrency Test Results

All 5 mandatory concurrency scenarios executed against `acya-gate5-pg15-staging` using genuine parallel `Task.WhenAll` execution across independent `WoodAppContext` + `Npgsql` pooled connections synchronized with a `TaskCompletionSource` barrier.

### 3.1 Captured Real PostgreSQL 15 Lock & Transaction Telemetry
```text
2026-12-08 16:08:48.845 UTC [219] LOG:  execute <unnamed>: SELECT id FROM "tenant_socobois".tbl_document WHERE id = ANY($1) FOR UPDATE
2026-12-08 16:08:48.850 UTC [221] LOG:  execute <unnamed>: SELECT id FROM "tenant_socobois".tbl_document WHERE id = ANY($1) FOR UPDATE
2026-12-08 16:08:48.951 UTC [221] LOG:  process 221 still waiting for ShareLock on transaction 1275 after 100.153 ms
2026-12-08 16:08:48.951 UTC [221] STATEMENT:  SELECT id FROM "tenant_socobois".tbl_document WHERE id = ANY($1) FOR UPDATE
2026-12-08 16:08:49.340 UTC [219] LOG:  execute <unnamed>: SELECT pg_advisory_xact_lock($1)
2026-12-08 16:08:49.595 UTC [221] LOG:  process 221 acquired ShareLock on transaction 1275 after 744.222 ms
2026-12-08 16:08:49.595 UTC [221] STATEMENT:  SELECT id FROM "tenant_socobois".tbl_document WHERE id = ANY($1) FOR UPDATE
2026-12-08 16:08:49.621 UTC [221] LOG:  statement: ROLLBACK
```
**Proof:** Process `[221]` genuinely blocked on PostgreSQL row-level `FOR UPDATE` (`ShareLock on transaction 1275`) for `744.222 ms` until Process `[219]` committed `FC-26-001`, then reloaded active allocations, detected `remainingQuantity = 0`, rolled back cleanly, and returned HTTP `409 OVER_INVOICING_OR_ALREADY_INVOICED`.

### 3.2 Concurrency Scenario Matrix

| Scenario | Execution Details | HTTP Results | Final PG15 DB State | Verdict |
| :--- | :--- | :--- | :--- | :---: |
| **Scenario 1:** Same line (`10001`), same qty (`10` vs `10`) | 2 parallel Npgsql txns on `BL-CONC-1` (`id=1001`) | `Req A: 200 OK (FC-26-001)`<br/>`Req B: 409 OVER_INVOICING_OR_ALREADY_INVOICED (remainingQuantity=0)` | 1 allocation (`qty=10.0000`, `ttc=1190.0000`), `dm.quantity_invoiced=10.0000`, `invoicing_status=2 (FullyInvoiced)` | **PASS** |
| **Scenario 2:** Same line (`10002`), `7` vs `6` (`13 > 10`) | 2 parallel Npgsql txns on `BL-CONC-2` (`id=1002`) | `Req(7): 200 OK (FC-26-002)`<br/>`Req(6): 409 OVER_INVOICING_OR_ALREADY_INVOICED (remainingQuantity=3.0000)` | 1 allocation (`qty=7.0000`, `ttc=833.0000`), `dm.quantity_invoiced=7.0000`, `invoicing_status=1 (PartiallyInvoiced)` | **PASS** |
| **Scenario 3:** Different BLs + Cross-tenant concurrently | 3 parallel Npgsql txns (`socobois` `1003` & `1004`, `piqbit` `1003`) | All 3 returned `200 OK` (`socobois`: `FC-26-003`, `FC-26-004`; `piqbit`: `FC-26-001`) | Distinct sequential docnumbers per tenant; zero cross-tenant lock contention | **PASS** |
| **Scenario 4:** Controlled mid-transaction failure | Forced `InvalidOperationException` after row lock on `BL-ROLLBACK-4` (`id=1005`) | `StatusCode=500 (INVOICE_CREATION_FAILED)` | `ROLLBACK` executed; `invDelta=0`, `allocDelta=0`, `dm.quantity_invoiced=0.0000`, `ledger=1190.000 DT` unchanged | **PASS** |
| **Scenario 5:** Partial invoice → Q2 paid block → Soft-delete → Re-invoice | `BL-ROLLBACK-4` (`id=1005`): 4/10 invoiced (`FC-26-005`), valid payment (`200 DT`) blocked `409`, soft-deleted valid + added `BOUNCED` cheque → `DeleteSoft` succeeded `200`, then re-invoiced `10/10` (`FC-26-006`) | `FC-26-005: 200` → Paid `DeleteSoft: 409` → Unpaid/bounced `DeleteSoft: 200` → Re-invoice `10/10: 200 (FC-26-006)` | Allocation `id=5` marked `is_deleted=t`, BL restored to `NotInvoiced` / `1190.000 DT`, then re-invoiced cleanly (`id=6`, `10.0000`) | **PASS** |

---

## 4. GATE 5D — Financial Integrity Reconciliation Tables (Real PG15 + xUnit)

### 4.1 D1 — BL Remaining Receivable (§7.2 `BL_Uninvoiced_Gross_TTC`)

**Case: Mixed BL `BL-FIN-MIX` (`id=1006`, Customer Alpha `id=10`)**
- Line `10006` (Invoicible): `10 × 100.000 HT @ 19% TVA` = `1,190.000 TTC`
- Line `10007` (Non-invoicible): `5 × 200.000 HT @ 19% TVA` = `1,190.000 TTC`
- Pre-existing BL payment (`id=8101`): `500.000 DT`

| Ledger Entry (Customer Alpha `id=10`) | Before Invoicing | After Phase C Invoice (`FC-26-007`) | After `ResyncAllLedgerAsync()` | Variance |
| :--- | ---: | ---: | ---: | ---: |
| `customerDeliveryNote` (`BL-FIN-MIX`, `id=1006`) Debit | `2,380.000 DT` | `1,190.000 DT` | `1,190.000 DT` | `0.000 DT` |
| `customerInvoice` (`FC-26-007`, `id=2007`, incl. `1.000` stamp) Debit | `0.000 DT` | `1,191.000 DT` | `1,191.000 DT` | `0.000 DT` |
| `Payment` (`id=8101`, retained on BL per Decision D7) Credit | `-500.000 DT` | `-500.000 DT` | `-500.000 DT` | `0.000 DT` |
| **Net Customer Receivable (BL + Inv − Payment)** | **`1,880.000 DT`** | **`1,881.000 DT`** *(+`1.000` stamp)* | **`1,881.000 DT`** | **`0.000 DT`** |

### 4.2 D2 — Payment Transfer Guard (Decision D7)

| Scenario | BL Payment Before | BL Payment `DocumentId` After | Invoice `BillingStatus` | Verified |
| :--- | :---: | :---: | :---: | :---: |
| Mixed BL `1006` (`10006` invoiced, `10007` excluded non-invoicible) | `BL 1006` (`500 DT`) | **`BL 1006` (STAYED ON BL)** | `NotBilled` | **PASS (PG15 + xUnit)** |
| Partial BL (`3/10` invoiced) | `BL` | **STAYED ON BL** | `NotBilled` | **PASS (xUnit)** |
| Single 100% Full BL (`10/10` all invoicible, no prior allocations) | `BL 1075` (`1,191 DT`) | **TRANSFERRED to Invoice** | `Billed` | **PASS (xUnit)** |

### 4.3 D3 — Cross-Customer Grouped Invoicing & Decision C-03b Cap

**Case: Cross-Customer Daily Grouped Invoice (`BL-FIN-CROSS`, `id=1007`, Customer Alpha `id=10` → Grouped Invoice `FC-26-008` for Customer Beta `id=11`)**
- BL `1007` total: `2,380.000 TTC` (`1,190.000` invoicible + `1,190.000` non-invoicible), fully paid on BL by Customer Alpha (`2,380.000 DT`, Payment `8102`).
- Grouped invoice `FC-26-008` allocates only `1,190.000 TTC` (+ `1.000` stamp = `1,191.000 TTC`).

| Metric | Expected (Decision C-03b) | Observed (Real PG15) | After `ResyncAllLedgerAsync()` | Verdict |
| :--- | ---: | ---: | ---: | :---: |
| Synthetic `'Règlement Facture Groupée'` on `FC-26-008` (Customer Beta) | `min(2380, 1190) = 1,190.000 DT` | `1,190.000 DT` | `1,190.000 DT` | **PASS** |
| Original Customer Alpha BL `1007` Ledger Debit | `2,380.000 DT` *(untouched)* | `2,380.000 DT` | `2,380.000 DT` | **PASS** |
| Original Customer Alpha Payment `8102` | `2,380.000 DT` *(untouched)* | `2,380.000 DT` | `2,380.000 DT` | **PASS** |

### 4.4 D4–D7 Verification Summary

- **D4 (Paid Invoice Soft-Delete — Q2):** Verified on real PG15: active valid payment (`200 DT`) blocked with HTTP `409 INVOICE_HAS_ACTIVE_PAYMENTS`; soft-deleted valid payment + `BOUNCED` cheque instrument permitted `DeleteSoft` (`200 OK`) and cleanly restored allocations, BL status, and BL ledger debit (`714.000 -> 1,190.000 DT`).
- **D5 (Multi-Rate VAT, Line/Grouped Discounts, TransportFee 19%, 3-Decimal TND):** Verified in `MultiRateVatAndGroupedDiscount_HeaderEqualsSumOfLinesPlusStamp` and `invoice-math.vitest.ts`. One low-severity preview rounding midpoint difference (`F5-06`) identified on exact `.5` combined discount percentages (backend remains authoritative).
- **D6 (Reports — Zero Double-Counting):** Verified in `ReportService_PartiallyInvoicedBl_ZeroDoubleCountingBetweenBlAndInvoice` (`6` uninvoiced BL + `4` invoiced = `10` total, zero double-count).
- **D7 (Supplier Workflow Isolation — D4):** Verified in `SupplierInvoice_CreateInvoice_RemainsUnaffectedByIsInvoicibleAndDailyCeiling` (supplier invoices bypass both `IsInvoicible` and customer daily ceiling).

---

## 5. Additional Real PostgreSQL 15 Adversarial Probes

| Probe | Target | Observed on Real PG15 | Finding Reference |
| :--- | :--- | :--- | :---: |
| **Probe A** | `POST /api/Document/1008/convert` on partially invoiced BL (`4/10`) with `supplierReference = "BL-PROBE-CONV"` | Returned `HTTP 200 "Conversion relationship restored."`, injected inverted `(Parent=1008, Child=2009)` relationship, left `qty_invoiced = 4.0000` (did NOT invoice remaining `6/10`) | **`F5-02` (HIGH)** |
| **Probe B** | `PUT /api/Document/2007` on Phase C allocated invoice | Crashed with PostgreSQL FK violation `fk_tbl_invoice_bl_line_allocation_invoice_line` (`23503`), returned unhandled `HTTP 500` | **`F5-03` (MEDIUM)** |
| **Probe C** | Re-running `v0.48/01_partial_merchandise_invoicing.sql` after Phase C mixed BL `1006` | Corrupted non-invoicible line `10007`: `quantity_invoiced` changed `0.0000 -> 5.0000` | **`F5-01` (HIGH)** |
| **Probe D** | `GET /api/Document/invoiceable-bls` (`daily`, `customer`, `single`) with Npgsql `DateTime` parameters | Passed across all 3 modes (`daily=2`, `customer=2`, `single=1`) | **PASS** |

---

## 6. Staging Teardown Verification

- `sudo -n docker rm -f acya-gate5-pg15-staging` succeeded (`STAGING_CONTAINER_REMOVED`).
- Confirmed all 9 pre-existing containers (`elance-app-ui`, `elance-app-api`, `8cdff3364501_wood-app-postgres`, etc.) remained uninterrupted with unchanged uptimes and zero production impact.
