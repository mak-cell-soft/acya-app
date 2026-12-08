# ACYA / Élancé — Phase C Implementation & Verification Report
## Hierarchical BL → Merchandise → Quantity Selection

**Date:** 2026-12-08  
**Branch:** `feat/phase-c-invoicing-kickoff`  
**Production Baseline (Verified Untouched):** `main == origin/main == 2bcd9c5ae686e18cfbee4de66f567e5605fe57a3`  
**Deployment Status:** **NOT DEPLOYED** (Development & Testing Only — Production DB, containers, rollback images, and `main` remain 100% untouched)

---

## 1. Status Classification Summary

| Category | Items |
| :--- | :--- |
| **Implemented** | Backend `GET /api/Document/invoiceable-bls`, authoritative `InvoicingService` (12 validation rules, Npgsql `FOR UPDATE` + `pg_advisory_xact_lock`, C# `decimal` recalculation, `v0.48` line allocations, D7 payment transfer guard, C-03b synthetic payment cap, Q2 `409` active payment delete guard), `AccountService` §7.2 remainder + allocation-aware `ResyncAllLedgerAsync` + bounced reversal preservation, `ReportService` zero double-counting, `DocumentController` unified `CreateInvoice`/`Convert`/`DeleteSoft`/`Update` + DTO metadata, Frontend `invoice-math.ts` (BigInt fixed-point), reusable `HierarchicalBlInvoiceSelector` + `HierarchicalInvoiceSummaryCard`, integration across all 3 conversion modals (`BLToInvoiceModal`, `CustomerSingleBatchConversionModal`, `CustomerBatchConversionModal`), and `sales/page.tsx` partial-invoicing status/action support. |
| **Tested (Automated)** | Backend xUnit: **505 / 505 PASS** (`0` failed, `0` skipped — including 15 new Phase C test methods covering 21 functional, security, and financial integrity scenarios); Frontend Vitest (isolated Docker `node:20-alpine`): **28 / 28 PASS** (`4 / 4` test files, including Phase A.1 `17/17` regression + `11` new Phase C fixed-point & hierarchical UI tests); `npx tsc --noEmit`: **0 errors**; ESLint on all touched Phase C files: **0 errors, 0 warnings**; Frontend Next.js Docker builder (`--target builder`): **PASS** (verified clean production build; temporary check tag removed). |
| **Independently Verified** | **Not yet** — Pending independent GATE review (and real PostgreSQL concurrency/EXPLAIN test in staging/pre-prod) prior to any `main` merge or production authorization. |
| **Deferred** | Re-introducing a persisted fiscal-compliant `isRounded` adjustment line (Q1, pending stakeholder decision); Phase D/E broader UI dashboards for multi-invoice BL allocation history drill-down. |
| **Blocked** | Production deployment & `v0.48` SQL execution — intentionally blocked pending formal GATE approval & stakeholder sign-off on Q1/Q2/C-03b. |
| **Not Deployed** | Everything in `feat/phase-c-invoicing-kickoff` (commit `e755da11` + this implementation commit) is strictly on the feature branch. Production remains live on Phase A.1 (`main @ 2bcd9c5ae686e18cfbee4de66f567e5605fe57a3`). |

---

## 2. Files Changed Inventory

### Backend (`wood-app.api/`)
- **Core DTOs & Interfaces:**
  - [`InvoiceableBlDto.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/InvoiceableBlDto.cs) *(new)* — Hierarchical query, BL/line eligibility DTOs, `SelectedInvoiceLineDto`, creation & reversal result DTOs.
  - [`GenerateInvoiceDto.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/GenerateInvoiceDto.cs) — Backward-compatible `selectedLines`, `groupedDiscountPercent`, `allowCrossCustomer`.
  - [`DocumentDto.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/DocumentDto.cs) — Added `invoicing_status`.
  - [`MerchandiseDto.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/MerchandiseDto.cs) — Added `document_merchandise_id`, `quantity_invoiced`, `quantity_remaining_to_invoice`.
  - [`IInvoicingService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Interfaces/IInvoicingService.cs) & [`IAccountService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Interfaces/IAccountService.cs) — Service contracts for hierarchical invoicing, reversal, and BL ledger remainder sync.
- **Services & Controller:**
  - [`InvoicingService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs) — Complete hierarchical query, transactional allocation creation with PostgreSQL locking, 12 validation rules, D7 payment transfer guard, C-03b synthetic payment cap, and Q2 reversal.
  - [`AccountService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/AccountService.cs) — `SyncBlLedgerRemainderAsync` (§7.2), dual-direction `SyncLedgerForInvoiceAsync`, allocation-aware `ResyncAllLedgerAsync` preserving cross-customer BLs and bounced payment reversals.
  - [`ReportService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/ReportService.cs) — Partial-invoicing quantity subtraction (`Quantity - QuantityInvoiced`) preventing sales/profitability double-counting.
  - [`DocumentController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs) — Added `GET invoiceable-bls`, routed `CreateInvoice` (customer) & `Convert` (BL → Invoice) through `InvoicingService`, added `PartiallyInvoiced` guards on `Update` & `DeleteSoft`, wired invoice soft-delete reversal & structured error payloads, populated line allocation metadata in `GetByType`/`MapDocumentToDto`/`GetInvoiceById`.
- **Tests:**
  - [`PhaseCHierarchicalInvoicingTests.cs`](file:///home/ubuntu/acya-app/wood-app.api/tests/PhaseCHierarchicalInvoicingTests.cs) *(new)* — 15 xUnit tests validating all 21 backend acceptance & financial integrity scenarios.

### Frontend (`elance-app.ui/`)
- **Types, Service & Fixed-Point Math:**
  - [`document.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/types/document.ts) — `InvoicingStatus`, `InvoiceableBlQuery`, `InvoiceableBl`, `InvoiceableBlLine`, `SelectedInvoiceLinePayload`, `GenerateInvoicePayload`.
  - [`document.service.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/services/components/document.service.ts) — `getInvoiceableBls` + typed `createInvoice`.
  - [`invoice-math.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/lib/invoice-math.ts) *(new)* — BigInt fixed-point monetary & quantity engine matching C# `MidpointRounding.AwayFromZero`.
- **Components & Modals:**
  - [`hierarchical-bl-invoice-selector.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/hierarchical-bl-invoice-selector.tsx) *(new)* — Reusable hierarchical BL → Merchandise → Quantity selector & 3-tier `HierarchicalInvoiceSummaryCard`.
  - [`bl-to-invoice-modal.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/bl-to-invoice-modal.tsx) — Integrated hierarchical selector (Single BL mode).
  - [`customer-single-batch-conversion-modal.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/customer-single-batch-conversion-modal.tsx) — Integrated hierarchical selector (Customer Grouped mode), removed hardcoded `updatedbyid: 1` & `BillingStatus.Billed`.
  - [`customer-batch-conversion-modal.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/customer-batch-conversion-modal.tsx) — Integrated hierarchical selector (Daily Grouped mode), preserved cross-customer invoicing (`allowCrossCustomer: true`) and proportional `groupedDiscountPercent`, removed un-persisted `isRounded` drift and hardcoded `updatedbyid: 1` / `BillingStatus.Billed`.
  - [`sales/page.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/sales/page.tsx) — Added `Partiel` badge for `PartiallyInvoiced` BLs, kept `"Facturer le solde"` enabled while keeping edit/delete locked.
- **Tests:**
  - [`invoice-math.vitest.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/lib/__tests__/invoice-math.vitest.ts) *(new)* — 5 fixed-point & validation unit tests.
  - [`hierarchical-bl-invoice-selector.test.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/__tests__/hierarchical-bl-invoice-selector.test.tsx) *(new)* — 6 interactive hierarchical UI, indeterminate checkbox, collapse-persistence, partial quantity, inline error, and 3-tier summary tests.
- **Lockfile Safety:** `package-lock.json` is **100% untouched** (zero new dependencies added).

---

## 3. Automated Validation Evidence

| Check | Command / Environment | Result |
| :--- | :--- | :--- |
| **Backend xUnit Suite** | `dotnet test tests/ms.webapp.api.acya.tests.csproj --verbosity minimal` | **PASS — 505 / 505 passed, 0 failed, 0 skipped** |
| **Frontend Vitest Suite** | Isolated Docker `node:20-alpine` (`:ro` mount) `npx vitest run` | **PASS — 4 / 4 files, 28 / 28 tests passed** (17 Phase A.1 regression + 11 Phase C new) |
| **Frontend TypeScript** | `npx tsc --noEmit` | **PASS — 0 errors** |
| **Frontend ESLint (Phase C files)** | `npx eslint ...` on all 8 new/refactored TS/TSX files | **PASS — 0 errors, 0 warnings** |
| **Frontend Docker Builder** | `docker build --target builder` (temporary tag removed immediately) | **PASS — Next.js 16.4.6 production build succeeded** |

---

## 4. Known Limitations & Pre-Production Checklist

1. **InMemory vs. Real PostgreSQL Concurrency Verification:** Unit tests exercise `WoodAppContext` with EF Core InMemory (where relational `FOR UPDATE` and `pg_advisory_xact_lock` branches are guarded behind `IsNpgsql()`). Before production rollout, execute an integration concurrency test against a staging PostgreSQL 15 instance running migration `v0.48` to verify real row-lock serialization under parallel `POST /api/Document/createinvoice` calls.
2. **Migration `v0.48` Prerequisite:** Backend Phase C code requires `v0.48` (`tbl_invoice_bl_line_allocation`, `tbl_document.invoicing_status`, `tbl_document_merchandise.quantity_invoiced`) to be applied across all 17 schemas (`public` + 16 `tenant_*`) **before** deploying the new `api` container.
3. **Deployment Ordering (When Later Authorized):**
   1. Full pre-migration `pg_dump` backup + schema row-count snapshot.
   2. Apply idempotent `v0.48/01_partial_merchandise_invoicing.sql` across all schemas and verify schema integrity.
   3. Deploy `api` container first (backward-compatible with existing frontend payloads when `selectedLines` is omitted).
   4. Deploy `elance-app-ui` container second (activates hierarchical UI).
4. **Rollback Plan:** Preserve existing rollback Docker images (`pre-phase-a1-20261208`, etc.) and tag pre-Phase-C `api` & `elance-app-ui` images prior to any future deployment. Because `v0.48` is purely additive (new columns with safe defaults + new allocation table), rolling back application containers to Phase A.1 remains non-destructive.

---

## 5. Deployment-Readiness Assessment

**Verdict:** **`READY FOR INDEPENDENT GATE REVIEW (NOT AUTHORIZED FOR PRODUCTION DEPLOYMENT)`**

All Phase C functional, architectural, security, UX, and financial integrity requirements are implemented and verified by automated regression suites on `feat/phase-c-invoicing-kickoff`. Next controlled step: stakeholder sign-off on **Q1 (`isRounded`)**, **Q2 (`DeleteSoft` paid invoice `409`)**, and **C-03b (synthetic payment cap)**, followed by independent GATE review and staging PostgreSQL verification of `v0.48` + concurrent locking.
