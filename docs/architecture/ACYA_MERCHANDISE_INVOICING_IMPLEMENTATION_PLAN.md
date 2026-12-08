# ACYA / Élancé — Production Implementation Plan
## Merchandise Settings, Negative Stock & Selective / Partial Invoicing

> **Document Version:** Revision 1.5 *(Phase A Implemented — Pending GATE 3 Review)*  
> **Document Status:** GATE 0 CLOSED · GATE 1 PASS · GATE 2 APPROVED · PHASE A IMPLEMENTED & VERIFIED (B6 WAIVER CLOSED) · READY FOR GATE 3 REVIEW  
> **Repository:** `acya-app` (`wood-app.api` + `elance-app.ui`)  
> **Reference Tenant Example:** `socobois.acya.site` (`tenant_socobois`)  
> **Input Basis:**  
> - [ACYA_MERCHANDISE_INVOICING_AND_NEGATIVE_STOCK_INVESTIGATION.md](../investigations/ACYA_MERCHANDISE_INVOICING_AND_NEGATIVE_STOCK_INVESTIGATION.md) (Verified read-only investigation)  
> - [ACYA_GATE_0_BLOCKERS_INVESTIGATION_REPORT.md](ACYA_GATE_0_BLOCKERS_INVESTIGATION_REPORT.md) (B1–B5 root-cause investigation)  
> - [ACYA_GATE_0_B1_B2_REMEDIATION_REPORT.md](ACYA_GATE_0_B1_B2_REMEDIATION_REPORT.md) (B1/B2 verified remediation — `469 / 469` passing)  
> - [ACYA_GATE_0_FORMAL_CLOSURE_REPORT.md](ACYA_GATE_0_FORMAL_CLOSURE_REPORT.md) (Formal GATE 0 closure with documented temporary B6 waiver)  
> - [ACYA_MERCHANDISE_INVOICING_GATE_1_READ_ONLY_AUDIT_REPORT.md](ACYA_MERCHANDISE_INVOICING_GATE_1_READ_ONLY_AUDIT_REPORT.md) (Completed read-only GATE 1 D1, D8 & companion metrics audit — `PASS`)  
> - [ACYA_GATE_6_STAGING_RECOMMENDATION.md](ACYA_GATE_6_STAGING_RECOMMENDATION.md) (Confirmed Option B isolated staging architecture — provisioning deferred until GATE 6)  
> - [ACYA_PHASE_A_IMPLEMENTATION_REPORT.md](ACYA_PHASE_A_IMPLEMENTATION_REPORT.md) (Completed Phase A implementation, `478/478` backend tests, `8/8` Vitest tests closing B6, Docker builder `EXIT_CODE=0`)  
> **Execution Rule:** Phase A code, tests, and `v0.47` migration artifacts are implemented locally only. Zero production database migrations, deployments, or container restarts have been executed; Phase B and production rollout remain strictly gated on explicit stakeholder approval.

---

## Revision History

| Version | Date | Author | Summary of Changes |
| :---: | :--- | :--- | :--- |
| **1.0** | 2026-12-08 | Architecture Review | Initial comprehensive 5-phase implementation roadmap (Phases A–E), database migration strategy, financial integrity controls, test matrix, and GATE 0–GATE 7 governance. |
| **1.1** | 2026-12-08 | Architecture Review | (1) Promoted unified `v0.48` line-allocation schema (`tbl_invoice_bl_line_allocation`, `invoicing_status`, `quantity_invoiced`) to **Phase C** for C/D/E continuity. (2) Added closed-form BL payment reconciliation rules and 8,000 / 6,000 / 5,001 numerical scenario. (3) Extended D8 read-only audit across all active tenant schemas in both relationship directions. (4) Resolved GATE 0 Git baseline conflict (Option A docs commit vs Option B strict two-file allowlist). |
| **1.2** | 2026-12-08 | Architecture Review | (1) Removed `B.TotalCreditNotes` subtraction from `BL_Uninvoiced_Gross_TTC` to eliminate credit-note double-counting, differentiated invoice-linked / BL-linked / standalone credit notes, proved `AccountLedger == ResyncAllLedgerAsync == NetRecouvrementDue` (`0.000 DT` variance), added numerical regression scenarios 7.3.B & 7.3.C, and logged Finance decision **Q6**. (2) Refactored D8 SQL audit into independent `link_agg` + `line_agg` 1:1 CTEs and added table existence checks. (3) Added per-column existence checks to D1 audit. (4) Verified end-to-end mathematical and gate consistency. |
| **1.3** | 2026-12-08 | Architecture Review | (1) Added exhaustive column-level existence checks in Section 6.2 Audit 2 for all 16 referenced columns across `tbl_document` (8), `tbl_document_document_relationship` (2), `tbl_document_merchandise` (4), and `tbl_payments` (2), plus dynamic guard on optional `public.bo_tbl_enterprise` (`"SchemaName"`, `"IsActive"`). (2) Updated Section 6.2 Audit 1 so schemas lacking `tbl_merchandise.isdeleted` report `TotalRows_DeletionStatusUnknown` instead of `ActiveTotal`. |
| **1.4** | 2026-12-08 | Architecture Review | **(1) Backend Baseline Updated (B1 & B2 Resolved):** Updated backend test baseline from `455` to **`469` (`469 passed / 0 failed / 0 skipped`)** verified in-place as `ubuntu` following B1 targeted ownership correction + `DOTNET_ROOT`/`PATH` setup and B2 stale test fixture corrections (referencing `ACYA_GATE_0_B1_B2_REMEDIATION_REPORT.md`; production stock validation preserved). **(2) Frontend Two-Tier ESLint Gate (B3 Formalized):** Adopted Section 8.2 (Tier 1: `--max-warnings=0` on new files; Tier 2: zero errors on diff lines + no net increase on modified legacy files; `eslint.config.mjs` unmodified). **(3) Frontend Split Build Verification Strategy (B4 Formalized):** Adopted Section 8.3 (local `npx tsc --noEmit` + Two-Tier ESLint + Vitest; authoritative Docker builder-stage build on host network without touching running containers; `DM Sans` self-hosting documented as optional/out-of-scope). **(4) GATE 0 Closure & GATE 1 Blocking Rules Updated:** Recorded B1/B2 RESOLVED, B3/B4 FORMALIZED, B5 PENDING; kept GATE 0 pending formal re-verification and GATE 1 explicitly BLOCKED until GATE 0 sign-off and authorized operator execution. **(5) GATE 6 Isolated Staging Architecture Added (Section 9.3):** Documented approved isolated staging design (dedicated non-production host preferred, or `-p acya-staging` with isolated PG container/volume/network/credentials, sanitized `tenant_socobois` clone, and disabled/mocked external integrations; provisioning not yet authorized). |
| **1.5** | 2026-12-08 | Architecture Review | **(1) Formal GATE 0 Closure Recorded:** Closed GATE 0 as **`PASS WITH DOCUMENTED EXCEPTION (TEMPORARY B6 VITEST WAIVER)`** following live B4 Docker builder verification (`EXIT_CODE=0`, `54/54` static pages on HEAD `b7e780fa`) and explicit stakeholder approval ([Formal GATE 0 Closure Report](ACYA_GATE_0_FORMAL_CLOSURE_REPORT.md)). Recorded **B6 (Vitest)** strictly as a temporary waiver (NOT a PASS) expiring before Phase A frontend testing / **GATE 3**. **(2) GATE 6 Staging Decision Confirmed (Option B):** Recorded stakeholder confirmation of **Option B** (isolated Docker staging project `-p acya-staging` on production VPS per [Staging Recommendation](ACYA_GATE_6_STAGING_RECOMMENDATION.md)), with provisioning strictly deferred until GATE 6. **(3) GATE 1 Production Read-Only Audits Completed (`PASS`):** Recorded verified read-only D1 (`17/17` schemas), D8 (`8/8` eligible schemas), and companion metrics (`17/17` schemas) results from `wood-app-db` ([GATE 1 Audit Report](ACYA_MERCHANDISE_INVOICING_GATE_1_READ_ONLY_AUDIT_REPORT.md)): `0` NULLs (`v0.47` needs no NULL backfill), **`184/278` (`66.2%`) `isinvoicible=FALSE` in `tenant_socofeb`** (must be reviewed via Phase A before Phase C), active cross-customer daily grouped invoicing (`6/7` BL invoices, `7/7` `DiscountDivergent`, `3` synthetic payments) in `tenant_socobois`, `0` legacy inverted links, and `0` multi-invoice BLs. |

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Approved Business Decisions (D1–D10)](#2-approved-business-decisions-d1d10)
3. [Unified Target Architecture & Shared Components](#3-unified-target-architecture--shared-components)
4. [Technical Dependencies](#4-technical-dependencies)
5. [Phase-by-Phase Execution Plan (Phases A–E)](#5-phase-by-phase-execution-plan-phases-ae)
   - [Phase A — Merchandise Settings & Data Hygiene](#phase-a--merchandise-settings--data-hygiene)
   - [Phase B — Negative Stock Management](#phase-b--negative-stock-management)
   - [Phase C — Non-Invoicible Merchandise Enforcement & Unified Allocation Foundation](#phase-c--non-invoicible-merchandise-enforcement--unified-allocation-foundation)
   - [Phase D — Selective Grouped Invoicing](#phase-d--selective-grouped-invoicing)
   - [Phase E — Partial Grouped Invoicing](#phase-e--partial-grouped-invoicing)
6. [Database Migration Strategy](#6-database-migration-strategy)
7. [Financial Integrity Strategy](#7-financial-integrity-strategy)
   - [7.1 Authoritative Decimal Calculation Invariants](#71-authoritative-decimal-calculation-invariants)
   - [7.2 Existing BL Payments & Credit Notes Reconciliation Rule (Zero Double-Counting)](#72-existing-bl-payments--credit-notes-reconciliation-rule-zero-double-counting)
   - [7.3 Detailed Numerical Verification & Regression Scenarios](#73-detailed-numerical-verification--regression-scenarios)
   - [7.4 Component-by-Component Financial Remediation Plan](#74-component-by-component-financial-remediation-plan)
8. [Testing Matrix & Frontend Verification Gates](#8-testing-matrix--frontend-verification-gates)
   - [8.1 Automated Test & Regression Matrix](#81-automated-test--regression-matrix)
   - [8.2 Frontend ESLint — Two-Tier Touched-Files Gate (B3)](#82-frontend-eslint--two-tier-touched-files-gate-b3)
   - [8.3 Frontend Split Build Verification Strategy (B4)](#83-frontend-split-build-verification-strategy-b4)
9. [Deployment, Rollback & Staging Strategy](#9-deployment-rollback--staging-strategy)
   - [9.1 Strict Production Container Safety Rules](#91-strict-production-container-safety-rules-per-root-agentsmd)
   - [9.2 Rollback Matrix](#92-rollback-matrix)
   - [9.3 GATE 6 Isolated Staging Architecture (B5 — Option B Confirmed)](#93-gate-6-isolated-staging-architecture-b5--option-b-confirmed)
10. [Execution & Approval Gates (GATE 0–GATE 7)](#10-execution--approval-gates-gate-0gate-7)
11. [Remaining Architectural Risks & Unresolved Decisions](#11-remaining-architectural-risks--unresolved-decisions)

---

## 1. Executive Summary

This roadmap defines a safe, zero-regression, five-phase implementation plan to operationalize `Merchandise.IsInvoicible` and `Merchandise.AllowNegativStock` across the ACYA Élancé multi-tenant ERP (`wood-app.api` .NET 7 + `elance-app.ui` Next.js 16 + PostgreSQL 15 schema-per-tenant), while upgrading the invoicing engine to support **selective and partial grouped invoicing** with full financial, ledger, payment, credit-note, and reporting integrity.

### Architectural Cornerstones

1. **Continuous Unified Allocation Architecture Across Phases C, D, and E (Zero Throwaway Layer, Zero Historical Ambiguity):**
   - The permanent line-allocation schema (**`v0.48`**: `tbl_invoice_bl_line_allocation`, `tbl_document.invoicing_status`, `tbl_document_merchandise.quantity_invoiced`) is deployed **ONCE at the start of Phase C** alongside **`IInvoicingService` / `InvoicingService`**.
   - Every single customer BL-derived invoice created after `IInvoicingService` goes live in Phase C — including Phase C invoices that exclude `IsInvoicible = false` lines — writes authoritative `tbl_invoice_bl_line_allocation` rows keyed by **`DocumentMerchandise.Id`** (`tbl_document_merchandise.id`) and updates `quantity_invoiced` + `invoicing_status`.
   - The historical boundary is strictly **one single cutoff**: pre-Phase C legacy invoices (backfilled as 100% invoiced where `isinvoiced = true`) vs post-Phase C allocation-tracked invoices. Phases D and E require **zero additional schema migrations** and **zero redesign** of `InvoicingService`.

2. **Strict Separation of Master Data vs Transactional Documents:**
   - `tbl_merchandise.isinvoicible` and `tbl_merchandise.allownegativstock` become protected master attributes managed exclusively by `Admin`/`SuperAdmin` via a new **Settings → Stock** tab (Phase A), never silently overwritten by sales document creation or edits (`DocumentController.Add` / `Update`).
   - Original Delivery Notes (`BL`) are **never mutated** when non-invoicible or unselected lines are excluded from an invoice.

3. **Mathematically Proven Zero-Double-Counting Accounting Model (per D7, D10 & Q3):**
   - All financial calculations execute authoritatively on the backend in C# **`decimal`** (`MidpointRounding.AwayFromZero` to 3 decimals) inside explicit PostgreSQL transactions.
   - BL gross uninvoiced commercial value (`BL_Uninvoiced_Gross_TTC`) is cleanly separated from standalone Credit entries in `tbl_account_ledger` (Payments, Retenue à la Source `RS`, and Credit Notes `customerInvoiceReturn`). Every payment, credit note, RS, invoice, and uninvoiced BL remainder is accounted for **once and only once**.
   - Section 7.2 proves algebraically — and Section 7.3 verifies numerically across BL payments, partial splits, cancellations, invoice-linked credit notes, and BL-linked credit notes — that **`AccountLedger == ResyncAllLedgerAsync == NetRecouvrementDue`** holds with **`0.000 DT` variance** and **zero negative receivables**.

4. **Dual-Migration Startup Synchronization (Verified Repo Finding):**
   - Inspection of `Program.cs:122-191` and `wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/` confirmed that API startup runs `tenantDbContext.Database.Migrate()` across every active tenant schema, **in addition** to versioned SQL scripts in `wood-app.api/db/wood/v0.XX/` and `db/FullDb_Migration/full_migration.sql`. Section 6 enforces idempotent synchronization across all three mechanisms so manual SQL execution and startup `Migrate()` never collide.

---

## 2. Approved Business Decisions (D1–D10)

All implementation phases are strictly bound by the following approved constraints:

| ID | Topic | Approved Binding Constraint | Enforced In |
| :-: | :--- | :--- | :---: |
| **D1** | **Historical Data** | Execute a **READ-ONLY SQL audit** across all `tenant_%` schemas and `public` before any migration (verifying column existence per schema without aborting). **Never** automatically flip existing `FALSE` values. Identify all `NULL` values and document their treatment for explicit approval prior to migration. | GATE 1 → Phase A |
| **D2** | **Negative Stock Scope** | Preserve consistent per-merchandise `AllowNegativStock` authorization across **Sales (BL & Direct Invoice), Stock Transfers, Production, and Supplier Returns (RMF)**. Do not weaken other stock integrity checks (user validation, service rules, concurrency, inventory overwrite). | Phase B |
| **D3** | **Wood Articles (`ListOfLength`)** | Allow negative `RemainingPieces` for authorized wood lengths when `AllowNegativStock = true`. Display a **non-blocking warning** in `WoodLengthsDialog` instead of blocking confirmation. | Phase B |
| **D4** | **Direct Customer Invoices** | Reject `IsInvoicible = false` merchandise on **Direct Customer Invoices** (`POST /api/Document` & `PUT /api/Document/{id}` + frontend selector). **Supplier invoicing** (`FA` / `BR → FA`) remains completely independent of `IsInvoicible`. | Phase C |
| **D5** | **Partial Invoicing Granularity** | Initial UI supports **whole-line selection** (checkbox per BL line). Backend API (`selectedLines: [{ sourceBlLineId, quantity }]`), `InvoicingService`, and DB (`tbl_invoice_bl_line_allocation.invoiced_quantity`) **must support partial quantities from day one**. | Phases C, D & E |
| **D6** | **Transport Fees** | `LineType.TransportFee` lines (`MerchandiseId = NULL`) remain **invoiceable and selectable**, tracked identically via their `tbl_document_merchandise.id`. | Phases C, D, E |
| **D7** | **BL Payments** | Transfer BL payments to the invoice **only when the BL is 100% fully invoiced in one shot** (preserving legacy full-BL conversion behavior). On **partially invoiced BLs** (or BLs with non-invoicible remainder), **preserve existing payments on the BL** and reconcile remaining receivable + excess BL credit per Section 7.2. | Phases C & E |
| **D8** | **Daily Grouped Invoicing (Cross-Customer)** | Execute a **multi-tenant read-only usage audit** across all active tenant schemas (both relationship directions + independent line aggregation for `discountPercent` + `isRounded` proxies) before modifying behavior. Preserve existing cross-customer semantics unless explicitly retired after reviewing audit evidence. | GATE 1 / GATE 4 → Phases C, D, E |
| **D9** | **Permissions** | Restrict merchandise flag management (`IsInvoicible`, `AllowNegativStock`) strictly to **`Admin` and `SuperAdmin`** on both backend (`[Authorize(Roles = "Admin,SuperAdmin")]`) and frontend (Settings → Stock tab). | Phase A |
| **D10** | **Financial Integrity Fixes** | Include verified corrections to `AccountService`, `DocumentController.Convert`/`DeleteSoft`, `DocumentPaymentSummaryService`, `PaymentService`, `ReportService`, and batch modal payload bugs in their respective phases. | Phases C, D, E |

---

## 3. Unified Target Architecture & Shared Components

### 3.1 Architecture Overview

```mermaid
flowchart TD
    subgraph UI["elance-app.ui (Shared UI Components)"]
        StockTab["Settings -> StockTab (Phase A, Admin/SuperAdmin)"]
        DocForm["DocumentFormShell + WoodLengthsDialog (Phases B & C)"]
        LineSel["GroupedInvoiceLineSelector (Shared across BLToInvoice, Daily Batch, Customer Batch — Phases D & E)"]
        SalesList["Sales Page + DocumentDetailDrawer + Print Templates (Phases C–E)"]
    end

    subgraph API["wood-app.api (Controllers & Shared Services)"]
        MerchCtrl["MerchandiseController (Settings Paged + Flag PATCH — Phase A)"]
        StockRepo["StockRepository (Authoritative AllowNegativStock + Fixed GetStockQuantities — Phase B)"]
        DocCtrl["DocumentController (Thin HTTP transport -> delegates invoicing)"]
        InvSvc["IInvoicingService / InvoicingService (Single Source of Truth — Introduced in Phase C, Extended in D/E)"]
        AcctSvc["IAccountService / AccountService (Allocation-aware Ledger + Fixed Resync — Phases C & E)"]
        PaySvc["IPaymentService + DocumentPaymentSummaryService (Multi-Invoice BLs & Payment/CN Reconciliation — Phase E)"]
        RptSvc["ReportService + DeepSearchController (Allocation-aware Reporting — Phases C & E)"]
    end

    subgraph DB["PostgreSQL (Schema-per-Tenant: tenant_{slug})"]
        TblMerch["tbl_merchandise (v0.47: isinvoicible DEFAULT TRUE, allownegativstock DEFAULT FALSE)"]
        TblStock["tbl_stock (allows negative qty when authorized)"]
        TblDoc["tbl_document (v0.48 in Phase C: + invoicing_status 0/1/2, synced isinvoiced)"]
        TblDM["tbl_document_merchandise (v0.48 in Phase C: PK id, + quantity_invoiced)"]
        TblAlloc["tbl_invoice_bl_line_allocation (v0.48 in Phase C: Unified C/D/E Tracking Table)"]
        TblRel["tbl_document_document_relationship (Canonical: Parent=Invoice, Child=BL)"]
    end

    StockTab --> MerchCtrl --> TblMerch
    DocForm --> StockRepo --> TblStock
    DocForm --> DocCtrl
    LineSel --> DocCtrl --> InvSvc
    SalesList --> DocCtrl
    InvSvc --> TblDoc
    InvSvc --> TblDM
    InvSvc --> TblAlloc
    InvSvc --> TblRel
    InvSvc --> AcctSvc
    InvSvc --> PaySvc
    RptSvc --> TblDoc
    RptSvc --> TblAlloc
```

### 3.2 Shared Components Inventory (Zero Duplication Guarantee)

| Shared Component | Layer | Introduced In | Reused Across | Purpose |
| :--- | :--- | :---: | :--- | :--- |
| **`tbl_invoice_bl_line_allocation`** + `InvoiceBlLineAllocation` + `InvoicingStatus` + `DocumentMerchandise.QuantityInvoiced` (`v0.48`) | DB + Core + Infra | **Phase C** (permanent foundation for C, D, E) | Phase C exclusion, Phase D selective invoicing, Phase E partial multi-invoicing, Cancellation, Ledger, Payments, Reports | Eliminates any historical ambiguity between Phase C invoices and Phase D/E invoices; supports partial quantities (`invoiced_quantity`) from day one per D5. |
| **`IInvoicingService` / `InvoicingService`** | Backend (`Services/`) | **Phase C** (extended without rewrite in D/E) | `CreateInvoice`, `Convert` (BL→Invoice), `DeleteSoft` (Invoice reversal), `GET /Document/invoiceable-bls` | Authoritative `decimal` math, `IsInvoicible` filtering, PostgreSQL `SELECT ... FOR UPDATE` row locking, `pg_advisory_xact_lock` numbering, `tbl_invoice_bl_line_allocation` lifecycle, ledger & payment coordination. |
| **`InvoiceCalculationEngine`** *(internal helper inside `InvoicingService`)* | Backend (`Services/`) | **Phase C** | Single BL, Daily Grouped, Customer Grouped, Selective/Partial Invoicing | Pure deterministic `decimal` calculator: line HT → line discount → optional grouped proportional discount → Net HT → TVA by rate → Fiscal Stamp → TTC. Guarantees $\sum \text{line NetHT} \equiv \text{Header NetHT}$ and $\sum \text{line TVA} \equiv \text{Header TVA}$. |
| **`GET /api/Document/invoiceable-bls`** | Backend API | **Phase D** (runs directly on Phase C `v0.48` schema) | `BLToInvoiceModal`, `CustomerBatchConversionModal`, `CustomerSingleBatchConversionModal` | Server-filtered, tenant-isolated query replacing legacy full-table `GET /Document/_type?_type=5`. Returns BLs with `InvoicingStatus != FullyInvoiced` and per-line `document_merchandise_id`, `isinvoicible`, `quantity`, `quantity_invoiced`, `quantity_remaining_to_invoice`, `invoiced_by_doc_numbers`. |
| **`GroupedInvoiceLineSelector`** | Frontend (`components/sales/`) | **Phase D** (upgraded in Phase E) | `BLToInvoiceModal`, `CustomerBatchConversionModal`, `CustomerSingleBatchConversionModal` | Single expandable BL + line selection table with disabled badges (`Non facturable`, `Déjà facturé`) and live multi-rate VAT / HT / Discount / Stamp / TTC financial summary. |
| **`use-merchandise.ts`** | Frontend (`hooks/`) | **Phase A** | `StockTab` (Settings) and future merchandise config screens | TanStack Query hooks for paginated merchandise flags & mutations with coordinated cache invalidation (`['merchandise-settings']`, `['merchandises']`, `['stocks']`). |

---

## 4. Technical Dependencies

```mermaid
flowchart LR
    G0["GATE 0: Repo Baseline & Env Check"] --> G1["GATE 1: Read-Only SQL Audits (D1 + D8 All Tenants)"]
    G1 --> G2["GATE 2: Approve Phase A"]
    G2 --> PA["Phase A: Settings -> Stock & Hygiene (v0.47)"]
    PA --> G3["GATE 3: Approve Phase B"]
    G3 --> PB["Phase B: Negative Stock (AllowNegativStock)"]
    PA --> G4["GATE 4: Approve Phase C + Unified v0.48 Allocation Schema"]
    PB -. "Recommended before C" .-> G4
    G4 --> PC["Phase C: IsInvoicible Enforcement + InvoicingService + v0.48 Allocation Tracking"]
    PC --> G5["GATE 5: Approve Phase D/E Selective UI, Partial Lifecycle & Payment/CN Reconciliation"]
    G5 --> PD["Phase D: Selective Grouped Invoicing API & UI (on live v0.48)"]
    PD --> PE["Phase E: Partial Multi-Invoice Lifecycle, Reconciliation & Concurrency Hardening"]
    PE --> G6["GATE 6: Staging Integration, Concurrency & Financial Reconciliation"]
    G6 --> G7["GATE 7: Production Deployment Approval"]
```

### Critical Dependency Rules
1. **GATE 1 MUST precede Phase A migration (`v0.47`):** No `ALTER TABLE` or `NULL` backfill runs until the read-only production audit verifies schema completeness and quantifies every `NULL` and `FALSE` row across all `tenant_%` schemas and `public` (and the multi-tenant D8 cross-customer audit is captured).
2. **Phase A MUST precede Phases B and C:** Stopping `DocumentController.Update` from clobbering `tbl_merchandise` flags and giving admins the Settings → Stock tab are mandatory prerequisites for enforcing both `AllowNegativStock` and `IsInvoicible`.
3. **Phase C deploys the permanent `v0.48` allocation schema ONCE (approved at GATE 4):** Because Phase C already excludes `IsInvoicible = false` lines from BLs, deploying `v0.48` at Phase C guarantees **100% of invoices created by `IInvoicingService` have line-level allocation rows from day one** — completely preventing any historical ambiguity when Phases D and E activate.
4. **Phase D UI selective deselection activates alongside Phase E partial-BL payment/credit-note reconciliation & multi-invoice support (GATE 6):** Until Phase E's partial-BL ledger, Section 7.2 payment/credit-note reconciliation, and multi-invoice payment summaries are verified on staging, Phase D's selective UI is gated with Phase E for production go-live (GATE 7).

---

## 5. Phase-by-Phase Execution Plan (Phases A–E)

---

### Phase A — Merchandise Settings & Data Hygiene

#### 1. Business Objective
Provide `Admin` and `SuperAdmin` users with a dedicated **Settings → Stock** tab to view, filter, and safely configure `IsInvoicible` and `AllowNegativStock` per merchandise (individually or in bulk), normalize column defaults cleanly per D1, and eliminate silent flag corruption during sales document edits and inventory creation.

#### 2. Exact Scope
- **Included:**
  - Read-only historical data audit execution & documented `NULL` / incomplete-schema treatment (GATE 1).
  - Normalized column defaults (`isinvoicible DEFAULT TRUE NOT NULL`, `allownegativstock DEFAULT FALSE NOT NULL`) without altering existing intentional `FALSE` values (D1).
  - Paginated/filtered backend merchandise settings API + single & bulk flag-update endpoints restricted to `Admin,SuperAdmin` (D9).
  - New **Settings → Stock** tab (`elance-app.ui/src/components/settings/stock-tab.tsx`) without modifying any existing settings tab behavior.
  - Fix `DocumentController.Add` (`L1212`) and `DocumentController.Update` (`L2306`) so sales documents NEVER overwrite `tbl_merchandise.isinvoicible` or `allownegativstock` on existing merchandise.
  - Fix `InventoryController` (`L206-218`, `L343-355`) to initialize `IsInvoicible = true, AllowNegativStock = false` on newly created merchandise.
  - Fix typo `m.isInvoiceable` / `m.allowNegativStock` in `supplier-return-form.tsx` (`L247, 312`) and missing TS properties on `Stock.merchandise`.
- **Excluded:** Behavioral enforcement of `AllowNegativStock` (Phase B) or `IsInvoicible` (Phase C).

#### 3. Backend Files to Modify
- `wood-app.api/src/ms.webapp.api.acya.core/Entities/Merchandise.cs` — Add default initializers `IsInvoicible { get; set; } = true;`, `AllowNegativStock { get; set; } = false;`.
- `wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Stock/MerchandiseConfiguration.cs` — Add `.HasDefaultValue(true)` on `IsInvoicible` and `.HasDefaultValue(false)` on `AllowNegativStock`.
- `wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/MerchandiseDto.cs` — Add `MerchandiseSettingsQueryDto`, `MerchandiseSettingsItemDto`, `PagedMerchandiseSettingsDto`, `UpdateMerchandiseFlagsDto`, `BulkUpdateMerchandiseFlagsDto`.
- `wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/MerchandiseRepository.cs` — Add `GetPagedForSettingsAsync(...)` (joining `Articles`, `Parents`, aggregated `Stocks` total per merchandise, excluding deleted) and `UpdateFlagsAsync(...)` / `BulkUpdateFlagsAsync(...)` (rejecting/skipping `ArticleType.Service` articles; resolving `UpdatedById` from JWT user claim).
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/MerchandiseController.cs` — Add `GET /api/Merchandise/settings`, `PATCH /api/Merchandise/{id}/flags`, `PATCH /api/Merchandise/bulk-flags`.
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs` — In `Add` (`L1202-1214`) and `Update` (`L2282-2308`), stop calling `merchandise.UpdateFromDto(merchDto)` on existing `Merchandise` rows for sales documents so `IsInvoicible`/`AllowNegativStock` are never silently overwritten.
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/InventoryController.cs` — Explicitly set `IsInvoicible = true, AllowNegativStock = false` when instantiating new `Merchandise` (`L208-215`, `L345-352`).

#### 4. Frontend Files to Modify
- `elance-app.ui/src/types/stock.ts` — Add `isinvoicible: boolean` and `allownegativstock: boolean` to `Stock.merchandise`.
- `elance-app.ui/src/types/merchandise.ts` *(new)* — Interfaces for paginated settings response, filter query, single/bulk flag updates.
- `elance-app.ui/src/services/components/merchandise.service.ts` — Add `getPagedSettings`, `updateFlags`, `bulkUpdateFlags`.
- `elance-app.ui/src/hooks/use-merchandise.ts` *(new)* — React Query hooks (`useMerchandiseSettings`, `useUpdateMerchandiseFlags`, `useBulkUpdateMerchandiseFlags`).
- `elance-app.ui/src/components/settings/stock-tab.tsx` *(new)* — KPI counters, debounced search, category/wood/flag filters, `TablePagination`, inline toggles with optimistic update + error rollback, bulk selection toolbar, disabled service-article switches with tooltip.
- `elance-app.ui/src/app/settings/page.tsx` — Add `'stock'` to `VALID_SETTINGS_TABS` (`L20`), render `<TabsTrigger value="stock">` and `<TabsContent value="stock">` gated by `isAdmin`, add responsive `flex-wrap` / overflow handling on `<TabsList>`.
- `elance-app.ui/src/components/purchases/supplier-return-form.tsx` — Fix `m.isInvoiceable` → `m.isinvoicible` and `m.allowNegativStock` → `m.allownegativstock` (`L247, 312`).
- `elance-app.ui/src/app/purchases/receipt/new/page.tsx` — Reset `newRowIsInvoiceable` (`true`) and `newRowAllowNegativeStock` (`false`) after adding a row (`L550-560`).

#### 5. Database Migrations
- **SQL Script:** `wood-app.api/db/wood/v0.47/01_merchandise_flags_defaults_and_index.sql`
  - Loops over `tenant_%` and `public` where `tbl_merchandise` exists (first adding missing column with `ADD COLUMN IF NOT EXISTS` only if GATE 1 identified an incomplete legacy schema and stakeholders explicitly approved).
  - **Only after GATE 1 approval:** Applies approved `NULL` treatment (e.g., `UPDATE ... SET isinvoicible = TRUE WHERE isinvoicible IS NULL` — **NEVER** touches existing `FALSE` rows per D1).
  - Sets `ALTER COLUMN isinvoicible SET DEFAULT TRUE`, `SET NOT NULL`; `ALTER COLUMN allownegativstock SET DEFAULT FALSE`, `SET NOT NULL`.
  - Adds non-blocking index `CREATE INDEX IF NOT EXISTS idx_tbl_merchandise_settings_flags ON %I.tbl_merchandise (isdeleted, isinvoicible, allownegativstock);`.
- **Baseline Provisioning:** Update `wood-app.api/db/FullDb_Migration/full_migration.sql` (`L404-405`) with `DEFAULT true` / `DEFAULT false` + index.
- **EF Core Alignment:** Idempotent migration using `migrationBuilder.Sql(...)` + updated `WoodAppContextModelSnapshot.cs` (Section 6.1).

#### 6. API Contract Changes
- **Existing endpoints unchanged:** `GET /api/Merchandise`, `GET /api/Merchandise/getref/{_id}`.
- **New endpoints (strictly additive):**
  - `GET /api/Merchandise/settings?search=&categoryId=&isWood=&isInvoicible=&allowNegativStock=&page=1&pageSize=25` → `{ items: MerchandiseSettingsItemDto[], totalCount, page, pageSize, summary: { total, invoicibleCount, nonInvoicibleCount, negativeStockAllowedCount } }`
  - `PATCH /api/Merchandise/{id}/flags` → Body: `{ isInvoicible?: boolean, allowNegativStock?: boolean }` → Returns updated `MerchandiseSettingsItemDto`.
  - `PATCH /api/Merchandise/bulk-flags` → Body: `{ merchandiseIds: number[], isInvoicible?: boolean, allowNegativStock?: boolean }` → Returns `{ updatedCount, skippedServiceCount }`.

#### 7. Dependencies on Previous Phases
- **GATE 0** (repo/test baseline) and **GATE 1** (read-only historical `tbl_merchandise` & D8 audits across all active schemas).

#### 8. Automated Tests
- New backend suite `wood-app.api/tests/MerchandiseSettingsTests.cs`:
  - Pagination, search, category, and boolean filters on `GET /api/Merchandise/settings`.
  - Single & bulk `PATCH` updates persist in `tbl_merchandise` and generate `tbl_audit_log` entries via `AuditTrailInterceptor`.
  - `ArticleType.Service` merchandises cannot be mutated to `IsInvoicible = false` or `AllowNegativStock = false`.
  - Authorization check: non-Admin roles receive `403 Forbidden` (D9).
  - Multi-tenant isolation: updating merchandise ID `X` in `tenant_a` never affects `tenant_b`.
  - Regression guard: `DocumentController.Add` & `Update` on a sales BL preserve existing `tbl_merchandise` flags; `InventoryController.CreateInventory` creates new merchandise with `IsInvoicible = true`.
- Frontend Vitest test for `StockTab` filtering, optimistic toggle, and admin-only visibility.

#### 9. Existing Regression Tests to Preserve
- All **469** existing backend xUnit tests (`dotnet test` — `469 / 469` passing baseline verified in [ACYA_GATE_0_B1_B2_REMEDIATION_REPORT.md](ACYA_GATE_0_B1_B2_REMEDIATION_REPORT.md)), especially `ServiceArticleTests.cs` (5), `DocumentTransporterVehicleIntegrationTests.cs` (6), `ArabicPrintIdentityMultiTenantTests.cs` (7).
- Frontend verification gates per Section 8.2 (Two-Tier Touched-Files ESLint) and Section 8.3 (`npx tsc --noEmit` + Vitest locally; Docker builder-stage build on host network).

#### 10. Security & Authorization Requirements
- `[Authorize(Roles = "Admin,SuperAdmin")]` on `GET /api/Merchandise/settings`, `PATCH /api/Merchandise/{id}/flags`, and `PATCH /api/Merchandise/bulk-flags` (D9).
- Resolve `UpdatedById` strictly from authenticated JWT user claims (never trust a client-supplied `updatedById`).
- All queries execute through tenant-scoped `WoodAppContext` (`tenant_{slug}`); cross-tenant IDs return `404 NotFound`.
- Audit trail automatically recorded via `IAuditable` (`AuditTrailInterceptor`) and visible in Settings → Audit.

#### 11. Production Deployment Strategy
1. Take pre-migration backup (`pg_dump` + `tbl_merchandise` snapshot).
2. Execute idempotent `v0.47/01_merchandise_flags_defaults_and_index.sql` against `wood-app-db`.
3. Safe targeted rebuild of `api` (`sudo docker compose build --no-cache api && sudo docker compose up -d --no-deps api`); verify startup `Migrate()` logs show zero errors across all tenants.
4. Safe targeted rebuild of `elance-app-ui` (`sudo docker compose build --no-cache elance-app-ui && sudo docker compose up -d --no-deps elance-app-ui`).

#### 12. Rollback Strategy
- Purely additive endpoints, UI tab, and non-destructive column defaults/index.
- Code rollback (`git revert` + targeted container rebuild) cleanly removes the Stock tab and new endpoints while leaving `tbl_merchandise` intact.

#### 13. Acceptance Criteria
- [ ] Admin / SuperAdmin sees the **Stock** tab in `/settings`; non-admin users do NOT see it and receive HTTP `403` on the new API endpoints.
- [ ] Toggling `IsInvoicible` or `AllowNegativStock` persists immediately, survives page reload, and creates an audit entry in Settings → Audit.
- [ ] Editing an existing sales BL does NOT overwrite `IsInvoicible` or `AllowNegativStock` in `tbl_merchandise`.
- [ ] Creating an inventory item sets `IsInvoicible = true`.
- [ ] Existing `FALSE` merchandise records were untouched by the migration (verified against GATE 1 snapshot).
- [ ] All existing 7 Settings tabs work identically with zero visual overflow.

---

### Phase B — Negative Stock Management

#### 1. Business Objective
Make per-merchandise `AllowNegativStock = true` reliably functional end-to-end across Sales (BL and Direct Invoice), Stock Transfers, Production, and Supplier Returns (RMF) per D2 — including when current stock is `0`, absent, or already negative, and including wood length pieces with a non-blocking warning per D3 — while keeping `AllowNegativStock = false` strictly blocked.

#### 2. Exact Scope
- **Included:**
  - Fix `StockRepository.GetStockQuantities(int siteId)` (`L18-37`) to project `AllowNegativeStock`, `isInvoicible`, `MerchandiseDescription`, `ArticleReference`, `Unit`, `StockId` AND include active merchandises with `AllowNegativStock == true` that have no `tbl_stock` row at `siteId` (with `StockQuantity = 0`).
  - Harden `StockRepository.HandleTransaction` (`L107-146`) to always load authoritative `Merchandise.AllowNegativStock` from DB by `merchId` (never skip checks when `transaction.Merchandises == null` and never trust client DTO values).
  - Fix `StockRepository.InsertFirstTransaction` (`L153-183`) to accept `(Stock transaction, bool bypassNegativeCheck, bool allowNegativeStock)`:
    - If `Type == Retrieve && Quantity > 0`: throw `InvalidOperationException` when `!bypassNegativeCheck && !allowNegativeStock`; otherwise insert new `Stock` row with **`Quantity = -Math.Abs(transaction.Quantity)`** while preserving all `UpdatedById` and active `AppUser` integrity validations.
  - Keep existing `UpdateStock` (`L220-223`) `Quantity == 0` row removal intact (avoiding regressions in `StockTransferTests` and `UnsoldMerchandiseAnalyticsTests`), because fixed `InsertFirstTransaction` + fixed `GetStockQuantities` cleanly re-create negative rows from `0`/absent stock.
  - Fix `DocumentController.Add` (`L1451-1456`) to return HTTP **400** (`BadRequest(new { message = ex.Message })`) for `InvalidOperationException` stock errors instead of HTTP 500 plain text.
  - Update `StockRepository.GetWoodArticleStockDetails` (`L919-1003`) to allow returning lengths with `RemainingPieces <= 0` when the target merchandise has `AllowNegativStock == true` (per D3), and update `WoodLengthsDialog` to show a **non-blocking warning** when `allowNegative === true` (plus fix the pre-existing `customerInvoiceReturn` bug at `document-form-shell.tsx:2968`).
  - Update `DocumentFormShell` (`L1088-1154`, `L2392-2407`, `L2569-2582`, `L2968`) to enable quantity/wood/glass selection with an amber `"Stock négatif autorisé"` visual indicator when `allowNegativeStock === true` and `stockQuantity <= 0`.
- **Excluded:** Invoicing `IsInvoicible` filtering (Phase C), inventory absolute count logic (`InventoryController.ValidateInventory` stays untouched).

#### 3. Backend Files to Modify
- `wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/StockRepository.cs` (`GetStockQuantities` L18-37, `HandleTransaction` L107-146, `InsertFirstTransaction` L153-183, `UpdateStock` L187-247, `GetWoodArticleStockDetails` L919-1003).
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs` (`Add` L1451-1456 catch `InvalidOperationException` → HTTP 400; verify `Add` never mutates in-memory `AllowNegativStock`).
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/StockService.cs` — Verify `InitiateTransferAsync` / `UpdateTransferAsync` / `ResendTransferAsync` align seamlessly with updated `HandleTransaction` (D2).

#### 4. Frontend Files to Modify
- `elance-app.ui/src/components/sales/document-form-shell.tsx` (`L513-558`, `L1088-1154`, `L1571`, `L2392-2407`, `L2569-2582`, `L2968`).
- `elance-app.ui/src/components/sales/wood-lengths-dialog.tsx` — Add `allowNegative?: boolean` prop; render non-blocking amber warning instead of blocking error when `allowNegative === true` and `nbpieces > availablePieces` (D3).
- `elance-app.ui/src/app/stock/transfer/new/page.tsx` — Verify `allowNegativeStock` from fixed `GetBySite` works cleanly (including zero-stock negative-allowed items) and passes `allowNegative` to `WoodLengthsDialog` (`L1076`).
- `elance-app.ui/src/components/stock/stock-transfer-edit-dialog.tsx` — Pass `allowNegative` to `WoodLengthsDialog` (`L627`) instead of hardcoded `isPurchase={false}`.
- `elance-app.ui/src/components/purchases/supplier-return-form.tsx` — Verify live `allowNegativeStock` badge works cleanly with fixed `GetBySite`.

#### 5. Database Migrations
- **None required.** (`tbl_stock.quantity` is already `double precision NOT NULL` with no `>= 0` CHECK constraint.)

#### 6. API Contract Changes
- **Zero breaking changes.** `StockQuantityDto` (`POST /api/Stock/GetBySite`) already declares `allowNegativeStock` and `isInvoicible` on both backend and frontend; Phase B populates them accurately and includes `AllowNegativStock = true` zero-stock rows.
- `POST /api/Document` returns structured HTTP `400 { message }` (instead of HTTP `500` plain text) on insufficient stock `InvalidOperationException`.

#### 7. Dependencies on Previous Phases
- **Phase A** (Settings → Stock tab + removal of `DocumentController.Update` flag clobbering).

#### 8. Automated Tests
- New backend suite `wood-app.api/tests/NegativeStockValidationTests.cs`:
  - **Disallowed (`AllowNegativStock = false`):** BL & Direct Invoice rejected with HTTP 400 when `stock < qty`, `stock == 0`, or no `tbl_stock` row; also rejected even if caller passes `transaction.Merchandises == null` or spoofs `allownegativstock: true` in request DTO.
  - **Authorized (`AllowNegativStock = true`):**
    - Positive → Negative (`5 - 8 = -3`).
    - Zero / Missing `tbl_stock` row → Negative (`0 - 4 = -4`).
    - Negative → Deeper Negative (`-4 - 2 = -6`).
    - Replenishment via Supplier Receipt (`-6 + 10 = +4`) and exact zero (`-4 + 4 = 0`, row removed, next sale `-2` succeeds).
    - BL `Update` rollback on insufficient stock (for a mixed BL containing one allowed + one disallowed merchandise) leaves both stocks unchanged.
    - BL `DeleteSoft` restores negative stock accurately.
    - `Avoir Client` `DeleteSoft` revert succeeds when `tbl_stock` row was absent (`bypassNegativeCheck: true`).
    - Transfers (`Initiate`/`Update`/`Resend`), Production (`ValidateOrderAsync`), and Supplier Return (`RMF`) all honor `Merchandise.AllowNegativStock` consistently (D2).
    - `GetWoodArticleStockDetails` returns zero/negative remaining pieces when `AllowNegativStock = true`, and still filters `> 0` when `false` (D3).
- Frontend Vitest tests for `DocumentFormShell` stock enable/disable logic and `WoodLengthsDialog` non-blocking negative warning.

#### 9. Existing Regression Tests to Preserve
- `StockTransferTests.cs` (37 tests) — **CRITICAL GATE**
- `ProductionLaborTrackingTests.cs` (29 tests, including `InsertFirstTransaction` user-validation tests) — **CRITICAL GATE**
- `UnsoldMerchandiseAnalyticsTests.cs` (6 tests, including `NegativeStock`/`OutOfStock` classification) — **CRITICAL GATE**
- `ServiceArticleTests.cs` (5 tests)
- `AiSalesAgentTests.cs` (11 tests)

#### 10. Security & Authorization Requirements
- Client-submitted `merchDto.allownegativstock` on sales documents is **never trusted**; backend always reads `tbl_merchandise.allownegativstock` from the active tenant schema.
- `UpdatedById` and active `AppUser` integrity validations in `InsertFirstTransaction` remain strictly enforced.

#### 11. Production Deployment Strategy
- No DB migration. Safe targeted rebuild: `api` first, smoke-test `POST /api/Stock/GetBySite` on staging/prod, then `elance-app-ui`.

#### 12. Rollback Strategy
- Zero DB schema changes; pure code rollback restores previous behavior cleanly. Any negative `tbl_stock.quantity` values created during operation remain valid `double precision` records and reconcile naturally via purchase receipts or physical inventory.

#### 13. Acceptance Criteria
- [ ] Merchandise with `AllowNegativStock = false` is blocked from going negative on BL, Direct Invoice, Transfer, Production, and RMF (HTTP 400 with clear French error message).
- [ ] Merchandise with `AllowNegativStock = true` can be sold from positive, `0`, absent, or already-negative stock and updates `tbl_stock.quantity` accurately.
- [ ] Wood merchandise with `AllowNegativStock = true` displays a non-blocking warning in `WoodLengthsDialog` and allows negative `RemainingPieces` (D3).
- [ ] `POST /api/Stock/GetBySite` returns exact DB values for `allowNegativeStock` and `isInvoicible`.
- [ ] All 37 `StockTransferTests`, 29 `ProductionLaborTrackingTests`, and 6 `UnsoldMerchandiseAnalyticsTests` pass 100%.

---

### Phase C — Non-Invoicible Merchandise Enforcement & Unified Allocation Foundation

> **CONTINUITY GUARANTEE:**  
> Phase C deploys the **permanent `v0.48` line-allocation schema** (`tbl_invoice_bl_line_allocation`, `tbl_document.invoicing_status`, `tbl_document_merchandise.quantity_invoiced`) together with **`IInvoicingService`**. Every single customer BL-derived invoice created from Phase C onward records exact line-level allocations keyed by `DocumentMerchandise.Id`. Therefore, **zero Phase C invoices can ever become historically ambiguous** when Phases D and E activate — and **zero temporary/disposable ledger or tracking logic** is written in Phase C.

#### 1. Business Objective
Enforce `IsInvoicible = false` across all **customer** invoicing workflows — rejecting non-invoicible merchandise on Direct Customer Invoices (D4) and automatically excluding non-invoicible lines during BL-to-Invoice generation (single BL, daily grouped, customer grouped) while keeping original BLs untouched, keeping `TransportFee` invoiceable (D6), keeping supplier invoicing independent (D4), establishing the unified **`v0.48` allocation schema + `IInvoicingService`** with authoritative `decimal` calculations, and resolving pre-existing ledger/reporting/batch-modal bugs (D10).

#### 2. Exact Scope
- **Included:**
  - **Deploy Unified `v0.48` Allocation Schema (Permanent Foundation for Phases C, D, E):**
    - `tbl_invoice_bl_line_allocation` (links `invoice_document_id` + `invoice_line_id` ↔ `source_bl_document_id` + `source_bl_line_id` with `invoiced_quantity numeric(19,4) CHECK (invoiced_quantity > 0)`, `invoiced_net_ht`, `invoiced_tva`, `invoiced_ttc`, `is_deleted`, `created_at`, `updated_by_id`).
    - `tbl_document.invoicing_status` (`0 = NotInvoiced`, `1 = PartiallyInvoiced`, `2 = FullyInvoiced`), keeping `tbl_document.isinvoiced = (invoicing_status == 2)` synchronized.
    - `tbl_document_merchandise.quantity_invoiced` (`numeric(19,4) NOT NULL DEFAULT 0`).
    - Idempotent backfill of pre-Phase C invoiced BLs (`isinvoiced = TRUE AND type = 5` → `invoicing_status = 2`, lines → `quantity_invoiced = quantity`).
  - **Introduce `IInvoicingService` / `InvoicingService` (registered in `ApplicationServiceExtentions.cs`):**
    - Authoritative server-side `decimal` calculation (`InvoiceCalculationEngine`, `MidpointRounding.AwayFromZero` to 3 decimals).
    - Automatic exclusion of `dm.Type == LineType.Merchandise && dm.Merchandise.IsInvoicible == false` on customer BL-to-invoice generation (`LineType.TransportFee` included per D6; `supplierInvoice` independent of `IsInvoicible` per D4).
    - Writes `tbl_invoice_bl_line_allocation` rows for **every** generated customer invoice line from day one (supporting partial quantities in the data model per D5), recomputes `dm.QuantityInvoiced` and `bl.InvoicingStatus` / `bl.IsInvoiced`, and reverses allocations atomically inside `DeleteSoft`.
    - Rejection (HTTP 400) if 0 invoiceable lines remain in selected BLs.
    - Explicit PostgreSQL transaction (`BeginTransactionAsync`) + `SELECT id FROM "{schema}".tbl_document WHERE id = ANY(@blIds) FOR UPDATE` + `pg_advisory_xact_lock` for safe document numbering (replacing broken `lock (_repository)`).
    - Validation that source BLs exist, are not deleted, and have eligible remaining lines.
    - Payment transfer guard per **D7**: transfer BL payments to the invoice **only** when the BL transitions `NotInvoiced → FullyInvoiced` in a single 100%-BL invoice for the same customer (zero non-invoicible lines excluded); when non-invoicible lines remain excluded, preserve existing BL payments on the BL per Section 7.2.
  - **Direct Customer Invoice Enforcement (D4):**
    - Backend `DocumentController.Add` & `Update`: reject any `LineType.Merchandise` line whose DB `Merchandise.IsInvoicible == false` on `DocumentTypes.customerInvoice` (HTTP 400 `MERCHANDISE_NOT_INVOICIBLE`).
    - Frontend `DocumentFormShell`: disable/exclude `isInvoicible === false` merchandises on `customerInvoice` with clear badge (`"Non facturable — utilisez un BL"`).
  - **Fix List-vs-Detail Read Discrepancy:** `DocumentController.GetByType` (`L123-148`) & `MapDocumentToDto` (`L826-851`) read `d.DocumentMerchandises` whenever non-empty (falling back to `ChildDocuments` ONLY for pre-Phase C legacy invoices with 0 `DocumentMerchandises`), and fix `.Include(QuantityMovements.ListOfLengths)` placement.
  - **Fix Pre-Existing Financial / Modal Bugs (D10):**
    - `CustomerBatchConversionModal` & `CustomerSingleBatchConversionModal`: fix hardcoded `billingstatus: BillingStatus.Billed` → `BillingStatus.NotBilled`, fix hardcoded `updatedbyid: 1` → authenticated user ID, fix `currency`/`exchangeRate` property names, apply optional grouped `discountPercent` proportionally to invoice lines on backend (removing header-vs-line divergence).
    - `CreateInvoice`: scope `CheckDailyCeilingAsync` to `customerInvoice` only (not `supplierInvoice`).
    - `AccountService.SyncLedgerForInvoiceAsync` & `ResyncAllLedgerAsync`: compute BL ledger Debit strictly from **`BL_Uninvoiced_Gross_TTC`** (never subtracting `B.TotalCreditNotes`, because credit notes post their own standalone Credit entries in `tbl_account_ledger` — Section 7.2); fix `ResyncAllLedgerAsync` to preserve `PAYMENT_REJECTED` bounced reversals, retain cross-customer BLs, and include `supplierMerchandiseReturn`.
    - `DocumentController.DeleteSoft`: delegate invoice cancellation to `IInvoicingService.ReverseInvoiceAllocationsAsync` (soft-deletes allocations, recomputes `quantity_invoiced` / `invoicing_status` / `isinvoiced`, restores BL ledger entries, and resets `supplierReceipt` on `supplierInvoice` delete).
    - `DocumentController.Convert`: unify `customerDeliveryNote → customerInvoice` through `IInvoicingService` (canonical `Parent = Invoice, Child = BL`, authoritative totals, allocation rows, single ledger sync — fixing ledger double-counting).
    - `ReportService.cs` (`L55, 83`): count `(line.Quantity - line.QuantityInvoiced)` for `customerDeliveryNote` lines alongside active `customerInvoice` lines — permanently eliminating double-counting for both fully-invoiced and partially-excluded BLs.
    - `print-utils.ts` (`L88-93`): fix `TransportFee` `19%` TVA label in printed VAT breakdown; filter `BOUNCED` payments from printed payment summary.
- **Excluded:** Line-level user checkboxes / `GET /api/Document/invoiceable-bls` (Phase D) and multi-invoice UI/recouvrement/summary activation (Phase E).

#### 3. Backend Files to Modify
- **New:** `wood-app.api/src/ms.webapp.api.acya.common/InvoicingStatus.cs` (`NotInvoiced = 0, PartiallyInvoiced = 1, FullyInvoiced = 2`)
- **New:** `wood-app.api/src/ms.webapp.api.acya.core/Entities/InvoiceBlLineAllocation.cs`
- **New:** `wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Document/InvoiceBlLineAllocationConfiguration.cs`
- **New:** `wood-app.api/src/ms.webapp.api.acya.core/Interfaces/IInvoicingService.cs`
- **New:** `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs`
- `wood-app.api/src/ms.webapp.api.acya.core/Entities/Document.cs` & `DocumentConfiguration.cs` — Add `InvoicingStatus`.
- `wood-app.api/src/ms.webapp.api.acya.core/Entities/DocumentMerchandise.cs` & `DocumentMerchandiseConfiguration.cs` — Add `QuantityInvoiced` + computed `QuantityRemainingToInvoice`.
- `wood-app.api/src/ms.webapp.api.acya.infrastructure/WoodAppContext.cs` — Add `DbSet<InvoiceBlLineAllocation>`.
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Extentions/ApplicationServiceExtentions.cs` — Register `services.AddScoped<IInvoicingService, InvoicingService>();`.
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs`:
  - `Add` & `Update`: enforce D4 (`IsInvoicible == false` rejected on `customerInvoice`).
  - `CreateInvoice` (`L1630-1957`): delegate to `IInvoicingService.CreateInvoiceFromDocumentsAsync(...)`.
  - `Convert` (`L2508-2647`): route `customerDeliveryNote → customerInvoice` through `IInvoicingService`.
  - `DeleteSoft` (`L1525-1610`): delegate invoice reversal & BL ledger restoration to `IInvoicingService` / `IAccountService`; also reset `supplierReceipt` status on `supplierInvoice` delete.
  - `GetByType` (`L123-148`) & `MapDocumentToDto` (`L826-851`): read `d.DocumentMerchandises` first; populate `deliveryNoteDocNumbers` cleanly from both directions.
  - `GetInvoiceById` (`L2043-2050`): populate `deliveryNoteDocNumbers` from both `ChildDocuments` and legacy `ParentDocuments`.
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/AccountService.cs` — Allocation-based `SyncLedgerForInvoiceAsync` (using `BL_Uninvoiced_Gross_TTC`) & fixed `ResyncAllLedgerAsync`.
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/ReportService.cs` (`L55, 83`) — Allocation-aware `Quantity - QuantityInvoiced` filtering.
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PdfTemplates/CommercialDocumentTemplate.cs` — Render `deliveryNoteDocNumbers` and multi-rate VAT / discounts cleanly.

#### 4. Frontend Files to Modify
- `elance-app.ui/src/components/sales/document-form-shell.tsx` — When `docType === DocumentTypes.customerInvoice`, disable/filter `isInvoicible === false` merchandises with informative badge (D4).
- `elance-app.ui/src/components/sales/bl-to-invoice-modal.tsx` — Preview included vs excluded (`IsInvoicible = false`) lines, display dynamically recalculated invoice totals, block submission if 0 invoiceable lines.
- `elance-app.ui/src/components/sales/customer-batch-conversion-modal.tsx` — Fix `billingstatus: BillingStatus.NotBilled`, real `updatedbyid`, `currency`/`exchangeRate`, preview non-invoicible exclusion, align `discountPercent`/`isRounded` per GATE 4 D8 audit outcome.
- `elance-app.ui/src/components/sales/customer-single-batch-conversion-modal.tsx` — Fix `billingstatus: BillingStatus.NotBilled`, real `updatedbyid`, `currency`/`exchangeRate`, preview non-invoicible exclusion.
- `elance-app.ui/src/components/print/print-utils.ts` (`L88-93`) — Fix `TransportFee` `19%` VAT rate in `getTvaBreakdown`.
- `elance-app.ui/src/components/print/invoice-standard.tsx` & `invoice-light.tsx` — Filter `BOUNCED` payments out of printed payment block; display `19%` for `TransportFee`.

#### 5. Database Migrations
- **SQL Script (Unified C/D/E Foundation):** `wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql` (strictly idempotent across `tenant_%` and `public`):
  1. `CREATE TABLE IF NOT EXISTS %I.tbl_invoice_bl_line_allocation (...)` + partial active indexes on `(source_bl_line_id)`, `(source_bl_document_id)`, and `(invoice_document_id)` `WHERE is_deleted = false`.
  2. `ALTER TABLE %I.tbl_document ADD COLUMN IF NOT EXISTS invoicing_status integer NOT NULL DEFAULT 0;`
  3. `ALTER TABLE %I.tbl_document_merchandise ADD COLUMN IF NOT EXISTS quantity_invoiced numeric(19,4) NOT NULL DEFAULT 0;`
  4. Idempotent backfill for pre-Phase C historical invoiced BLs (strictly guarded so re-runs are no-ops):
     - `UPDATE %I.tbl_document SET invoicing_status = 2 WHERE isinvoiced = TRUE AND invoicing_status = 0 AND type = 5;`
     - `UPDATE %I.tbl_document_merchandise dm SET quantity_invoiced = dm.quantity FROM %I.tbl_document d WHERE dm.documentid = d.id AND d.isinvoiced = TRUE AND d.type = 5 AND dm.quantity_invoiced = 0;`
- **Baseline Provisioning:** Update `wood-app.api/db/FullDb_Migration/full_migration.sql` with `tbl_invoice_bl_line_allocation`, `invoicing_status`, `quantity_invoiced`, FKs, and indexes.
- **EF Core Alignment:** Idempotent `migrationBuilder.Sql(...)` migration + updated `WoodAppContextModelSnapshot.cs` (Section 6.1).

#### 6. API Contract Changes
- `POST /api/Document/createinvoice` request remains 100% backward-compatible; response adds additive fields `{ id, docRef, message, totalHt, totalTva, totalTtc, excludedNonInvoicibleLinesCount }`.
- `POST /api/Document` & `PUT /api/Document/{id}` return HTTP `400 { code: "MERCHANDISE_NOT_INVOICIBLE", message, merchandiseIds }` if a `customerInvoice` includes an `IsInvoicible = false` merchandise.

#### 7. Dependencies on Previous Phases
- **Phase A** (mandatory) + **GATE 1** audit confirmation (D1 & D8) + **GATE 4** sign-off approving Phase C **and** the unified `v0.48` allocation schema.

#### 8. Automated Tests
- New backend suite `wood-app.api/tests/InvoicingAndFinancialIntegrityTests.cs`:
  - Direct Customer Invoice rejects `IsInvoicible = false` (HTTP 400); allows `IsInvoicible = true` and `TransportFee`.
  - Supplier Invoice (`FA` and `BR → FA`) succeeds even when `IsInvoicible = false` (D4).
  - BL with mixed lines (`Fer` invoicible + `Gravier` non-invoicible) → Invoice contains ONLY `Fer`, writes exact `tbl_invoice_bl_line_allocation` row for `Fer` (`Gravier.QuantityInvoiced == 0`), original BL untouched, invoice totals recalculated server-side in `decimal` ignoring tampered client totals.
  - BL with ONLY non-invoicible lines → rejected with HTTP 400.
  - `DeleteSoft` of Phase C invoice soft-deletes its `tbl_invoice_bl_line_allocation` rows, resets `QuantityInvoiced = 0`, resets `InvoicingStatus = NotInvoiced`, and restores full BL ledger entry.
  - `GetByType`, `MapDocumentToDto`, `GetInvoiceById`, and `GetPdf` all return ONLY the invoice's own lines (never leaking excluded BL lines).
  - Ledger equilibrium test: `AccountLedger` after invoicing mixed BL equals `Excluded BL Gross TTC + Invoice TTC` (zero lost debt, zero double-counting of credit notes); `ResyncAllLedgerAsync` produces identical balance (`0.000 DT` variance) and preserves bounced `PAYMENT_REJECTED` reversals.
  - `DocumentController.Convert` (BL→Invoice) creates canonical `Parent = Invoice, Child = BL` + allocations with zero ledger double-counting.
  - `ReportService` Sales & Profitability exports do NOT double-count invoiced BLs and preserve uninvoiced non-invoicible lines.
  - Batch invoices with 0 payments persist `BillingStatus.NotBilled` (visible in Recouvrement).

#### 9. Existing Regression Tests to Preserve
- `DeliveryNotePaymentStatusTests.cs` (10 tests) — **CRITICAL GATE**
- `PaymentTreasuryAndAccountingTests.cs` (6 tests) — **CRITICAL GATE**
- `QwertyIntegrationTests.cs` (9 tests) — **CRITICAL GATE**
- `ServiceArticleTests.cs` (5 tests)
- `DeliveryTrackingTests.cs` (33 tests)

#### 10. Security & Authorization Requirements
- Never trust client-submitted unit prices, discounts, VAT amounts, or document totals in `CreateInvoice` — derive everything server-side from authoritative DB BL lines, `AppVariable` tax rates, and `tbl_merchandise.isinvoicible`.
- Row-locking SQL (`SELECT id FROM "{schema}".tbl_document WHERE id = ANY(@blIds) FOR UPDATE`) MUST validate `schema` strictly from `WoodAppContext.SchemaName` and parameterize `@blIds`.
- Enforce tenant isolation on all `docChildrenIds`.

#### 11. Production Deployment Strategy
1. Full pre-migration logical backup of `wood-app-db` (`pg_dump`).
2. Run idempotent `v0.48/01_partial_merchandise_invoicing.sql` across all `tenant_%` schemas + `public`; verify backfill row counts against pre-migration `COUNT(*) WHERE isinvoiced = TRUE AND type = 5`.
3. Safe targeted rebuild of `api` (`--no-cache`, `--no-deps`); inspect logs confirming startup `Database.Migrate()` completes cleanly across all tenants.
4. Safe targeted rebuild of `elance-app-ui`.
5. Execute smoke verification on staging/test customer covering Direct Invoice, Single BL conversion (with non-invoicible line), Batch Invoice, and Invoice `DeleteSoft`.

#### 12. Rollback Strategy
- `v0.48` schema changes are 100% additive (new table + new defaulted columns; zero `DROP COLUMN` or destructive schema changes).
- Pre-usage rollback: immediate targeted redeploy of previous `api` and `elance-app-ui` images (old code safely ignores the new table/columns).
- Post-usage rollback: verify/reconcile any invoices with excluded non-invoicible lines first, then roll back containers. Never execute `DROP TABLE` without explicit authorization.

#### 13. Acceptance Criteria
- [ ] `v0.48` allocation schema is live across all tenant schemas, `full_migration.sql`, and EF migrations with verified historical backfill.
- [ ] Every customer BL-derived invoice created via `CreateInvoice` or `Convert` writes `tbl_invoice_bl_line_allocation` rows keyed by `DocumentMerchandise.Id`.
- [ ] Direct Customer Invoice blocks `IsInvoicible = false` merchandises on UI and API (D4); Supplier Invoices are unaffected.
- [ ] Single BL, Daily Grouped, and Customer Grouped invoicing automatically exclude `IsInvoicible = false` lines while keeping `TransportFee` invoiceable (D6) and leaving original BL lines/totals untouched.
- [ ] Server-side `decimal` math guarantees `Sum(line NetHT) == Header NetHT` and `Sum(line TVA) == Header TVA` (even with grouped discounts).
- [ ] Customer ledger never loses uninvoiced non-invoicible BL debt and never double-counts invoiced BLs or credit notes; `DeleteSoft` reverses allocations and restores BL ledger entries cleanly.
- [ ] Unpaid batch invoices persist `BillingStatus = NotBilled` and appear in Customer Recouvrement.
- [ ] `ReportService` exports show zero double-counting of invoiced BLs.

---

### Phase D — Selective Grouped Invoicing

> **NO SCHEMA REDESIGN REQUIRED:** Phase D builds directly on the live **`v0.48` allocation schema** and **`IInvoicingService`** delivered in Phase C. Zero new tables or columns are introduced.

#### 1. Business Objective
Replace blind whole-BL batch selection with an intuitive, transparent line-level selector across **Daily Grouped Invoicing**, **Customer Grouped Invoicing**, and **Single BL Conversion** — showing each BL's individual lines, disabling non-invoicible and already-invoiced lines, and computing an accurate live financial summary (HT, discounts, VAT by rate, fiscal stamp, Net TTC).

#### 2. Exact Scope
- **Included:**
  - Expose `document_merchandise_id` (`dm.Id`) and line invoicing metadata (`quantity_invoiced`, `quantity_remaining_to_invoice`, `invoiced_by_doc_numbers`) on `MerchandiseDto` and frontend `Merchandise` type.
  - Build dedicated, server-filtered **`GET /api/Document/invoiceable-bls`** endpoint replacing the unscalable client-side `GET /Document/_type?_type=5` fetch in both batch modals.
  - Extend `GenerateInvoiceDto` with backward-compatible optional `selectedLines: SelectedInvoiceLineDto[]` (`source_bl_document_id`, `source_bl_line_id`, `quantity` — backend accepts partial `quantity` from day one per D5).
  - Build one reusable **`GroupedInvoiceLineSelector`** React component shared across:
    1. `CustomerBatchConversionModal` (Daily Grouped)
    2. `CustomerSingleBatchConversionModal` (Customer Grouped)
    3. `BLToInvoiceModal` (Single BL → Invoice)
  - Initial UI exposes **whole-line checkboxes** per D5 (each checked line submits `quantity = line.quantity_remaining_to_invoice`), while non-invoicible lines appear disabled (`"Non facturable"`) and already-invoiced lines appear disabled (`"Déjà facturé — FA-..."`).
  - Dynamic live financial summary panel: Subtotal HT, Remise, **TVA breakdown by rate** (including `TransportFee` 19%), Droit de Timbre, Net TTC à payer.
- **Production Release Coordination:** Phase D's UI permitting users to deselect eligible lines from a BL deploys to production **together with** Phase E's partial-BL payment/credit-note reconciliation, multi-invoice payment summaries, and staging concurrency sign-off (GATE 6 → GATE 7).

#### 3. Backend Files to Modify
- `wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/MerchandiseDto.cs` — Add `document_merchandise_id`, `quantity_invoiced`, `quantity_remaining_to_invoice`, `invoiced_by_doc_numbers`.
- `wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/GenerateInvoiceDto.cs` — Add `SelectedInvoiceLineDto` (`source_bl_document_id`, `source_bl_line_id`, `quantity`) and `List<SelectedInvoiceLineDto>? selectedLines`.
- `wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/InvoiceableBlDto.cs` *(new)* — Structured response DTO for `GET /api/Document/invoiceable-bls`.
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs` — Add `GET /api/Document/invoiceable-bls`; populate `document_merchandise_id`, `quantity_invoiced`, and `quantity_remaining_to_invoice` in `GetByType`, `MapDocumentToDto`, `GetInvoiceById`.
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs` — Implement `GetInvoiceableBlsAsync(filter)` and `selectedLines` validation & allocation processing inside `CreateInvoiceFromDocumentsAsync`.

#### 4. Frontend Files to Modify
- `elance-app.ui/src/types/document.ts` — Add `InvoicingStatus` enum (`NotInvoiced = 0, PartiallyInvoiced = 1, FullyInvoiced = 2`), `document_merchandise_id`, `quantity_invoiced`, `quantity_remaining_to_invoice`, `invoiced_by_doc_numbers`, `SelectedInvoiceLinePayload`, `InvoiceableBl`.
- `elance-app.ui/src/services/components/document.service.ts` — Add `getInvoiceableBls(params)` and update `createInvoice` payload typing to accept `selectedLines`.
- `elance-app.ui/src/hooks/use-documents.ts` — Add `useInvoiceableBls(params)`.
- **New Shared Component:** `elance-app.ui/src/components/sales/grouped-invoice-line-selector.tsx` — Shared expandable BL/line selector + dynamic financial summary (HT, Remise, multi-rate TVA, Timbre, TTC).
- `elance-app.ui/src/components/sales/customer-batch-conversion-modal.tsx` — Migrate from `getByType(5)` to `useInvoiceableBls` + `GroupedInvoiceLineSelector`.
- `elance-app.ui/src/components/sales/customer-single-batch-conversion-modal.tsx` — Migrate from `getByType(5)` to `useInvoiceableBls` + `GroupedInvoiceLineSelector`.
- `elance-app.ui/src/components/sales/bl-to-invoice-modal.tsx` — Embed `GroupedInvoiceLineSelector` (single BL mode).

#### 5. Database Migrations
- **None required.** Uses the `v0.48` schema deployed in Phase C.

#### 6. API Contract Changes
- **New Endpoint:**
  - `GET /api/Document/invoiceable-bls?mode=daily|customer|single&date=&startDate=&endDate=&customerId=&siteId=&blId=`
  - Returns only non-deleted `customerDeliveryNote` documents where `invoicing_status != FullyInvoiced` (or specific `blId`), with full line breakdown including `document_merchandise_id`, `line_type`, `isinvoicible`, `quantity`, `quantity_invoiced`, `quantity_remaining_to_invoice`, `unit_price_ht`, `discount_percentage`, `tva_rate`, `cost_net_ht`, `tva_value`, `cost_ttc`, and `invoiced_by_doc_numbers[]`.
- **Extended Endpoint (Backward-Compatible):**
  - `POST /api/Document/createinvoice`: accepts optional `selectedLines: [{ source_bl_document_id, source_bl_line_id, quantity }]`. If omitted (e.g., `SupplierReceiptToInvoiceModal`), falls back to all eligible remaining lines of `docChildrenIds`.

#### 7. Dependencies on Previous Phases
- **Phase C** (`v0.48` schema + `IInvoicingService`) + **GATE 5** approval.

#### 8. Automated Tests
- Backend: `GET /api/Document/invoiceable-bls` filtering (by date, date range, customer, site, excluding deleted and `FullyInvoiced` BLs, including `PartiallyInvoiced` BLs); `selectedLines` validation rejecting non-invoicible lines, deleted BLs, mismatched `source_bl_document_id`, or zero/negative quantities.
- Frontend (Vitest): `GroupedInvoiceLineSelector` unit tests verifying disabled states (`Non facturable` vs `Déjà facturé`), select-all per BL skipping disabled lines, exact dynamic financial summary across mixed VAT rates (7%, 13%, 19%, `TransportFee` 19%), line discounts, grouped discount, and fiscal stamp.

#### 9. Existing Regression Tests to Preserve
- All Phase A–C tests + `DeliveryNotePaymentStatusTests.cs` + `QwertyIntegrationTests.cs` + `sales-quote-print-and-form.test.tsx` + `document-address-print.test.tsx`.

#### 10. Security & Authorization Requirements
- `GET /api/Document/invoiceable-bls` inherits `[Authorize]` and tenant isolation via `WoodAppContext`; respects user site/sales permissions.
- Backend re-validates every `source_bl_line_id` against DB `tbl_document_merchandise` & `tbl_merchandise.isinvoicible` — tampering with client requests cannot force-invoice a disabled line or alter unit prices.

#### 11. Production Deployment Strategy
- Released to production together with Phase E at **GATE 7** after full **GATE 6** staging soak verification.

#### 12. Rollback Strategy
- `GET /api/Document/invoiceable-bls` and `selectedLines` are strictly additive; frontend can be rolled back independently without breaking backend APIs.

#### 13. Acceptance Criteria
- [ ] All three customer invoicing modals load eligible BLs via `GET /api/Document/invoiceable-bls` (zero full-table `GET /Document/_type?_type=5` downloads).
- [ ] `IsInvoicible = false` lines appear visibly disabled with `"Non facturable"` badge and cannot be selected.
- [ ] `TransportFee` lines appear selectable and calculate 19% VAT accurately (D6).
- [ ] Live summary totals (HT, Remise, TVA by rate, Timbre, TTC) match backend-persisted invoice totals to `0.000` DT.

---

### Phase E — Partial Grouped Invoicing

> **NO SCHEMA REDESIGN REQUIRED:** Phase E completes the full multi-invoice-per-BL lifecycle directly on the **`v0.48` allocation schema** deployed in Phase C and the **`GroupedInvoiceLineSelector`** built in Phase D.

#### 1. Business Objective
Deliver complete, concurrency-safe **partial merchandise invoicing** — enabling a single BL (e.g., `Fer` 5,000 DT + `Bois` 2,000 DT + `Ciment` 1,000 DT) to be invoiced across multiple invoices over time, disabling previously invoiced lines on subsequent runs, preserving original BLs untouched, supporting clean invoice cancellation/reversal, implementing airtight BL payment and credit-note reconciliation (Section 7.2 & 7.3), and maintaining 100% accuracy across customer balances, payments, recouvrement, PDFs, and analytics.

#### 2. Exact Scope
- **Included:**
  - **Concurrency & Duplicate Invoicing Protection (Hardened in `InvoicingService`):**
    - Inside `BeginTransactionAsync()`: `SELECT id FROM "{schema}".tbl_document WHERE id = ANY(@blIds) FOR UPDATE` (schema dynamically from `WoodAppContext.SchemaName`).
    - Re-query active `tbl_invoice_bl_line_allocation` after acquiring lock; enforce `requestedQty <= (blLine.Quantity - activeInvoicedQty) + 0.0001m` — rejecting over-invoicing or concurrent duplicates with HTTP `409 Conflict` (`LINE_ALREADY_INVOICED`).
    - Document numbering protected by `pg_advisory_xact_lock` per `(schema, prefix)` inside the same transaction.
  - **BL Status & Mutation Guards:**
    - Recompute BL `InvoicingStatus`:
      - `NotInvoiced` (`0`): total active invoiced qty == 0.
      - `PartiallyInvoiced` (`1`): total active invoiced qty > 0 AND at least one eligible (`IsInvoicible == true` or `TransportFee`) line has `remainingQty > 0.0001`.
      - `FullyInvoiced` (`2`): total active invoiced qty > 0 AND ALL eligible lines have `remainingQty <= 0.0001` (`bl.IsInvoiced = true`).
    - Block `DELETE /Document/DeleteSoft/{id}` AND `PUT /Document/{id}` on any BL where `InvoicingStatus != NotInvoiced` (any active allocation exists).
  - **Invoice Cancellation & Reversal (`DeleteSoft`):**
    - Inside `DeleteSoft`'s DB transaction:
      1. Enforce payment cancellation policy (Q2: block deletion if direct non-deleted payments exist on the invoice, or return single-BL transferred payments if approved).
      2. Mark all `tbl_invoice_bl_line_allocation` rows where `invoice_document_id == doc.Id` as `is_deleted = true`.
      3. Recompute `quantity_invoiced` on every affected `source_bl_line_id`.
      4. Recompute `invoicing_status` and `isinvoiced` on every affected `source_bl_document_id` (e.g., `FullyInvoiced → PartiallyInvoiced` or `PartiallyInvoiced → NotInvoiced`).
      5. Delete the invoice's `AccountLedger` entry AND recompute/restore every affected BL's `AccountLedger` entry for its updated `BL_Uninvoiced_Gross_TTC`.
  - **Existing BL Payments & Credit Notes Reconciliation, Summaries & Recouvrement (D7, Q3 & Section 7.2):**
    - `InvoicingService`: transfer BL payments to the invoice **ONLY** when the BL transitions `NotInvoiced → FullyInvoiced` in a single 100%-BL invoice for the same customer (zero excluded non-invoicible lines); otherwise **preserve existing payments on the BL**.
    - `PaymentService.EnsureNotInvoicedDeliveryNote` (`L550-572`): compute $\text{BL\_Uninvoiced\_Remaining}(B) = \max(0, \text{BL\_Uninvoiced\_Gross\_TTC}(B) - P_{\text{BL}}(B) - C_{\text{BL}}(B) - B.\text{RS})$. Allow direct payments on `PartiallyInvoiced` BLs (or BLs with non-invoicible remainder) strictly up to $\text{BL\_Uninvoiced\_Remaining}(B)$ (and block if $\le 0.005$ or fully covered by existing BL payments/credit notes).
    - `PaymentService.GetCustomerRecouvrementAsync` (`L840-875`):
      - Include open invoices with $\text{Inv\_Remaining}(F) > 0.005$.
      - Include `PartiallyInvoiced` / uninvoiced BLs **ONLY** where $\text{BL\_Uninvoiced\_Remaining}(B) > 0.005$, reporting `TotalAmount = BL_Uninvoiced_Net_After_CN`, `TotalPaid = P_BL,applied`, `Remaining = BL_Uninvoiced_Remaining` (NEVER negative!).
      - Compute and expose `AvailableCustomerCredits` (`AvailableBlPrepaymentCredit` + `AvailableInvoiceExcessCredit` + unallocated customer payments + standalone credit notes) and `NetRecouvrementDue = OpeningBalance + TotalOpenUnpaid - AvailableCustomerCredits` so Recouvrement reconciles to `AccountService.GetCurrentBalanceAsync` to **`0.000 DT`**!
    - `DocumentPaymentSummaryService.cs`:
      - Upgrade `Dictionary<int, LinkedInvoiceProjection>` (`L63, 111, 134`) to support **multiple linked invoices per BL** (`linked_invoices: LinkedInvoiceSummaryDto[]`) + `invoicing_summary` (`invoicing_status`, `invoiced_amount_ttc`, `remaining_to_invoice_ttc`, `applied_bl_payment_amount`, `excess_bl_credit`), keeping `linked_invoice` populated with the latest active invoice for backward UI compatibility.
  - **Analytics & Deep Search (D10):**
    - `DeepSearchController.cs` (`L225-226, 482-484`): deduct active `QuantityInvoiced` / `invoiced_ttc` on `PartiallyInvoiced` BLs so margins and outstanding sales count every line **exactly once**.
  - **Frontend Status Badges, Recouvrement Credit Display & Detail Drawer:**
    - `sales/page.tsx`: display 3-state invoicing badge on BLs (`Non facturé`, `Partiellement facturé`, `Facturé`), keep `"Convertir en Facture"` enabled while `invoicing_status !== FullyInvoiced`, disable Edit/Delete when `invoicing_status !== NotInvoiced`.
    - `document-detail-drawer.tsx`: list all linked invoices on a BL (with doc numbers & allocated totals) + BL excess credit indicator + clean source-BL section on invoices.
    - Customer Recouvrement UI: display `AvailableCustomerCredits` (`"Acomptes / Avoirs disponibles"`) alongside `NetRecouvrementDue` so users clearly see why net balance matches the ledger to `0.000 DT`.

#### 3. Backend Files to Modify
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs` — Full multi-invoice allocation validation, `409 Conflict` duplicate guard, D7 full-BL-only transfer check.
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs` — Block BL edit/delete when `InvoicingStatus != NotInvoiced`; enforce Q6 Finance policy on BL-linked credit notes.
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/DocumentPaymentSummaryService.cs` — Multi-invoice `linked_invoices[]`, `invoicing_summary`, `applied_bl_payment_amount`, `excess_bl_credit`.
- `wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/Payment/CustomerRecouvrementDto.cs` *(or equivalent DTO file)* — Add `AvailableBlPrepaymentCredit`, `AvailableCustomerCredits`, and `NetRecouvrementDue`.
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PaymentService.cs` — Implement Section 7.2 reconciliation in `EnsureNotInvoicedDeliveryNote` & `GetCustomerRecouvrementAsync`; stop `CreateAsync` from calling `SyncLedgerForInvoiceAsync` on BL payments.
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DeepSearchController.cs` — Allocation-aware deduction on `PartiallyInvoiced` BLs.

#### 4. Frontend Files to Modify
- `elance-app.ui/src/types/document.ts` & payment/recouvrement TS types — Add `linked_invoices`, `invoicing_summary`, `invoicing_status`, `available_bl_prepayment_credit`, `available_customer_credits`, `net_recouvrement_due`.
- `elance-app.ui/src/app/sales/page.tsx` — 3-state invoicing badge, allow invoicing action on `PartiallyInvoiced` BLs, block edit/delete on `PartiallyInvoiced` BLs.
- `elance-app.ui/src/components/sales/document-detail-drawer.tsx` — Multi-invoice links section on BLs + excess credit display + clean source-BL section on invoices.
- `elance-app.ui/src/components/sales/grouped-invoice-line-selector.tsx` — Display `Déjà facturé (FA-...)` disabled state and remaining-line indicators cleanly.
- Customer Recouvrement component (`elance-app.ui/src/components/treasury/` or `sales/` recouvrement modal) — Render `AvailableCustomerCredits` & `NetRecouvrementDue`.

#### 5. Database Migrations
- **None required.** Runs directly on the `v0.48` schema deployed in Phase C.

#### 6. API Contract Changes
- **Strictly Additive DTO Fields:**
  - `DocumentDto`: `invoicing_status`, `invoiced_amount_ttc`, `remaining_to_invoice_ttc`.
  - `DocumentPaymentSummaryDto`: `linked_invoices[]` (keeping `linked_invoice` for legacy UI consumers), `invoicing_summary`.
  - `CustomerRecouvrementDto`: `available_bl_prepayment_credit`, `available_customer_credits`, `net_recouvrement_due`.
- **Error Responses:**
  - `409 Conflict` (`{ code: "LINE_ALREADY_INVOICED", sourceBlLineId, requestedQuantity, remainingQuantity }`) on duplicate/concurrent over-invoicing.
  - `400 BadRequest` on attempting to edit/delete a `PartiallyInvoiced` or `FullyInvoiced` BL, or overpaying a BL's uninvoiced remainder.

#### 7. Dependencies on Previous Phases
- **Phases A, B, C (`v0.48`), and D** + **GATE 5** approval (including Finance approval on **Q6**).

#### 8. Automated Tests
- New comprehensive backend suite `wood-app.api/tests/PartialMerchandiseInvoicingTests.cs`:
  - **Section 7.3.A Primary & Under-Paid Scenarios** (`8,000` BL / `6,000` pre-paid / `5,001` FA-1 / `3,001` FA-2 / FA-1 cancel + `1,000` under-paid counter-case).
  - **Section 7.3.B Invoice-Linked Credit Note Scenario** (`AV-001` = `1,000` on `FA-010` — verifies Q3 untouched `quantity_invoiced`/allocations, `Inv_Remaining = 4,001`, `BL_ExcessCredit = 3,000`, `AccountLedger == ResyncAllLedgerAsync == NetRecouvrementDue == +1,001.000 DT`).
  - **Section 7.3.C BL-Linked Credit Note Scenarios** (`AV-002` = `1,000` on `BL-001` for BOTH pre-paid `6,000` and under-paid `1,000` BLs — proves zero double-counting of `AV-002`, `AccountLedger == ResyncAllLedgerAsync == NetRecouvrementDue` to `0.000 DT`).
  - **Partial quantity backend test (D5):** Invoice 3 of 10 units on line #1, then 7 of 10 on line #1, reject 0.5 extra → verifies day-one partial-quantity support in DB and `InvoicingService`.
  - **Multi-BL same-`MerchandiseId` grouped invoice:** BL-1 (Fer) + BL-2 (Fer) in one invoice → separate allocations by `source_bl_line_id`; cancelling invoice reverses both accurately.
  - **BL edit/delete protection:** Rejects `PUT` and `DeleteSoft` on `PartiallyInvoiced` BL.
  - **PostgreSQL Real Concurrency Test (GATE 6 Staging):** Two parallel HTTP requests attempting to invoice the same BL line simultaneously → exactly 1 succeeds (HTTP 200) and 1 fails (HTTP 409); zero duplicate rows in `tbl_invoice_bl_line_allocation`.
  - **Historical Compatibility:** Pre-Phase C invoiced BL (`IsInvoiced = true`, 0 allocation rows, both relationship directions) remains excluded from `invoiceable-bls`, displays correctly in `DocumentPaymentSummaryService`, and does not break `ResyncAllLedgerAsync`.
  - **Multi-Tenant Isolation:** Parallel invoicing across `tenant_a` and `tenant_b` cannot read, lock, or allocate cross-tenant BL lines.

#### 9. Existing Regression Tests to Preserve
- **ALL 469 existing backend tests** (`dotnet test` — `469 / 469` baseline, plus all new Phase A–E suites) — zero failed, zero skipped, zero regressions.
- Especially: `DeliveryNotePaymentStatusTests.cs` (10), `PaymentTreasuryAndAccountingTests.cs` (6), `QwertyIntegrationTests.cs` (9), `StockTransferTests.cs` (37), `ProductionLaborTrackingTests.cs` (29), `DeliveryTrackingTests.cs` (33).
- Frontend verification gates per Sections 8.2 & 8.3.

#### 10. Security & Authorization Requirements
- Row-locking SQL (`SELECT id FROM "{schema}".tbl_document ... FOR UPDATE`) strictly resolves `schema` from `WoodAppContext.SchemaName` with parameterized `@blIds`.
- Verify every `source_bl_line_id` belongs to a non-deleted BL in the active tenant schema and matches `source_bl_document_id`.

#### 11. Production Deployment Strategy
1. Full **GATE 6** staging verification on a cloned tenant database (`tenant_socobois` clone) + real PostgreSQL concurrency test + Ledger & Recouvrement Reconciliation Report (`0.000 DT` drift across all payment and credit-note scenarios).
2. No new DB migration (`v0.48` already live since Phase C); take routine pre-deploy `pg_dump` safety snapshot.
3. Safe targeted rebuild of `api`, inspect container logs and `/health`.
4. Safe targeted rebuild of `elance-app-ui`.
5. Execute production post-deploy smoke checklist.

#### 12. Rollback Strategy
- Zero new DDL in Phase E.
- **Before partial multi-invoices are created in production:** immediate targeted container rollback restores Phase C behavior cleanly.
- **After partial invoices exist in production:** soft-delete/reconcile active partial invoices via `DeleteSoft` (reversing allocations cleanly) before rolling back images. Never execute `DROP TABLE` without explicit authorization.

#### 13. Acceptance Criteria
- [ ] Fer / Bois / Ciment multi-invoice split works end-to-end across Daily Grouped, Customer Grouped, and Single BL conversion.
- [ ] Previously invoiced lines appear disabled with their invoice number (`FA-...`); remaining eligible lines remain selectable.
- [ ] Original BL retains 100% of its original lines, quantities, and totals untouched.
- [ ] Cancelling Invoice 1 re-enables Fer without disturbing Invoice 2 (Bois + Ciment), updates BL status `FullyInvoiced → PartiallyInvoiced`, and restores BL ledger & prepayment reconciliation accurately.
- [ ] All Section 7.3 numerical test scenarios (7.3.A payment split + under-paid counter-case, 7.3.B invoice-linked credit note, 7.3.C BL-linked credit note) pass with **0.000 DT** variance across `AccountLedger`, `ResyncAllLedgerAsync`, and `GetCustomerRecouvrementAsync`, with **zero** negative receivables.
- [ ] Concurrent duplicate requests produce zero duplicate allocations (verified on real PostgreSQL).

---

## 6. Database Migration Strategy

### 6.1 Dual-Mechanism Synchronization Rule (Verified Repo Finding)

Inspection of `Program.cs:122-191` confirmed that **on API startup**, `tenantDbContext.Database.Migrate()` iterates over every active tenant in `MasterDbContext.TenantRegistries` and applies pending EF Core migrations in `wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/`. Simultaneously, operations scripts live in `wood-app.api/db/wood/v0.XX/` and new tenant provisioning uses `wood-app.api/db/FullDb_Migration/full_migration.sql`.

**To guarantee zero collisions between manual SQL migrations and EF Core startup `Migrate()`:**
1. Every schema change MUST be authored in **three synchronized places**:
   - **Versioned SQL script** (`db/wood/v0.47/` for Phase A, `db/wood/v0.48/` for Phase C's unified C/D/E foundation) using the `DO $$ FOR r IN (SELECT schema_name FROM information_schema.schemata WHERE schema_name LIKE 'tenant_%' OR schema_name = 'public') LOOP ... END LOOP; END $$;` idempotent loop.
   - **Baseline provisioning script** (`db/FullDb_Migration/full_migration.sql`) so newly created tenants from `bo-acya-app` receive the exact schema automatically.
   - **Idempotent EF Core migration** in `ms.webapp.api.acya.infrastructure/Migrations/` using `migrationBuilder.Sql(...)` with `IF NOT EXISTS` / `IF EXISTS` clauses (never bare `CreateTable`/`AddColumn` that would throw if ops already ran the SQL script) + updated `WoodAppContextModelSnapshot.cs`.
2. **Zero destructive DDL:** No `DROP TABLE`, no `DROP COLUMN`, no automatic mutation of existing `isinvoicible = FALSE` values (D1).

### 6.2 GATE 1 — Mandatory Read-Only SQL Audits (D1 & D8 Across All Active Tenants)

#### Audit 1 (D1): Historical `tbl_merchandise` Flags & Schema-Drift Check Across All Schemas (READ-ONLY)

> **Schema-Drift & Semantic Labeling Safety (Revision 1.3):** Explicitly verifies existence of `tbl_merchandise` AND each referenced column (`isinvoicible`, `allownegativstock`, `isdeleted`) in `information_schema.columns` before executing dynamic SQL. Any schema missing either flag column logs `[D1 AUDIT] INCOMPLETE SCHEMA` and skips dynamic SQL without aborting the loop. When `isdeleted` is absent, the output explicitly labels the count `TotalRows_DeletionStatusUnknown` (instead of `ActiveTotal`) to make clear that deletion status cannot be determined, while preserving TRUE/FALSE/NULL counts and nullability reporting.

```sql
-- Strictly READ-ONLY D1 historical merchandise audit (column-guarded & semantically accurate).
DO $$
DECLARE
    r RECORD;
    v_has_table BOOLEAN;
    v_has_inv_col BOOLEAN;
    v_has_neg_col BOOLEAN;
    v_has_del_col BOOLEAN;
    v_inv_nullable TEXT;
    v_neg_nullable TEXT;
    v_del_filter TEXT;
    v_total BIGINT;
    v_inv_true BIGINT;
    v_inv_false BIGINT;
    v_inv_null BIGINT;
    v_neg_true BIGINT;
    v_neg_false BIGINT;
    v_neg_null BIGINT;
BEGIN
    FOR r IN (
        SELECT schema_name
        FROM information_schema.schemata
        WHERE schema_name LIKE 'tenant_%' OR schema_name = 'public'
        ORDER BY schema_name
    ) LOOP
        SELECT EXISTS (
            SELECT 1 FROM information_schema.tables
            WHERE table_schema = r.schema_name AND table_name = 'tbl_merchandise'
        ) INTO v_has_table;

        IF NOT v_has_table THEN
            RAISE NOTICE '[D1 AUDIT] Schema=% | SKIPPED (tbl_merchandise does not exist)', r.schema_name;
            CONTINUE;
        END IF;

        SELECT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = r.schema_name AND table_name = 'tbl_merchandise' AND column_name = 'isinvoicible'
        ) INTO v_has_inv_col;

        SELECT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = r.schema_name AND table_name = 'tbl_merchandise' AND column_name = 'allownegativstock'
        ) INTO v_has_neg_col;

        SELECT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = r.schema_name AND table_name = 'tbl_merchandise' AND column_name = 'isdeleted'
        ) INTO v_has_del_col;

        IF NOT v_has_inv_col OR NOT v_has_neg_col THEN
            RAISE NOTICE '[D1 AUDIT] INCOMPLETE SCHEMA | Schema=% | has_isinvoicible=% | has_allownegativstock=% | has_isdeleted=% — SKIPPED (manual review required before v0.47)',
                r.schema_name, v_has_inv_col, v_has_neg_col, v_has_del_col;
            CONTINUE;
        END IF;

        SELECT is_nullable INTO v_inv_nullable
        FROM information_schema.columns
        WHERE table_schema = r.schema_name AND table_name = 'tbl_merchandise' AND column_name = 'isinvoicible';

        SELECT is_nullable INTO v_neg_nullable
        FROM information_schema.columns
        WHERE table_schema = r.schema_name AND table_name = 'tbl_merchandise' AND column_name = 'allownegativstock';

        v_del_filter := CASE WHEN v_has_del_col THEN 'WHERE COALESCE(isdeleted, FALSE) = FALSE' ELSE '' END;

        EXECUTE format('
            SELECT
                COUNT(*),
                COUNT(*) FILTER (WHERE isinvoicible IS TRUE),
                COUNT(*) FILTER (WHERE isinvoicible IS FALSE),
                COUNT(*) FILTER (WHERE isinvoicible IS NULL),
                COUNT(*) FILTER (WHERE allownegativstock IS TRUE),
                COUNT(*) FILTER (WHERE allownegativstock IS FALSE),
                COUNT(*) FILTER (WHERE allownegativstock IS NULL)
            FROM %I.tbl_merchandise
            %s
        ', r.schema_name, v_del_filter)
        INTO v_total, v_inv_true, v_inv_false, v_inv_null, v_neg_true, v_neg_false, v_neg_null;

        IF v_has_del_col THEN
            RAISE NOTICE '[D1 AUDIT] Schema=% | ActiveTotal=% (isdeleted filtered) | isinvoicible(nullable=%): T=% F=% NULL=% | allownegativstock(nullable=%): T=% F=% NULL=%',
                r.schema_name, v_total, v_inv_nullable, v_inv_true, v_inv_false, v_inv_null,
                v_neg_nullable, v_neg_true, v_neg_false, v_neg_null;
        ELSE
            RAISE NOTICE '[D1 AUDIT] Schema=% | TotalRows_DeletionStatusUnknown=% (tbl_merchandise.isdeleted absent — includes rows whose deletion status cannot be determined) | isinvoicible(nullable=%): T=% F=% NULL=% | allownegativstock(nullable=%): T=% F=% NULL=%',
                r.schema_name, v_total, v_inv_nullable, v_inv_true, v_inv_false, v_inv_null,
                v_neg_nullable, v_neg_true, v_neg_false, v_neg_null;
        END IF;
    END LOOP;
END $$;
```

#### Audit 2 (D8): Cross-Customer Grouped Invoicing, `discountPercent` & `isRounded` Usage Across All Active Tenant Schemas (READ-ONLY)

> **Aggregation & Exhaustive Column-Level Schema Guards (Revision 1.3):**
> 1. **Zero Fan-Out Multiplication:** BL↔Invoice relationship stats (`link_agg`) and invoice merchandise line totals (`line_agg`) are aggregated **independently by `inv_id` / `documentid`** and joined strictly **1:1** afterward, so multi-BL grouped invoices never multiply line sums.
> 2. **Exhaustive Table & Column Existence Guards:** Before executing any dynamic SQL on a schema, verifies all **4 tables** and all **16 referenced columns**:
>    - `tbl_document` (`id`, `type`, `isdeleted`, `counterpartid`, `isservice`, `totalcostpriceht`, `totalcostdiscount`, `totalcostpricettc`)
>    - `tbl_document_document_relationship` (`parent_document_id`, `child_document_id`)
>    - `tbl_document_merchandise` (`id`, `documentid`, `cost_net_ht`, `cost_discount_value`)
>    - `tbl_payments` (`isdeleted`, `paymentmethod`)
>    - Also dynamically checks optional `public.bo_tbl_enterprise` (`"SchemaName"`, `"IsActive"`) before filtering active schemas (never failing at plan time if `bo_tbl_enterprise` resides in a separate master DB).
>    - If any required table or column is missing in a tenant schema, logs `[D8 AUDIT] INCOMPLETE SCHEMA` identifying the exact missing table(s)/column(s), skips **only** that schema without running dynamic SQL, and continues scanning all remaining schemas.
> 3. **Both Relationship Directions:** Inspects canonical (`Parent = Invoice 6, Child = BL 5`) AND legacy inverted (`Parent = BL 5, Child = Invoice 6`) relationships.
> 4. **Verified `isRounded` DB Persistence Note:** Because `CustomerBatchConversionModal` (`L239-240, 292-293`) applied `isRounded` only to `total_net_payable` which `DocumentController.CreateInvoice` (`L1731-1735`) ignored, `isRounded` has **no direct DB column**. The audit collects indirect proxies (`daily_batch_sig_invoices`, `whole_dinar_grouped_invoices`, `synthetic_group_payments`) which must be corroborated directly with tenant operations at GATE 1 / GATE 4.

```sql
-- Strictly READ-ONLY multi-tenant D8 audit (1:1 pre-aggregated CTEs + exhaustive table & column guards).
-- Dynamically checks optional public.bo_tbl_enterprise ("SchemaName", "IsActive") for active tenant filtering;
-- if absent (e.g., master registry is in separate app_db), scans all tenant_% schemas and public.
DO $$
DECLARE
    r RECORD;
    v_has_registry BOOLEAN;
    v_schema_query TEXT;
    v_missing_tables TEXT;
    v_missing_columns TEXT;
    v_canonical_links BIGINT;
    v_inverted_links BIGINT;
    v_distinct_bl_invoices BIGINT;
    v_grouped_multi_bl_invoices BIGINT;
    v_cross_cust_links BIGINT;
    v_cross_cust_invoices BIGINT;
    v_daily_batch_sig_invoices BIGINT;
    v_discount_divergent_invoices BIGINT;
    v_whole_dinar_grouped_invoices BIGINT;
    v_synthetic_group_payments BIGINT;
BEGIN
    -- Guard optional master registry table AND its exact required columns before referencing them
    SELECT (
        EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'bo_tbl_enterprise' AND column_name = 'SchemaName'
        )
        AND EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'bo_tbl_enterprise' AND column_name = 'IsActive'
        )
    ) INTO v_has_registry;

    IF v_has_registry THEN
        v_schema_query := '
            SELECT s.schema_name
            FROM information_schema.schemata s
            WHERE (s.schema_name LIKE ''tenant_%'' OR s.schema_name = ''public'')
              AND (
                  s.schema_name = ''public''
                  OR EXISTS (
                      SELECT 1 FROM public.bo_tbl_enterprise e
                      WHERE e."SchemaName" = s.schema_name AND e."IsActive" = TRUE
                  )
              )
            ORDER BY s.schema_name';
    ELSE
        v_schema_query := '
            SELECT s.schema_name
            FROM information_schema.schemata s
            WHERE s.schema_name LIKE ''tenant_%'' OR s.schema_name = ''public''
            ORDER BY s.schema_name';
    END IF;

    FOR r IN EXECUTE v_schema_query LOOP
        -- Step A: Verify all 4 required tables exist in this schema
        SELECT string_agg(req_t.tbl, ', ' ORDER BY req_t.tbl)
        INTO v_missing_tables
        FROM (VALUES
            ('tbl_document'),
            ('tbl_document_document_relationship'),
            ('tbl_document_merchandise'),
            ('tbl_payments')
        ) AS req_t(tbl)
        WHERE NOT EXISTS (
            SELECT 1
            FROM information_schema.tables t
            WHERE t.table_schema = r.schema_name
              AND t.table_name = req_t.tbl
        );

        -- Step B: For every required table that exists, verify EVERY referenced column exists
        SELECT string_agg(req_c.tbl || '.' || req_c.col, ', ' ORDER BY req_c.tbl, req_c.col)
        INTO v_missing_columns
        FROM (VALUES
            ('tbl_document', 'id'),
            ('tbl_document', 'type'),
            ('tbl_document', 'isdeleted'),
            ('tbl_document', 'counterpartid'),
            ('tbl_document', 'isservice'),
            ('tbl_document', 'totalcostpriceht'),
            ('tbl_document', 'totalcostdiscount'),
            ('tbl_document', 'totalcostpricettc'),
            ('tbl_document_document_relationship', 'parent_document_id'),
            ('tbl_document_document_relationship', 'child_document_id'),
            ('tbl_document_merchandise', 'id'),
            ('tbl_document_merchandise', 'documentid'),
            ('tbl_document_merchandise', 'cost_net_ht'),
            ('tbl_document_merchandise', 'cost_discount_value'),
            ('tbl_payments', 'isdeleted'),
            ('tbl_payments', 'paymentmethod')
        ) AS req_c(tbl, col)
        WHERE EXISTS (
            SELECT 1
            FROM information_schema.tables t
            WHERE t.table_schema = r.schema_name
              AND t.table_name = req_c.tbl
        )
        AND NOT EXISTS (
            SELECT 1
            FROM information_schema.columns c
            WHERE c.table_schema = r.schema_name
              AND c.table_name = req_c.tbl
              AND c.column_name = req_c.col
        );

        IF v_missing_tables IS NOT NULL OR v_missing_columns IS NOT NULL THEN
            RAISE NOTICE '[D8 AUDIT] INCOMPLETE SCHEMA | Schema=% | MissingTables=[%] | MissingColumns=[%] — SKIPPED (dynamic SQL not executed)',
                r.schema_name, COALESCE(v_missing_tables, 'none'), COALESCE(v_missing_columns, 'none');
            CONTINUE;
        END IF;

        EXECUTE format('
            WITH all_links AS (
                -- Direction 1: Canonical (createinvoice: Parent = Invoice 6, Child = BL 5)
                SELECT
                    ''canonical'' AS direction,
                    inv.id AS inv_id,
                    inv.counterpartid AS inv_cp,
                    inv.isservice AS inv_isservice,
                    inv.totalcostpriceht AS inv_ht,
                    inv.totalcostdiscount AS inv_disc,
                    inv.totalcostpricettc AS inv_ttc,
                    bl.id AS bl_id,
                    bl.counterpartid AS bl_cp
                FROM %1$I.tbl_document_document_relationship rel
                JOIN %1$I.tbl_document inv ON inv.id = rel.parent_document_id AND inv.type = 6 AND COALESCE(inv.isdeleted, FALSE) = FALSE
                JOIN %1$I.tbl_document bl  ON bl.id  = rel.child_document_id  AND bl.type = 5  AND COALESCE(bl.isdeleted, FALSE) = FALSE

                UNION ALL

                -- Direction 2: Legacy Inverted (convert: Parent = BL 5, Child = Invoice 6)
                SELECT
                    ''inverted'' AS direction,
                    inv.id AS inv_id,
                    inv.counterpartid AS inv_cp,
                    inv.isservice AS inv_isservice,
                    inv.totalcostpriceht AS inv_ht,
                    inv.totalcostdiscount AS inv_disc,
                    inv.totalcostpricettc AS inv_ttc,
                    bl.id AS bl_id,
                    bl.counterpartid AS bl_cp
                FROM %1$I.tbl_document_document_relationship rel
                JOIN %1$I.tbl_document bl  ON bl.id  = rel.parent_document_id AND bl.type = 5  AND COALESCE(bl.isdeleted, FALSE) = FALSE
                JOIN %1$I.tbl_document inv ON inv.id = rel.child_document_id  AND inv.type = 6 AND COALESCE(inv.isdeleted, FALSE) = FALSE
            ),
            -- 1. Aggregate BL-to-Invoice relationship statistics independently per inv_id
            link_agg AS (
                SELECT
                    inv_id,
                    COUNT(DISTINCT bl_id) AS bl_count,
                    BOOL_OR(COALESCE(inv_cp, 0) <> COALESCE(bl_cp, 0)) AS has_cross_customer,
                    BOOL_OR(inv_isservice) AS is_daily_batch_sig,
                    MAX(inv_ht) AS inv_ht,
                    MAX(inv_disc) AS inv_disc,
                    MAX(inv_ttc) AS inv_ttc
                FROM all_links
                GROUP BY inv_id
            ),
            -- 2. Aggregate invoice merchandise line totals independently per documentid (ZERO multi-BL fan-out!)
            line_agg AS (
                SELECT
                    dm.documentid AS inv_id,
                    COUNT(dm.id) AS line_count,
                    COALESCE(SUM(dm.cost_net_ht), 0) AS lines_net_ht,
                    COALESCE(SUM(dm.cost_discount_value), 0) AS lines_disc
                FROM %1$I.tbl_document_merchandise dm
                WHERE dm.documentid IN (SELECT inv_id FROM link_agg)
                GROUP BY dm.documentid
            ),
            -- 3. Strict 1:1 join after independent aggregation
            inv_combined AS (
                SELECT
                    lk.inv_id,
                    lk.bl_count,
                    lk.has_cross_customer,
                    lk.is_daily_batch_sig,
                    lk.inv_ht,
                    lk.inv_disc,
                    lk.inv_ttc,
                    COALESCE(la.line_count, 0) AS line_count,
                    COALESCE(la.lines_net_ht, 0) AS lines_net_ht,
                    COALESCE(la.lines_disc, 0) AS lines_disc
                FROM link_agg lk
                LEFT JOIN line_agg la ON la.inv_id = lk.inv_id
            )
            SELECT
                (SELECT COUNT(*) FROM all_links WHERE direction = ''canonical''),
                (SELECT COUNT(*) FROM all_links WHERE direction = ''inverted''),
                (SELECT COUNT(*) FROM inv_combined),
                (SELECT COUNT(*) FROM inv_combined WHERE bl_count > 1),
                (SELECT COUNT(*) FROM all_links WHERE COALESCE(inv_cp, 0) <> COALESCE(bl_cp, 0)),
                (SELECT COUNT(*) FROM inv_combined WHERE has_cross_customer),
                (SELECT COUNT(*) FROM inv_combined WHERE is_daily_batch_sig),
                (SELECT COUNT(*) FROM inv_combined WHERE line_count > 0 AND (inv_disc > lines_disc + 0.01 OR inv_ht < lines_net_ht - 0.05)),
                (SELECT COUNT(*) FROM inv_combined WHERE (bl_count > 1 OR is_daily_batch_sig) AND inv_ttc = ROUND(inv_ttc, 0)),
                (SELECT COUNT(*) FROM %1$I.tbl_payments WHERE COALESCE(isdeleted, FALSE) = FALSE AND paymentmethod = ''Règlement Facture Groupée'')
        ', r.schema_name)
        INTO
            v_canonical_links,
            v_inverted_links,
            v_distinct_bl_invoices,
            v_grouped_multi_bl_invoices,
            v_cross_cust_links,
            v_cross_cust_invoices,
            v_daily_batch_sig_invoices,
            v_discount_divergent_invoices,
            v_whole_dinar_grouped_invoices,
            v_synthetic_group_payments;

        RAISE NOTICE '[D8 AUDIT] Schema=% | Links(canonical=%, inverted=%) | InvoicesFromBL=% (MultiBL=%) | CrossCustomer(links=%, invoices=%) | DailyBatchSig=% | DiscountDivergent=% | WholeDinarProxy=% | SyntheticPayments=%',
            r.schema_name, v_canonical_links, v_inverted_links, v_distinct_bl_invoices, v_grouped_multi_bl_invoices,
            v_cross_cust_links, v_cross_cust_invoices, v_daily_batch_sig_invoices, v_discount_divergent_invoices,
            v_whole_dinar_grouped_invoices, v_synthetic_group_payments;
    END LOOP;
END $$;
```

### 6.3 Migration Version Map

| Version | Deployed In | Target Objects | Data Mutation | Destructive? |
| :--- | :---: | :--- | :--- | :---: |
| **`v0.47`** | **Phase A** | `tbl_merchandise` defaults + index `idx_tbl_merchandise_settings_flags` | Only approved `NULL` backfill per GATE 1 (zero `FALSE` rows touched per D1) | **No** |
| *(None)* | **Phase B** | — | None | **No** |
| **`v0.48`** | **Phase C** *(Permanent foundation for Phases C, D, E)* | New `tbl_invoice_bl_line_allocation` + `tbl_document.invoicing_status` + `tbl_document_merchandise.quantity_invoiced` + partial active indexes | Idempotent backfill of pre-Phase C `isinvoiced = TRUE` BLs (`invoicing_status = 2`, `quantity_invoiced = quantity`) | **No** |
| *(None)* | **Phase D** | Uses live `v0.48` schema | None | **No** |
| *(None)* | **Phase E** | Uses live `v0.48` schema | None | **No** |

---

## 7. Financial Integrity Strategy

### 7.1 Authoritative Decimal Calculation Invariants

All calculations execute in C# **`decimal`** using `MidpointRounding.AwayFromZero` to 3 decimals (Tunisian millimes):

1. **Per-Line Invariant (for each selected BL line $i$ with selected quantity $q_i$):**
   $$\text{CostHT}_i = \text{Round}(q_i \times P_{\text{ht},i},\; 3)$$
   $$\text{EffectiveDiscountPct}_i = d_i \quad \Big(\text{or } 100 - (100 - d_i)\left(1 - \frac{d_{\text{group}}}{100}\right) \text{ if global grouped discount applies}\Big)$$
   $$\text{CostDiscountValue}_i = \text{Round}(\text{CostHT}_i \times \text{EffectiveDiscountPct}_i / 100,\; 3)$$
   $$\text{CostNetHT}_i = \text{Round}(\text{CostHT}_i - \text{CostDiscountValue}_i,\; 3)$$
   $$\text{TvaValue}_i = \text{Round}(\text{CostNetHT}_i \times r_{\text{tva},i} / 100,\; 3)$$
   $$\text{CostTTC}_i = \text{Round}(\text{CostNetHT}_i + \text{TvaValue}_i,\; 3)$$
2. **Document Header Invariant:**
   $$\text{TotalCostHTNetDoc} = \sum_i \text{CostNetHT}_i, \qquad \text{TotalCostDiscountDoc} = \sum_i \text{CostDiscountValue}_i, \qquad \text{TotalCostTvaDoc} = \sum_i \text{TvaValue}_i$$
   $$\text{TotalCostNetTTCDoc} = \text{TotalCostHTNetDoc} + \text{TotalCostTvaDoc} + \text{FiscalStamp}$$
   - Guarantees Qwerty accounting entries (`QwertyDataMapper.BuildInvoiceAmounts`) and printed TVA tables balance to `0.000 DT`.

---

### 7.2 Existing BL Payments & Credit Notes Reconciliation Rule (Zero Double-Counting)

#### Verified Existing Codebase Behavior (Basis of Rule)
- **Payments (`PaymentService.cs`, `DocumentController.CreateInvoice`):** Per **D7**, existing valid BL payments (`tbl_payments.documentid = BL.Id`) are transferred to the invoice **ONLY** when the BL transitions `NotInvoiced → FullyInvoiced` in a single 100%-BL invoice for the same customer (zero non-invoicible lines excluded). On partially invoiced BLs (or BLs with excluded non-invoicible lines), `tbl_payments` is **not** mutated — BL payments stay attached to `BL.Id`.
- **Credit Notes (`DocumentController.CreateCreditNote:2656-2710` & `AccountService.cs:85-90, 317-338`):** Every non-deleted `Avoir Client` (`DocumentTypes.customerInvoiceReturn = 9`) posts its **own standalone Credit entry** in `tbl_account_ledger` (`Credit = Avoir.TotalCostNetTTCDoc`), while `CreateCreditNote` also increments `parentDoc.TotalCreditNotes` **without** modifying `parentDoc.TotalCostNetTTCDoc` or `parentDoc`'s Debit entry in `tbl_account_ledger`.

> **CRITICAL ANTI-DOUBLE-COUNTING RULE (Revision 1.2):**  
> Because every `customerInvoiceReturn` already posts a standalone **Credit** entry in `tbl_account_ledger`, a BL's Debit entry in `tbl_account_ledger` MUST be based on **`BL_Uninvoiced_Gross_TTC(B)`** — it MUST **NEVER** subtract `B.TotalCreditNotes`! Subtracting `B.TotalCreditNotes` from the BL ledger Debit while also posting the credit note's Credit entry would double-deduct the credit note!

#### Formal 4-Case Accounting Specification

For any customer $K$ (with `OpeningBalance`), let:
- Each non-deleted customer BL $B$ have gross commercial total $B.\text{TotalTTC}$, same-customer active invoiced allocations $I_{\text{same}}(B) = \sum_{\text{active allocs } a \text{ of } B,\; \text{inv.CounterPartId} = B.\text{CounterPartId}} a.\text{InvoicedTTC}$, direct valid (non-bounced) payments $P_{\text{BL}}(B)$, direct credit notes $C_{\text{BL}}(B) = B.\text{TotalCreditNotes}$, and direct RS $B.\text{RS}$.
- Each non-deleted customer Invoice $F$ have gross total $F.\text{TotalTTC}$, direct valid payments $P_{\text{direct}}(F)$, direct credit notes $C_{\text{inv}}(F) = F.\text{TotalCreditNotes}$, and direct RS $F.\text{RS}$.
- Unallocated customer payments (`DocumentId == NULL`) $= P_{\text{unalloc}}$, and standalone customer credit notes (no linked parent doc) $= C_{\text{standalone}}$.

1. **Gross Uninvoiced BL Commercial Value (`BL_Uninvoiced_Gross_TTC` — Used in `AccountLedger` Debit):**
   $$\text{BL\_Uninvoiced\_Gross\_TTC}(B) = \max\Big(0,\; \text{Round}\big(B.\text{TotalTTC} - I_{\text{same}}(B),\; 3\big)\Big)$$
   - *(For pre-Phase C legacy BLs with `IsInvoiced == true` and 0 allocation rows where the linked invoice belongs to the same customer, `BL_Uninvoiced_Gross_TTC(B) = 0`.)*

2. **Credit Note Rules by Attachment Type:**

| Credit Note Type | Effect on `AccountLedger` | Effect on `quantity_invoiced` & `tbl_invoice_bl_line_allocation` | Effect on Receivables & Excess Credits |
| :--- | :--- | :--- | :--- |
| **A. Invoice-Linked Credit Note** (`Parent = Invoice F`, increments $C_{\text{inv}}(F)$) | Posts 1 standalone Credit entry (`customerInvoiceReturn`). Invoice $F$'s Debit stays $F.\text{TotalTTC}$. | **ZERO change** (preserves **Q3**: never reopens BL lines for re-invoicing). | Reduces Invoice $F$ net payable: $F.\text{NetPayable} = F.\text{TotalTTC} - F.\text{RS} - C_{\text{inv}}(F)$.<br>Invoice net position: $\text{Inv\_NetPos}(F) = F.\text{NetPayable} - P_{\text{direct}}(F)$.<br>• $\text{Inv\_Remaining}(F) = \max(0, \text{Inv\_NetPos}(F))$<br>• $\text{Inv\_ExcessCredit}(F) = \max(0, -\text{Inv\_NetPos}(F))$<br>**ZERO effect** on uninvoiced BL receivable. |
| **B. BL-Linked Credit Note** (`Parent = BL B`, increments $C_{\text{BL}}(B)$ — uninvoiced OR partially invoiced BL) | Posts 1 standalone Credit entry (`customerInvoiceReturn`). BL $B$'s Debit stays `BL_Uninvoiced_Gross_TTC(B)` (deducted **once**!). | **ZERO change** to already-invoiced allocations (`quantity_invoiced` unchanged). *(See **Q6** in Section 11 for Finance decision on uninvoiced BL lines.)* | Reduces uninvoiced BL net payable before BL payments:<br>• $\text{BL\_Uninvoiced\_Net\_After\_CN}(B) = \max(0, \text{BL\_Uninvoiced\_Gross\_TTC}(B) - C_{\text{BL}}(B) - B.\text{RS})$<br>• $C_{\text{BL,excess}}(B) = \max(0, C_{\text{BL}}(B) + B.\text{RS} - \text{BL\_Uninvoiced\_Gross\_TTC}(B))$<br>Then apply $P_{\text{BL}}(B)$ without mutating `tbl_payments`:<br>• $P_{\text{BL,applied}}(B) = \min(P_{\text{BL}}(B), \text{BL\_Uninvoiced\_Net\_After\_CN}(B))$<br>• $P_{\text{BL,excess}}(B) = \max(0, P_{\text{BL}}(B) - \text{BL\_Uninvoiced\_Net\_After\_CN}(B))$<br>• $\text{BL\_Uninvoiced\_Remaining}(B) = \max(0, \text{BL\_Uninvoiced\_Net\_After\_CN}(B) - P_{\text{BL}}(B)) \ge 0$<br>• $\text{BL\_ExcessCredit}(B) = C_{\text{BL,excess}}(B) + P_{\text{BL,excess}}(B) \ge 0$ |
| **C. Standalone Credit Note** (no parent doc, $C_{\text{standalone}}$) | Posts 1 standalone Credit entry (`customerInvoiceReturn`). | **ZERO change.** | Enters `AvailableCustomerCredits` directly (deducted **once** in `NetRecouvrementDue`). |

3. **Direct BL Payment Guard (`PaymentService.EnsureNotInvoicedDeliveryNote`):**
   - Direct payment on BL $B$ is allowed **only** if $\text{BL\_Uninvoiced\_Remaining}(B) > 0.005$ AND `payment.Amount <= BL_Uninvoiced_Remaining(B) + 0.005`.
   - Whenever $\text{BL\_Uninvoiced\_Remaining}(B) \le 0.005$, direct payment on BL $B$ is blocked (prevents negative BL receivables and overpayment).

4. **Master Equilibrium Proof (`AccountLedger == ResyncAllLedgerAsync == NetRecouvrementDue`):**
   - **Global Customer Ledger (`AccountLedger` & `ResyncAllLedgerAsync`):**
     $$\text{GlobalBalance} = \text{OpeningBalance} + \sum_B \text{BL\_Uninvoiced\_Gross\_TTC}(B) + \sum_F F.\text{TotalTTC} - \sum P_{\text{valid}} - \sum \text{RS} - \sum \text{Avoir}_{\text{all}}$$
     *(Note: Each document amount is multiplied by its `ExchangeRate`; omitted above for readability with `TND = 1.0`.)*
   - **Customer Recouvrement (`GetCustomerRecouvrementAsync`):**
     $$\text{TotalOpenUnpaid} = \sum_B \text{BL\_Uninvoiced\_Remaining}(B) + \sum_F \text{Inv\_Remaining}(F)$$
     $$\text{AvailableCustomerCredits} = \sum_B \text{BL\_ExcessCredit}(B) + \sum_F \text{Inv\_ExcessCredit}(F) + P_{\text{unalloc}} + C_{\text{standalone}}$$
     $$\text{NetRecouvrementDue} = \text{OpeningBalance} + \text{TotalOpenUnpaid} - \text{AvailableCustomerCredits}$$
   - **Algebraic Proof of Exact Identity (0.000 DT Variance):**
     - For every BL $B$: $\text{BL\_Uninvoiced\_Remaining}(B) - \text{BL\_ExcessCredit}(B) \equiv \text{BL\_Uninvoiced\_Gross\_TTC}(B) - C_{\text{BL}}(B) - B.\text{RS} - P_{\text{BL}}(B)$.
     - For every Invoice $F$: $\text{Inv\_Remaining}(F) - \text{Inv\_ExcessCredit}(F) \equiv F.\text{TotalTTC} - F.\text{RS} - C_{\text{inv}}(F) - P_{\text{direct}}(F)$.
     - Summing over all $B$, all $F$, plus $P_{\text{unalloc}}$ and $C_{\text{standalone}}$ yields:
       $$\text{NetRecouvrementDue} \equiv \text{GlobalBalance} \equiv \text{ResyncAllLedgerAsync Balance} \quad (\text{Variance} \equiv 0.000\text{ DT ALWAYS!})$$

---

### 7.3 Detailed Numerical Verification & Regression Scenarios

**Common Base Setup (Customer X, `OpeningBalance = 0.000 DT`, Currency = `TND`, Fiscal Stamp = `1.000 DT` per invoice):**
- `BL-001` = **8,000.000 DT** (`Fer`: 5,000.000 DT | `Bois`: 2,000.000 DT | `Ciment`: 1,000.000 DT — all `IsInvoicible = true`).

#### Scenario 7.3.A — Partial Invoicing With Pre-Existing BL Payment (`PAY-01 = 6,000.000 DT` on `BL-001`)

| Metric / Financial View | Step 0: Initial (`BL-001` + `PAY-01`) | Step 1: Invoice 1 `FA-010` (Fer = 5,000 + 1 Stamp) | Step 2: Invoice 2 `FA-011` (Bois 2,000 + Ciment 1,000 + 1 Stamp) | Step 3: Cancel `FA-010` (`DeleteSoft`) |
| :--- | :---: | :---: | :---: | :---: |
| **`BL-001` Original Commercial Total** *(immutable)* | `8,000.000` | `8,000.000` | `8,000.000` | `8,000.000` |
| **`BL-001` `InvoicingStatus` / `IsInvoiced`** | `NotInvoiced` / `false` | `PartiallyInvoiced` / `false` | `FullyInvoiced` / `true` | `PartiallyInvoiced` / `false` |
| **Active Invoiced TTC on `BL-001` ($I_{\text{same}}$)** | `0.000` | `5,000.000` (`FA-010`) | `8,000.000` (`FA-010` + `FA-011`) | `3,000.000` (`FA-011`) |
| **`BL_Uninvoiced_Gross_TTC`** | `8,000.000` | `3,000.000` | `0.000` | `5,000.000` |
| **Direct Payments on `BL-001` (`P_BL`)** *(D7 preserved)* | `6,000.000` | `6,000.000` | `6,000.000` | `6,000.000` |
| **`P_BL,applied` / `BL_ExcessCredit`** | `6,000.000` / `0.000` | `3,000.000` / **`3,000.000`** | `0.000` / **`6,000.000`** | `5,000.000` / **`1,000.000`** |
| **`BL_Uninvoiced_Remaining`** *(never negative)* | `2,000.000` | `0.000` | `0.000` | `0.000` |
| **Direct Payment Allowed on `BL-001`?** | Yes (max `2,000.000`) | **Blocked** (`Remaining = 0`) | **Blocked** (`FullyInvoiced`) | **Blocked** (`Remaining = 0`) |
| **`FA-010` / `FA-011` Direct Receivable** | — | `5,001.000` / — | `5,001.000` / `3,001.000` | *(Deleted)* / `3,001.000` |
| **Ledger Entries (`tbl_account_ledger`)** | `+8,000` BL<br>`-6,000` PAY-01 | `+3,000` BL<br>`+5,001` FA-010<br>`-6,000` PAY-01 | `0` BL *(removed)*<br>`+5,001` FA-010<br>`+3,001` FA-011<br>`-6,000` PAY-01 | `+5,000` BL *(restored)*<br>`+3,001` FA-011<br>`-6,000` PAY-01 |
| **Global Ledger & `ResyncAllLedgerAsync` Balance** | **`+2,000.000`** | **`+2,001.000`** | **`+2,002.000`** | **`+2,001.000`** |
| **Recouvrement `TotalOpenUnpaid`** | `2,000.000` (`BL-001`) | `5,001.000` (`FA-010`) | `8,002.000` (`FA-010` + `FA-011`) | `3,001.000` (`FA-011`) |
| **Recouvrement `AvailableCustomerCredits`** | `0.000` | `3,000.000` | `6,000.000` | `1,000.000` |
| **Recouvrement `NetRecouvrementDue`** | **`+2,000.000`** | **`+2,001.000`** | **`+2,002.000`** | **`+2,001.000`** |
| **Variance (`NetRecouvrementDue - GlobalBalance`)** | **`0.000 DT`** | **`0.000 DT`** | **`0.000 DT`** | **`0.000 DT`** |
| **`DocumentPaymentSummaryService` (`BL-001`)** | `linked_invoices: []`<br>`remaining: 2,000` | `linked_invoices: [FA-010]`<br>`invoiced_ttc: 5,000`<br>`excess_credit: 3,000` | `linked_invoices: [FA-010, FA-011]`<br>`invoiced_ttc: 8,000`<br>`excess_credit: 6,000` | `linked_invoices: [FA-011]`<br>`invoiced_ttc: 3,000`<br>`excess_credit: 1,000` |

- **Under-Paid Counter-Case (`PAY-01 = 1,000.000 DT` on `BL-001`, after Step 1 `FA-010` = `5,001.000 DT`):**
  - `BL_Uninvoiced_Gross_TTC = 3,000.000`, `P_BL,applied = 1,000.000`, `BL_ExcessCredit = 0.000`, **`BL_Uninvoiced_Remaining = 2,000.000`** (direct payment on `BL-001` allowed up to `2,000.000`; `2,500.000` rejected).
  - Ledger & Resync: `+3,000` BL `+ 5,001` FA-010 `- 1,000` PAY-01 = **`+7,001.000 DT`**.
  - Recouvrement: `OpenUnpaidDocs = [FA-010: 5,001.000, BL-001: 2,000.000]` = `7,001.000`, `AvailableCustomerCredits = 0.000`, **`NetRecouvrementDue = +7,001.000 DT`** → **Variance = `0.000 DT`**.

---

#### Scenario 7.3.B — Invoice-Linked Credit Note Regression Scenario (`AV-001 = 1,000.000 DT` on `FA-010`)

*Starting from Scenario 7.3.A Step 1 (`BL-001` = 8,000, `PAY-01` = 6,000 on `BL-001`, `FA-010` = 5,001), Customer X receives `AV-001` = **1,000.000 DT** linked to `FA-010` (`FA-010.TotalCreditNotes = 1,000.000`):*

| Verification Target | Expected Exact Value | Notes / Invariant Checked |
| :--- | :---: | :--- |
| **`BL-001` `quantity_invoiced` & `tbl_invoice_bl_line_allocation`** | **Unchanged** (`Fer` remains 100% invoiced) | Preserves **Q3** — `AV-001` does NOT reopen `Fer` for invoicing. |
| **`BL_Uninvoiced_Gross_TTC` / `BL_Uninvoiced_Remaining` / `BL_ExcessCredit`** | `3,000.000` / `0.000` / `3,000.000` | Unchanged — credit note belongs to `FA-010`, not `BL-001`. |
| **`FA-010` `NetPayable` / `Inv_Remaining` / `Inv_ExcessCredit`** | `4,001.000` / `4,001.000` / `0.000` | `5,001.000 - 1,000.000 = 4,001.000 DT`. |
| **`AccountLedger` Entries** | `+3,000` BL, `+5,001` FA-010, `-6,000` PAY-01, `-1,000` AV-001 | `AV-001` deducted **once** (standalone Credit entry). |
| **Global Ledger Balance (`GetCurrentBalanceAsync`)** | **`+1,001.000 DT`** | `2,001.000 - 1,000.000 = 1,001.000 DT`. |
| **`ResyncAllLedgerAsync` Balance** | **`+1,001.000 DT`** | Exact match (`0.000 DT` drift). |
| **Recouvrement `OpenUnpaidDocs` / `AvailableCustomerCredits`** | `[FA-010: 4,001.000]` / `3,000.000` | `BL_ExcessCredit = 3,000.000 DT`. |
| **Recouvrement `NetRecouvrementDue` & Variance** | **`+1,001.000 DT`** / **`0.000 DT`** | `4,001.000 - 3,000.000 = +1,001.000 DT == GlobalBalance`. |

---

#### Scenario 7.3.C — BL-Linked Credit Note Regression Scenarios (`AV-002 = 1,000.000 DT` on `BL-001`)

*Starting from Step 1 (`BL-001` = 8,000, `FA-010` = 5,001), Customer X receives `AV-002` = **1,000.000 DT** linked directly to `BL-001` (`BL-001.TotalCreditNotes = 1,000.000`):*

| Verification Target | Sub-Case C1: Pre-Paid BL (`PAY-01 = 6,000.000`) | Sub-Case C2: Under-Paid BL (`PAY-01 = 1,000.000`) |
| :--- | :---: | :---: |
| **`BL-001` `quantity_invoiced` & `FA-010` allocations** | **Unchanged** (`Fer` remains 100% invoiced) | **Unchanged** (`Fer` remains 100% invoiced) |
| **`BL_Uninvoiced_Gross_TTC` (BL Ledger Debit!)** | **`3,000.000`** *(does NOT subtract `AV-002`!)* | **`3,000.000`** *(does NOT subtract `AV-002`!)* |
| **`BL_Uninvoiced_Net_After_CN` (`max(0, 3,000 - 1,000)`)** | `2,000.000` (`C_BL,excess = 0.000`) | `2,000.000` (`C_BL,excess = 0.000`) |
| **`P_BL,applied` / `P_BL,excess` (`BL_ExcessCredit`)** | `2,000.000` / **`4,000.000`** | `1,000.000` / **`0.000`** |
| **`BL_Uninvoiced_Remaining`** *(never negative)* | `0.000` (direct BL payment blocked) | **`1,000.000`** (direct BL payment allowed up to `1,000`) |
| **`FA-010` `Inv_Remaining`** | `5,001.000` | `5,001.000` |
| **`AccountLedger` Entries** | `+3,000` BL, `+5,001` FA-010, `-6,000` PAY-01, `-1,000` AV-002 | `+3,000` BL, `+5,001` FA-010, `-1,000` PAY-01, `-1,000` AV-002 |
| **Global Ledger & `ResyncAllLedgerAsync` Balance** | **`+1,001.000 DT`** *(zero double-counting!)* | **`+6,001.000 DT`** *(zero double-counting!)* |
| **Recouvrement `TotalOpenUnpaid`** | `5,001.000` (`FA-010`) | `6,001.000` (`FA-010: 5,001` + `BL-001: 1,000`) |
| **Recouvrement `AvailableCustomerCredits`** | `4,000.000` (`BL_ExcessCredit`) | `0.000` |
| **Recouvrement `NetRecouvrementDue` & Variance** | **`+1,001.000 DT`** / **`0.000 DT`** | **`+6,001.000 DT`** / **`0.000 DT`** |

*(Also verified: if a BL-linked credit note `AV-003 = 3,500.000 DT` exceeds `BL_Uninvoiced_Gross_TTC = 3,000.000 DT` with `PAY-01 = 1,000.000 DT`, then `BL_Uninvoiced_Net_After_CN = 0`, `C_BL,excess = 500`, `P_BL,excess = 1,000`, `BL_ExcessCredit = 1,500`, `BL_Uninvoiced_Remaining = 0`, `Ledger = 3,000 + 5,001 - 1,000 - 3,500 = +3,501.000`, and `NetRecouvrementDue = 5,001 - 1,500 = +3,501.000 DT` → Variance = `0.000 DT`!)*

---

### 7.4 Component-by-Component Financial Remediation Plan

| Target Component | Verified Current Defect | Target Production-Grade Implementation | Phase |
| :--- | :--- | :--- | :---: |
| **`AccountService.SyncLedgerForInvoiceAsync`** | Deletes entire BL ledger entry on invoicing (erasing uninvoiced/non-invoicible debt); ignores `/convert` direction (`ChildDocumentId == invoice.Id`). | Compute $I_{\text{same}}(B) = \sum$ active same-customer `tbl_invoice_bl_line_allocation.invoiced_ttc` for BL $B$. Set BL ledger Debit $= \text{BL\_Uninvoiced\_Gross\_TTC}(B) \times B.\text{ExchangeRate}$ (never subtracting `B.TotalCreditNotes`!). Delete BL ledger entry **only** if $\le 0.005$; otherwise update BL ledger amount & description. Support both relationship directions for pre-Phase C legacy records. | **C** *(reused unchanged in D/E)* |
| **`AccountService.ResyncAllLedgerAsync`** | Erases all `PAYMENT_REJECTED` (bounced) debit reversals; skips cross-customer invoiced BLs; omits `supplierMerchandiseReturn`; assumes binary `IsInvoiced`. | (1) Post `BL_Uninvoiced_Gross_TTC(B)` for every `customerDeliveryNote` (keeping cross-customer BLs intact on their original customer's ledger; fallback to `isinvoiced = true → 0` ONLY for pre-Phase C legacy BLs with 0 allocations). (2) Post every non-deleted `customerInvoiceReturn` once as Credit. (3) Include `supplierMerchandiseReturn`. (4) Re-create `"PAYMENT_REJECTED"` debit reversals for every `BOUNCED` payment instrument. | **C** *(verified in E)* |
| **`DocumentController.CreateInvoice`** | No DB transaction; trusts client totals; ignores `IsInvoicible`; no check on already-invoiced/deleted BLs; ineffective `lock (_repository)`; runs daily ceiling check on supplier invoices; transfers all payments even on partial invoices. | Delegate to `InvoicingService` inside `BeginTransactionAsync()`: `SELECT ... FOR UPDATE` on BLs + `pg_advisory_xact_lock` for numbering + authoritative `decimal` calculation + `tbl_invoice_bl_line_allocation` + daily ceiling scoped to `customerInvoice` + D7 payment transfer guard (`NotInvoiced → FullyInvoiced` full-BL only). | **C, D, E** |
| **`DocumentController.Convert`** | Stores inverted relationship (`Parent=BL, Child=Invoice`) and NEVER deletes BL ledger entry → **double-counts BL + Invoice** in customer balance. | Route `customerDeliveryNote → customerInvoice` through `IInvoicingService` (canonical `Parent = Invoice, Child = BL`, authoritative totals, allocation rows, single ledger sync). Retain read/delete support for historical inverted rows. | **C** |
| **`DocumentController.DeleteSoft`** | Does not restore child BL ledger entries, does not reverse line allocations, does not handle payments on deleted invoices, and does not reset `supplierReceipt` on `supplierInvoice` delete. | Inside `DeleteSoft`'s DB transaction: enforce payment guard (Q2), soft-delete `tbl_invoice_bl_line_allocation` rows, recompute BL line `quantity_invoiced` + BL `invoicing_status`/`isinvoiced`, restore BL ledger entries (`BL_Uninvoiced_Gross_TTC`) via `AccountService`, and reset `supplierReceipt.IsInvoiced`/`BillingStatus` on `supplierInvoice` delete. | **C & E** |
| **`DocumentPaymentSummaryService`** | Hardcodes 1:1 `Dictionary<int, LinkedInvoiceProjection>` per BL — drops 2nd+ invoices on split BLs. | Aggregate **all** active linked invoices per BL into `linked_invoices[]` + `invoicing_summary` (`invoicing_status`, `invoiced_amount_ttc`, `remaining_to_invoice_ttc`, `applied_bl_payment_amount`, `excess_bl_credit`), keeping `linked_invoice` populated with the latest active invoice for backward UI compatibility. | **E** |
| **`PaymentService`** | `EnsureNotInvoicedDeliveryNote` blocks paying a BL if ANY invoice is linked; `GetCustomerRecouvrementAsync` excludes `IsInvoiced` BLs and hides unpaid batch invoices persisted as `BillingStatus.Billed`; `CreateAsync` overwrites BL ledger description via `SyncLedgerForInvoiceAsync`. | Implement Section 7.2 reconciliation in `EnsureNotInvoicedDeliveryNote` (allow payment strictly up to `BL_Uninvoiced_Remaining > 0.005`) and `GetCustomerRecouvrementAsync` (surface `AvailableCustomerCredits` + `NetRecouvrementDue`); fix batch modals to save `BillingStatus.NotBilled`; only call `SyncLedgerForInvoiceAsync` for invoices. | **C & E** |
| **`ReportService` & `DeepSearchController`** | `ReportService` (`L55, 83`) counts BOTH `customerInvoice` and invoiced `customerDeliveryNote` (double-counting); `DeepSearchController` (`L225, 482`) filters `!IsInvoiced` (double-counting invoiced portion of partial BLs). | For `customerDeliveryNote` lines, count ONLY `(line.Quantity - line.QuantityInvoiced)` alongside all active `customerInvoice` lines → exact 1x counting everywhere. | **C** (`ReportService`) & **E** (`DeepSearchController`) |
| **Concurrent Invoice Creation** | Zero row locks; two simultaneous requests create duplicate invoices for the same BL. | PostgreSQL `SELECT ... FOR UPDATE` on target BL rows + re-verification of active allocations inside the same transaction + `pg_advisory_xact_lock` on numbering. Second concurrent request fails deterministically with HTTP `409 Conflict`. | **C & E** |
| **Multi-Tenant Isolation** | Any raw SQL or advisory lock could bleed across tenants if schema isn't scoped. | All EF queries run via `WoodAppContext` (`tenant_{slug}`); raw `FOR UPDATE` resolves `_context.SchemaName` dynamically; advisory lock key hashes `(SchemaName, Prefix)`. Every test suite includes explicit two-tenant isolation tests. | **A–E** |

---

## 8. Testing Matrix & Frontend Verification Gates

### 8.1 Automated Test & Regression Matrix

> **Verified Backend Baseline (Revision 1.4):** Following approved **B1** (targeted ownership correction of the 10 `obj`/`bin` build directories + `DOTNET_ROOT`/`PATH` configuration for `ubuntu`, keeping PostgreSQL data directories untouched) and **B2** (fixing 3 stale test mocks/fixtures and normalizing 20 older `AppUser` fixtures in `StockTransferTests.cs` while preserving all production stock validation rules in `StockRepository.InsertFirstTransaction`), the standard in-place `dotnet test` baseline is verified at **469 total / 469 passed / 0 failed / 0 skipped** — see [ACYA_GATE_0_B1_B2_REMEDIATION_REPORT.md](ACYA_GATE_0_B1_B2_REMEDIATION_REPORT.md).

| Test Layer / Suite | Scope | Phase | Mandatory Pass Gate |
| :--- | :--- | :---: | :---: |
| **`MerchandiseSettingsTests.cs`** *(new)* | Settings paged API, single/bulk flag PATCH, Admin-only auth (403), `IAuditable` logging, service protection, tenant isolation, `DocumentController.Update` non-clobber, `InventoryController` default `IsInvoicible = true` | Phase A | GATE 3 |
| **`NegativeStockValidationTests.cs`** *(new)* | `AllowNegativStock` true/false across BL, Direct Invoice, Transfers, Production, RMF; 0/absent stock insert `-qty`; deeper negative; edit rollback; soft-delete restore; `Avoir` delete revert; `GetStockQuantities` flags & 0-stock inclusion; wood lengths `<= 0` pieces | Phase B | GATE 4 |
| **`InvoicingAndFinancialIntegrityTests.cs`** *(new)* | Direct Invoice `IsInvoicible = false` rejection (D4); Supplier Invoice independence (D4); automatic non-invoicible exclusion writing `tbl_invoice_bl_line_allocation` rows; server-side `decimal` math & grouped discounts; `GetByType`/`GetInvoiceById`/`GetPdf` line consistency; `BL_Uninvoiced_Gross_TTC` ledger remainder & `DeleteSoft` allocation/ledger reversal; `Convert` zero double-counting; `ResyncAllLedgerAsync` bounced payment & credit-note preservation; `ReportService` zero double-counting | Phase C | GATE 5 |
| **`PartialMerchandiseInvoicingTests.cs`** *(new)* | **All Section 7.3 numerical test suites:** 7.3.A (`8,000` BL / `6,000` pre-paid / `5,001` FA-1 / `3,001` FA-2 / FA-1 cancel + `1,000` under-paid counter-case), **7.3.B** (invoice-linked credit note `AV-001`, preserving Q3), **7.3.C** (BL-linked credit note `AV-002` on pre-paid & under-paid BLs, plus over-credited BL edge case) — asserting exact `AccountLedger == ResyncAllLedgerAsync == NetRecouvrementDue` (`0.000 DT` variance); partial quantities (day-one D5); multi-BL same-`MerchandiseId`; `409 Conflict` duplicate rejection; BL edit/delete lock once partially invoiced; historical invoiced BL compatibility; multi-tenant isolation | Phases D & E | GATE 6 |
| **PostgreSQL Concurrency Integration Test** *(new, run against staging PG)* | Two simultaneous `POST /api/Document/createinvoice` requests targeting the exact same BL line(s) → 1 succeeds (`200`), 1 fails (`409`), 0 duplicate allocations, unique sequential invoice numbers | Phase E | GATE 6 |
| **Frontend Vitest Unit Tests** *(new)* | `StockTab` filters/toggles/guards; `DocumentFormShell` negative stock & `IsInvoicible` direct-invoice guards; `WoodLengthsDialog` non-blocking warning; `GroupedInvoiceLineSelector` disabled states & dynamic multi-rate VAT summary; Recouvrement credit offset display | Phases A–E | Each Phase Gate |
| **Existing Backend Regression Suite (469 tests)** | **469 / 469 passing baseline** (`0` failed, `0` skipped — ref [ACYA_GATE_0_B1_B2_REMEDIATION_REPORT.md](ACYA_GATE_0_B1_B2_REMEDIATION_REPORT.md)): `StockTransferTests` (37), `ProductionLaborTrackingTests` (29), `DeliveryNotePaymentStatusTests` (10), `PaymentTreasuryAndAccountingTests` (6), `QwertyIntegrationTests` (9), `UnsoldMerchandiseAnalyticsTests` (6), `ServiceArticleTests` (5), `DeliveryTrackingTests` (33), plus all other 18 suites | Every Phase | 100% Pass Required (`469 / 469` + new suites) |
| **Frontend Static, Lint & Build Gates** | **Section 8.2** Two-Tier Touched-Files ESLint Gate + **Section 8.3** Split Build Verification Strategy (`npx tsc --noEmit` + Vitest locally; Docker builder-stage build on host network) | Every Phase | 0 New Errors Required |

### 8.2 Frontend ESLint — Two-Tier Touched-Files Gate (B3)

Because `elance-app.ui` has `1,204` pre-existing repo-wide ESLint errors (including `2` to `50` pre-existing errors inside existing Phase A–E target files — see [ACYA_GATE_0_BLOCKERS_INVESTIGATION_REPORT.md](ACYA_GATE_0_BLOCKERS_INVESTIGATION_REPORT.md) Section 2.2), **`eslint.config.mjs` is NOT modified** and every phase enforces the following **Two-Tier Gate**:

- **Tier 1 — Newly Added Files** (identified via `git diff --name-only --diff-filter=A main` + `git ls-files --others --exclude-standard -- 'elance-app.ui/src/**/*.{ts,tsx,js,jsx}'`):
  - Command: `cd elance-app.ui && npx eslint --no-warn-ignored --max-warnings=0 <new-files>`
  - Requirement: **Zero ESLint errors AND zero ESLint warnings** (`exit code 0`).
- **Tier 2 — Modified Existing Files** (identified via `git diff --name-only --diff-filter=M main -- 'elance-app.ui/src/**/*.{ts,tsx,js,jsx}'`):
  - Run `npx eslint --no-warn-ignored --format json <modified-files>` cross-referenced against `git diff -U0 main` added/modified line ranges:
    1. **Zero ESLint errors** on any added or modified diff line.
    2. **Zero net increase** in error count per modified file (`errorCount_after <= errorCount_before`).
    3. **Zero unjustified net increase** in warnings per modified file (all warnings on modified lines remain visibly reported, never suppressed).
    4. Pre-existing errors on untouched legacy lines do **not** force unrelated refactoring outside phase scope.

### 8.3 Frontend Split Build Verification Strategy (B4)

Because `elance-app.ui/src/app/layout.tsx` fetches `DM Sans` from `fonts.googleapis.com` via `next/font/google`, local sandboxed shells without outbound internet fail `npm run build`, whereas production host Docker builds (`node:20-alpine`) succeed cleanly (verified in `docs/deployment/ACYA_UNSOLD_MERCHANDISE_PRODUCTION_DEPLOYMENT_REPORT.md:50-60`). Therefore, frontend build verification is split into two explicit gates:

1. **Local Development Gate (Required at Every Phase Commit / PR):**
   - `cd elance-app.ui && npx tsc --noEmit` (`exit code 0`).
   - Section 8.2 **Two-Tier Touched-Files ESLint Gate** (`0` new errors).
   - Relevant **Vitest** unit tests passing. *(**B6 Temporary GATE 0 Waiver — Revision 1.5:** Local `npx vitest run` failed at GATE 0 due to missing `@rolldown/binding-wasm32-wasi` optional dependency and absent `vitest.config.*`. Stakeholder granted a **TEMPORARY WAIVER** — explicitly NOT a PASS — for GATE 0 closure only; this waiver **expires prior to Phase A frontend testing / GATE 3**, by which time Vitest must be operational. See [Formal GATE 0 Closure Report](ACYA_GATE_0_FORMAL_CLOSURE_REPORT.md).)*
2. **Authoritative Production Bundle Gate (Verified PASS at GATE 0 `2026-12-08`; Required Before GATE 6 / GATE 7 Release):**
   - Execute the existing `elance-app.ui/Dockerfile` **builder stage only** on a host with outbound network access:
     ```bash
     sudo docker build --target builder \
       --build-arg NEXT_PUBLIC_API_URL=https://acya.site/api/ \
       ./elance-app.ui
     ```
   - Validates full Next.js `16.4.6` (Turbopack) compilation, static page generation, and Google Fonts fetch **without restarting, modifying, or replacing any running production container**. *(Baseline verified live on HEAD `b7e780fa` on `2026-12-08`: **`EXIT_CODE=0`**, `16.1s` compile, `42s` TypeScript `0` errors, `54/54` static pages — see [GATE 0 Resolution Investigation Report](ACYA_GATE_0_RESOLUTION_INVESTIGATION_REPORT.md).)*
3. **Font Self-Hosting Scope Note:** Self-hosting `DM Sans` via `next/font/local` is an **optional future improvement** and is explicitly **outside this project's current scope**.

---

## 9. Deployment, Rollback & Staging Strategy

### 9.1 Strict Production Container Safety Rules (per Root `AGENTS.md`)

**STRICTLY FORBIDDEN in production:**
- `docker compose down` / `docker compose down -v`
- `docker compose up -d --remove-orphans` (kills `n8n` / `postgres-n8n`)
- `docker system prune -a` / `docker volume prune`

**MANDATORY Safe Targeted Deployment Sequence (per release):**
1. **Backup (mandatory for migration releases A and C, and recommended before D/E):** Take timestamped logical backup of `wood-app-db` (`pg_dump`) and verify backup file integrity.
2. **Database Migration (Phases A & C only):** Run idempotent SQL script (`v0.47` or `v0.48`) against `wood-app-db` and verify `RAISE NOTICE` / backfill counts across all `tenant_%` schemas + `public`.
3. **Backend Deploy:**
   ```bash
   sudo docker compose build --no-cache api
   sudo docker compose up -d --no-deps api
   sudo docker ps --filter "name=api"
   sudo docker logs --tail 100 <api-container>
   ```
   Confirm startup `Database.Migrate()` logs show **zero** errors across all active tenants and `/health` responds `200 OK`.
4. **Frontend Deploy:**
   ```bash
   sudo docker compose build --no-cache elance-app-ui
   sudo docker compose up -d --no-deps elance-app-ui
   sudo docker ps --filter "name=elance-app-ui"
   sudo docker logs --tail 100 <ui-container>
   ```
5. **Post-Deploy Verification:** Smoke-test on staging first, then verify production logs for 4xx/5xx anomalies.

### 9.2 Rollback Matrix

| Phase | Schema Reversible Without Data Loss? | Rollback Procedure |
| :--- | :---: | :--- |
| **Phase A** | Yes (`v0.47` additive defaults + index only) | Redeploy previous `api` and `elance-app-ui` images. Existing data untouched. |
| **Phase B** | Yes (no schema changes) | Redeploy previous `api` and `elance-app-ui` images. Negative `tbl_stock.quantity` values remain valid and normalize via receipts/inventory. |
| **Phase C** | Yes (`v0.48` strictly additive — old code ignores new table/columns) | Pre-usage: immediate image rollback. Post-usage: reconcile/cancel any invoices with excluded non-invoicible lines first, then roll back images. Never `DROP TABLE` without explicit authorization. |
| **Phases D & E** | Yes (zero new DDL beyond Phase C's `v0.48`) | Pre-partial-invoice usage: immediate image rollback to Phase C. Post-partial-invoice usage: cancel/reconcile active partial invoices via `DeleteSoft` (reversing allocations cleanly), then roll back images. |

### 9.3 GATE 6 Isolated Staging Architecture (B5 — Option B Confirmed)

> **Stakeholder Decision Recorded (Revision 1.5):** **Option B — isolated Docker staging environment on the production VPS (`vps-1d2bffb5`)** is formally confirmed per [ACYA_GATE_6_STAGING_RECOMMENDATION.md](ACYA_GATE_6_STAGING_RECOMMENDATION.md).  
> **Provisioning Authorization Notice:** Staging provisioning is **NOT authorized** at this stage and remains **strictly deferred until GATE 6** (zero staging containers, volumes, networks, or databases created).

- **Confirmed Host & Project Isolation (Option B):** Runs strictly as an ephemeral, isolated Docker Compose project (`-f docker-compose.staging.yml -p acya-staging`) on `vps-1d2bffb5`, completely decoupled from production Compose (`acya-app`).
- **Strict Resource & Port Isolation:**
  - Dedicated PostgreSQL container (`acya-staging-postgres`, `postgres:15-alpine`) and dedicated named volume (`acya_staging_pgdata`) — **ZERO** mounting or sharing of production PostgreSQL data volumes (`postgres-data-new_2026_04_22`).
  - Dedicated isolated Docker bridge network (`acya-staging-network`) — **ZERO** network peering with `acya-app_wood-app-network` or `acya_n8n_network`.
  - Localhost-only non-conflicting published ports (`127.0.0.1:5439`, `127.0.0.1:18080`, `127.0.0.1:15000` — verified free) and hard resource limits (`mem_limit`: `512m` PG / `1024m` API / `512m` UI = `2.0 GiB` max ceiling).
  - Dedicated staging-only credentials stored in non-committed `.env.staging` (`chmod 600`) with freshly generated staging DB password and JWT secret.
- **Controlled Sanitized Clone of `tenant_socobois`:**
  - Restore `tenant_socobois` (plus its single rewritten `public.bo_tbl_enterprise` row) preferentially from the latest verified Restic backup snapshot (zero load on live production Postgres).
  - Run a staging-only sanitization pass anonymizing PII (`tbl_counter_part` emails/phones/addresses, `tbl_app_user` emails/password hashes/reset tokens, clearing `tbl_device_push_token`) while preserving exact numeric financial data for realistic ledger/recouvrement reconciliation tests.
- **External Integrations Disabled / Mocked:** Outbound SMTP email, n8n email webhooks, Mailgun, FCM push notifications, TEJ electronic invoicing, and all external integrations MUST be disabled or routed to blackhole mocks in staging.
- **GATE 6 Staging Verification Scope:** Migration idempotency (`v0.47` + `v0.48` executed twice + EF startup `Database.Migrate()`), rollback drill, real PostgreSQL concurrency test (`200` + `409`, 0 duplicate allocations), and full Section 7.3 financial reconciliation (`0.000 DT` variance).

---

## 10. Execution & Approval Gates (GATE 0–GATE 7)

No phase may begin execution until its preceding gate is formally signed off with recorded evidence.

| Gate | Name | Required Evidence | Mandatory Acceptance Criteria | Approver |
| :---: | :--- | :--- | :--- | :---: |
| **GATE 0** | **Repository & Environment Verification *(CLOSED — PASS WITH TEMPORARY B6 WAIVER)*** | **Closed `2026-12-08T09:45:48Z` ([Formal GATE 0 Closure Report](ACYA_GATE_0_FORMAL_CLOSURE_REPORT.md)):**<br>• **B1 — PASS:** 10 `obj`/`bin` dirs owned by `ubuntu:ubuntu`, PostgreSQL data dirs untouched, `DOTNET_ROOT`/`PATH` configured ([B1/B2 Report](ACYA_GATE_0_B1_B2_REMEDIATION_REPORT.md)).<br>• **B2 — PASS:** `dotnet test` in-place passes **`469 / 469`** (`0` failed, `0` skipped; production stock validation preserved).<br>• **TypeScript — PASS:** `npx tsc --noEmit` exit `0` locally and inside Docker builder (`42s`, `0` errors).<br>• **B3 — PASS (Reproducibility Dry-Run):** Two-Tier Touched-Files ESLint Gate verified (Section 8.2; `eslint.config.mjs` unmodified).<br>• **B4 — PASS:** Live Docker builder-stage build on HEAD `b7e780fa` succeeded (`EXIT_CODE=0`, `54/54` static pages, `DM Sans` fetched, all 9 running containers untouched — [Resolution Report](ACYA_GATE_0_RESOLUTION_INVESTIGATION_REPORT.md)).<br>• **B6 — TEMPORARY WAIVER (NOT a PASS):** Local Vitest startup dependency issue waived for GATE 0 only; **mandatory expiry before Phase A frontend testing / GATE 3**.<br>• **B5 — RESOLVED FOR GATE 0:** Host operator path verified (`sudo -n docker`), GATE 1 authorized, and **Option B** selected for future GATE 6 staging (deferred until GATE 6). | **FORMALLY CLOSED** by stakeholder (`2026-12-08`) as `PASS WITH DOCUMENTED EXCEPTION (TEMPORARY B6 WAIVER)`. Zero unauthorized source/DB/Docker changes. | Tech Lead + Ops *(Signed Off)* |
| **GATE 1** | **Historical Merchandise & D8 Usage Audits (READ-ONLY) *(COMPLETED — PASS)*** | **Completed `2026-12-08` (`09:46:21Z`–`09:47:40Z`) against verified `8cdff3364501_wood-app-postgres` / `wood-app-db` inside 4 separate `BEGIN TRANSACTION READ ONLY` transactions (`SHOW transaction_read_only = on`, `ROLLBACK`, `EXIT_CODE=0`) — [GATE 1 Audit Report](ACYA_MERCHANDISE_INVOICING_GATE_1_READ_ONLY_AUDIT_REPORT.md):**<br>• **D1 — PASS (`17/17` schemas, `0` skipped):** `513` active merchandises (`0` deleted, **`0` `NULL`s**; both flags `NOT NULL` across all 17 schemas). **Critical Finding:** `tenant_socofeb` has **`184 / 278` (`66.2%`) `isinvoicible = FALSE`** (`public`: `9/181`, `tenant_tucobois`: `1/2`); `allownegativstock = TRUE` on only `2` rows (`1` in `tenant_mansour_construction`, `1` in inactive `tenant_zaiemtex`). Zero values modified.<br>• **D8 — PASS (`8/8` eligible schemas, `0` skipped):** **`tenant_socobois`** actively uses cross-customer daily grouped invoicing (`7` BL invoices, `4` multi-BL, `6` cross-customer / `10` links, `7` `DailyBatchSig`, `7` `DiscountDivergent`, `1` `WholeDinarProxy`, `3` synthetic payments); `public` has `2` cross-customer multi-BL invoices; `tenant_socofeb` has `1` BL invoice (`DiscountDivergent = 1`). **`0` inverted links anywhere.**<br>• **Companion Metrics — PASS (`17/17` schemas, `0` skipped):** `16` registered tenants (`7` active, `9` inactive, `0` missing/unregistered); **`0` BLs linked to >1 invoice**; all `9` inactive tenants verified `0` BLs / `0` invoices / `0` links. | **PASSED (`GATE 1 = PASS`).** Zero `NULL` backfill needed for `v0.47`; zero existing `FALSE` rows auto-flipped (D1); `tenant_socofeb` `184` `FALSE` rows flagged for Admin review via Phase A before Phase C; D8 cross-customer grouped invoicing confirmed actively used and preserved. | Tech Lead + Product / Ops *(Completed)* |
| **GATE 2** | **Phase A Implementation Approval *(APPROVED — PHASE A IMPLEMENTED)*** | Stakeholder explicitly approved GATE 2 (`2026-12-08`). Phase A implemented locally & verified ([Phase A Report](ACYA_PHASE_A_IMPLEMENTATION_REPORT.md)): synchronized `v0.47` migration (zero `NULL` backfill / zero `UPDATE`), Admin-only `/api/Merchandise/settings` + single/bulk PATCH, `DocumentController` flag preservation, `InventoryController` defaults, Settings → Stock UI, **`478/478` backend tests**, **`8/8` Vitest tests closing B6 waiver**, `tsc`/`ESLint` green, Docker builder `EXIT_CODE=0`. Zero production changes. | **APPROVED & IMPLEMENTED** — awaiting **GATE 3** review prior to Phase A deployment / Phase B kickoff. | Product + Tech Lead *(Approved)* |
| **GATE 3** | **Phase B Implementation Approval *(NEXT GATE — READY FOR REVIEW)*** | Phase A evidence verified ([Phase A Report](ACYA_PHASE_A_IMPLEMENTATION_REPORT.md)): `MerchandiseSettingsTests` (`9/9`) + **469** regression tests (`478/478` total) + **B6 Vitest waiver CLOSED** (`8/8` `StockTab` tests passing in `node:20-alpine` runtime) + Section 8.2 Two-Tier ESLint (`0` diff errors/warnings) & Section 8.3 Docker builder (`EXIT_CODE=0`, `54/54` pages). | Zero regressions in Phase A; B6 Vitest waiver closed; D2 (multi-module negative stock scope) and D3 (wood non-blocking warning) confirmed ready for Phase B execution (and `tenant_mansour_construction` single `allownegativstock=TRUE` item verified with ops). | Tech Lead |
| **GATE 4** | **Phase C & Unified `v0.48` Schema Approval** | Phase B merged & verified (`NegativeStockValidationTests` + `StockTransferTests` 37/37 + `ProductionLaborTrackingTests` 29/29 + `UnsoldMerchandiseAnalyticsTests` 6/6 + full **469+** regression suite green) **AND** full review of **`v0.48` DDL** (`tbl_invoice_bl_line_allocation`, `invoicing_status`, `quantity_invoiced`), `IInvoicingService` locking design, Section 7.2 `BL_Uninvoiced_Gross_TTC` ledger rule, and GATE 1 D8 findings (Q1, Q2, Q4). | Unified `v0.48` schema locked once for Phases C, D, and E (guaranteeing allocation continuity from the first Phase C invoice); tenant historical `isinvoicible = FALSE` items confirmed so Phase C will not unexpectedly block `socobois` invoicing; D8 handling confirmed. | Architect + Product + Tech Lead |
| **GATE 5** | **Phase D/E Selective & Partial Activation Approval** | Phase C merged & verified (`InvoicingAndFinancialIntegrityTests` + `DeliveryNotePaymentStatusTests` + `QwertyIntegrationTests` + full **469+** regression suite green; `v0.48` allocation rows verified) + sign-off on `GroupedInvoiceLineSelector` UI spec, Section 7.2 payment & credit-note reconciliation rules, and Finance decisions **Q3, Q5, Q6**. | Zero regressions in Phase C; unified Phase D/E selective UI, partial multi-invoice rules, and payment/credit-note reconciliation formally approved. | Architect + Product + Finance |
| **GATE 6** | **Staging Integration & Financial Integrity Verification** | Full Phase D + E deployed to **Section 9.3 isolated staging environment** (sanitized `tenant_socobois` clone, external integrations disabled/mocked); Section 8.3 authoritative Docker builder-stage build green; full automated suite (**469+** baseline + all new suites) + **all Section 7.3 numerical scenarios (7.3.A, 7.3.B, 7.3.C)** + **real PostgreSQL concurrency test** + migration idempotency & rollback drill + end-to-end Fer/Bois/Ciment split & cancellation walkthrough + Financial Reconciliation Report (`AccountLedger == ResyncAllLedgerAsync == NetRecouvrementDue` to `0.000 DT`). | 100% automated tests pass; 0 duplicate allocations under concurrent load; `0.000 DT` variance across Ledger, Payment Summary, Recouvrement, Credit Notes, and Reports; PDF & print templates verified visually across Direct, Single BL, Daily Grouped, and Customer Grouped invoices. | QA + Tech Lead + Finance/Product |
| **GATE 7** | **Production Deployment Approval** | Completed GATE 6 sign-off + verified production `pg_dump` backup + rehearsed rollback runbook + maintenance window notification. | Explicit go-live authorization for targeted production rollout (`api` → `elance-app-ui`) and post-deploy smoke verification. | Release Owner / Product |

---

## 11. Remaining Architectural Risks & Unresolved Decisions

### 11.1 Remaining Architectural Risks to Monitor

| Risk | Severity | Mitigation Embedded in Plan |
| :--- | :---: | :--- |
| **Unintentional `isinvoicible = FALSE` legacy rows** (created historically by `InventoryController`) blocking normal customer invoicing when Phase C activates | **HIGH *(CONFIRMED BY GATE 1)*** | **GATE 1 confirmed `184 / 278` (`66.2%`) active merchandises in `tenant_socofeb`** (plus `9/181` in `public`, `1/2` in `tenant_tucobois`; `0` `FALSE` in `tenant_socobois`). Per D1, zero rows are auto-flipped; `tenant_socofeb` & `tenant_tucobois` Admins MUST review and enable genuine invoiceable merchandise via Phase A's Settings → Stock tab **before** Phase C (GATE 4) deploys. |
| **Dual-migration collision** between manual SQL scripts (`db/wood/v0.47`, `v0.48`) and EF Core startup `tenantDbContext.Database.Migrate()` (`Program.cs:163`) | **HIGH** | All new EF Core migrations use idempotent `migrationBuilder.Sql("... IF NOT EXISTS ...")` synchronized with `db/wood/v0.XX/` and `full_migration.sql`; verified on cloned staging DB before production. |
| **Schema drift in older/custom tenant schemas** (e.g., missing columns or missing optional tables) | **MEDIUM** | GATE 1 Audits 1 & 2 check table and column existence dynamically before querying, surfacing any incomplete tenant schema for remediation before `v0.47`/`v0.48` execution. |
| **Invoicing a partially paid BL causing user confusion on Invoice "Unpaid" badge** (e.g., `FA-010` shows `5,001 DT` unallocated while customer net balance is `2,001 DT` due to `3,000 DT` excess BL credit) | **MEDIUM** | Section 7.2 explicitly surfaces `available_customer_credits` (`"Acomptes / Avoirs disponibles"`) and `net_recouvrement_due` in Recouvrement & Detail Drawer so accounting and commercial staff see both figures transparently with `0.000 DT` variance. |
| **`isRounded` historical usage invisible in DB** (backend previously ignored `total_net_payable`) | **MEDIUM** | GATE 1 Audit 2 collects indirect DB proxies (`whole_dinar_grouped_invoices`, `daily_batch_sig_invoices`), paired with direct business ops confirmation before changing or removing `isRounded`. |

### 11.2 Unresolved Financial & Operational Decisions Requiring Approval

None of the following block **GATE 0**, **GATE 1**, or **Phase A**; each has a clear target gate and recommended default:

| # | Decision | Target Gate | Recommended Default / Options |
| :-: | :--- | :---: | :--- |
| **Q1** | **Cross-Customer Daily Grouped Invoicing & `discountPercent` / `isRounded` (D8):** GATE 1 confirmed active cross-customer daily grouped invoicing in **`tenant_socobois`** (`6/7` BL invoices, `10/12` links, `7/7` `DiscountDivergent`, `3` synthetic `'Règlement Facture Groupée'` payments, `1` `WholeDinarProxy`) and `public` (`2/2`), plus `1` `DiscountDivergent` invoice in `tenant_socofeb`. Confirm preserving cross-customer daily grouped invoicing with server-side line-proportional discount & fixed synthetic-payment ledger sync, and confirm `isRounded` business reliance with `socobois` ops. | GATE 4 | **Preserve cross-customer daily grouped invoicing** (verified active in `tenant_socobois`), fix server-side line-level discount & synthetic payment ledger sync, and confirm `isRounded` with `socobois` ops prior to GATE 4. |
| **Q2** | **Soft-Deleting an Invoice That Has Direct Payments (`DeleteSoft`):** When soft-deleting a customer invoice with non-deleted payments (`tbl_payments.documentid = invoice.Id`), should `DeleteSoft`: **(A)** block deletion with HTTP `400` until payments are removed/reassigned, or **(B)** auto-return payments to the source BL when it was a single full-BL invoice and block otherwise? | GATE 4 | **Option A** (block deletion while non-deleted payments exist on the invoice) — prevents orphaned payments and accidental cashbox/cheque ledger mismatches. |
| **Q3** | **Credit Note (`Avoir Client`) Against a Partial Invoice:** Confirm permanently that an `Avoir Client` crediting a partial invoice (`FA-010`) does **not** reopen `BL-001`'s `quantity_invoiced` or `tbl_invoice_bl_line_allocation` (standard Tunisian accounting: `Avoir` credits the invoice, not the BL). | GATE 5 | **Preserved as binding constraint:** `quantity_invoiced` unchanged on `Avoir Client`; only `DeleteSoft` of the Invoice itself reverses allocations. |
| **Q4** | **BL Containing 100% Non-Invoicible Merchandises:** How should a BL with zero eligible lines appear in Sales lists and `invoiceable-bls`? | GATE 4 | Exclude from `invoiceable-bls` (cannot generate a 0-line invoice) and display a `"Non facturable"` pill on the BL row in `sales/page.tsx`, while preserving 100% of its commercial debt in `AccountLedger` and `Recouvrement`. |
| **Q5** | **Manual BL-Prepayment-Credit-to-Invoice Settlement UI:** Section 7.2 reconciles `AvailableCustomerCredits` globally (`0.000 DT` variance) without mutating `tbl_payments`. Should an explicit UI workflow to re-allocate/impute an existing BL payment onto a specific partial invoice (`FA-010` / `FA-011`) be included in Phase E, or deferred post-Phase E? | GATE 5 | **Defer manual payment-splitting UI to post-Phase E** unless Finance requires per-invoice `"Payée"` badges to absorb prior BL lump-sum payments (splitting a single `CHEQUE`/`TRAITE` instrument across multiple invoices requires a dedicated payment-allocation join table rather than mutating `tbl_payments.documentid`). |
| **Q6** | **Finance Decision — BL-Linked Credit Notes on Partially Invoiced or Uninvoiced BLs (New in Rev 1.2):** In the existing codebase (`DocumentController.CreateCreditNote`), a BL-linked `Avoir Client` increments `BL.TotalCreditNotes` and restores stock (if `!isservice`) without modifying `DocumentMerchandise.Quantity`. Under partial invoicing, if a customer returns uninvoiced goods from a BL via a BL-linked credit note:<br>• **Option A:** Disallow creating BL-linked credit notes once a BL is `PartiallyInvoiced` (users credit the invoice or edit an uninvoiced BL before invoicing).<br>• **Option B:** Allow BL-linked credit notes as **financial credits only** (reconciled cleanly per Section 7.2 / 7.3.C without changing invoiceable line quantities).<br>• **Option C:** Reduce the BL line's remaining invoiceable quantity on physical return (requires a separate line-level return allocation table — not currently in scope). | GATE 5 *(Finance Sign-Off)* | **Option A or Option B** (no invented line-return semantics). Recommend **Option B** for uninvoiced BLs and **Option A** (or explicit Finance confirmation of Option B) for `PartiallyInvoiced` BLs, so uninvoiced goods can never be physically returned and then mistakenly invoiced at full quantity. |

---

*End of Implementation Plan (Revision 1.5 — Phase A Implemented) — GATE 0 is CLOSED, GATE 1 is PASS, GATE 2 is APPROVED, Phase A is implemented and verified (`478/478` backend tests, `8/8` Vitest tests closing B6, Docker builder `EXIT_CODE=0`), and Option B is confirmed for future GATE 6 staging. Stopped at GATE 3 review boundary; zero production migrations or deployments executed.*
