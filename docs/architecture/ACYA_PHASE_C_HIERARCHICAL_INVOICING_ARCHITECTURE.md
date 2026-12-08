# ACYA / Élancé — Phase C Technical Architecture, API Contract & Financial Integrity Validation

**Document Version:** 1.0  
**Branch:** `feat/phase-c-invoicing-kickoff`  
**Production Baseline (Untouched):** `main == origin/main == 2bcd9c5ae686e18cfbee4de66f567e5605fe57a3`  
**Status:** Implemented & Automated-Tested on Feature Branch — **NOT Deployed to Production**

---

## 1. Architectural Overview

Phase C evolves ACYA / Élancé customer invoicing from whole-BL conversion into a unified, server-authoritative **Hierarchical BL → Merchandise → Quantity Selection** architecture that also establishes the exact persistence and concurrency foundation for partial-quantity invoicing (Phase E).

### Design Pillars
1. **Single Authoritative Backend Engine:** All three customer BL → Invoice conversion paths — Single BL (`BLToInvoiceModal`), Customer Grouped (`CustomerSingleBatchConversionModal`), Daily Grouped (`CustomerBatchConversionModal`), plus `POST /api/Document/{parentId}/convert` — delegate to [`IInvoicingService`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Interfaces/IInvoicingService.cs) ([`InvoicingService`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs)) and [`InvoiceCalculationEngine`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoiceCalculationEngine.cs).
2. **Server-Side Financial Authority:** Client totals, prices, discounts, tax rates, and `isinvoicible` flags are treated as **untrusted estimates**. The backend reloads every merchandise record and BL line from the active tenant schema, validates all 12 integrity rules inside a database transaction with row-level locking, and recalculates all monetary totals using exact C# `decimal` (`MidpointRounding.AwayFromZero`, 3 decimal places / Tunisian millimes).
3. **Reusable Hierarchical Frontend UX:** A single shared component pair ([`HierarchicalBlInvoiceSelector`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/hierarchical-bl-invoice-selector.tsx) + [`HierarchicalInvoiceSummaryCard`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/hierarchical-bl-invoice-selector.tsx)) powered by exact **BigInt fixed-point** arithmetic ([`invoice-math.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/lib/invoice-math.ts)) drives all three modals with zero IEEE-754 floating-point financial arithmetic.
4. **Strict Multi-Tenant Isolation:** Every query executes against the tenant-scoped `WoodAppContext` (`SchemaName = tenant_{slug}`), with validated PostgreSQL schema identifiers for Npgsql row-level locking (`SELECT id FROM {schema}.tbl_document WHERE id = ANY(...) FOR UPDATE` + `pg_advisory_xact_lock`).

```mermaid
flowchart LR
    UI["Conversion Modals<br/>(Single / Customer Grouped / Daily Grouped)"] -->|"GET /api/Document/invoiceable-bls"| API["DocumentController"]
    UI -->|"POST /api/Document/createinvoice<br/>(selectedLines, groupedDiscountPercent, allowCrossCustomer)"| API
    API --> SVC["InvoicingService<br/>(12 Validations + Locks + Tx)"]
    SVC --> CALC["InvoiceCalculationEngine<br/>(C# decimal, AwayFromZero)"]
    SVC --> DB[("Tenant Schema<br/>tbl_document / tbl_document_merchandise /<br/>tbl_invoice_bl_line_allocation")]
    API --> ACC["AccountService<br/>(SyncLedgerForInvoiceAsync /<br/>SyncBlLedgerRemainderAsync)"]
    ACC --> LEDGER[("tbl_account_ledger")]
```

---

## 2. API Contract

### 2.1 `GET /api/Document/invoiceable-bls`
Returns authoritative BL headers and line-by-line eligibility computed directly from the database (`tbl_merchandise.isinvoicible`, `tbl_document_merchandise.quantity_invoiced`, and active `tbl_invoice_bl_line_allocation` rows).

**Query Parameters:**
| Parameter | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `mode` | `"daily" \| "customer" \| "single"` | No (default `"daily"`) | Query mode matching the 3 conversion modals |
| `date` | ISO Date (`YYYY-MM-DD`) | When `mode=daily` | Returns all non-deleted, non-fully-invoiced BLs across all customers for that calendar day |
| `customerId` | `int` | When `mode=customer` | Restricts BLs to the target customer |
| `startDate` / `endDate` | ISO Date | Optional (`mode=customer`) | Inclusive date range filter |
| `blId` | `int` | When `mode=single` | Returns the single BL with complete line eligibility |
| `siteId` | `int` | Optional | Restricts BLs to a specific sales site |

**Response (`200 OK`):** `InvoiceableBlDto[]` ([`InvoiceableBlDto.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/InvoiceableBlDto.cs))
- BL-level fields: `id`, `docnumber`, `creationdate`, `counterpart_id`, `counterpart_name`, `sales_site_id`, `invoicing_status`, `isinvoiced`, `original_total_ht/tva/ttc`, `remaining_invoiceable_ht/tva/ttc`, `total_line_count`, `eligible_line_count`, `has_eligible_lines`, `lines[]`.
- Line-level fields: `document_merchandise_id`, `source_bl_document_id`, `merchandise_id`, `line_type`, `article_reference`, `package_reference`, `description`, `category_name`, `unit`, `is_wood`, `is_service`, `is_invoicible`, `is_deleted_merchandise`, `original_quantity`, `quantity_invoiced`, `remaining_quantity`, `unit_price_ht`, `discount_percentage`, `tva_rate`, `remaining_net_ht`, `remaining_tva`, `remaining_ttc`, `is_selectable`, `eligibility_status` (`ELIGIBLE` | `NON_INVOICIBLE` | `FULLY_INVOICED` | `DELETED_MERCHANDISE`), `invoiced_by_doc_numbers[]`.

### 2.2 `POST /api/Document/createinvoice`
Accepts [`GenerateInvoiceDto`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/GenerateInvoiceDto.cs):
```json
{
  "invoiceDoc": {
    "type": 2,
    "counterpart": { "id": 10 },
    "sales_site": { "id": 1 },
    "taxe": { "id": 3 },
    "docstatus": 1,
    "billingstatus": 0,
    "currency": "TND",
    "exchangeRate": 1.0,
    "description": "Facturation client ..."
  },
  "docChildrenIds": [1001, 1002],
  "selectedLines": [
    { "source_bl_document_id": 1001, "source_bl_line_id": 10001, "quantity": 3.5 },
    { "source_bl_document_id": 1002, "source_bl_line_id": 10004, "quantity": 4 }
  ],
  "groupedDiscountPercent": 0,
  "allowCrossCustomer": false
}
```

**Backward Compatibility:**
- When `selectedLines` is omitted/empty on a customer invoice request, `InvoicingService` derives allocations from all remaining eligible (`IsInvoicible = true` and `remaining_quantity > 0`) lines of `docChildrenIds` (auto-excluding non-invoiceable lines, returning `400 NO_INVOICEABLE_LINES` if none remain).
- Supplier invoices (`type == supplierInvoice`) preserve the existing supplier receipt workflow per Decision D4 (unaffected by `IsInvoicible` and customer daily ceiling).

**Authoritative Validation Matrix (12 Rules) & HTTP Status Codes:**
| Check | HTTP Status | Error Code |
| :--- | :---: | :--- |
| Tenant isolation / missing BL | `404` | `BL_NOT_FOUND` |
| Deleted or non-BL source document | `400` | `INVALID_SOURCE_BL` |
| Cross-customer BL when `allowCrossCustomer = false` | `400` | `BL_CUSTOMER_MISMATCH` |
| Duplicate `source_bl_line_id` in request | `400` | `DUPLICATE_ALLOCATION_LINE` |
| Requested line does not belong to `source_bl_document_id` | `400` | `LINE_BL_MISMATCH` |
| Quantity `<= 0` | `400` | `INVALID_QUANTITY` |
| Merchandise deleted | `400` | `MERCHANDISE_DELETED` |
| Authoritative DB `tbl_merchandise.isinvoicible == false` | `400` | `MERCHANDISE_NOT_INVOICIBLE` |
| No eligible lines remaining | `400` | `NO_INVOICEABLE_LINES` |
| Requested qty `> remaining_quantity` / concurrent duplicate | `409` | `OVER_INVOICING_OR_ALREADY_INVOICED` |
| Daily invoicing ceiling exceeded | `422` | `DAILY_CEILING_EXCEEDED` |
| `DeleteSoft` on customer invoice with active valid payments (Q2) | `409` | `INVOICE_HAS_ACTIVE_PAYMENTS` |

### 2.3 `POST /api/Document/{parentId}/convert`
Customer BL → Invoice conversion is unified through `CreateInvoice` / `InvoicingService`, guaranteeing canonical relationship direction (`Parent = Invoice`, `Child = BL`), single ledger synchronization, `IsInvoicible` enforcement, and permanent `v0.48` line allocations.

### 2.4 `DELETE /api/Document/DeleteSoft/{id}` & `PUT /api/Document/{id}`
- **BL Protection:** `PartiallyInvoiced` and `FullyInvoiced` BLs cannot be edited (`PUT`) or soft-deleted (`DeleteSoft`).
- **Invoice Reversal:** Soft-deleting an unpaid customer invoice atomically soft-deletes its `tbl_invoice_bl_line_allocation` rows, recomputes `quantity_invoiced` / `invoicing_status` / `isinvoiced` on every affected BL, removes the invoice's ledger debit, and restores each affected BL's ledger remainder via `SyncBlLedgerRemainderAsync`.

---

## 3. Migration `v0.48` Status (NOT Executed on Production)

The `v0.48` database foundation created in commit `e755da11` already provides 100% of the schema required by Phase C & Phase E partial-quantity invoicing — **zero additional schema migrations were needed**:
- Incremental multi-tenant SQL script: [`wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql) (SHA-256: `9888aaf2fd994d10ea9aaeb5c76ccb349eb766102107dc04ca891f45485042b1`)
  - Adds `tbl_document.invoicing_status` (`INT DEFAULT 0`, backfilled from `isinvoiced`)
  - Adds `tbl_document_merchandise.quantity_invoiced` (`NUMERIC(19,4) DEFAULT 0 CHECK (>= 0)`)
  - Creates `tbl_invoice_bl_line_allocation` (`invoiced_quantity NUMERIC(19,4) CHECK (> 0)`, `invoiced_net_ht`, `invoiced_tva`, `invoiced_ttc`, `is_deleted`, indexes on `invoice_document_id` and `source_bl_line_id`)
- EF Core Migration: [`20261208150000_AddPartialMerchandiseInvoicingFoundation.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/20261208150000_AddPartialMerchandiseInvoicingFoundation.cs)
- Baseline Tenant Provisioning: [`wood-app.api/db/FullDb_Migration/full_migration.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/FullDb_Migration/full_migration.sql)
- **Production DB Status:** **NOT EXECUTED** (strictly prohibited until formal GATE approval).

---

## 4. Financial Integrity Validation Report

| Rule / Invariant | Implementation Location | Automated Proof |
| :--- | :--- | :--- |
| **§7.2 `BL_Uninvoiced_Gross_TTC` Remainder** (never subtracts `TotalCreditNotes`) | [`AccountService.SyncBlLedgerRemainderAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/AccountService.cs) & `ResyncAllLedgerAsync` | `MixedBlLedgerIntegrity_AccountLedgerAndResyncAllLedgerMatchZeroVariance` (**PASS**: live vs resync variance `= 0.000 DT`) |
| **Decision D7 — Payment Transfer Guard** (transfer same-customer BL payments ONLY on 100% single full-BL conversion) | [`InvoicingService.CreateCustomerInvoiceFromBlsAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs) | `PaymentTransferGuard_DecisionD7_TransfersOnlyOnFullSingleBlNotPartialOrMixed` (**PASS**) |
| **Decision C-03b — Cross-Customer Synthetic Payment Cap** (`min(BL_valid_paid, BL_allocated_invoiced_TTC)`) | [`InvoicingService.CreateCustomerInvoiceFromBlsAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs) | `CrossCustomerDailyGroupedInvoice_DecisionC03b_CapsSyntheticPaymentAndPreservesOriginalBlLedger` (**PASS**: capped at `1,190.000 DT` on a `2,380.000 DT` paid mixed BL; Customer A BL debit intact at `2,380.000 DT` before & after resync) |
| **Decision Q2 — Paid Invoice Soft-Delete Block** (`HTTP 409 INVOICE_HAS_ACTIVE_PAYMENTS`) | [`InvoicingService.ReverseInvoiceAllocationsAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs) & [`DocumentController.DeleteSoft`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs) | `DeleteSoft_PaidInvoiceReturns409_UnpaidPartialInvoiceRestoresBlStatusAndLedger` (**PASS**) |
| **Header == Sum(Lines) + Stamp** (multi-rate VAT `7%`/`19%`, line + grouped discounts, `TransportFee` `19%`) | [`InvoiceCalculationEngine`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoiceCalculationEngine.cs) & [`invoice-math.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/lib/invoice-math.ts) | `MultiRateVatAndGroupedDiscount_HeaderEqualsSumOfLinesPlusStamp` + `invoice-math.vitest.ts` (**PASS**: exact millime parity) |
| **Zero Double-Counting in Reports** (`Quantity - QuantityInvoiced` on BL + 100% on Invoice) | [`ReportService`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/ReportService.cs) | `ReportService_PartiallyInvoicedBl_ZeroDoubleCountingBetweenBlAndInvoice` (**PASS**: 6 BL + 4 Invoice = 10 total) |
| **Bounced Payment Reversal Preservation** (`PAYMENT_REJECTED` / `BOUNCED` Adjustment Debit) | [`AccountService.ResyncAllLedgerAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/AccountService.cs) | `ResyncAllLedger_PreservesBouncedPaymentReversal` (**PASS**) |
| **Decision D4 — Supplier Workflow Isolation** | [`DocumentController.CreateInvoice`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs) | `SupplierInvoice_CreateInvoice_RemainsUnaffectedByIsInvoicibleAndDailyCeiling` (**PASS**) |

---

## 5. Business Decisions Documented (Q1, Q2, C-03b)

1. **Q1 — Daily Grouped `isRounded` TTC Rounding Option:**
   - **Finding:** Legacy `CustomerBatchConversionModal` mutated `total_net_payable` client-side to the nearest dinar (`Math.round`), creating an un-persisted header-vs-line divergence that breaks fiscal/TEJ line-sum invariants (`Header TTC != Sum(Line TTC) + Stamp`).
   - **Phase C Resolution:** Removed silent client-only TTC rounding drift so submitted invoices always satisfy `Header == Sum(Lines) + Stamp` on the backend.
   - **Stakeholder Decision Needed Before Re-Introducing Rounding (if desired):** Either (a) permanently retire `isRounded` (recommended for TEJ e-invoicing compliance), or (b) approve an explicit, persisted HT adjustment line / rounding discount column in a future migration so accounting & TEJ XML remain balanced.

2. **Q2 — Soft-Deleting Customer Invoices with Active Payments:**
   - **Phase C Resolution:** Enforced strict HTTP `409 Conflict` (`INVOICE_HAS_ACTIVE_PAYMENTS`) blocking soft-deletion until active non-bounced payments are reversed/detached first, preventing orphaned payments or silent balance drift.

3. **C-03b — Cross-Customer Daily Grouped Synthetic Payment Cap:**
   - **Phase C Resolution:** Preserved cross-customer daily grouped invoicing (`allowCrossCustomer: true`) and capped the synthetic `'Règlement Facture Groupée'` payment per BL at `min(BL_valid_paid, BL_allocated_invoiced_TTC)` (and overall at `invoiceNetPayable - sameCustomerTransferred`), guaranteeing that partially invoiced or mixed BLs never over-credit the target grouped customer while keeping original customers' BL debits intact across both live sync and `ResyncAllLedgerAsync`.
