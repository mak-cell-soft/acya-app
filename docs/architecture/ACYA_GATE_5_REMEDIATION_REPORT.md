# ACYA / Élancé — GATE 5 Remediation Report
## Targeted Corrections F5-01 to F5-06 (Phase C Hierarchical Invoicing)

**Date:** 2026-12-08  
**Authorized Branch:** `feat/phase-c-invoicing-kickoff`  
**Starting Commit:** `1a31af0767c21dd1b07fde2e19025cb889dcea23`  
**Production Baseline (Untouched):** `main == origin/main == 2bcd9c5ae686e18cfbee4de66f567e5605fe57a3`  
**Scope:** Strictly scoped remediation of `F5-01` through `F5-06` (`F5-07` explicitly excluded and untouched). Development, automated testing, and isolated PostgreSQL 15 staging verification ONLY — **zero production modifications**.

---

## 1. Executive Summary & Finding Classification Matrix

| Finding ID | Severity | Summary | Files Modified | Regression Test Added | Real PG15 Staging Result | Final Status |
| :---: | :---: | :--- | :--- | :--- | :--- | :---: |
| **F5-01** | **HIGH** | Guard `v0.48` backfill `UPDATE`s against post-Phase-C re-runs overwriting excluded non-invoiceable lines on mixed BLs | [`01_partial_merchandise_invoicing.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql), [`20261208150000_AddPartialMerchandiseInvoicingFoundation.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/20261208150000_AddPartialMerchandiseInvoicingFoundation.cs) | `F5_01_MigrationV048BackfillGuard_IsPresentInSqlAndEfMigration` | **Probe C PASS** (`nonInvLine10007: 0.0000 -> 0.0000`, `histLine9001: 10.0000 -> 10.0000`) | **RESOLVED** |
| **F5-02** | **HIGH** | Move `DocumentController.Convert` `customerDeliveryNote → customerInvoice` Phase C delegation ahead of legacy ghost-document check | [`DocumentController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs) | `F5_02_ConvertEndpoint_PartiallyInvoicedBl_InvoicesRemainingQuantityWithCanonicalLinksOnly` | **Probe A PASS** (`HTTP=200`, `qtyInv=10.0000`, `status=FullyInvoiced`, `inverted=0`, `canonical=2`) | **RESOLVED** |
| **F5-03** | **MEDIUM** | Protect BL-allocated customer invoices in `DocumentController.Update` with structured HTTP `409 Conflict` (`INVOICE_ALLOCATED_FROM_BL_IMMUTABLE`) | [`DocumentController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs) | `F5_03_UpdateEndpoint_BlocksAllocatedCustomerInvoiceWith409_PreservesUnallocatedAndSupplier` | **Probe B PASS** (`HTTP=409`, `INVOICE_ALLOCATED_FROM_BL_IMMUTABLE`, zero PostgreSQL `23503` FK crashes) | **RESOLVED** |
| **F5-04** | **MEDIUM** | Enforce deterministic `ORDER BY id FOR UPDATE` in `BuildSchemaSafeDocumentRowLockSql` to eliminate multi-BL lock-order deadlocks (`40P01`) | [`InvoicingService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs), [`InvoicingFoundationTests.cs`](file:///home/ubuntu/acya-app/wood-app.api/tests/InvoicingFoundationTests.cs) | `BuildSchemaSafeDocumentRowLockSql_AllowsValidTenantAndPublicSchemas` (updated assertion) | **F5-04 Stress Test PASS** (`6/6` `200 OK` reversed-order overlapping waves, `0` deadlocks, `l20=6.0000, l21=6.0000`) | **RESOLVED** |
| **F5-05** | **MEDIUM** | Single atomic EF Core transaction for invoice creation + ledger sync + balance sync (ambient tx join); deterministic `ORDER BY id FOR UPDATE` BL locking on reversal | [`DocumentController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs), [`InvoicingService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs) | `F5_05_CreateInvoice_JoinsAmbientTransaction_AndRollsBackAtomicallyOnLedgerFailure` | **F5-05 A/B/C/D Failure Injections PASS** (4/4 complete PG15 rollbacks: exact `before == after` snapshots + locked reversal) | **RESOLVED** |
| **F5-06** | **LOW** | Fix combined discount midpoint rounding in `invoice-math.ts` using direct BigInt numerator matching C# `MidpointRounding.AwayFromZero` | [`invoice-math.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/lib/invoice-math.ts) | `F5-06: combined discount percentage matches C# MidpointRounding.AwayFromZero at exact midpoints` | Vitest **29 / 29 PASS** (`3% + 5.5% = 8.34%`, `5% + 5.5% = 10.23%`) | **RESOLVED** |
| *F5-07* | *INFO* | *Future structural refactoring* | *Not modified (explicitly excluded)* | *N/A* | *N/A* | *OUT OF SCOPE (UNTOUCHED)* |

---

## 2. Detailed Remediation Notes

### F5-01 (HIGH) — `v0.48` Migration Backfill Guard
- **Root Cause:** On post-Phase-C re-runs of `v0.48`, a mixed BL marked `isinvoiced = true` after all eligible lines were invoiced still had `quantity_invoiced = 0` on excluded non-invoiceable lines (`isinvoicible = false`). The unguarded backfill `UPDATE` matched `d.isinvoiced = true AND dm.quantity_invoiced = 0` and erroneously set `quantity_invoiced = dm.quantity` on those excluded lines.
- **Remediation:**
  - Updated [`wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql) (new SHA-256: `a3fc92159c4768cfaf1a5a7e5e6bab864f351a6d04076df82b3507584cbff26d`) and [`20261208150000_AddPartialMerchandiseInvoicingFoundation.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/20261208150000_AddPartialMerchandiseInvoicingFoundation.cs) to add two guards to both backfill `UPDATE` statements:
    1. `AND dm.quantity > 0`
    2. `AND NOT EXISTS (SELECT 1 FROM %I.tbl_invoice_bl_line_allocation a WHERE a.source_bl_document_id = d.id AND a.is_deleted = false)` (and `{schema}` in the EF migration).
- **Result:** Historical pre-Phase-C fully invoiced BLs (which have no `tbl_invoice_bl_line_allocation` rows) still backfill accurately (`10.0000`), while Phase C mixed/partial BLs with active allocations are never touched on re-execution (`0.0000 -> 0.0000`). **Status: `RESOLVED`**.

### F5-02 (HIGH) — `DocumentController.Convert` Partial BL Delegation Ordering
- **Root Cause:** In [`DocumentController.Convert`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs), the legacy ghost-document short-circuit (`ChildDocumentRelationships` check) ran before the Phase C `customerDeliveryNote → customerInvoice` delegation. For a `PartiallyInvoiced` BL that already had one invoice relationship, calling `/convert` bypassed `CreateInvoice`, cloned the full BL line instead of remaining quantity, and wrote an inverted `Parent=BL, Child=Invoice` relationship.
- **Remediation:** Moved the `if (parentDoc.Type == DocumentTypes.customerDeliveryNote && dto.TargetType == DocumentTypes.customerInvoice)` Phase C delegation block **before** the legacy ghost-document check in [`DocumentController.Convert`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs).
- **Result:** Calling `/convert` on a partially invoiced BL (`4/10` already invoiced) delegates cleanly to `CreateInvoice`, invoices only the remaining `6/10` (`qtyInv=10.0000`, `status=FullyInvoiced`), and writes strictly canonical `Parent=Invoice, Child=BL` links (`inverted=0, canonical=2`). **Status: `RESOLVED`**.

### F5-03 (MEDIUM) — Allocated Customer Invoice Immutability Guard in `PUT /api/Document/{id}`
- **Root Cause:** `DocumentController.Update` unconditionally executed `_context.DocumentMerchandises.RemoveRange(doc.DocumentMerchandises)` on customer invoices. On PostgreSQL 15, invoices referenced by `tbl_invoice_bl_line_allocation.invoice_line_id` (`ON DELETE RESTRICT`) failed with an unhandled `23503` FK exception (`HTTP 500`) instead of a structured conflict error.
- **Remediation:** Added a targeted pre-check inside [`DocumentController.Update`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs) for `doc.Type == DocumentTypes.customerInvoice`:
  ```csharp
  bool hasBlAllocations = await _context.InvoiceBlLineAllocations
      .AnyAsync(a => a.InvoiceDocumentId == doc.Id);
  if (hasBlAllocations)
  {
      return Conflict(new
      {
          code = "INVOICE_ALLOCATED_FROM_BL_IMMUTABLE",
          message = "Modification impossible : cette facture client est liée à des allocations de bons de livraison. Veuillez la supprimer (si non réglée) ou créer un avoir."
      });
  }
  ```
  Checking any allocation reference (active or soft-deleted audit history) prevents both financial drift and FK/EF tracking severance errors while keeping direct unallocated customer invoices and supplier invoices 100% editable. **Status: `RESOLVED`**.

### F5-04 (MEDIUM) — Deterministic Row-Lock Ordering (`ORDER BY id FOR UPDATE`)
- **Root Cause:** `InvoicingService.BuildSchemaSafeDocumentRowLockSql` issued `SELECT id FROM "{schemaName}".tbl_document WHERE id = ANY(@blIds) FOR UPDATE` without `ORDER BY id`, allowing concurrent multi-BL requests with overlapping BL sets to acquire PostgreSQL row locks in physical heap scan order and risk `40P01` deadlocks.
- **Remediation:** Updated [`InvoicingService.BuildSchemaSafeDocumentRowLockSql`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs) to:
  ```sql
  SELECT id FROM "{schemaName}".tbl_document WHERE id = ANY(@blIds) ORDER BY id FOR UPDATE
  ```
  and updated the corresponding SQL contract assertion in [`InvoicingFoundationTests.cs`](file:///home/ubuntu/acya-app/wood-app.api/tests/InvoicingFoundationTests.cs).
- **Result:** Verified on real PostgreSQL 15 with 6 concurrent overlapping reversed-order multi-BL requests (`[1020, 1021]` vs `[1021, 1020]`): `6/6` `200 OK`, `0` deadlocks, exact `6.0000` invoiced on each line. **Status: `RESOLVED`**.

### F5-05 (MEDIUM) — End-to-End Transactional Atomicity & Locked Invoice Reversal
- **Root Cause:**
  1. `InvoicingService.CreateCustomerInvoiceFromBlsAsync` previously committed its own transaction before `DocumentController.CreateInvoice` executed `RecordPriceHistory`, `SyncLedgerForInvoiceAsync`, and `UpdateCustomerBalanceAsync`, leaving an orphan committed invoice/allocation if ledger or balance sync threw.
  2. `InvoicingService.ReverseInvoiceAllocationsAsync` mutated BL allocations and `QuantityInvoiced` without acquiring `ORDER BY id FOR UPDATE` on affected BLs.
- **Remediation:**
  - **Ambient Transaction Join (`InvoicingService.CreateCustomerInvoiceFromBlsAsync`):** Checks `bool ownsTransaction = _context.Database.CurrentTransaction == null;` — joins the caller's ambient transaction when present (no nested transaction error) and manages its own transaction only when invoked standalone.
  - **Single Atomic Outer Transaction (`DocumentController.CreateInvoice`):** Opens `await using var transaction = await _context.Database.BeginTransactionAsync();` wrapping `CreateCustomerInvoiceFromBlsAsync`, `RecordPriceHistory`, `SyncLedgerForInvoiceAsync`, and `UpdateCustomerBalanceAsync`, committing once at the end and rolling back on any failure or exception.
  - **Locked Atomic Reversal (`InvoicingService.ReverseInvoiceAllocationsAsync`):** Joins ambient transaction (`DeleteSoft`) or opens own transaction when standalone, collects all affected BL IDs (from active allocations and legacy relationships), acquires deterministic `ORDER BY id FOR UPDATE` on PostgreSQL (`IsNpgsql()`) before mutating allocations or recomputing `QuantityInvoiced`/`InvoicingStatus`, and rolls back cleanly on any failure.
- **Result:** All 4 controlled failure-injection tests on real PostgreSQL 15 (A: before ledger, B: during ledger, C: during balance sync, D: during reversal) rolled back 100% cleanly (`before == after` across documents, allocations, `quantity_invoiced`, ledger entries, and customer balance). **Status: `RESOLVED`**.

### F5-06 (LOW) — Combined Discount Midpoint Rounding Parity
- **Root Cause:** `invoice-math.ts` computed `10000 - roundHalfAwayFromZero((10000 - lineDisc) * (10000 - groupDisc), 10000)`, rounding the *complementary retention factor* away from zero — causing an exact `.5` midpoint to round the *discount* down (`8.33%`) instead of up (`8.34%`) like C# `Math.Round(100m - (100m - lineDisc) * (100m - groupDisc) / 100m, 2, MidpointRounding.AwayFromZero)`.
- **Remediation:** Updated [`elance-app.ui/src/lib/invoice-math.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/lib/invoice-math.ts) to compute the direct discount numerator before rounding:
  ```ts
  const combinedDiscNumerator =
    PCT_100 * PCT_100 - (PCT_100 - lineDiscScaled) * (PCT_100 - groupDiscScaled);
  const effectiveDiscScaled =
    groupDiscScaled > BigInt(0)
      ? divRoundHalfAwayFromZero(combinedDiscNumerator, PCT_100)
      : lineDiscScaled;
  ```
- **Result:** Exact parity with C# `InvoiceCalculationEngine` across all midpoints (`3% + 5.5% = 8.34%`, `5% + 5.5% = 10.23%`, `0%`, `100%`) verified in [`invoice-math.vitest.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/lib/__tests__/invoice-math.vitest.ts). **Status: `RESOLVED`**.

---

## 3. Files Modified in Remediation Pass

1. [`wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql) (F5-01)
2. [`wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/20261208150000_AddPartialMerchandiseInvoicingFoundation.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/20261208150000_AddPartialMerchandiseInvoicingFoundation.cs) (F5-01)
3. [`wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs) (F5-02, F5-03, F5-05)
4. [`wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs) (F5-04, F5-05)
5. [`elance-app.ui/src/lib/invoice-math.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/lib/invoice-math.ts) (F5-06)
6. [`wood-app.api/tests/InvoicingFoundationTests.cs`](file:///home/ubuntu/acya-app/wood-app.api/tests/InvoicingFoundationTests.cs) (F5-04)
7. [`wood-app.api/tests/PhaseCHierarchicalInvoicingTests.cs`](file:///home/ubuntu/acya-app/wood-app.api/tests/PhaseCHierarchicalInvoicingTests.cs) (F5-01, F5-02, F5-03, F5-05 regression tests)
8. [`elance-app.ui/src/lib/__tests__/invoice-math.vitest.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/lib/__tests__/invoice-math.vitest.ts) (F5-06 midpoint parity tests)
9. Updated architecture & implementation reports: [`ACYA_PHASE_C_HIERARCHICAL_INVOICING_ARCHITECTURE.md`](file:///home/ubuntu/acya-app/docs/architecture/ACYA_PHASE_C_HIERARCHICAL_INVOICING_ARCHITECTURE.md), [`ACYA_PHASE_C_IMPLEMENTATION_AND_VERIFICATION_REPORT.md`](file:///home/ubuntu/acya-app/docs/architecture/ACYA_PHASE_C_IMPLEMENTATION_AND_VERIFICATION_REPORT.md).
10. Lockfile guarantee: `package-lock.json` is **100% untouched**.
