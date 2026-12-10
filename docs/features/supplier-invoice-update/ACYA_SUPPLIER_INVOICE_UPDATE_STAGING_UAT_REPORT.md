# ACYA — Supplier Invoice Update
## Wave 3 — Staging UAT & Functional Validation Report

- **Date (UTC):** `2026-12-10`
- **Host Inspected:** `vps-1d2bffb5` (`/home/ubuntu/acya-app`)
- **Target Scope:** Isolated **STAGING** clone of `tenant_socobois` / Invoice `FF-26-003`
- **Outcome:** **BLOCKED AT PHASE 1 PREFLIGHT — NO ISOLATED STAGING ENVIRONMENT ACCESSIBLE**
- **Production Integrity:** **100% PRESERVED** (Zero production DB reads/writes, zero container restarts, zero deployments, zero source changes)

---

## 1. Phase 1 — Staging Preflight Result (HARD STOP)

Wave 3 requires confirming that the target environment is **STAGING** and that the database is an **isolated clone of `tenant_socobois`** before executing any UAT steps.

Preflight inspection established the following hard blockers:

| # | Preflight Requirement | Observed Reality | Status |
| :-: | :--- | :--- | :---: |
| 1 | Confirm environment is **STAGING** | Host `vps-1d2bffb5` is the **production VPS** (no staging compose file, staging URL, or staging configuration exists in `docker-compose.yml`, `.github/`, or `docs/deployment/`). | **BLOCKED (STOP CONDITION)** |
| 2 | Confirm DB is an isolated clone of `tenant_socobois` | No isolated staging PostgreSQL instance or staging clone of `tenant_socobois` is configured or accessible from this session. | **BLOCKED (STOP CONDITION)** |
| 3 | Docker / CI runtime execution | `/var/run/docker.sock` returns `permission denied` for user `ubuntu`; cannot build or launch isolated Docker containers from this session. | **BLOCKED** |
| 4 | Frontend `npm run build` in sandbox | `next/font/google` (`DM Sans` in `src/app/layout.tsx`) requires outbound access to `fonts.googleapis.com`, which is blocked in this offline sandbox. | **BLOCKED** |
| 5 | Live browser UAT & screenshots | No staging UI URL or browser runtime is accessible against a staging clone of `socobois`. | **BLOCKED** |

Per the Wave 3 Strict Stop Conditions (*"Confirm the environment is staging. Confirm the database is an isolated clone of tenant_socobois. Do not execute the correction against production"*), execution was **immediately halted** before touching any database or running any mutation.

---

## 2. Phase 2 — Repository Node / Docker / CI Runtime Verification

Verified from repository configuration files (read-only):

- **Dockerfile ([`elance-app.ui/Dockerfile`](file:///home/ubuntu/acya-app/elance-app.ui/Dockerfile#L2)):** `FROM node:20-alpine AS builder` and `FROM node:20-alpine AS runner`.
- **CI Workflow ([`.github/workflows/ci-pr.yml`](file:///home/ubuntu/acya-app/.github/workflows/ci-pr.yml#L23)):** `node-version: "20"`.
- **Current Host Node Runtime:** `v20.18.1` (`/usr/bin/node`).
- **Root Cause of Local `jsdom@29` Test Failure:** Pre-existing `elance-app.ui/package.json` dependencies (`vitest@4.1.5`, `jsdom@29.1.0`, `@vitejs/plugin-react@6.0.1`) rely on unflagged `require(esm)`, which was stabilized in **Node `20.19.0+` / Node `22.12+`**.
  - On host `v20.18.1`, running `npm test` fails with `ERR_REQUIRE_ESM` (and `RangeError: Maximum call stack size exceeded` under `--experimental-require-module`).
  - In Docker `node:20-alpine` (which pulls latest Node 20.x $\ge$ `20.19.x`) or GitHub Actions `node-version: "20"`, `require(esm)` is natively enabled.
- **Checks Already Verified Passing Locally (Wave 2):**
  - `npx tsc --noEmit`: **0 errors**
  - `npx eslint` (all Wave 2 files): **0 errors, 0 warnings**
  - Vitest domain & fixed-point math (`supplier-invoice-edit.vitest.ts` + `invoice-math.vitest.ts`): **11/11 passed**
  - Backend Wave 1 + regression tests (`dotnet test`): **62/62 passed**

---

## 3. Phases 3–6 — Functional, Accounting, Stock & Profitability UAT Status

**Not Executed** (blocked by absence of an isolated staging environment / staging clone of `tenant_socobois`).

Once an isolated staging environment is provisioned, execute the 16-step UAT procedure defined in [ACYA_SUPPLIER_INVOICE_UPDATE_WAVE_2_REPORT.md](./ACYA_SUPPLIER_INVOICE_UPDATE_WAVE_2_REPORT.md#L79-L100) and capture before/after SQL snapshots against `tenant_socobois` (staging clone):

```sql
-- 1. Before/After Invoice Header & Lines
SELECT id, docnumber, supplierreference, counterpartid, salessiteid,
       totalcostpriceht, totalcostdiscount, totalcosttva, totalcostpricettc,
       total_credit_notes, taxeid, withholdingtax, holdingtaxid,
       docstatus, billingstatus, isinvoiced, isdeleted, updatedate
FROM tenant_socobois.tbl_document
WHERE docnumber = 'FF-26-003';

SELECT dm.id, dm.merchandiseid, m.articleid, a.reference, dm.line_type,
       dm.quantity, dm.unitprice_ht, dm.cost_ht, dm.discount_percentage,
       dm.cost_net_ht, dm.tva_value, dm.cost_ttc
FROM tenant_socobois.tbl_document_merchandise dm
LEFT JOIN tenant_socobois.tbl_merchandise m ON m.id = dm.merchandiseid
LEFT JOIN tenant_socobois.tbl_article a ON a.id = m.articleid
WHERE dm.documentid = (SELECT id FROM tenant_socobois.tbl_document WHERE docnumber = 'FF-26-003');

-- 2. Payments (must remain 100% unchanged)
SELECT id, documentid, customerid, amount, paymentdate, paymentmethod, isdeleted, updatedat
FROM tenant_socobois.tbl_payments
WHERE documentid = (SELECT id FROM tenant_socobois.tbl_document WHERE docnumber = 'FF-26-003');

-- 3. Supplier Ledger & Persistent Balance
SELECT id, counterpartid, type, relatedid, debit, credit, transactiondate, description
FROM tenant_socobois.tbl_account_ledger
WHERE relatedid = (SELECT id FROM tenant_socobois.tbl_document WHERE docnumber = 'FF-26-003')
  AND type = 'supplierInvoice';

SELECT id, nature, name, value
FROM tenant_socobois.tbl_appvariable
WHERE nature = 'supplierBalance'
  AND name LIKE (SELECT counterpartid::text || '|%' FROM tenant_socobois.tbl_document WHERE docnumber = 'FF-26-003');

-- 4. Stock Quantities & Timestamps (must remain 100% unchanged on price-only edit)
SELECT s.id, s.idmerchandise, s.idsite, s.quantity, s.updatedate
FROM tenant_socobois.tbl_stock s
WHERE s.idmerchandise IN (
    SELECT merchandiseid FROM tenant_socobois.tbl_document_merchandise
    WHERE documentid = (SELECT id FROM tenant_socobois.tbl_document WHERE docnumber = 'FF-26-003')
      AND merchandiseid IS NOT NULL
);

-- 5. Purchase Price History & Article LastPurchasePriceTTC
SELECT id, idarticle, idcounterpart, pricevalue, transactiondate, iddocument, docnumber
FROM tenant_socobois.tbl_purchase_price_history
WHERE iddocument = (SELECT id FROM tenant_socobois.tbl_document WHERE docnumber = 'FF-26-003');

SELECT id, reference, lastpurchaseprice_ttc
FROM tenant_socobois.tbl_article
WHERE id IN (
    SELECT m.articleid FROM tenant_socobois.tbl_document_merchandise dm
    JOIN tenant_socobois.tbl_merchandise m ON m.id = dm.merchandiseid
    WHERE dm.documentid = (SELECT id FROM tenant_socobois.tbl_document WHERE docnumber = 'FF-26-003')
);

-- 6. AuditLogs
SELECT "Id", "UserId", "UserName", "Action", "TableName", "Timestamp", "KeyValues", "OldValues", "NewValues"
FROM tenant_socobois."AuditLogs"
WHERE "Action" = 'UpdateSupplierInvoice'
ORDER BY "Timestamp" DESC
LIMIT 5;
```

---

## 4. Phase 7 — Concurrent Payment / Update Race & PostgreSQL Locking Strategy

Although live PostgreSQL rollback execution is blocked pending a staging DB instance, the concurrent payment/update race condition and recommended PostgreSQL locking strategy are documented below for staging/pre-production hardening:

### 4.1 Race Condition Description
Under PostgreSQL's default `READ COMMITTED` isolation level:
1. Transaction A (`PUT /api/Document/{id}` on `FF-26-003`) reads `validPaid = 12,500 DT` and validates `newNetPayable (23,801 DT) >= 12,500 DT`.
2. Simultaneously, Transaction B (`POST /api/Payments` on `FF-26-003`) reads `oldNetPayable = 120,463.208 DT`, validates a new `20,000 DT` payment (`12,500 + 20,000 <= 120,463.208`), and commits (`totalPaid = 32,500 DT`).
3. Transaction A commits `newNetPayable = 23,801 DT`, leaving `validPaid (32,500 DT) > netPayable (23,801 DT)` (silent overpayment).

### 4.2 Recommended PostgreSQL Locking Strategy
Acquire a **pessimistic row-level lock (`SELECT ... FOR UPDATE`)** on the target `tbl_document` row at the start of the DB transaction in **both** `DocumentController.Update` and `PaymentService.CreateAsync` / `UpdateAsync`:

```csharp
// Executed inside BeginTransactionAsync() on PostgreSQL (Npgsql):
await _context.Database.ExecuteSqlInterpolatedAsync(
    $"SELECT id FROM \"{schemaName}\".tbl_document WHERE id = {id} FOR UPDATE");
```

- **Why this works:** Both `PUT /api/Document/{id}` and `POST /api/Payments` serialize cleanly on the single invoice row (`tbl_document.id`) without table-level locks or deadlocks (single-row lock ordering).
- **Guard for EF Core InMemory tests:** Execute `FOR UPDATE` only when `_context.Database.IsRelational()`.
- **Multi-tenant safety:** Always resolve `schemaName` from `WoodAppContext.SchemaName` validated against `^[a-z0-9_]+$` (never from user input).

---

## 5. Production Readiness Assessment & Required Next Actions

- **Conclusion:** **STAGING UAT BLOCKED (NOT YET EXECUTED)** — Production deployment must remain **HOLD / NOT AUTHORIZED** until an isolated staging environment is available to complete Phases 1–7.
- **Required Unblocking Actions from Operator / Infrastructure:**
  1. Provision or provide access to an **isolated staging environment** containing a cloned `tenant_socobois` PostgreSQL database (never production).
  2. Provide a staging runner/CI environment with **Node `20.19+` / `22+`** (or Docker build permissions) and outbound access to `fonts.googleapis.com` to execute `npm test` (including `jsdom@29` component tests) and `npm run build`.
  3. Re-run Wave 3 Phases 1–7 against the staging clone of `socobois`, attach live before/after snapshots and UI screenshots, and obtain explicit production deployment approval.
