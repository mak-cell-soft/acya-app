# ACYA / Élancé — Technical Investigation Report
## Merchandise Invoicing (`IsInvoicible`) & Negative Stock Management (`AllowNegativStock`)

> **Document Status:** READ-ONLY TECHNICAL INVESTIGATION — NO IMPLEMENTATION PERFORMED  
> **Repository:** `acya-app` (`wood-app.api` + `elance-app.ui`)  
> **Reference Tenant Example:** `socobois.acya.site` (`tenant_socobois`)  
> **Scope:** Pre-implementation architectural audit of `Merchandise.IsInvoicible`, `Merchandise.AllowNegativStock`, Settings UI, Sales & Stock Validation, Invoicing Lifecycles, Partial Merchandise Invoicing, and Financial Integrity.  
> **Strict Compliance Note:** Zero application source files, database schemas, migrations, tenant settings, or production services were modified during this investigation. Every finding below distinguishes **Verified Code Findings**, **Assumptions**, and **Recommendations**.

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Current Architecture](#2-current-architecture)
3. [Existing Implementation Findings (Phases 1 & 2)](#3-existing-implementation-findings-phases-1--2)
4. [Relevant Source Files and Exact Code Locations](#4-relevant-source-files-and-exact-code-locations)
5. [Existing Database Structure](#5-existing-database-structure)
6. [Complete Invoicing Lifecycle (Phase 4)](#6-complete-invoicing-lifecycle-phase-4)
7. [Stock Validation Lifecycle (Phase 3)](#7-stock-validation-lifecycle-phase-3)
8. [Identified Architectural Limitations & Pre-Existing Defects](#8-identified-architectural-limitations--pre-existing-defects)
9. [Partial Invoicing Feasibility (Phase 5)](#9-partial-invoicing-feasibility-phase-5)
10. [Financial Integrity Analysis (Phase 6)](#10-financial-integrity-analysis-phase-6)
11. [Regression Risk Assessment (Phase 7)](#11-regression-risk-assessment-phase-7)
12. [Recommended Architecture](#12-recommended-architecture)
13. [Phased Implementation Roadmap (Phase 8: Phases A–E)](#13-phased-implementation-roadmap-phase-8-phases-ae)
14. [Test Strategy](#14-test-strategy)
15. [Unresolved Questions and Decisions Requiring Approval](#15-unresolved-questions-and-decisions-requiring-approval)

---

## 1. Executive Summary

### Verified Core Findings

1. **Both columns already exist in PostgreSQL (`tbl_merchandise.isinvoicible`, `tbl_merchandise.allownegativstock`) and on the `Merchandise` C# entity, but NEITHER property is reliably operational end-to-end today:**
   - **`IsInvoicible` is completely un-enforced:** It is stored in the database and projected in `MerchandiseDto`, and toggled on purchase receipt/invoice creation UIs, but **zero** backend invoicing, BL-to-invoice conversion, or document validation paths check or enforce `IsInvoicible`.
   - **`AllowNegativStock` is partially implemented and currently broken in production sales flows:**
     - `StockRepository.GetStockQuantities(int siteId)` (`StockRepository.cs:18-37`, backing `POST /api/Stock/GetBySite`) **omits both `AllowNegativeStock` and `isInvoicible`** from its LINQ projection, so every frontend sales/transfer/return screen receives `allowNegativeStock: false` for all merchandise.
     - `StockRepository.UpdateStock` (`StockRepository.cs:220-223`) **deletes the `tbl_stock` row whenever quantity reaches `0`**, and `StockRepository.InsertFirstTransaction` (`StockRepository.cs:155-158`) unconditionally throws `"Cannot retrieve stock from an empty inventory."` — **ignoring `AllowNegativStock` and `bypassNegativeCheck`**. Consequently, even a merchandise configured with `AllowNegativStock = true` cannot be sold from `0` or empty stock.
     - `DocumentController.Update` (`DocumentController.cs:2303-2308`) calls `merchandise.UpdateFromDto(merchDto)` with `EntityState.Modified` on **any** document edit; combined with `document-form-shell.tsx:1364-1365` (which hardcodes `isinvoicible: true` and sends the broken `allowNegativeStock: false`), **editing a sales BL silently overwrites `tbl_merchandise` flags globally**.
     - `InventoryController` (`CreateInventory` L206-218, `UpdateInventory` L343-355) creates new `Merchandise` rows without initializing `IsInvoicible` (defaults to C# `false`).
     - Database schema drift exists: legacy `v0.01/script.sql` created nullable booleans (`DEFAULT TRUE` / `DEFAULT FALSE`), whereas `FullDb_Migration/full_migration.sql` created `NOT NULL` columns with **no `DEFAULT`**.

2. **A dedicated Settings → Stock tab is cleanly feasible without touching existing tabs:**
   - Settings live at `elance-app.ui/src/app/settings/page.tsx` with 7 modular tabs registered in `VALID_SETTINGS_TABS`. Adding an 8th `'stock'` tab is isolated and low-risk.
   - `MerchandiseController` currently exposes only unpaginated `GET /api/Merchandise` and `GET /api/Merchandise/getref/{_id}` — new paginated/filtered query and targeted flag-update endpoints (`PATCH`/`PUT`) are needed. Because `Merchandise` implements `IAuditable`, updates via `WoodAppContext` automatically populate `tbl_audit_log`.

3. **Partial Merchandise Invoicing is architecturally feasible, but CANNOT be built safely on the current BL-level binary `IsInvoiced` model:**
   - Good news: `tbl_document_merchandise` ALREADY has a **surrogate integer primary key `id`** (`DocumentMerchandise.Id`), and `tbl_document_document_relationship` supports M:N relationships `(parent_document_id, child_document_id)`.
   - Critical blockers that must be resolved before partial invoicing:
     1. **Zero line-level traceability:** `MerchandiseDto` does not even expose `DocumentMerchandise.Id` (its `id` is `MerchandiseId`, which is shared across lines/BLs and `null` for `TransportFee`). `CreateInvoice` clones lines without recording source BL line IDs.
     2. **List-vs-Detail read mismatch:** `DocumentController.GetByType` (`L123-148`) and `MapDocumentToDto` (`L826-851`) **discard `invoice.DocumentMerchandises`** whenever `ChildDocuments.Any()` and instead dump **all** lines of **all** child BLs — which would misrepresent partially invoiced invoices in list views and table prints.
     3. **Zero server-side financial recalculation & missing DB transaction in `CreateInvoice`:** Totals are trusted verbatim from the client; no transaction or row lock protects against concurrent double-invoicing.
     4. **Ledger, Payments, Recouvrement & Analytics assume binary `IsInvoiced`:** `AccountService.SyncLedgerForInvoiceAsync` deletes the entire BL ledger entry upon invoicing; `CreateInvoice` transfers **all** BL payments onto the first invoice; `DocumentPaymentSummaryService` maps at most 1 linked invoice per BL; `DeepSearchController` and `PaymentService.GetCustomerRecouvrementAsync` filter on `!IsInvoiced`.
     5. **Pre-existing financial integrity bugs** (batch modals sending `billingstatus: BillingStatus.Billed`, `DeleteSoft` not restoring BL ledger entries or transferred payments, `ReportService` double-counting invoiced BLs, `DocumentController.Convert` vs `CreateInvoice` inverted parent/child direction) must be addressed alongside or ahead of partial invoicing.

### Executive Readiness Verdict

| Phase | Capability | Current Readiness | Risk Level | Recommended Delivery Order |
| :--- | :--- | :--- | :--- | :--- |
| **Phase A** | Settings → Stock Tab & Merchandise Flag Persistence | Ready (small API + UI + migration) | **Low** | **1st** (Foundational) |
| **Phase B** | Negative Stock (`AllowNegativStock`) Enforcement | Ready after fixing 4 verified backend/frontend bugs | **Medium** | **2nd** (Independent of Invoicing) |
| **Phase C** | Non-Invoicible Merchandise (`IsInvoicible = false`) Exclusion | Requires server-side total recalculation & ledger clarity | **Medium–High** | **3rd** (Requires financial decision on uninvoiced BL remainder) |
| **Phase D** | Selective Grouped Invoicing (UI selection + dynamic totals) | Depends on Phase C + server-side authoritative math | **High** | **4th** (Closely coupled to Phase E) |
| **Phase E** | Partial Grouped Invoicing (multi-invoice per BL + line tracking + reversal) | Requires new line-allocation table, ledger/payment/summary refactor, concurrency locks | **Critical** | **5th** (Full architectural upgrade) |

---

## 2. Current Architecture

### 2.1 Multi-Tenant Isolation Model (Verified)

ACYA App uses **PostgreSQL Schema-per-Tenant** isolation inside database `wood-app-db`:

- **Frontend (`elance-app.ui/src/lib/axios.ts`):** Resolves tenant slug from `window.location.hostname` (e.g., `socobois.acya.site` → `socobois`) or `?tenant=socobois`, injecting `X-Tenant-Slug` on all HTTP requests.
- **Backend (`SubdomainTenantResolver.cs`, `TenantContext.cs`, `WoodAppContext.cs`, `TenantModelCacheKeyFactory.cs`):** Resolves `TenantContext.SchemaName = "tenant_{slug}"` per HTTP request and binds `modelBuilder.HasDefaultSchema(SchemaName)` with schema-scoped EF Core model caching.
- **Implication for this feature:** All tables involved (`tbl_merchandise`, `tbl_stock`, `tbl_document`, `tbl_document_merchandise`, `tbl_document_document_relationship`, `tbl_payments`, `tbl_account_ledger`) live inside each tenant's private schema (`tenant_{slug}`). Any schema migration MUST iterate over `tenant_%` and `public` idempotently AND update `wood-app.api/db/FullDb_Migration/full_migration.sql`.

### 2.2 High-Level Domain Architecture

```mermaid
flowchart LR
    subgraph Frontend["elance-app.ui (Next.js 16 / React 19)"]
        SettingsUI["/settings (7 Tabs)"]
        SalesForm["DocumentFormShell (Devis/BC/BL/Facture/Avoir)"]
        SalesModals["BLToInvoiceModal / Daily Batch / Customer Batch"]
        PurchaseUI["Receipt / Invoice / Return Forms"]
        PrintUI["Standard & Light Print Templates"]
    end

    subgraph API["wood-app.api (.NET 7 Web API)"]
        MerchCtrl["MerchandiseController (Read-Only today)"]
        StockCtrl["StockController & StockService"]
        DocCtrl["DocumentController (Add/Update/DeleteSoft/CreateInvoice/Convert)"]
        PaySvc["PaymentService & DocumentPaymentSummaryService"]
        AcctSvc["AccountService & BalanceService"]
        PdfSvc["PdfGenerationService (QuestPDF) & ReportService"]
    end

    subgraph DB["PostgreSQL (tenant_socobois)"]
        TblMerch["tbl_merchandise (isinvoicible, allownegativstock)"]
        TblStock["tbl_stock (quantity, idmerchandise, idsite)"]
        TblDoc["tbl_document (isinvoiced, billingstatus, totals)"]
        TblDocMerch["tbl_document_merchandise (PK id, documentid, merchandiseid)"]
        TblRel["tbl_document_document_relationship (parent, child)"]
        TblPay["tbl_payments"]
        TblLedger["tbl_account_ledger"]
    end

    SettingsUI -. "Missing PATCH/Paged API" .-> MerchCtrl
    SalesForm --> DocCtrl
    SalesForm --> StockCtrl
    SalesModals --> DocCtrl
    PurchaseUI --> DocCtrl
    PrintUI --> DocCtrl

    DocCtrl --> TblDoc
    DocCtrl --> TblDocMerch
    DocCtrl --> TblRel
    DocCtrl --> TblMerch
    DocCtrl --> StockCtrl
    DocCtrl --> AcctSvc
    StockCtrl --> TblStock
    PaySvc --> TblPay
    PaySvc --> AcctSvc
    AcctSvc --> TblLedger
    PdfSvc --> TblDoc
```

---

## 3. Existing Implementation Findings (Phases 1 & 2)

### 3.1 Phase 1 — Merchandise Entity & Properties Audit

#### A. Entity & EF Core Mapping (Verified)
- **Entity:** `wood-app.api/src/ms.webapp.api.acya.core/Entities/Merchandise.cs` (`L7-79`).
  - Implements `IEntity, IAuditable` (`L7`) → EF Core `AuditTrailInterceptor` (`AuditTrailInterceptor.cs:79`) automatically records `Create`/`Update`/`Delete` audit entries in `tbl_audit_log`.
  - `public bool IsInvoicible { get; set; }` (`L16`) — **no C# default initializer** (defaults to `false`).
  - `public bool AllowNegativStock { get; set; }` (`L21`) — **no C# default initializer** (defaults to `false`).
  - `UpdateFromDto(MerchandiseDto dto)` (`L53-76`) assigns `IsInvoicible = dto.isinvoicible` (`L61`) and `AllowNegativStock = dto.allownegativstock` (`L62`), along with `PackageReference`, `Description`, `IsMergedWith`, `IdMergedMerchandise`, `UpdatedById`, `IsDeleted`, `ArticleId`.
- **EF Core Configuration:** `wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Stock/MerchandiseConfiguration.cs` (`L11-31`).
  - Maps to `tbl_merchandise`, columns `isinvoicible` (`L15`) and `allownegativstock` (`L16`).
  - **No `.HasDefaultValue(...)`** configured on either column.

#### B. Database Existence & Schema Drift (Verified)
- **Do both columns already exist in PostgreSQL?** **YES.**
- **Schema discrepancy across provisioning eras:**
  1. Legacy `wood-app.api/db/wood/v0.01/script.sql:10-11`:
     ```sql
     isinvoicible BOOLEAN DEFAULT TRUE,      -- NULLABLE!
     allownegativstock BOOLEAN DEFAULT FALSE, -- NULLABLE!
     ```
  2. Current baseline `wood-app.api/db/FullDb_Migration/full_migration.sql:404-405` (and `app_db_full_migration.sql:393-394`, EF `20260310162842_InitialMigration.cs:756-757`):
     ```sql
     isinvoicible boolean NOT NULL,          -- NO DEFAULT!
     allownegativstock boolean NOT NULL,     -- NO DEFAULT!
     ```
  3. **Zero incremental migrations** across `db/wood/v0.00` through `v0.46` ever modified or backfilled `isinvoicible` or `allownegativstock`.
- **Historical Data Risk (Verified):**
  - Older tenant schemas may contain `NULL` values (where legacy `v0.01` applied).
  - Newer tenant schemas have `NOT NULL` without SQL `DEFAULT`.
  - Merchandise created via `InventoryController` (`CreateInventory` L206-218, `UpdateInventory` L343-355) was saved with `isinvoicible = false` (C# default) because neither property was assigned!
  - Merchandise touched by `DocumentController.Update` (on sales BL/quote/invoice edits) had `isinvoicible` overwritten to `true` and `allownegativstock` overwritten to `false` (see below).
  - **Important:** Before enforcing `IsInvoicible = false` in production (e.g., on `socobois.acya.site`), a read-only SQL audit of existing `tbl_merchandise` rows is mandatory to verify how many rows currently have `isinvoicible = false` unintentionally (e.g., from inventory creation) vs intentionally.

#### C. DTO Exposure & Naming Drift Matrix (Verified)

| DTO / Type | File & Lines | `IsInvoicible` Field | `AllowNegativStock` Field | Populated Correctly? |
| :--- | :--- | :--- | :--- | :--- |
| `MerchandiseDto` (C#) | `DTOs/MerchandiseDto.cs:74,79,94-95,124-125` | `bool isinvoicible` (default `false`) | `bool allownegativstock` (default `false`) | Yes (from `Merchandise` and `DocumentMerchandise`) |
| `StockQuantityDto` (C#) | `DTOs/StockQuantityDto.cs:15-16` | `bool isInvoicible` | `bool AllowNegativeStock` *(note `e`)* | **NO — `StockRepository.GetStockQuantities` (L18-37) omits both!** |
| `StockDto` (C#) | `DTOs/StockDto.cs:24,46` | Nested `merchandise.isinvoicible` | Nested `merchandise.allownegativstock` | Yes |
| `DocumentMerchandiseDto` (C#) | `DTOs/DocumentMerchandiseDto.cs:26` | Nested `merchandise.isinvoicible` | Nested `merchandise.allownegativstock` | Yes |
| `ProductionInputDto` (C#) | `DTOs/Production/ProductionDtos.cs:158` | *(omitted)* | `bool AllowNegativStock` | Yes |
| `QuickCreateMerchandiseDto` (C#) | `DTOs/Production/ProductionDtos.cs:202-203` | `bool IsInvoicible = true` | `bool AllowNegativStock = false` | Yes |
| `Merchandise` (TS) | `elance-app.ui/src/types/document.ts:136-137` | `isinvoicible: boolean` | `allownegativstock: boolean` | Yes |
| `Stock.merchandise` (TS) | `elance-app.ui/src/types/stock.ts:21-53` | *(omitted from TS interface)* | *(omitted from TS interface)* | Returned by API, untyped in TS |
| `StockQuantity` (TS) | `elance-app.ui/src/hooks/use-stock.ts:10,12` | `isInvoicible: boolean` | `allowNegativeStock: boolean` | Always `false` due to backend projection bug |
| `supplier-return-form.tsx` | `components/purchases/supplier-return-form.tsx:247,312` | **Typo:** `m.isInvoiceable` | Case mismatch `m.allowNegativStock` | Broken fallback |

#### D. Workflow-by-Workflow Persistence Audit (Verified)

| Workflow | Backend Path | Frontend Path | `IsInvoicible` Behavior | `AllowNegativStock` Behavior | Verdict |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Supplier Receipt Create** | `DocumentController.Add` (`L1202-1269`) | `app/purchases/receipt/new/page.tsx:1448-1466` | UI Switch (default `true`). Persisted ONLY if **new** `Merchandise`. Ignored if existing package matches (`L1231-1240`, `L1323`). | UI Switch (default `false`). Persisted ONLY if **new** `Merchandise`. Ignored on existing package. | Partial (also switches don't reset after add-row at `L550-560`) |
| **Supplier Receipt Edit** | `DocumentController.Update` (`L2282-2314`) | `app/purchases/receipt/[id]/edit/page.tsx:1382-1400` | UI Switch persisted via `UpdateFromDto` (`EntityState.Modified`, `L2306-2307`). | UI Switch persisted via `UpdateFromDto`. | Persists globally on `tbl_merchandise` |
| **Supplier Direct Invoice Create** | `DocumentController.Add` | `app/purchases/invoice/new/page.tsx:1376-1394` | Same as Receipt Create. | Same as Receipt Create. | Partial |
| **Supplier Purchase Order Create** | `DocumentController.Add` | `app/purchases/order/new/page.tsx:381-382,644-645` | Hardcoded `true` (no UI). | Hardcoded `false` (no UI). | Ignored on existing |
| **Sales Document Create (Devis/BC/BL/Facture/Avoir)** | `DocumentController.Add` (`L1202-1214`, `L1315-1324`) | `components/sales/document-form-shell.tsx:1364-1365` | Hardcodes `isinvoicible: true`. Backend `L1212` mutates in-memory entity, then `L1323` resets `EntityState.Unchanged` (DB untouched). | Sends `selectedStock.allowNegativeStock` (always `false` due to `GetStockQuantities` bug). **CRITICAL:** `L1212` mutates in-memory `merchandise.AllowNegativStock` BEFORE `updateStockByMerchandises` runs at `L1419`, overriding the DB's `true` value with `false` in memory! | **BROKEN — clobbers in-memory `AllowNegativStock` during `Add`!** |
| **Sales Document Edit** | `DocumentController.Update` (`L2303-2308`) | `components/sales/document-form-shell.tsx:1364-1365` | **CRITICAL:** Persists hardcoded `isinvoicible = true` to `tbl_merchandise`! | **CRITICAL:** Persists broken `allownegativstock = false` to `tbl_merchandise`! | **DATA CORRUPTION BUG** |
| **Service Articles** | `DocumentController.Add` (`L1188-1197`), `Update` (`L2268-2277`) | `document-form-shell.tsx` | Forced `true`. | Forced `true`. | Intentional |
| **Physical Inventory Create/Update** | `InventoryController.cs:206-218, 343-355` | `app/inventory/new/page.tsx:403-415` | **Omitted** → saved as `false`! | **Omitted** → saved as `false`. | **BUG — marks inventory-created merchandise non-invoicible** |
| **Production Quick Merchandise** | `ProductionRepository.QuickCreateMerchandiseAsync:594-616` | `app/production/components/QuickMerchandiseModal.tsx:26,58,137` | Hardcoded `true`. | UI Switch (default `false`). | Works properly |
| **Pricing Grid Auto-Merchandise** | `PricingGridService.ResolveMerchandiseIdAsync:137-147` | — | Explicitly `true`. | Omitted (`false`). | Acceptable |
| **Standalone Merchandise Management** | `MerchandiseController.cs:1-67` | `services/components/merchandise.service.ts` | Read-only (`GET /api/Merchandise` unpaginated). | Read-only. | **No edit API or UI exists** |

---

### 3.2 Phase 2 — Settings Architecture Audit

#### A. Settings Route & Tab Registration (Verified)
- **Page:** `/home/ubuntu/acya-app/elance-app.ui/src/app/settings/page.tsx` (wrapped in `<DashboardLayout>`, NOT under `(dashboard)/settings`).
- **Tab Registry (`L20`):**
  ```ts
  const VALID_SETTINGS_TABS = ['enterprise', 'params', 'numbering', 'audit', 'print', 'roles', 'ceiling'] as const;
  ```
- **URL Synchronization (`L25-43`):** Syncs active tab with `?tab=<key>`, defaulting to `'enterprise'`.
- **Existing 7 Tabs:**
  1. `enterprise` (`<EnterpriseTab />`) — Company profile, branding, audit retention (`EnterpriseController`: `GET/PUT /api/Enterprise`).
  2. `params` (`<ParamsTab />`) — Sub-tabs: `taxes`, `dimensions`, `categories`, `transporters`, `banks`, `workflow` (`AppVariableController`: `GET /api/AppVariable/getall/{nature}`).
  3. `numbering` (`<NumberingTab />`) — Document numbering JSON config on `Enterprise`.
  4. `audit` (`<AuditTab />`) — Audit logs (`tbl_audit_log`, automatically captures `Merchandise` changes via `IAuditable`).
  5. `print` (`<PrintTab />`) — Arabic/French print identity labels.
  6. `roles` (`<RolesTab />`) — Employee roles/functions.
  7. `ceiling` (`<DailyCeilingTab />`) — Daily invoice ceiling (`AppVariable` `Nature="DailyInvoiceCeiling"`), gated by `isAdmin`.

#### B. Permissions & Authorization (Verified)
- **Frontend (`settings/page.tsx:35-50`):**
  - `isAdmin = user?.role === 'Admin' || user?.role === 'SuperAdmin'` *(Note: `usePermissionGuard.ts:37-38` also handles numeric role codes `'10'`/`'20'`, whereas `settings/page.tsx:37` only checks strings).*
  - Redirects to `/dashboard` if `!isAdmin && !hasAnyPermission('configuration')`.
- **Backend:** Controllers inherit `BaseApiController` (`[Authorize]`). Admin-restricted endpoints use `[Authorize(Roles = "Admin,SuperAdmin")]` (e.g., `AppVariableController.cs:188`, `ApprovalController.cs:34`).

#### C. Feasibility & Proposed UI Structure for a New `Stock` Settings Tab
- **Feasibility:** **100% isolated and safe.** Adding `'stock'` to `VALID_SETTINGS_TABS` and rendering a dedicated `<StockSettingsTab />` component does not alter any existing tab's state, queries, or behavior.
- **UI Layout Note (`settings/page.tsx:91`):** `<TabsList>` currently uses `inline-flex h-auto` with wide `px-8` triggers across 7 tabs. Adding an 8th tab should adjust `<TabsList>` to `flex-wrap` or `overflow-x-auto` (with slightly tighter horizontal padding on medium screens) so it never overflows horizontally.
- **Proposed `StockSettingsTab` UI Structure (Recommendation):**
  - **Access Control:** Visible to `isAdmin` (or `hasPermission('configuration', 'canUpdate') || hasPermission('stock', 'canUpdate')` — confirm policy in Section 15), mirrored on backend endpoints with `[Authorize(Roles = "Admin,SuperAdmin")]` (or equivalent permission policy).
  - **KPI Summary Strip:** Total active merchandises | Facturable (`IsInvoicible = true`) | Non facturable (`IsInvoicible = false`) | Stock négatif autorisé (`AllowNegativStock = true`).
  - **Filter & Search Toolbar:**
    - Debounced text search (Article Reference, Description, `PackageReference`).
    - Category / Parent filter (`Article.ParentId`), Wood vs Standard filter (`Article.IsWood`).
    - Flag filter pills: All / Non-Invoicible only / Negative Stock Allowed only.
    - Site stock visibility column (optional summary of total stock across sites, read-only).
  - **Paginated Data Table** (reusing existing `TablePagination` from `elance-app.ui/src/components/shared/table-pagination.tsx`):
    - Columns: Checkbox (for bulk selection) | Article (Ref + Designation) | Référence Colis (`PackageReference`) | Catégorie | Stock actuel (read-only indicator) | **Facturable (`IsInvoicible` Switch)** | **Stock Négatif (`AllowNegativStock` Switch)**.
    - **Immediate or batched save with confirmation:** Inline Switch toggles calling `PATCH /api/Merchandise/{id}/flags` with optimistic UI + rollback on error + Sonner toast, PLUS a bulk action bar (`Activer/Désactiver Facturable`, `Autoriser/Interdire Stock Négatif` for selected rows via `PATCH /api/Merchandise/bulk-flags`).
    - **Safety Safeguards:** Service articles (`ArticleType.Service`) display locked/disabled switches (`Facturable = Oui`, `Stock Négatif = Oui`) with tooltip explaining service articles are non-physical.
  - **No regression to existing merchandise workflows:** Existing Stock catalog (`stock-list-by-category.tsx`), Purchase Receipt creation switches, and Production Quick Merchandise modal remain untouched (except fixing the `DocumentController.Update` overwrite bug so sales edits no longer silently revert settings configured here!).

---

## 4. Relevant Source Files and Exact Code Locations

### 4.1 Backend (`wood-app.api/`)

| Area | File Path | Key Lines / Symbols |
| :--- | :--- | :--- |
| **Merchandise Entity** | `wood-app.api/src/ms.webapp.api.acya.core/Entities/Merchandise.cs` | `L7` (`IAuditable`), `L16` (`IsInvoicible`), `L21` (`AllowNegativStock`), `L53-76` (`UpdateFromDto`) |
| **Merchandise EF Config** | `wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Stock/MerchandiseConfiguration.cs` | `L11-31` (`tbl_merchandise`, `isinvoicible`, `allownegativstock`) |
| **Merchandise API** | `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/MerchandiseController.cs` | `L19-24` (`GetAll`), `L26-65` (`GenerateReferenceForMerchandise`) |
| **Merchandise Repo** | `wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/MerchandiseRepository.cs` | `L20-29` (`GetAllAsync`), `L85-96` (`GetById`), `L98-128` (`GetIdsByPackageReference`) |
| **Merchandise / Stock DTOs** | `wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/MerchandiseDto.cs` | `L74,79,89-160` (missing `DocumentMerchandise.Id`!) |
| | `wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/StockQuantityDto.cs` | `L15` (`isInvoicible`), `L16` (`AllowNegativeStock`) |
| **Document Entities & Configs** | `wood-app.api/src/ms.webapp.api.acya.core/Entities/Document.cs` | `L1-90` (`IsInvoiced`, `BillingStatus`, `DocStatus`, `TotalCost*`, `TotalCreditNotes`) |
| | `wood-app.api/src/ms.webapp.api.acya.core/Entities/DocumentMerchandise.cs` | `L9` (surrogate PK `Id`), `L18-73` (quantities & monetary fields) |
| | `wood-app.api/src/ms.webapp.api.acya.core/Entities/DocumentDocumentRelationship.cs` | `L1-15` (composite key `ParentDocumentId`, `ChildDocumentId`) |
| | `wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Document/DocumentConfiguration.cs` | `L11-71` |
| | `wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Document/DocumentMerchandiseConfiguration.cs` | `L13-66` |
| | `wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Document/DocumentDocumentRelationshipConfiguration.cs` | `L11-31` |
| **Document Controller** | `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs` | `L115-195` (`GetByType`), `L238-403` (`GetPdf`, `SendToAccountant`), `L819-927` (`MapDocumentToDto`), `L930-1458` (`Add`), `L1466-1619` (`DeleteSoft`), `L1630-1957` (`CreateInvoice`), `L1962-2055` (`GetInvoiceById`), `L2105-2506` (`Update`), `L2508-2647` (`Convert`), `L2656-2710` (`CreateCreditNote`), `L2736-2754` (`UpdateStatus`), `L2807-2848` (`UpdateParentQuantities`, `RecordPriceHistory`), `L2923-2973` (`CheckDailyCeilingAsync`, `GetCustomerInvoicesWithoutRS`) |
| **Document Repo** | `wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/DocumentRepository.cs` | `L101-147` (`updateStockByMerchandises`), `L152-200` (`revertStockByMerchandises`) |
| **Stock Repo & Service** | `wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/StockRepository.cs` | `L18-37` (`GetStockQuantities` — **BUG**), `L107-146` (`HandleTransaction`), `L153-183` (`InsertFirstTransaction` — **BUG**), `L187-247` (`UpdateStock` — zero-row delete `L220-223`), `L343` (`HandleDocStock`), `L919-1003` (`GetWoodArticleStockDetails`, filter `L998`) |
| | `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/StockService.cs` | `L651-747` (`UpdateTransferAsync`), `L1081-1145` (`ResendTransferAsync`), `L1446` (`GetStockQuantitiesBySiteAsync`) |
| **Inventory & Production** | `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/InventoryController.cs` | `L206-218`, `L343-355` (missing `IsInvoicible`), `L422-482` (`ValidateInventory`) |
| | `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/ProductionService.cs` | `L145-193` (`ValidateOrderAsync`), `L300-363` (`CancelOrderAsync`) |
| **Accounting, Payments & Summaries** | `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/AccountService.cs` | `L75-107`, `L145-166`, `L242-261`, `L263-302` (`SyncLedgerForInvoiceAsync`), `L303-389` (`ResyncAllLedgerAsync`) |
| | `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/BalanceService.cs` | `L45-84` |
| | `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PaymentService.cs` | `L130-134`, `L303`, `L550-586` (`EnsureNotInvoicedDeliveryNote`), `L840-861` (`GetCustomerRecouvrementAsync`), `L1464-1591` (`RejectPaymentAsync`) |
| | `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/DocumentPaymentSummaryService.cs` | `L12-13`, `L22-152`, `L257-352` (single linked invoice map `L63,111,134`) |
| **PDF, Reports, Analytics, Qwerty/TEJ** | `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PdfTemplates/CommercialDocumentTemplate.cs` | `L1-311` |
| | `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/ReportService.cs` | `L55, 83, 101` (double-counting invoiced BLs) |
| | `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DeepSearchController.cs` | `L225-226, 482-484` |
| | `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/Integrations/Qwerty/QwertyDataMapper.cs` | `L278-352` (`BuildInvoiceAmounts`) |
| | `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/Integrations/Qwerty/QwertyDataProvider.cs` | `L24, 50, 97-126` |
| | `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/tej/TejIntegration.cs` | `L410-412` |
| **DB Migrations** | `wood-app.api/db/FullDb_Migration/full_migration.sql` | `L249-304` (`tbl_document`, `tbl_document_document_relationship`), `L400-480` (`tbl_merchandise`, `tbl_document_merchandise`, `tbl_stock`, `tbl_quantity_mouvements`, `tbl_list_of_lengths`) |
| | `wood-app.api/db/wood/v0.01/script.sql` & `v0.46/` | `v0.01/script.sql:6-17`; latest folder `v0.46/` |

### 4.2 Frontend (`elance-app.ui/`)

| Area | File Path | Key Lines / Symbols |
| :--- | :--- | :--- |
| **Settings Page & Tabs** | `elance-app.ui/src/app/settings/page.tsx` | `L20` (`VALID_SETTINGS_TABS`), `L35-50` (guards), `L91-180` (`TabsList` & `TabsContent`) |
| | `elance-app.ui/src/components/shared/table-pagination.tsx` | Reusable pagination component |
| **Sales Page & Modals** | `elance-app.ui/src/app/sales/page.tsx` | `L259-268`, `L348-365`, `L838-861`, `L1074-1252`, `L1623-1730` |
| | `elance-app.ui/src/components/sales/document-form-shell.tsx` | `L495-558` (stock load/add-back), `L661-757` (math), `L1088-1154` (qty resets), `L1213-1289` (wood/glass), `L1298-1490` (validation & submit), `L2392-2407, 2569-2582, 2706-2737` (disabled qty controls), `L2958-2968` (`WoodLengthsDialog` props) |
| | `elance-app.ui/src/components/sales/bl-to-invoice-modal.tsx` | `L53-407` (Single BL → Invoice via `/createinvoice`) |
| | `elance-app.ui/src/components/sales/customer-batch-conversion-modal.tsx` | `L44-770` (Daily grouped invoicing — bugs at `L126-147`, `L215-240`, `L268-301`) |
| | `elance-app.ui/src/components/sales/customer-single-batch-conversion-modal.tsx` | `L46-693` (Customer grouped invoicing — bugs at `L133-148`, `L251-285`) |
| | `elance-app.ui/src/components/sales/wood-lengths-dialog.tsx` | `L217-228, 314, 374` (piece availability block) |
| | `elance-app.ui/src/components/sales/withholding-tax-modal.tsx` | `L57, 117-118, 153` (RS math mismatch & hardcoded `updatedbyid: 1`) |
| | `elance-app.ui/src/components/sales/document-detail-drawer.tsx` | `L64-66, 274-314` |
| **Purchases / Stock / Production** | `elance-app.ui/src/app/purchases/receipt/new/page.tsx` | `L162-163, 550-560, 834-835, 1448-1466` |
| | `elance-app.ui/src/app/purchases/receipt/[id]/edit/page.tsx` | `L346-347, 805, 831-832, 1382-1400` |
| | `elance-app.ui/src/app/purchases/invoice/new/page.tsx` | `L735-736, 1376-1394` |
| | `elance-app.ui/src/components/purchases/supplier-return-form.tsx` | `L247, 312, 405, 803, 1025` |
| | `elance-app.ui/src/app/stock/transfer/new/page.tsx` | `L202, 250, 426-435, 472, 1076` |
| | `elance-app.ui/src/app/production/components/QuickMerchandiseModal.tsx` | `L26, 58, 137` |
| | `elance-app.ui/src/app/production/tabs/MaterialsTab.tsx` | `L110-116, 163-173` |
| **Services, Hooks & Types** | `elance-app.ui/src/services/components/merchandise.service.ts` | `L1-19` |
| | `elance-app.ui/src/hooks/use-stock.ts` | `L5-16` (`StockQuantity`) |
| | `elance-app.ui/src/types/document.ts` & `src/types/stock.ts` | `document.ts:118-146`, `stock.ts:21-53` |
| **Print Templates** | `elance-app.ui/src/components/print/invoice-standard.tsx`, `invoice-light.tsx`, `print-utils.ts`, `print-trigger-button.tsx` | `print-utils.ts:81-133`, `invoice-standard.tsx:82-86, 150-177, 294-328` |

---

## 5. Existing Database Structure

Verified directly from `wood-app.api/db/FullDb_Migration/full_migration.sql` and EF Core Fluent API configurations:

```mermaid
erDiagram
    tbl_article ||--o{ tbl_merchandise : "articleid (RESTRICT)"
    tbl_merchandise ||--o{ tbl_stock : "idmerchandise"
    tbl_merchandise ||--o{ tbl_document_merchandise : "merchandiseid (nullable, CASCADE)"
    tbl_document ||--o{ tbl_document_merchandise : "documentid (CASCADE)"
    tbl_document_merchandise ||--o| tbl_quantity_mouvements : "document_merchandise_id (UNIQUE, CASCADE)"
    tbl_quantity_mouvements ||--o{ tbl_list_of_lengths : "quantitymouvementid (CASCADE)"
    tbl_document ||--o{ tbl_document_document_relationship : "parent_document_id (RESTRICT)"
    tbl_document ||--o{ tbl_document_document_relationship : "child_document_id (RESTRICT)"
    tbl_document ||--o{ tbl_payments : "documentid (nullable)"
    tbl_counterpart ||--o{ tbl_document : "counterpartid"
    tbl_counterpart ||--o{ tbl_account_ledger : "accountid"
```

### Detailed Table & Constraint Summary

| Table | Primary Key | Critical Columns & Types | Constraints / Notable Characteristics |
| :--- | :--- | :--- | :--- |
| **`tbl_merchandise`** | `id` (int IDENTITY) | `articleid` (int), `packagereference` (text), `description` (text), **`isinvoicible` (`boolean`)**, **`allownegativstock` (`boolean`)**, `ismergedwith` (bool), `idmergedmerchandise` (int?), `isdeleted` (bool), `updatedbyid` (int) | `full_migration.sql`: `NOT NULL` without `DEFAULT`. `v0.01/script.sql`: nullable with `DEFAULT TRUE`/`FALSE`. Shared master lot across many documents — **NOT** per-document line! |
| **`tbl_stock`** | `id` (int IDENTITY) | `idmerchandise` (int), `idsite` (int), `quantity` (`double precision NOT NULL`), `minimumstock` (`double precision`), `type` (int), `updatedbyid` (int), `xmin` (RowVersion) | **NO `CHECK (quantity >= 0)` constraint** in PostgreSQL (negative values are already DB-legal). Rows are physically deleted by `StockRepository.cs:222` when `quantity == 0`. |
| **`tbl_document`** | `id` (int IDENTITY) | `type` (int), `docnumber` (text), **`isinvoiced` (`boolean NOT NULL`)**, `billingstatus` (int), `docstatus` (int), `isservice` (bool), `isdeleted` (bool), `withholdingtax` (bool), `totalcostpriceht`/`ttc`/`tva`/`discount` (`numeric(19,4)`), `total_credit_notes` (`numeric(19,4)`), `taxeid` (int?), `holdingtaxid` (int?), `counterpartid` (int?), `salessiteid` (int) | **No `invoicing_status` enum** — only binary `isinvoiced`. `billingstatus` is overloaded for **payment status** on customer BLs/Invoices and **invoicing status** on supplier receipts. |
| **`tbl_document_merchandise`** | **`id` (int IDENTITY — Surrogate PK!)** | `documentid` (int NOT NULL), `merchandiseid` (int **NULLABLE**), `quantity` (`numeric(19,4)`), `"QuantityDelivered"` (`numeric(18,4) DEFAULT 0.0`), `unitprice_ht`/`cost_ht`/`cost_net_ht`/`cost_discount_value`/`tva_value`/`cost_ttc` (`numeric(19,4)`), `discount_percentage` (`numeric(5,2)`), `line_type` (int DEFAULT 1), `transporterid` (int?), `description` (text?) | **NO unique constraint on `(documentid, merchandiseid)`** — a document CAN contain multiple lines with the same `merchandiseid` (or `NULL` for `TransportFee`). **NO `source_document_merchandise_id` and NO `quantity_invoiced` column today.** |
| **`tbl_document_document_relationship`** | Composite PK `(parent_document_id, child_document_id)` | Only the two FK columns (`ON DELETE RESTRICT`). | Supports M:N at DB level (1 BL → N Invoices, 1 Invoice → N BLs), but stores **no direction metadata or relationship type** — and two endpoints use **opposite directions**! |
| **`tbl_quantity_mouvements`** & **`tbl_list_of_lengths`** | `id` (int IDENTITY) | Strict 1:1 `tbl_quantity_mouvements.document_merchandise_id` (`UNIQUE`), 1:N `tbl_list_of_lengths` (`numberofpieces`, `quantity`, `lengthappvarid`, `customlengthcm`, `totalwidthcm`). | Cloned/created on `DocumentController.Add`/`Update`, **NOT cloned** on `CreateInvoice`. |
| **`tbl_payments`** & **`tbl_account_ledger`** | `id` (int IDENTITY) | `tbl_payments.amount` (`numeric`), `documentid` (int?), `customerid` (int); `tbl_account_ledger.debit`/`credit` (`numeric`), `relatedid` (int?), `type` (text). | Monetary precision is `decimal`/`numeric` in C# and SQL (unlike `Document`/`DocumentMerchandise` which map `numeric(19,4)` to C# `double`). |

---

## 6. Complete Invoicing Lifecycle (Phase 4)

### 6.1 Summary Comparison of All Customer Invoicing Workflows

| Aspect | A1: Direct Invoice (`Facture directe`) | A2: Single BL → Invoice (`BLToInvoiceModal`) | B: Daily Grouped (`Facturation Groupée`) | C: Customer Grouped (`Facture pour un Client`) | Legacy `/convert` Endpoint |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UI Entry** | `/sales/invoice/new` → `DocumentFormShell` | `sales/page.tsx:1215` → `BLToInvoiceModal` | `sales/page.tsx:1702` → `CustomerBatchConversionModal` | `sales/page.tsx:1711` → `CustomerSingleBatchConversionModal` | `document-form-shell.tsx:1485` (`?sourceId=...`) |
| **API Endpoint** | `POST /api/Document` | `POST /api/Document/createinvoice` | `POST /api/Document/createinvoice` | `POST /api/Document/createinvoice` | `POST /api/Document/{parentId}/convert` |
| **1. BL Retrieval** | N/A (manual entry) | Single `bl` prop from `POST /Document/_typefiltered` | **`GET /Document/_type?_type=5` (ALL tenant BLs!)** → client filter: `date == selectedDate && !isinvoiced && !isdeleted` | **`GET /Document/_type?_type=5` (ALL tenant BLs!)** → client filter: `sameCustomer && !isinvoiced && date in [start,end] && !isdeleted` | Single `parentId` loaded on backend |
| **2. Merchandise Retrieval** | User selects articles + site stock | BL lines already in `DocumentMerchandises` (re-queried server-side at `L1813`) | Re-queried server-side from `childDocuments.DocumentMerchandises` (`L1813`) — UI never shows per-line selection | Re-queried server-side from `childDocuments.DocumentMerchandises` (`L1813`) — UI never shows per-line selection | Copied from form state |
| **3. Invoice Line Generation** | New `DocumentMerchandise` + `QuantityMovement` + `ListOfLength` | Clones every child `DocumentMerchandise` verbatim (same `MerchandiseId`, **no** `QuantityMovement`/`ListOfLength`, **no** merge) | Same as A2 (even though UI sends `isservice: true`!) | Same as A2 | Calls `Add(dto, bypassStockUpdate: true)` |
| **4. Qty & Price Calc** | Frontend `calculateRowCalculations` (`L661-697`); backend trusts DTO | Copies BL header totals verbatim | Sums BL header totals client-side | Sums BL header totals client-side | Frontend `DocumentFormShell` |
| **5. VAT Calc** | Per-line `netHT * tvaRate / 100` (TransportFee hardcoded `19%`); blended rate if manual TTC override | Copies `bl.total_tva_doc` | Sums `bl.total_tva_doc`, proportionally reduced by `discountPercent` (header only!) | Sums `bl.total_tva_doc` | Frontend `DocumentFormShell` |
| **6. Discounts** | Per-line `%` + optional TTC `extraDiscount` (header-only!) | Copies `bl.total_discount_doc` | Optional grouped `discountPercent` (header-only; cloned lines stay undiscounted!) | Sums `bl.total_discount_doc` | Frontend `DocumentFormShell` |
| **7. Fiscal Stamp (`Taxe`)** | `selectedTax.value` added to `finalPayableTTC` | `activeStamp.value` added to `total_net_ttc` | `activeStamp.value` added to `total_net_ttc` | `activeStamp.value` added to `total_net_ttc` | Frontend `DocumentFormShell` |
| **8. Invoice Totals** | Client-computed; backend rounds to 3 dec (`AwayFromZero`) without recalculating | Client-computed; backend trusts verbatim | Client-computed; `isRounded` modifies `total_net_payable` only (**ignored by backend!**) | Client-computed; backend trusts verbatim | Backend trusts DTO |
| **9. Invoice↔BL Relationship** | None | `Parent = Invoice, Child = BL` (`L1855-1859`) | `Parent = Invoice, Child = BL` (`L1855-1859`) | `Parent = Invoice, Child = BL` (`L1855-1859`) | **INVERTED:** `Parent = BL, Child = Invoice` (`L2570-2574`) |
| **10. Excluding Invoiced BLs** | N/A | UI checks `isinvoiced || linked_invoice || active parent/child invoice` | UI filters `!doc.isinvoiced`; **backend does NOT check!** | UI filters `!doc.isinvoiced`; **backend does NOT check!** | **Backend does NOT check!** |
| **11. Stock Impact** | **Deducts stock** (`bypassStockUpdate = false`) | None (BL already deducted) | None | None | None (`bypassStockUpdate = true`) |
| **12. Invoice Soft-Delete Effect** | Reverts stock, deletes ledger entry | Resets `bl.IsInvoiced = false` if no other active invoice; **does NOT restore BL ledger or transferred payments!** | Same as A2 | Same as A2 | Same as A2 |

### 6.2 Grouped Invoicing Sequence & Control Gaps

```mermaid
sequenceDiagram
    participant UI as Batch Conversion Modal (UI)
    participant API as DocumentController.CreateInvoice
    participant DB as PostgreSQL (tenant_slug)
    participant Acct as AccountService

    UI->>API: GET /Document/_type?_type=5 (Loads ALL tenant BLs)
    UI->>UI: Filter client-side (!isinvoiced && !isdeleted) & sum totals
    UI->>API: POST /Document/createinvoice { invoiceDoc, docChildrenIds }
    Note over API: NO DB Transaction! NO check if BLs are already invoiced/deleted!
    API->>DB: CheckDailyCeilingAsync (runs even for supplierInvoice)
    API->>DB: INSERT tbl_document (invoice header with client totals) + SaveChanges()
    API->>DB: Fetch childDocuments + DocumentMerchandises (NO ListOfLengths)
    loop Each child BL
        API->>DB: SET child.isinvoiced = true
        API->>DB: Clone ALL child DocumentMerchandises (no IsInvoicible filter, no source line ID)
        API->>DB: INSERT tbl_document_document_relationship (Parent=Invoice, Child=BL)
    end
    API->>DB: Move same-customer payments to invoice.Id / create synthetic payment if cross-customer
    API->>DB: SaveChanges() (2nd commit — non-atomic with 1st!)
    API->>Acct: SyncLedgerForInvoiceAsync (DELETES same-customer BL ledger entries, ADDS invoice entry)
```

### 6.3 Other Invoicing & Credit Note Flows Checked
- **Supplier Receipts (`BR`) → Supplier Invoice (`FA`):** `supplier-receipt-to-invoice-modal.tsx` calls the same `POST /api/Document/createinvoice` (setting `childDocument.BillingStatus = BillingStatus.Billed` at `L1821-1824`). Note: `CheckDailyCeilingAsync` runs unnecessarily on supplier invoices, and `DeleteSoft` does **not** reset `IsInvoiced`/`BillingStatus` on linked `supplierReceipt`s (`L1525` only checks `customerInvoice`).
- **Customer Credit Note (`Avoir Client`, `customerInvoiceReturn = 9`):** Calls `POST /api/Document/{parentId}/credit-note` (`DocumentController.cs:2656-2710`), moves stock **IN** (`TransactionType.Add` unless `isservice`), creates `(Parent = Invoice/BL, Child = CreditNote)`, adds to `parent.TotalCreditNotes`, recalculates `parent.BillingStatus`. Does NOT alter `IsInvoiced` on BLs.
- **Chantier Invoicing:** None exists (only a free-text reference field in `CaisseTab.tsx:619`).

---

## 7. Stock Validation Lifecycle (Phase 3)

### 7.1 Complete Stock Transaction Matrix Across ERP Modules

| Module / Document Type | Stock Direction (`Helpers.cs:115-143`) | Code Path | Shares `StockRepository.HandleTransaction`? | Honors `AllowNegativStock` Today? |
| :--- | :--- | :--- | :---: | :--- |
| **Sales Devis (`11`), BC (`4`), Supplier BC (`1`), Supplier Avoir (`8`)** | None (`noStockTypes`) | `DocumentController.Add/Update/DeleteSoft` | No (skipped) | N/A |
| **Sales BL (`5`) & Direct Invoice (`6`)** | `Retrieve` (deduct on create, revert+reapply on edit, add-back on delete) | `DocumentController` → `DocumentRepository.updateStockByMerchandises` → `StockRepository.HandleTransaction` | **YES** | **BROKEN** (clobbered in memory on `Add`, fails when `stock == null`/0, UI always gets `false`) |
| **Invoice from BL (`/createinvoice`, `/convert`)** | None (BL already deducted) | `CreateInvoice` / `Convert(bypassStockUpdate: true)` | No | N/A |
| **Customer Return / Avoir Client (`9`)** | `Add` (restores stock unless `isservice`) | `DocumentController` → `updateStockByMerchandises` | **YES** | N/A on create; **delete revert** calls `Retrieve` with `bypassNegativeCheck: true` (still fails if `stock == null`!) |
| **Purchase Receipt (`2`) & Direct Supplier Invoice (`3`)** | `Add` | `DocumentController` → `updateStockByMerchandises` | **YES** | N/A on create; **delete revert** calls `Retrieve` (`bypassNegativeCheck: true`, fails if `stock == null`) |
| **Supplier Return / RMF (`12`)** | `Retrieve` | `DocumentController` → `updateStockByMerchandises` | **YES** | Shares sales path (`Merchandise.AllowNegativStock`) |
| **Stock Transfer — Initiate** | `Retrieve` (origin site) | `StockService.InitiateTransferAsync` → `StockRepository.HandleDocStock` → `HandleTransaction` | **YES** | Shares `HandleTransaction` (fails when `stock == null`) |
| **Stock Transfer — Edit & Resend** | `Retrieve` / `Add` (origin site) | `StockService.UpdateTransferAsync` (`L651-747`), `ResendTransferAsync` (`L1081-1145`) | **NO** (direct `_context.Stocks`) | **YES** — explicitly checks `merchandise.AllowNegativStock` and even inserts negative `Stock` row when `true`! |
| **Physical Inventory (`10`)** | Absolute overwrite | `InventoryController.ValidateInventory` (`L422-482`) | **NO** (direct `_context.Stocks`) | N/A (sets `stock.Quantity = dm.Quantity`) |
| **Production Validation** | `Retrieve` (inputs) + `Add` (outputs) | `ProductionService.ValidateOrderAsync` (`L145-193`) | **BOTH** (pre-check + `HandleTransaction`) | Pre-check honors `AllowNegativStock`, then `HandleTransaction` fails if `stock == null` |

- **Stock Reservation:** **Verified — none exists** anywhere in the system. Quotes (`Devis`) and Orders (`BC`) do not reserve stock.

### 7.2 Exhaustive Inventory of Every Insufficient-Stock Blocking Point

#### Backend Blocking Points (8 Verified Locations)

| # | File & Exact Lines | Exact Condition | Effect / HTTP Response | Issue / Interaction with `AllowNegativStock` |
| :-: | :--- | :--- | :--- | :--- |
| **B1** | `StockRepository.cs:155-158` (`InsertFirstTransaction`) | `transaction.Type == TransactionType.Retrieve && transaction.Quantity > 0` | Throws `InvalidOperationException("Cannot retrieve stock from an empty inventory.")` → HTTP **500** in `Add`/`DeleteSoft`, **400** in `Update`/`StockController` | **CRITICAL BUG:** Ignores BOTH `AllowNegativStock` AND `bypassNegativeCheck`! Never negates `transaction.Quantity` for negative opening balance. |
| **B2** | `StockRepository.cs:200-206` (`UpdateStock`) | `!bypassNegativeCheck && existingStock.Quantity < transaction.Quantity && transaction.Merchandises != null && !transaction.Merchandises.AllowNegativStock` | Throws `InvalidOperationException("Insufficient stock")` | **SAFETY GAP:** If `transaction.Merchandises == null` (only `MerchandiseId` set), check is silently **skipped**! |
| **B3** | `StockRepository.cs:212-218` (`UpdateStock`) | `!bypassNegativeCheck && existingStock.Quantity < 0 && transaction.Merchandises != null && !transaction.Merchandises.AllowNegativStock` | Throws `InvalidOperationException("Insufficient stock - operation would result in negative quantity")` | Same `transaction.Merchandises == null` gap as B2. |
| **B4** | `StockRepository.cs:220-223` (`UpdateStock` — indirect blocker) | `if (existingStock.Quantity == 0)` | `context.Stocks.Remove(existingStock)` | **CRITICAL BUG:** Deleting the `0` row forces the very next sale into **B1** (`stock == null`) AND hides the merchandise from `GetStockQuantities`! |
| **B5** | `StockRepository.cs:998` (`GetWoodArticleStockDetails` — indirect blocker) | `.Where(x => x.RemainingPieces > 0)` | Excludes `<= 0` piece wood lengths from `/api/Stock/wood/details` | Prevents selecting zero/negative-piece lengths in `WoodLengthsDialog` even when `AllowNegativStock = true`. |
| **B6** | `StockService.cs:671-679` (`UpdateTransferAsync`) | `if (!merchandise.AllowNegativStock) { if (available < delta) ... }` | Rollback + `Fail(...)` → HTTP 400 | Correctly isolated; already honors `AllowNegativStock`. |
| **B7** | `StockService.cs:1101-1109` (`ResendTransferAsync`) | `if (!merchandise.AllowNegativStock) { if (available < requiredQty) ... }` | Rollback + `Fail(...)` → HTTP 400 | Correctly isolated; already honors `AllowNegativStock`. |
| **B8** | `ProductionService.cs:152-158` (`ValidateOrderAsync`) | `if (!allowNegative && currentQty < item.TotalRequired)` | Returns `(false, "Stock insuffisant...", null)` → HTTP 400 | Honors `AllowNegativStock`, but downstream `HandleTransaction` (`L192`) still hits **B1** if `stock == null`. |

#### Frontend Blocking / Resetting Points (9 Verified Locations)

| # | File & Exact Lines | Exact Condition | Effect | Interaction with `AllowNegativStock` |
| :-: | :--- | :--- | :--- | :--- |
| **F1** | `document-form-shell.tsx:1088-1103` | On article change (non-quote/order/return): `matches.length === 0` or `matches.length === 1 && !allowNeg && stockQty <= 0` | Resets `row.quantity = 0; row.listLengths = []` | Broken today because `GetBySite` omits `allowNegativeStock` AND omits `0`/absent stock rows! |
| **F2** | `document-form-shell.tsx:1142-1154` | On stock/package change: `(stock && !allowNeg && stockQty <= 0) || !stock` | Resets `row.quantity = 0; row.listLengths = []` | Same as F1. |
| **F3** | `document-form-shell.tsx:2392-2407, 2706, 2721, 2737` | `matchingStocks.length === 0` or `(selectedStock && !allowNegativeStock && stockQuantity <= 0)` | Disables Quantity input, Wood Lengths button, Glass Surface button (`isQuantityDisabled = true`) | Blocks sales whenever `stockQuantity <= 0` or no `tbl_stock` row exists. Note: when `stockQuantity > 0`, frontend does NOT clamp `row.quantity <= stockQuantity` for standard articles (relies on backend). |
| **F4** | `document-form-shell.tsx:2569-2582` | `matchingStocks.length === 0` | Renders `"Aucun stock disponible"` badge; hides package dropdown | Prevents picking a `Merchandise` that has `AllowNegativStock = true` when its `tbl_stock` row is missing or deleted at 0. |
| **F5** | `wood-lengths-dialog.tsx:217-228, 314, 374` | `!isPurchase && row.nbpieces > (row.availablePieces ?? 0)` | Red border, error alert, disables Confirm button | `document-form-shell.tsx:2968` passes `isPurchase={docType === quote || order}` — **never passes `allowNegativeStock`** (and also forgot `customerInvoiceReturn`!). |
| **F6** | `stock/transfer/new/page.tsx:426-435` | `row.quantity > row.stock_quantity && !row.allownegativstock` OR `!row.merchandiseId` | `toast.error` + blocks submit | Uses broken `GetBySite` `allowNegativeStock`. |
| **F7** | `production/tabs/MaterialsTab.tsx:110-116, 163-173` | `!m.allowNegativStock && m.currentStock < m.actualQty` | Warning banner (non-blocking UI) | Correctly reads `ProductionInputDto.AllowNegativStock`. |
| **F8** | `supplier-return-form.tsx:803` | `stockAvailable < row.quantity && !row.allownegativstock` | Red warning badge (non-blocking UI) | Uses broken `GetBySite` `allowNegativeStock`. |
| **F9** | `document-form-shell.tsx:1571` | Generic catch on HTTP 500 plain-text response from `DocumentController.Add` | Shows generic stock toast | `DocumentController.Add` should return structured HTTP **400** (like `Update` does at `L2495-2499`) for `InvalidOperationException` stock errors. |

### 7.3 Precise Evaluation Strategy for `AllowNegativStock` (Isolation Guarantee)

To ensure `AllowNegativStock` affects **only** stock availability restrictions for the explicitly enabled merchandise without weakening other integrity controls:

1. **Authoritative Source of Truth:** Always resolve `Merchandise.AllowNegativStock` directly from `context.Merchandises` inside `StockRepository.HandleTransaction` (never trust client DTOs, and **never** rely on `transaction.Merchandises != null` being pre-populated — if null, load from DB by `merchId` and default to `false` if somehow missing!).
2. **Stop Clobbering `tbl_merchandise` on Document Operations:** Remove `merchandise.UpdateFromDto(merchDto)` from `DocumentController.Add` (`L1212`) and `DocumentController.Update` (`L2306`) for sales documents (or restrict flag updates to dedicated Merchandise endpoints / explicit purchase-creation flow).
3. **Fix Zero/Empty Stock Handling ONLY When Authorized:**
   - Stop deleting `tbl_stock` rows when `existingStock.Quantity == 0` for merchandises where `AllowNegativStock == true` (or keep `Quantity == 0` rows in general — verify impact on `StockList` and `UnsoldMerchandiseAnalyticsTests` first!).
   - In `StockRepository.InsertFirstTransaction(Stock transaction, bool bypassNegativeCheck, bool allowNegativeStock)`:
     - Keep throwing `"Cannot retrieve stock from an empty inventory."` when `!bypassNegativeCheck && !allowNegativeStock`.
     - When `bypassNegativeCheck || allowNegativeStock` is `true` and `transaction.Type == TransactionType.Retrieve`, insert the new `Stock` row with **`Quantity = -Math.Abs(transaction.Quantity)`** (keeping all `UpdatedById` and active `AppUser` integrity validations untouched!).
4. **Fix `StockRepository.GetStockQuantities(int siteId)`:**
   - Project `AllowNegativeStock = m.AllowNegativStock`, `isInvoicible = m.IsInvoicible`, `MerchandiseDescription = m.Description`, `ArticleReference = a.Reference`, `Unit = a.Unit`, `StockId = s.Id`.
   - For merchandises with `m.AllowNegativStock == true` that have **no `tbl_stock` row at `siteId`** (never purchased at that site or previously hit 0), perform a `LEFT JOIN` (or union active merchandises with `AllowNegativStock == true && !IsDeleted` yielding `StockQuantity = 0`) so they remain selectable on sales forms!
5. **Preserve Non-Sales Integrity Controls:**
   - Do **NOT** alter `InventoryController.ValidateInventory` (absolute counts).
   - Do **NOT** bypass `UpdatedById` validation, `Service` article rejection on purchases, optimistic concurrency (`xmin`), or `StockTransfer` workflow guards.
   - Confirm in Section 15 whether `AllowNegativStock = true` should also permit negative stock in Stock Transfers (`UpdateTransferAsync` & `ResendTransferAsync` already check it), Production (`ValidateOrderAsync` already checks it), and Supplier Returns (`RMF`), or be restricted solely to customer sales (BL / Direct Invoice).

---

## 8. Identified Architectural Limitations & Pre-Existing Defects

All items below are **Verified Code Findings** (not assumptions):

| Severity | Component & Location | Verified Defect / Architectural Limitation |
| :---: | :--- | :--- |
| **CRITICAL** | `StockRepository.cs:18-37` | `GetStockQuantities(int siteId)` uses `INNER JOIN` on `Stocks` and never maps `AllowNegativeStock` or `isInvoicible`. Every frontend caller receives `false`. |
| **CRITICAL** | `StockRepository.cs:155-158, 220-223` | `UpdateStock` deletes `tbl_stock` at `Quantity == 0`; `InsertFirstTransaction` unconditionally rejects `Retrieve` when `stock == null`, ignoring both `AllowNegativStock` and `bypassNegativeCheck`. |
| **CRITICAL** | `DocumentController.cs:1212, 2303-2308` + `document-form-shell.tsx:1364-1365` | Editing a sales document globally overwrites `tbl_merchandise.isinvoicible` (`true`) and `allownegativstock` (`false`). Creating a sales doc clobbers `AllowNegativStock` in memory before stock deduction runs. |
| **CRITICAL** | `DocumentController.cs:115-170, 819-888` vs `L251-263, 2005-2040` | `GetByType` and `MapDocumentToDto` discard `invoice.DocumentMerchandises` and return ALL child BL lines when `ChildDocuments.Any()`, whereas `GetInvoiceById` and `GetPdf` read `invoice.DocumentMerchandises`. Breaks partial invoicing immediately if unfixed. |
| **CRITICAL** | `DocumentController.cs:1630-1957` (`CreateInvoice`) | No `BeginTransactionAsync()`; no check that `docChildrenIds` aren't already invoiced or deleted; no row-level locks; no server-side total recalculation; `lock (_repository)` locks a Scoped instance (ineffective against concurrency). |
| **CRITICAL** | `AccountService.cs:263-302, 303-389` + `DocumentController.cs:1525-1596, 2508-2647` | (1) `Convert` double-counts BL + Invoice in `AccountLedger`. (2) `DeleteSoft` on grouped invoice deletes invoice ledger entry without restoring child BL ledger entries or transferred payments. (3) `ResyncAllLedgerAsync` wipes out `PAYMENT_REJECTED` bounced reversals, drops cross-customer invoiced BLs, and omits `supplierMerchandiseReturn`. |
| **HIGH** | `customer-batch-conversion-modal.tsx:277` & `customer-single-batch-conversion-modal.tsx:260` | Both batch modals hardcode `billingstatus: BillingStatus.Billed`, `updatedbyid: 1`, and wrong property names (`currencycode`/`changerate`). Unpaid grouped invoices are saved as Paid in DB and hidden from Recouvrement. |
| **HIGH** | `customer-batch-conversion-modal.tsx:224-240, 289-293` | Manual grouped `discountPercent` discounts header only (leaving cloned lines undiscounted → breaks Qwerty balance & printed totals); `isRounded` sets `total_net_payable` which backend ignores. |
| **HIGH** | `DocumentController.cs:1855-1859` vs `L2570-2574` | Inverted relationship direction: `CreateInvoice` stores `Parent=Invoice, Child=BL`; `Convert` stores `Parent=BL, Child=Invoice`. Causes bugs in `SyncLedgerForInvoiceAsync`, `GetStatementAsync`, `RecordPriceHistory`, `DocumentDetailDrawer`, and `GetInvoiceById`. |
| **HIGH** | `ReportService.cs:55, 83` | ClosedXML Sales & Profitability exports query both `customerInvoice` and `customerDeliveryNote` without filtering `!IsInvoiced`, **double-counting** all invoiced BLs. |
| **HIGH** | `InventoryController.cs:206-218, 343-355` | Creating merchandise via Inventory omits `IsInvoicible` (saved as `false`). |
| **MEDIUM** | `DocumentController.cs:1093-1103` + `document-form-shell.tsx:724-729, 1455-1464` + `withholding-tax-modal.tsx:57,117,153` | RS sent with `id: 0` during `Add` is dropped (`HoldingTaxId = null` while `WithHoldingTax = true`). RS base differs across forms (excludes vs includes stamp tax). |
| **MEDIUM** | `customer-batch-conversion-modal.tsx:126` & `customer-single-batch-conversion-modal.tsx:133` | Both modals call `GET /Document/_type?_type=5` loading **ALL** BLs in the entire tenant DB into browser memory for client-side filtering — poor scalability as tenant data grows. |
| **MEDIUM** | `print-utils.ts:88-93`, `invoice-standard.tsx:173,294-328`, `CommercialDocumentTemplate.cs` | TransportFee 19% VAT displays as `0%` in printed TVA breakdown; frontend print includes `BOUNCED` payments; QuestPDF omits BL refs, discounts, multi-rate VAT, and hardcodes `"ACYA APP"`. |
| **MEDIUM** | `DocumentController.cs:1525` (`DeleteSoft`) & `L1644` (`CreateInvoice`) | `DeleteSoft` does not reset `IsInvoiced`/`BillingStatus` on `supplierReceipt` when deleting a `supplierInvoice`; `CreateInvoice` runs `CheckDailyCeilingAsync` even on `supplierInvoice`. |

---

## 9. Partial Invoicing Feasibility (Phase 5)

### 9.1 Business Scenario Under Evaluation

Original BL (`BL-2026-001`, Customer X, Total = 8,000 DT):
- Line #1 (`dm.Id = 101`): **Fer** — 5,000 DT (`IsInvoicible = true`)
- Line #2 (`dm.Id = 102`): **Bois** — 2,000 DT (`IsInvoicible = true`)
- Line #3 (`dm.Id = 103`): **Ciment** — 1,000 DT (`IsInvoicible = true`)
- *(Optional Line #4, `dm.Id = 104`: Non-invoicible merchandise — 500 DT, `IsInvoicible = false` → automatically excluded/disabled)*

Target behavior:
1. **First grouped invoice (`FA-2026-010`):** Selects **Fer** (5,000 DT).
   - `BL-2026-001` remains **Partially Invoiced** (NOT fully invoiced) because **Bois** and **Ciment** remain eligible and uninvoiced.
   - `BL-2026-001` retains its complete original lines and totals (8,000 DT) untouched.
2. **Second grouped invoice (`FA-2026-011`):** Opens grouped invoicing for `BL-2026-001`:
   - **Fer** appears **disabled** (already invoiced in `FA-2026-010`).
   - **Bois** and **Ciment** remain **selectable**.
   - Selecting **Bois** + **Ciment** creates `FA-2026-011` (3,000 DT + fiscal stamp).
   - `BL-2026-001` now transitions to **Fully Invoiced** (`IsInvoiced = true`, `InvoicingStatus = FullyInvoiced`).
3. **Cancellation of `FA-2026-010`:**
   - **Fer** becomes selectable again; `BL-2026-001` transitions back from `FullyInvoiced` to `PartiallyInvoiced`; `FA-2026-011` (Bois + Ciment) remains intact.

### 9.2 Can Existing Relationships Support This? (Verified Answer: NO — Augmentation Required)

1. **Why `tbl_document.isinvoiced` (boolean) fails:** Binary `true`/`false` cannot distinguish uninvoiced, partially invoiced, and fully invoiced BLs.
2. **Why `MerchandiseId` CANNOT be used as the tracking key:**
   - `tbl_merchandise` represents an **article + package lot** shared across many documents.
   - Two different BLs in the same grouped invoice frequently contain the exact same `MerchandiseId`.
   - Even a **single** BL can contain two lines with the same `MerchandiseId` (no unique constraint on `(documentid, merchandiseid)`).
   - `LineType.TransportFee` lines have `MerchandiseId = NULL`.
3. **Why `DocumentMerchandise.Id` (surrogate PK `tbl_document_merchandise.id`) IS the right tracking identifier:**
   - Every single line on every BL already has an immutable, globally unique surrogate integer primary key `tbl_document_merchandise.id` (`DocumentMerchandise.cs:9`, `full_migration.sql:425`).
   - It uniquely identifies a specific BL line even across duplicate `MerchandiseId`s, multiple BLs, and `TransportFee` lines (`MerchandiseId = NULL`).
   - **Verified gap today:** `MerchandiseDto` (`MerchandiseDto.cs:117-160`) currently sets `id = dm.MerchandiseId` and **never exposes `dm.Id`**. Adding `document_merchandise_id = dm.Id` to `MerchandiseDto` is completely backward-compatible.

### 9.3 Required Tracking Mechanism: Line-Level Allocation Table

**Recommendation:** Introduce a dedicated, auditable allocation table **`tbl_invoice_bl_line_allocation`** (inside every tenant schema) rather than relying solely on a single `source_document_merchandise_id` FK or a mutable `quantity_invoiced` column alone:

```sql
CREATE TABLE IF NOT EXISTS %I.tbl_invoice_bl_line_allocation (
    id                      integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    invoice_document_id     integer NOT NULL REFERENCES %I.tbl_document(id) ON DELETE RESTRICT,
    invoice_line_id         integer NOT NULL REFERENCES %I.tbl_document_merchandise(id) ON DELETE RESTRICT,
    source_bl_document_id   integer NOT NULL REFERENCES %I.tbl_document(id) ON DELETE RESTRICT,
    source_bl_line_id       integer NOT NULL REFERENCES %I.tbl_document_merchandise(id) ON DELETE RESTRICT,
    invoiced_quantity       numeric(19,4) NOT NULL CHECK (invoiced_quantity > 0),
    invoiced_net_ht         numeric(19,4) NOT NULL DEFAULT 0,
    invoiced_tva            numeric(19,4) NOT NULL DEFAULT 0,
    invoiced_ttc            numeric(19,4) NOT NULL DEFAULT 0,
    is_deleted              boolean NOT NULL DEFAULT FALSE,
    created_at              timestamp with time zone NOT NULL DEFAULT now(),
    updated_by_id           integer NOT NULL REFERENCES %I.tbl_app_user(id) ON DELETE RESTRICT
);
```

Plus two non-breaking metadata additions:
- On `tbl_document`: `invoicing_status integer NOT NULL DEFAULT 0` (`0 = NotInvoiced`, `1 = PartiallyInvoiced`, `2 = FullyInvoiced`), keeping `isinvoiced` synchronized (`isinvoiced = (invoicing_status == 2)` for backward compatibility with existing queries!).
- On `tbl_document_merchandise`: optional cached/denormalized `quantity_invoiced numeric(19,4) NOT NULL DEFAULT 0` (always recomputable from `SUM(invoiced_quantity)` of active allocation rows for `source_bl_line_id`).

### 9.4 Deep-Dive Edge Cases Analyzed

| Scenario | Behavior With `tbl_invoice_bl_line_allocation` | Critical Constraints & Safeguards |
| :--- | :--- | :--- |
| **Full line vs Partial quantity** | Supports BOTH full-line selection (`invoiced_quantity = blLine.Quantity`) and partial-quantity selection (`0 < invoiced_quantity <= remainingQty`) out of the box! | Remaining qty = `blLine.Quantity - SUM(active allocations.invoiced_quantity)`. Tolerance `<= 0.0001` treated as fully invoiced. Note: For wood articles (`ListOfLength`), if partial quantities are enabled later, define whether invoicing is by volume (`m³`) or piece-level lengths (Phase D/E decision in Section 15). |
| **Multiple invoices per BL** | `tbl_document_document_relationship` PK `(parent_document_id, child_document_id)` ALREADY allows `(FA-1, BL-1)` and `(FA-2, BL-1)`. Each invoice has its own `tbl_invoice_bl_line_allocation` rows pointing to `BL-1`'s lines. | Must upgrade `DocumentPaymentSummaryService` (currently `Dictionary<int, LinkedInvoiceProjection>` supporting only 1 invoice per BL) to support a **list** of linked invoices (`linked_invoices[]`). |
| **Multiple BLs per grouped invoice** | `tbl_document_document_relationship` links `(FA-1, BL-1)` and `(FA-1, BL-2)`; allocations link each `invoice_line_id` unambiguously to its exact `(source_bl_document_id, source_bl_line_id)` even if `BL-1` and `BL-2` share the same `MerchandiseId`! | Invoice lines stay traceable to their source BLs for PDF rendering, audit, and reversal. |
| **Invoice cancellation (`DeleteSoft`)** | Inside the `DeleteSoft` DB transaction: mark allocations where `invoice_document_id == doc.Id` as `is_deleted = true`; recompute `quantity_invoiced` on every affected `source_bl_line_id`; recompute `invoicing_status` & `isinvoiced` on every affected `source_bl_document_id`; restore BL ledger delta; reconcile payments. | Do **NOT** re-open BL invoicing quantities on Credit Note (`Avoir`), because an `Avoir` credits the Invoice legally rather than cancelling it (verify business rule in Section 15). |
| **BL with ONLY non-invoicible lines** | If all lines on a BL have `IsInvoicible = false`, eligible invoiceable lines = `0`. | Must define clearly whether such a BL appears disabled in grouped invoicing ("Aucun article facturable") and never blocks/pollutes the uninvoiced queue. |
| **BL with mix of invoicible + non-invoicible lines** | Once all **eligible** (`IsInvoicible = true`) lines are 100% invoiced, is the BL marked `FullyInvoiced` (`IsInvoiced = true`) even though non-invoicible lines were never invoiced? | **Recommended YES** for invoicing queue eligibility (`InvoicingStatus = FullyInvoiced` when remaining *eligible* qty == 0), **BUT** financial ledger must NOT drop the uninvoiced commercial value of the non-invoicible lines (see Section 10!). |
| **Concurrency & duplicate invoicing** | Wrap `CreateInvoice` in `BeginTransactionAsync()`. Execute `SELECT id FROM {schema}.tbl_document WHERE id = ANY(@blIds) FOR UPDATE` (using `WoodAppContext.SchemaName`) BEFORE reading active allocations and validating `requestedQty <= remainingQty`. | Eliminates TOCTOU race conditions completely. Also fix `lock (_repository)` document numbering race via PostgreSQL advisory lock (`pg_advisory_xact_lock`) or unique sequence/constraint! |
| **BL modification / deletion after partial invoicing** | Block `DELETE /Document/DeleteSoft/{id}` if `invoicing_status != NotInvoiced` (any active allocation exists). Block `PUT /Document/{id}` (or strictly forbid deleting/reducing any line below its `quantity_invoiced`, and forbid changing `CounterPartId`). | Protects historical invoice traceability. |
| **Historical data compatibility** | Existing invoiced BLs (`isinvoiced = true`) predate `tbl_invoice_bl_line_allocation`. | Migration backfills `invoicing_status = 2 (FullyInvoiced)` on all existing `isinvoiced = true` BLs and `quantity_invoiced = quantity` on their lines. Read endpoints check `invoice.DocumentMerchandises.Any()` first, falling back to `ChildDocuments` ONLY for legacy invoices that have 0 `DocumentMerchandises`. |

---

## 10. Financial Integrity Analysis (Phase 6)

### 10.1 Core Invariant: Preserving the Original BL

> **Non-Negotiable Requirement:** Excluding a non-invoicible line or invoicing only a subset of lines from a BL must **NEVER** delete, alter, or re-price any line or total on the original BL (`tbl_document`, `tbl_document_merchandise`). The BL remains the permanent commercial proof of delivery and full commercial receivable.

### 10.2 Independent Authoritative Invoice Calculation (Server-Side)

Today, `DocumentController.CreateInvoice` trusts client-submitted totals verbatim and clones unmodified BL lines. Under selective/partial invoicing (and non-invoicible exclusion), the backend **MUST** compute invoice lines and totals independently and authoritatively from the selected BL lines:

1. **Per Selected Invoice Line** (derived from authoritative `sourceBlLine` in DB, **never** from client-supplied prices):
   - Let $q_{\text{inv}}$ be the selected quantity ($0 < q_{\text{inv}} \le q_{\text{rem}}$), $P_{\text{ht}} = \text{sourceBlLine.UnitPriceHT}$, $d = \text{sourceBlLine.DiscountPercentage}$ (or effective grouped discount if authorized), and $r_{\text{tva}}$ be the authoritative VAT rate from `sourceBlLine.Merchandise.Articles.Tva.Value` (or `19%` for `LineType.TransportFee`, configurable via tax rate).
   - Perform **all** intermediate math in C# **`decimal`** (not `double`!) and round with `MidpointRounding.AwayFromZero` to 3 decimals (Tunisian millimes):
     - $\text{CostHT} = \text{Round}(q_{\text{inv}} \times P_{\text{ht}}, 3)$
     - $\text{CostDiscountValue} = \text{Round}(\text{CostHT} \times d / 100, 3)$
     - $\text{CostNetHT} = \text{Round}(\text{CostHT} - \text{CostDiscountValue}, 3)$
     - $\text{TvaValue} = \text{Round}(\text{CostNetHT} \times r_{\text{tva}} / 100, 3)$
     - $\text{CostTTC} = \text{Round}(\text{CostNetHT} + \text{TvaValue}, 3)$ *(guarantees $\text{CostNetHT} + \text{TvaValue} \equiv \text{CostTTC}$, fixing the current `0.001` DT drift in `document-form-shell.tsx:683-684`!)*
2. **VAT Breakdown by Tax Rate:**
   - Group selected invoice lines by VAT rate $r \in \{0\%, 7\%, 13\%, 19\%, \dots\}$.
   - Compute $\text{BaseHT}_r = \sum \text{CostNetHT}_{i \in r}$ and $\text{TVA}_r = \sum \text{TvaValue}_{i \in r}$ (consistent with `QwertyDataMapper.BuildInvoiceAmounts` so accounting entries balance to the millime!).
3. **Invoice Document Header Totals:**
   - $\text{TotalCostHTNetDoc} = \sum \text{line.CostNetHT}$
   - $\text{TotalCostDiscountDoc} = \sum \text{line.CostDiscountValue}$
   - $\text{TotalCostTvaDoc} = \sum \text{line.TvaValue}$
   - $\text{FiscalStamp} = \text{AppVariable}(\text{TaxeId}).\text{Value}$ (applied **once** per generated invoice, regardless of how many BLs or partial lines are included — verified consistent with Tunisian fiscal law and existing single/batch modals).
   - $\text{TotalCostNetTTCDoc} = \text{TotalCostHTNetDoc} + \text{TotalCostTvaDoc} + \text{FiscalStamp}$.
   - $\text{TotalNetPayable} = \text{TotalCostNetTTCDoc} - \text{HoldingTaxValue} - \text{TotalCreditNotes}$.
4. **Grouped Invoice Discount Consistency:**
   - If the Daily Grouped modal retains its optional global `discountPercent`, the backend must apply that discount **proportionally to every generated invoice line** (updating `DiscountPercentage`, `CostDiscountValue`, `CostNetHT`, `TvaValue`, `CostTTC`) so that $\sum \text{line.CostNetHT} \equiv \text{TotalCostHTNetDoc}$ and $\sum \text{line.TvaValue} \equiv \text{TotalCostTvaDoc}$. This fixes both printed invoice discrepancies and Qwerty unbalanced journal entries.

### 10.3 Customer Account Balance & Ledger Impact (CRITICAL ARCHITECTURAL FINDING)

Consider the example:
- Original `BL-001` = **8,000 DT** (`Fer` 5,000 + `Bois` 2,000 + `Ciment` 1,000).
- Customer ledger initially has Debit **8,000 DT** (`Type = "customerDeliveryNote"`, `RelatedId = BL-001.Id`).
- Now **Invoice 1 (`FA-010`)** is generated for **Fer** = **5,000 DT + 1 DT stamp = 5,001 DT**.

**What happens under the CURRENT `AccountService.SyncLedgerForInvoiceAsync` (`AccountService.cs:278-286`)?**
- Current code **deletes** `BL-001`'s 8,000 DT ledger entry and inserts `FA-010` for 5,001 DT → **Customer balance drops from 8,000 DT to 5,001 DT — silently erasing 3,000 DT of valid uninvoiced customer debt!**
- And if `BL-001` had a **non-invoicible** line of 1,000 DT (`IsInvoicible = false`) that will **never** be invoiced, deleting `BL-001`'s ledger entry upon invoicing the remaining 7,000 DT would **permanently erase 1,000 DT from the customer's receivable balance!**

**Required Ledger Model for Partial & Non-Invoicible Invoicing:**
- For any BL `B` whose same-customer active invoiced line TTC sum is $I_{\text{same}}(B) = \sum_{\text{active allocs where } \text{inv.CounterPartId} == B.\text{CounterPartId}} \text{invoiced\_ttc}$:
  - The BL's **remaining uninvoiced commercial debt** on `B.CounterPartId`'s ledger is:
    $$\text{BL\_Ledger\_Debit}(B) = \max\Big(0,\; \text{Round}\big((B.\text{TotalCostNetTTCDoc} - I_{\text{same}}(B)) \times B.\text{ExchangeRate},\; 3\big)\Big)$$
  - If $\text{BL\_Ledger\_Debit}(B) \le 0.005$, delete the BL's ledger entry (100% superseded by invoice(s), identical to today's full-invoicing behavior!).
  - If $\text{BL\_Ledger\_Debit}(B) > 0.005$ (partially invoiced OR has non-invoicible lines!), **keep/update** the BL's ledger entry to $\text{BL\_Ledger\_Debit}(B)$ (with clear description e.g. `"BL-001 (Solde non facturé: 3 000,000 DT)"`).
  - Each generated Invoice `F` posts its own Debit entry for $F.\text{TotalCostNetTTCDoc} \times F.\text{ExchangeRate}$ (e.g., 5,001 DT).
  - **Net Customer Balance Check:** $3{,}000 + 5{,}001 = 8{,}001\text{ DT}$ (exact original 8,000 DT goods + 1 DT fiscal stamp — **ZERO double-counting and ZERO lost debt!**).
  - When `FA-010` is later soft-deleted, `BL-001`'s ledger entry is recomputed back to `8,000 DT` automatically.
  - `ResyncAllLedgerAsync()` (`AccountService.cs:303-389`) must use the exact same allocation-aware formula (AND be fixed to preserve `PAYMENT_REJECTED` bounced reversals, cross-customer BLs, and `supplierMerchandiseReturn`).

### 10.4 Payments, Payment Summaries & Recouvrement Impact

| Financial Subsystem | Current Behavior (Verified) | Failure Mode Under Partial / Non-Invoicible Invoicing | Required Target Design |
| :--- | :--- | :--- | :--- |
| **BL Payment Transfer (`CreateInvoice` L1864-1883)** | Moves **ALL** non-deleted payments from `childBL` onto `invoice.Id` (`payment.DocumentId = invoice.Id`). | If `BL-001` (8,000 DT) had a 6,000 DT payment and `FA-010` is only 5,001 DT, moving the entire 6,000 DT payment overpays `FA-010` by 999 DT and leaves `BL-001`'s remaining 3,000 DT unpaid! | **Do NOT blindly move payments on partial invoicing!** Either: (a) transfer payments **only** when the entire BL is 100% invoiced (full BL conversion, preserving legacy behavior), OR (b) leave prior BL payments on the BL / customer recouvrement balance and let users allocate payments explicitly (requires explicit business approval in Section 15). |
| **BL Payment Guard (`PaymentService.EnsureNotInvoicedDeliveryNote` L550-572)** | Blocks paying a BL if `IsInvoiced == true || linkedInvoice != null`. | Blocks collecting payment for the 3,000 DT uninvoiced portion (or non-invoicible merchandise) of a partially invoiced BL! | Allow payments on a BL up to its **uninvoiced remaining balance** `(BL TTC - active same-customer invoiced TTC - existing BL payments)`, blocking only once uninvoiced balance $\le 0.005$ or fully invoiced. |
| **Payment Summary (`DocumentPaymentSummaryService.cs:63,111,134`)** | `Dictionary<int, LinkedInvoiceProjection>` stores at most **1** `linked_invoice` per BL. | Drops 2nd/3rd invoice links when a BL is split across multiple invoices. | Extend DTO with `linked_invoices: LinkedInvoiceSummary[]` (keeping `linked_invoice` populated with the first/latest for backward UI compatibility) and `invoicing_summary` (`invoiced_amount_ttc`, `remaining_to_invoice_ttc`, `invoicing_status`). |
| **Recouvrement (`PaymentService.GetCustomerRecouvrementAsync` L840-848)** | Includes `(customerInvoice || (customerDeliveryNote && !IsInvoiced)) && BillingStatus != Billed`. | (1) Unpaid batch invoices are currently saved as `BillingStatus = Billed` and hidden! (2) Partially invoiced BLs would double-count the invoiced portion. | Fix batch modals to send `BillingStatus.NotBilled`; in Recouvrement, show partially invoiced BLs with their **remaining uninvoiced balance only** (`BL TTC - invoiced TTC - BL payments`). |
| **Invoice PDF & Frontend Print** | `GetByType`/`MapDocumentToDto` read `ChildDocuments` (ALL BL lines); `GetInvoiceById`/`GetPdf` read `invoice.DocumentMerchandises`. | Partially invoiced invoice shows ALL lines of source BLs when printed from Sales table, but only invoiced lines when printed from Detail Drawer or QuestPDF! | Standardize ALL read endpoints (`GetByType`, `MapDocumentToDto`, `GetInvoiceById`, `GetPdf`) to read **`invoice.DocumentMerchandises`** (with `ChildDocuments` fallback ONLY for legacy invoices having 0 `DocumentMerchandises`). Include `deliveryNoteDocNumbers` in both `GetInvoiceById` and `CommercialDocumentTemplate.cs`. Fix `TransportFee` `19%` TVA label in `print-utils.ts:88-93`. |
| **Analytics & Excel Exports** | `ReportService.cs:55,83` double-counts invoiced BLs; `DeepSearchController.cs:225,482` filters `!IsInvoiced`. | Double-counts invoiced portion of partially invoiced BLs. | Exclude invoiced BLs in `ReportService`; subtract active `invoiced_quantity` / `invoiced_ttc` on partially invoiced BL lines in `DeepSearchController` & `ReportService`. |

---

## 11. Regression Risk Assessment (Phase 7)

### 11.1 Existing Test Coverage Audit (Verified)
- **Backend (`wood-app.api/tests/ms.webapp.api.acya.tests.csproj`):** 26 xUnit test files (**455 tests** total) using EF Core InMemory + Moq.
  - Relevant existing suites: `StockTransferTests.cs` (37 tests), `ProductionLaborTrackingTests.cs` (29 tests, includes `StockRepository.InsertFirstTransaction` & `UpdateStock` tests), `DeliveryNotePaymentStatusTests.cs` (10 tests), `DocumentTransporterVehicleIntegrationTests.cs` (6 tests), `ServiceArticleTests.cs` (5 tests), `PaymentTreasuryAndAccountingTests.cs` (6 tests), `UnsoldMerchandiseAnalyticsTests.cs` (6 tests), `QwertyIntegrationTests.cs` (9 tests).
  - **Major Coverage Gaps Identified:**
    - **0 tests** for `DocumentController` sales stock blocking / `AllowNegativStock` / zero-stock row re-retrieval / BL edit rollback on insufficient stock.
    - **0 tests** for `DocumentController.CreateInvoice` (single, daily batch, customer batch, non-invoicible exclusion, partial invoicing, concurrency).
    - **0 tests** for `MerchandiseController` or `StockRepository.GetStockQuantities`.
- **Frontend (`elance-app.ui/src/lib/__tests__/`):** 11 Vitest / Node test files (including `production-labor-tracking.test.ts` which tests production `allowNegativStock` helper logic, `sales-quote-print-and-form.test.tsx`, `document-address-print.test.tsx`). No `"test"` script in `package.json`; **0 tests** for batch invoicing modals, `DocumentFormShell` stock validation, or Settings tabs.
- **Database Migrations (`wood-app.api/db/wood/`):** Versions `v0.00` through `v0.46` (latest: `v0.46/01_add_payments_active_document_index.sql`). Next version: **`v0.47/`**.

### 11.2 Regression Risk Matrix (All 10 Business Scenarios)

| # | Scenario | Risk Level | Specific Failure Mechanisms to Guard Against | Mandatory Mitigations |
| :-: | :--- | :---: | :--- | :--- |
| **1** | **Standard BL Creation** | **HIGH** | Fixing `GetStockQuantities` to return `0`-stock rows could accidentally allow selling `AllowNegativStock = false` items at `0` stock; removing `UpdateFromDto` from `Add` must not break creation of genuinely *new* merchandise lots on receipts/BLs. | Return `0`-stock absent rows ONLY when `m.AllowNegativStock == true`; enforce `AllowNegativStock` check strictly inside `StockRepository.HandleTransaction` by loading authoritative DB flag. |
| **2** | **Standard Single BL Invoicing (`BLToInvoiceModal`)** | **HIGH** | Changing `CreateInvoice` request DTO could break existing `BLToInvoiceModal` or `SupplierReceiptToInvoiceModal`. | Keep `GenerateInvoiceDto` backward-compatible: if `selectedLines` is null/empty, default to invoicing all remaining `IsInvoicible == true` lines (for customer BLs) or all lines (for supplier receipts). |
| **3** | **Direct Invoicing (`Facture directe`)** | **MEDIUM** | Must NOT be blocked from deducting stock (`bypassStockUpdate = false`); must enforce `IsInvoicible` consistently if business chooses to block non-invoicible items on direct invoices (see Section 15). | Explicitly verify `IsInvoicible` rule on direct invoices vs BL-derived invoices; preserve stock deduction and revert on edit/delete. |
| **4** | **Daily Grouped Invoicing (`CustomerBatchConversionModal`)** | **CRITICAL** | Cross-customer BLs (`child.CounterPartId != invoice.CounterPartId`), optional global `discountPercent`, rounding, synthetic payment creation, and BL ledger retention for original customers. | Decouple multi-customer ledger rules cleanly; recalculate line-level discounts server-side; fix hardcoded `BillingStatus.Billed` and `updatedbyid: 1`. |
| **5** | **Customer Grouped Invoicing (`CustomerSingleBatchConversionModal`)** | **HIGH** | Switching from `GET /Document/_type?_type=5` to a dedicated eligible-BLs endpoint must preserve date range filtering and customer matching; must not drop partially invoiced BLs. | Build dedicated backend endpoint `GET /api/Document/invoiceable-bls` with server-side filters (customer, date range, site, status) returning line-level remaining quantities & `IsInvoicible`. |
| **6** | **Grouped Invoices Spanning Multiple BLs** | **CRITICAL** | Two BLs sharing the same `MerchandiseId` colliding during line tracking or print rendering; `GetByType` dumping full child BL lines instead of invoiced lines. | Track strictly by `source_bl_line_id` (`tbl_document_merchandise.id`); fix `GetByType`/`MapDocumentToDto` to read `invoice.DocumentMerchandises`. |
| **7** | **Invoice Cancellation (`DeleteSoft`)** | **CRITICAL** | Failing to reverse `tbl_invoice_bl_line_allocation`, leaving BL stuck as `FullyInvoiced`, failing to restore BL ledger entry, or leaving transferred payments orphaned on deleted invoice. | Perform all reversal steps atomically inside `DeleteSoft`'s `BeginTransactionAsync()`: soft-delete allocations, recompute BL `InvoicingStatus`/`IsInvoiced`, resync BL ledger, return/reconcile payments. |
| **8** | **Customer Payments & Recouvrement** | **CRITICAL** | Double-counting or hiding partially invoiced BLs; overpaying a partial invoice by moving full BL payments; breaking `DeliveryNotePaymentStatusTests` (10 existing tests). | Preserve full-BL payment transfer when 100% invoiced; define explicit partial-invoicing payment policy; run `DeliveryNotePaymentStatusTests` & `PaymentTreasuryAndAccountingTests` as gate checks. |
| **9** | **Merchandise Returns (`Avoir Client` & `RMF`)** | **MEDIUM** | `Avoir Client` adds stock back (`TransactionType.Add`); deleting an `Avoir Client` reverts stock (`Retrieve`, `bypassNegativeCheck: true`), which currently fails if `stock == null`. Also `WoodLengthsDialog` bug blocks wood `Avoir Client`. | Fixing `InsertFirstTransaction` to honor `bypassNegativeCheck` fixes `Avoir` deletion safely; fixing `WoodLengthsDialog` `isPurchase` prop unblocks wood returns. |
| **10** | **Stock Movements (Transfers, Inventory, Production)** | **HIGH** | `StockRepository.HandleTransaction` is shared with Transfers (`InitiateTransferAsync`) and Production (`ValidateOrderAsync`). Changing `UpdateStock` zero-row removal could affect `UnsoldMerchandiseAnalyticsTests` or `StockTransferTests`. | Verify every existing test in `StockTransferTests` (37), `ProductionLaborTrackingTests` (29), and `UnsoldMerchandiseAnalyticsTests` (6) after any `StockRepository` change. Keep `Quantity == 0` visibility consistent in analytics/stock lists. |

---

## 12. Recommended Architecture

### 12.1 Architectural Principles

1. **Single Authoritative Source of Truth on Backend:**
   - `tbl_merchandise.isinvoicible` and `tbl_merchandise.allownegativstock` are **master merchandise attributes**, mutated ONLY via dedicated Merchandise management endpoints (or at initial Merchandise creation during purchase receipt / quick-create), NEVER silently overwritten by sales document edits.
   - Stock validation (`AllowNegativStock`) and invoice financial calculation (HT, discounts, VAT by rate, stamp, TTC) are **authoritatively enforced on the backend** inside explicit PostgreSQL transactions; the frontend mirrors these rules for UX clarity only.
2. **Line-Level Traceability via Surrogate PK (`tbl_document_merchandise.id`):**
   - Never track partial invoicing by `MerchandiseId` or binary `Document.IsInvoiced`.
   - Use `tbl_invoice_bl_line_allocation` linking `(invoice_document_id, invoice_line_id)` ↔ `(source_bl_document_id, source_bl_line_id)` with `invoiced_quantity` and financial snapshots.
   - Maintain `Document.InvoicingStatus` (`NotInvoiced = 0`, `PartiallyInvoiced = 1`, `FullyInvoiced = 2`) alongside backward-compatible `Document.IsInvoiced = (InvoicingStatus == FullyInvoiced)`.
3. **Preserve Original BL Integrity & Financial Equilibrium:**
   - Original BL lines and totals are **never modified** when lines are excluded (`IsInvoicible = false`) or partially invoiced.
   - Customer ledger maintains exact balance equilibrium: `BL uninvoiced remainder + Active Invoice(s) == Original BL + Fiscal Stamp(s)`.
4. **Clean Service Extraction (per `wood-app.api/AGENTS.md`):**
   - `DocumentController.cs` is already **2,978 lines**. New invoicing calculation, allocation, validation, and cancellation orchestration MUST be implemented in a dedicated **`IInvoicingService` / `InvoicingService`** (in `Services/`) rather than bloating `DocumentController` further.
   - Similarly, merchandise flag listing/updating belongs in `IMerchandiseService` / `MerchandiseRepository`.
5. **Backward Compatibility & Multi-Tenant Safety:**
   - All SQL migrations use the idempotent `tenant_%` + `public` schema-loop pattern under `db/wood/v0.47/` (and subsequent versions per phase) AND update `db/FullDb_Migration/full_migration.sql`.
   - Any raw SQL row lock (`SELECT ... FOR UPDATE`) resolves schema dynamically via `_context.SchemaName` (never hardcoded).

### 12.2 Target Partial & Selective Invoicing Data Flow

```mermaid
flowchart TD
    A["User Opens Grouped Invoicing Modal (Daily or Customer)"] --> B["GET /api/Document/invoiceable-bls?mode=...&date=...&customerId=..."]
    B --> C["Backend returns BLs with InvoicingStatus != FullyInvoiced + Lines with document_merchandise_id, isinvoicible, quantity, quantity_invoiced, quantity_remaining"]
    C --> D["UI renders BL accordion / line table:<br/>- IsInvoicible=false -> Disabled badge 'Non facturable'<br/>- quantity_remaining <= 0 -> Disabled badge 'Déjà facturé (FA-xxx)'<br/>- Eligible remaining -> Selectable checkbox (+ qty input if partial qty enabled)"]
    D --> E["Live Dynamic Summary (HT, Remise, TVA par taux, Timbre, TTC)"]
    E --> F["POST /api/Document/createinvoice { invoiceDoc, docChildrenIds, selectedLines: [{ sourceBlLineId, quantity }] }"]
    F --> G["InvoicingService inside DB Transaction"]
    G --> H["1. SELECT ... FOR UPDATE on target BLs<br/>2. Re-verify !IsDeleted, IsInvoicible == true, requestedQty <= remainingQty<br/>3. Authoritatively compute line & header HT/TVA/Stamp/TTC in decimal<br/>4. Insert Invoice Document + cloned DocumentMerchandises<br/>5. Insert tbl_invoice_bl_line_allocation + tbl_document_document_relationship<br/>6. Recompute BL line quantity_invoiced & BL InvoicingStatus / IsInvoiced<br/>7. Sync Ledger (adjust BL remainder vs Invoice debit) & Payments<br/>8. Commit Transaction"]
```

---

## 13. Phased Implementation Roadmap (Phase 8: Phases A–E)

Each phase is designed to be **independently deployable, testable, and reversible**.

---

### Phase A — Merchandise Settings & Data Hygiene

**Goal:** Give administrators a clean Settings → Stock tab to inspect and manage `IsInvoicible` and `AllowNegativStock` per merchandise, fix schema defaults, and stop sales document edits from corrupting those flags.

- **Database Changes:**
  - New idempotent migration `wood-app.api/db/wood/v0.47/01_merchandise_flags_defaults_and_audit.sql`:
    - Backfill any legacy `NULL` values (`isinvoicible = COALESCE(isinvoicible, TRUE)`, `allownegativstock = COALESCE(allownegativstock, FALSE)`).
    - Enforce `ALTER TABLE %I.tbl_merchandise ALTER COLUMN isinvoicible SET DEFAULT TRUE, ALTER COLUMN isinvoicible SET NOT NULL;`.
    - Enforce `ALTER TABLE %I.tbl_merchandise ALTER COLUMN allownegativstock SET DEFAULT FALSE, ALTER COLUMN allownegativstock SET NOT NULL;`.
    - Add composite search/filter index if helpful: `CREATE INDEX IF NOT EXISTS ix_tbl_merchandise_flags ON %I.tbl_merchandise (isdeleted, isinvoicible, allownegativstock);`.
    - *(Do NOT blindly flip existing `isinvoicible = FALSE` rows without tenant audit — see Section 15!)*
  - Update `wood-app.api/db/FullDb_Migration/full_migration.sql` (`L404-405`) to add `DEFAULT true` / `DEFAULT false`.
- **Backend Files:**
  - `wood-app.api/src/ms.webapp.api.acya.core/Entities/Merchandise.cs` — Initialize `IsInvoicible { get; set; } = true;`, `AllowNegativStock { get; set; } = false;`.
  - `wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Stock/MerchandiseConfiguration.cs` — Add `.HasDefaultValue(true)` and `.HasDefaultValue(false)`.
  - `wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/MerchandiseDto.cs` — Add `MerchandiseSettingsFilterDto`, `MerchandiseSettingsItemDto` (includes article ref/desc/category/isWood/isService, package ref, total stock, `isinvoicible`, `allownegativstock`), `UpdateMerchandiseFlagsDto`, `BulkUpdateMerchandiseFlagsDto`.
  - `wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/MerchandiseRepository.cs` — Add paginated/filtered query `GetPagedForSettingsAsync(...)` and targeted flag update methods (preserving all other fields, ignoring service articles).
  - `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/MerchandiseController.cs` — Add:
    - `GET /api/Merchandise/settings` (paginated, searchable, filterable; `[Authorize]`)
    - `PATCH /api/Merchandise/{id}/flags` (`[Authorize(Roles = "Admin,SuperAdmin")]` or permission policy)
    - `PATCH /api/Merchandise/bulk-flags` (`[Authorize(Roles = "Admin,SuperAdmin")]`)
  - `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs` — Stop `Update` (`L2306`) and `Add` (`L1212`) from overwriting `IsInvoicible` / `AllowNegativStock` on existing `Merchandise` rows during sales document operations!
  - `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/InventoryController.cs` — Explicitly set `IsInvoicible = true, AllowNegativStock = false` on newly created `Merchandise` (`L208-215`, `L345-352`).
- **Frontend Files:**
  - `elance-app.ui/src/types/merchandise.ts` (or extend `document.ts` + `stock.ts`) — Define settings pagination/update types and add missing `isinvoicible`/`allownegativstock` to `Stock.merchandise`.
  - `elance-app.ui/src/services/components/merchandise.service.ts` — Add `getPagedSettings`, `updateFlags`, `bulkUpdateFlags`.
  - `elance-app.ui/src/hooks/use-merchandise.ts` — New TanStack Query hook file (`useMerchandiseSettings`, `useUpdateMerchandiseFlags`, `useBulkUpdateMerchandiseFlags`) invalidating `['merchandise-settings']`, `['merchandises']`, and `['stocks']`.
  - `elance-app.ui/src/components/settings/stock-tab.tsx` — New Settings → Stock tab UI with KPI cards, search/category/flag filters, `TablePagination`, inline switches, bulk action bar, locked service rows.
  - `elance-app.ui/src/app/settings/page.tsx` — Register `'stock'` in `VALID_SETTINGS_TABS`, add `<TabsTrigger value="stock">` + `<TabsContent value="stock">`, ensure responsive `<TabsList>` wrapping.
  - `elance-app.ui/src/components/purchases/supplier-return-form.tsx` — Fix typo `m.isInvoiceable` → `m.isinvoicible` (`L247, 312`).
- **API Changes:** 3 additive endpoints under `/api/Merchandise/*`. Existing `GET /api/Merchandise` and `GET /api/Merchandise/getref/{_id}` remain 100% unchanged.
- **Dependencies:** None (can be built and deployed first).
- **Risks:** Very Low. Main watchpoint: ensure `Purchase Receipt Edit` still allows updating flags if desired, or standardize flag editing into Settings → Stock + Purchase Creation only.
- **Required Tests:** Backend unit/integration tests for `MerchandiseController` (pagination, search, single/bulk update, audit log generation, service article protection, cross-tenant isolation, `DocumentController.Update` no longer clobbering flags, `InventoryController` setting `IsInvoicible = true`).
- **Rollback Considerations:** Purely additive endpoints and tab; DB migration only sets column defaults (non-destructive). Reverting code immediately removes the UI tab without affecting any existing table data.

---

### Phase B — Negative Stock Management (`AllowNegativStock`)

**Goal:** Make `AllowNegativStock = true` work end-to-end on sales (BL and Direct Invoice) — including from `0` or absent `tbl_stock` rows — while keeping `AllowNegativStock = false` strictly blocked and preserving all non-sales stock integrity controls.

- **Database Changes:** **None required** (`tbl_stock.quantity` is already `double precision NOT NULL` with no `>= 0` CHECK constraint).
- **Backend Files:**
  - `wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/StockRepository.cs`:
    - Fix `GetStockQuantities(int siteId)` (`L18-37`) to project `AllowNegativeStock = m.AllowNegativStock`, `isInvoicible = m.IsInvoicible`, `MerchandiseDescription`, `ArticleReference`, `Unit`, `StockId`, AND include active non-deleted merchandises with `AllowNegativStock == true` that currently have no `tbl_stock` row at `siteId` (with `StockQuantity = 0`).
    - Harden `HandleTransaction` (`L107-146`): always load authoritative `Merchandise` from DB by `merchId` if `transaction.Merchandises == null` (or always read DB `AllowNegativStock` so stale/tampered DTO values can never bypass or block stock).
    - Fix `InsertFirstTransaction` (`L153-183`): accept `(Stock transaction, bool bypassNegativeCheck, bool allowNegativeStock)`. When `Type == Retrieve && Quantity > 0`: if `!bypassNegativeCheck && !allowNegativeStock`, throw `InvalidOperationException("Stock insuffisant — stock vide pour cette marchandise.")`; else negate `transaction.Quantity = -transaction.Quantity` and insert the negative stock row (retaining all `UpdatedById` and active `AppUser` checks!).
    - Review `UpdateStock` (`L220-223`): when `existingStock.Quantity == 0`, either preserve the row when `allowNegativeStock == true` OR rely on the fixed `InsertFirstTransaction` + `GetStockQuantities` union (keeping existing `Quantity == 0` deletion avoids regressing `StockTransferTests` / `UnsoldMerchandiseAnalyticsTests` that expect 0-rows removed — **preferred lowest-regression option!**).
    - Update `GetWoodArticleStockDetails` (`L919-1003`): accept optional `includeEmpty = false` (or include lengths with `RemainingPieces <= 0` when `merchandise.AllowNegativStock == true`) so wood articles allowing negative stock can still select standard lengths.
  - `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs`:
    - In `Add` (`L1451-1456`): catch `InvalidOperationException` explicitly and return HTTP **400** `BadRequest(new { message = ex.Message })` (matching `Update` at `L2495-2499`) so frontend shows exact stock error messages instead of HTTP 500.
    - Ensure `Add` (`L1202-1214`) never mutates `merchandise.AllowNegativStock` in memory from client DTO when `merchDto.id > 0`.
- **Frontend Files:**
  - `elance-app.ui/src/components/sales/document-form-shell.tsx`:
    - Verify `effectiveSiteStocks` (`L513-558`) cleanly handles `stockQuantity <= 0` with `allowNegativeStock === true` (displaying an amber `"Stock négatif autorisé"` badge rather than disabling the quantity input at `L2392-2407`).
    - Pass `allowNegativeStock` (e.g., `allowNegative={activeRow?.selectedStock?.allowNegativeStock ?? false}`) to `WoodLengthsDialog` (`L2968`) and fix the pre-existing `customerInvoiceReturn` omission on `L2968`.
    - Display structured backend `err.response?.data?.message` cleanly in toast (`L1571`).
  - `elance-app.ui/src/components/sales/wood-lengths-dialog.tsx`:
    - Accept `allowNegative?: boolean` prop; when `allowNegative` is true, display a non-blocking warning instead of blocking submission when `nbpieces > availablePieces`.
- **API Changes:** Additive fields populated in existing `StockQuantityDto` returned by `POST /api/Stock/GetBySite` (`allowNegativeStock`, `isInvoicible` — already declared in both C# and TS contracts!). Optional query/body flag on `POST /api/Stock/wood/details`.
- **Dependencies:** Phase A (so administrators can reliably toggle `AllowNegativStock` and edits won't reset it).
- **Risks:** Medium. Must ensure:
  - `AllowNegativStock = false` items are NEVER permitted to go negative (even when `transaction.Merchandises == null`).
  - `StockTransferTests` (37 tests), `ProductionLaborTrackingTests` (29 tests), and `UnsoldMerchandiseAnalyticsTests` (6 tests) continue to pass 100%.
  - Confirm scope for Transfers/Production/Supplier Returns (Section 15).
- **Required Tests:**
  - Backend: BL creation & Direct Invoice creation with `AllowNegativStock = true` from positive → negative, from `0` (empty `tbl_stock`) → negative, and from negative → deeper negative; BL update increasing/decreasing negative qty; BL soft-delete restoring negative stock toward 0/positive; `AllowNegativStock = false` blocked with HTTP 400 from positive, 0, and missing `tbl_stock`; `GetStockQuantities` returns accurate flags + zero-stock negative-allowed items; `Avoir Client` deletion revert works even when `stock == null`.
  - Frontend: `DocumentFormShell` enables quantity input when `stockQuantity <= 0 && allowNegativeStock === true`, disables when `allowNegativeStock === false`; `WoodLengthsDialog` warns without blocking when `allowNegative === true`.
- **Rollback Considerations:** Zero DB schema changes; pure code rollback restores previous behavior cleanly. (Any negative `tbl_stock.quantity` values created while active remain valid `double precision` values and will naturally return positive upon subsequent purchase receipts or inventory counts.)

---

### Phase C — Non-Invoicible Merchandise (`IsInvoicible = false`) Enforcement

**Goal:** Automatically exclude `IsInvoicible = false` merchandise lines during invoice generation (single BL, daily grouped, customer grouped) while keeping the original BL untouched and calculating invoice totals & customer ledger accurately.

- **Database Changes:** None strictly required for Phase C alone, **if** Phase C ships ahead of Phase E — however, **strongly recommended** to introduce the `InvoicingService` + server-side recalculation here so Phase D and Phase E plug straight into it.
- **Backend Files:**
  - **New Service:** `wood-app.api/src/ms.webapp.api.acya.core/Interfaces/IInvoicingService.cs` & `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs`:
    - Centralizes authoritative invoice line filtering (`dm.Type == LineType.TransportFee || dm.Merchandise.IsInvoicible == true`), server-side `decimal` recalculation (HT, discount, VAT by rate, fiscal stamp, TTC), DB transaction wrapping, and BL eligibility validation.
    - Rejects generating a 0-line invoice (HTTP 400 `"Aucune marchandise facturable dans les BL sélectionnés."`).
  - `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs`:
    - Refactor `CreateInvoice` (`L1630-1957`) to delegate to `IInvoicingService` inside `BeginTransactionAsync()`.
    - Fix `GetByType` (`L123-148`) and `MapDocumentToDto` (`L826-851`) to read **`d.DocumentMerchandises`** when non-empty (falling back to `ChildDocuments` ONLY for legacy invoices with 0 `DocumentMerchandises`), so invoices with excluded non-invoicible lines NEVER display the excluded lines in lists or prints!
    - Fix `CreateInvoice` `CheckDailyCeilingAsync` to run ONLY for `customerInvoice` (not `supplierInvoice`).
    - Decide & enforce `IsInvoicible` behavior on Direct Invoice (`Add` / `Update`, see Section 15).
  - `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/AccountService.cs`:
    - Update `SyncLedgerForInvoiceAsync` (`L263-302`) so that when a BL contains excluded `IsInvoicible = false` lines (meaning `invoice TTC < BL TTC`), the BL's ledger entry is **reduced by the invoiced TTC** rather than deleted — preserving the uninvoiced commercial receivable!
    - Fix `DeleteSoft` (`DocumentController.cs:1525-1596`) to restore the BL's ledger entry when an invoice is soft-deleted.
  - `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PdfTemplates/CommercialDocumentTemplate.cs` & `DocumentController.GetInvoiceById`:
    - Ensure `deliveryNoteDocNumbers` is populated for both relationship directions.
- **Frontend Files:**
  - `elance-app.ui/src/components/sales/bl-to-invoice-modal.tsx`:
    - Display breakdown of included (`IsInvoicible = true`) vs excluded (`IsInvoicible = false`) lines with clear warning badge, dynamically showing the recalculated invoice HT/TVA/Stamp/TTC (excluding non-invoicible lines). Disable confirm if 0 invoicible lines.
  - `elance-app.ui/src/components/sales/customer-batch-conversion-modal.tsx` & `customer-single-batch-conversion-modal.tsx`:
    - Fix pre-existing bugs: send `billingstatus: BillingStatus.NotBilled` (not `Billed`), send real `updatedbyid: parseInt(user?.id || '0')` (not `1`), fix `currency`/`exchangeRate` property names.
    - Exclude `IsInvoicible = false` lines in preview totals and highlight BLs that contain non-invoicible lines (or have 0 invoicible lines).
  - `elance-app.ui/src/components/print/print-utils.ts`:
    - Fix `TransportFee` VAT rate display (`19%` instead of `0%` at `L88-93`).
- **API Changes:** `POST /api/Document/createinvoice` keeps backward-compatible request shape while computing totals authoritatively server-side and returning the computed totals (`totalHt`, `totalTva`, `totalTtc`, `excludedLinesCount`) in the response.
- **Dependencies:** Phase A + **mandatory production data audit** of `tbl_merchandise.isinvoicible` on existing tenants (such as `tenant_socobois`) BEFORE enabling enforcement, so historically mis-initialized `false` rows (e.g., from `InventoryController`) are corrected first!
- **Risks:** High if historical `isinvoicible = false` rows exist unintentionally. High financial impact if ledger delta handling is skipped.
- **Required Tests:** Backend integration tests verifying: BL with mixed invoicible/non-invoicible lines creates invoice with ONLY invoicible lines; original BL lines & totals untouched; invoice HT/TVA/Stamp/TTC match included lines; BL with only non-invoicible lines rejected (HTTP 400); customer ledger equals `excluded BL portion + invoice TTC` (no lost debt, no double-count); `GetByType`/`MapDocumentToDto`/`GetInvoiceById`/`GetPdf` all display ONLY invoicible lines.
- **Rollback Considerations:** Can be feature-flagged or rolled back cleanly via code deploy if no DB schema change was needed.

---

### Phase D — Selective Grouped Invoicing UI & API

**Goal:** Upgrade both Daily Grouped Invoicing and Customer Grouped Invoicing (and Single BL conversion) to display each BL's individual merchandise lines with checkboxes, showing non-invoicible lines disabled and computing dynamic financial summaries (HT, discounts, VAT breakdown by rate, fiscal stamp, TTC) in real time.

> **Architectural Recommendation:** Implement **Phase D and Phase E together as one cohesive backend schema/service design** (even if UI rollout is staged), so Phase D's line-selection API (`selectedLines: [{ sourceBlLineId, quantity }]`) uses the exact `DocumentMerchandise.Id` contract required by Phase E without throwing away intermediate DTOs!

- **Database Changes:** None beyond Phase E's schema (if staged, Phase D can ship with `document_merchandise_id` exposed on `MerchandiseDto` and `POST /api/Document/createinvoice` accepting optional `selectedLines`).
- **Backend Files:**
  - `wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/MerchandiseDto.cs` — Expose `public int? document_merchandise_id { get; set; }` (mapped to `dm.Id` in `DocumentController.cs:176, 893, 2010` and `MerchandiseDto(DocumentMerchandise)`).
  - `wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/GenerateInvoiceDto.cs` — Add optional `List<SelectedInvoiceLineDto>? selectedLines` (`source_bl_document_id`, `source_bl_line_id`, `quantity`).
  - `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs` — Add dedicated server-filtered endpoint `GET /api/Document/invoiceable-bls` (replaces the unscalable `GET /Document/_type?_type=5` full-table fetch in both batch modals!), supporting `date`, `startDate`, `endDate`, `customerId`, `siteId`, returning BLs with full line details, `document_merchandise_id`, `isinvoicible`, `quantity`, `quantity_invoiced`, `quantity_remaining`, `tva_rate`.
  - `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs` — Validate `selectedLines` (reject any `IsInvoicible == false` line with HTTP 400), apply optional grouped discount proportionally to generated invoice lines so line sums == header totals, compute VAT breakdown & totals server-side.
- **Frontend Files:**
  - `elance-app.ui/src/types/document.ts` — Add `document_merchandise_id?: number`, `quantity_invoiced?: number`, `quantity_remaining_to_invoice?: number`, `invoicing_status?: InvoicingStatus`.
  - `elance-app.ui/src/services/components/document.service.ts` & `src/hooks/use-documents.ts` — Add `getInvoiceableBls(params)` service & hook.
  - **New Shared Component:** `elance-app.ui/src/components/sales/grouped-invoice-line-selector.tsx` — Reusable expandable BL-and-line selector shared across `CustomerBatchConversionModal`, `CustomerSingleBatchConversionModal`, and `BLToInvoiceModal`:
    - Expandable BL rows with "Select all eligible lines in BL" master checkbox.
    - Per-line rows showing Article, Package Ref, Qty, Unit Price HT, Discount, TVA %, Net HT, TTC.
    - Disabled state with pill badge for `IsInvoicible = false` (`"Non facturable"`) and already-invoiced lines (`"Déjà facturé — FA-..."`).
    - Dynamic Financial Summary panel: Selected BL count, Selected lines count, Subtotal HT, Total Remise, **TVA breakdown by rate**, Droit de Timbre, Net TTC à payer.
  - Refactor `customer-batch-conversion-modal.tsx`, `customer-single-batch-conversion-modal.tsx`, and `bl-to-invoice-modal.tsx` to use `getInvoiceableBls` + `GroupedInvoiceLineSelector`.
- **API Changes:**
  - New `GET /api/Document/invoiceable-bls`.
  - Backward-compatible extension to `GenerateInvoiceDto` (`selectedLines` optional).
  - Backward-compatible additive property `document_merchandise_id` on `MerchandiseDto`.
- **Dependencies:** Phase C (`InvoicingService` + server-side math) and ideally Phase E's `tbl_invoice_bl_line_allocation` (because selecting a *subset* of a BL's lines inherently produces a partially invoiced BL!).
- **Risks:** Medium–High. Without Phase E's partial-invoicing persistence, selecting only a subset of lines from a BL would either have to mark the whole BL `IsInvoiced = true` (losing the ability to invoice the remaining lines later) or leave `IsInvoiced = false` (allowing duplicate invoicing of the first lines). **Therefore, Phase D MUST NOT allow partial line deselection in production until Phase E's allocation tracking is active!**
- **Required Tests:** Frontend component tests for dynamic summary math (multi-rate VAT, discounts, stamp, disabled non-invoicible rows) + backend API tests for `invoiceable-bls` filtering and `selectedLines` validation.
- **Rollback Considerations:** Additive endpoint and optional DTO fields allow reverting UI to whole-BL selection without breaking API contracts.

---

### Phase E — Partial Grouped Invoicing (Full Line-Level Lifecycle)

**Goal:** Enable splitting a single BL across multiple invoices (and combining lines from multiple BLs into a single grouped invoice), with disabled already-invoiced lines, full duplicate prevention under concurrency, clean invoice cancellation reversal, and complete financial/ledger/payment/reporting integrity.

- **Database Changes:**
  - New idempotent migration `wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql` (looping `tenant_%` and `public`):
    1. Create `tbl_invoice_bl_line_allocation` (PK `id`, FKs `invoice_document_id`, `invoice_line_id`, `source_bl_document_id`, `source_bl_line_id`, `invoiced_quantity numeric(19,4) CHECK (invoiced_quantity > 0)`, `invoiced_net_ht`, `invoiced_tva`, `invoiced_ttc`, `is_deleted boolean DEFAULT FALSE`, `created_at`, `updated_by_id`) + indexes on `(source_bl_line_id) WHERE NOT is_deleted`, `(source_bl_document_id) WHERE NOT is_deleted`, `(invoice_document_id) WHERE NOT is_deleted`.
    2. Add `invoicing_status integer NOT NULL DEFAULT 0` to `tbl_document` (backfill: `UPDATE tbl_document SET invoicing_status = 2 WHERE isinvoiced = TRUE AND type = 5;`).
    3. Add `quantity_invoiced numeric(19,4) NOT NULL DEFAULT 0` to `tbl_document_merchandise` (backfill: `UPDATE tbl_document_merchandise dm SET quantity_invoiced = dm.quantity FROM tbl_document d WHERE dm.documentid = d.id AND d.isinvoiced = TRUE AND d.type = 5;`).
  - Update `wood-app.api/db/FullDb_Migration/full_migration.sql` with all 3 schema additions.
- **Backend Files:**
  - **New Entity & Config:**
    - `wood-app.api/src/ms.webapp.api.acya.core/Entities/InvoiceBlLineAllocation.cs`
    - `wood-app.api/src/ms.webapp.api.acya.common/InvoicingStatus.cs` (`NotInvoiced = 0, PartiallyInvoiced = 1, FullyInvoiced = 2`)
    - `wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Document/InvoiceBlLineAllocationConfiguration.cs`
    - `wood-app.api/src/ms.webapp.api.acya.infrastructure/WoodAppContext.cs` — Register `DbSet<InvoiceBlLineAllocation>`.
  - **Updated Core Entities:**
    - `Document.cs` + `DocumentConfiguration.cs` — Add `InvoicingStatus`.
    - `DocumentMerchandise.cs` + `DocumentMerchandiseConfiguration.cs` — Add `QuantityInvoiced` + computed `QuantityRemainingToInvoice => Math.Max(0, Quantity - QuantityInvoiced)`.
  - **Invoicing Engine (`Services/InvoicingService.cs`):**
    - Concurrency protection: inside `BeginTransactionAsync()`, acquire PostgreSQL row locks (`SELECT id FROM "{_context.SchemaName}".tbl_document WHERE id = ANY(@ids) FOR UPDATE`) on all referenced BLs before reading active allocations.
    - Replace ineffective `lock (_repository)` numbering lock with PostgreSQL transaction advisory lock (`SELECT pg_advisory_xact_lock(...)`) scoped per `(schema, prefix)`.
    - Validate every requested line: BL exists & `!IsDeleted`, line belongs to BL, `IsInvoicible == true` (or `TransportFee`), `requestedQty > 0 && requestedQty <= remainingQty + 0.0001`.
    - Insert invoice `Document`, cloned `DocumentMerchandise` lines, `InvoiceBlLineAllocation` rows, and `DocumentDocumentRelationship` (`Parent = Invoice, Child = BL`).
    - Recompute `dm.QuantityInvoiced` on each touched BL line and recompute `bl.InvoicingStatus` & `bl.IsInvoiced` (`FullyInvoiced` iff ALL eligible invoicible lines have `remaining <= 0.0001`; `PartiallyInvoiced` iff `> 0` invoiced and some eligible qty remains; `NotInvoiced` iff `0` invoiced).
    - **Cancellation / Reversal (`ReverseInvoiceAllocationsAsync`, called by `DocumentController.DeleteSoft`):**
      - Mark `tbl_invoice_bl_line_allocation.is_deleted = true` for `invoice_document_id = doc.Id`.
      - Recompute `QuantityInvoiced`, `InvoicingStatus`, `IsInvoiced` for every affected BL.
      - Resync affected BL ledger entries (restoring uninvoiced BL debit) and handle transferred payments cleanly (returning payments or blocking delete if payments exist directly on the invoice — confirm policy in Section 15).
  - **Financial & Downstream Updates:**
    - `DocumentController.cs`:
      - Block `DeleteSoft` of BL if `InvoicingStatus != NotInvoiced` (any active allocation).
      - Block `Update` of BL if `InvoicingStatus != NotInvoiced` (or forbid reducing any line below `QuantityInvoiced`).
      - Fix `Convert` (`L2508-2647`) to either delegate to `InvoicingService` (unifying relationship direction to `Parent = Invoice, Child = BL` and fixing double-counted ledger!) or deprecate for BL→Invoice.
    - `AccountService.cs`:
      - Update `SyncLedgerForInvoiceAsync` and `ResyncAllLedgerAsync` to use the uninvoiced BL remainder formula (and fix pre-existing `ResyncAllLedgerAsync` bugs: bounced `PAYMENT_REJECTED`, cross-customer BLs, `supplierMerchandiseReturn`).
    - `DocumentPaymentSummaryService.cs`:
      - Support multiple linked invoices per BL (`linked_invoices[]` + `invoicing_summary`) instead of 1:1 `Dictionary<int, LinkedInvoiceProjection>`.
    - `PaymentService.cs`:
      - Update `EnsureNotInvoicedDeliveryNote` (`L550-572`) and `GetCustomerRecouvrementAsync` (`L840-848`) to handle `PartiallyInvoiced` BLs using remaining uninvoiced balance.
    - `ReportService.cs` & `DeepSearchController.cs`:
      - Fix `ReportService` double-counting (`L55, 83`) and deduct active invoiced line quantities/amounts from `PartiallyInvoiced` BLs in analytics/reports.
- **Frontend Files:**
  - `elance-app.ui/src/app/sales/page.tsx`:
    - Display 3-state invoicing badge on BL rows: `Non Facturé` | `Partiellement Facturé (X/Y)` | `Facturé`.
    - Keep "Convertir en Facture" action enabled for `PartiallyInvoiced` BLs (disabled only when `FullyInvoiced`).
    - Block Edit/Delete on `PartiallyInvoiced` and `FullyInvoiced` BLs with clear tooltip.
  - `elance-app.ui/src/components/sales/grouped-invoice-line-selector.tsx`:
    - Show already-invoiced lines disabled with badge showing the existing invoice number(s) (`FA-2026-010`) and invoiced qty; allow selecting remaining uninvoiced lines (and optional partial qty input if approved).
  - `elance-app.ui/src/components/sales/document-detail-drawer.tsx`:
    - Display all linked invoices on a BL (with invoiced lines/amounts per invoice) and all source BL references on a grouped invoice cleanly regardless of relationship direction.
- **API Changes:**
  - `DocumentDto` adds `invoicing_status`, `invoiced_amount_ttc`, `remaining_to_invoice_ttc`, and `linked_invoices[]` (all additive).
  - `MerchandiseDto` adds `document_merchandise_id`, `quantity_invoiced`, `quantity_remaining_to_invoice`, `invoiced_by_doc_numbers[]` (all additive).
- **Dependencies:** Phases A, C, and D.
- **Risks:** **Critical** — touches invoicing, ledger, payments, recouvrement, PDF/print, analytics, and concurrency locking. Requires thorough automated integration testing and staging verification on a cloned tenant schema (`tenant_socobois` clone) before production rollout.
- **Required Tests:** Full matrix in Section 14 below (specifically Fer/Bois/Ciment multi-invoice split, multi-BL same-`MerchandiseId` grouped invoice, concurrent duplicate request race test, invoice cancellation & full reversal, ledger balance invariants, recouvrement & payment summary tests, legacy invoiced BL backward-compatibility tests).
- **Rollback Considerations:** DB changes are strictly **additive** (new table + new columns with defaults; no `DROP COLUMN` or destructive edits to `tbl_document`/`tbl_document_merchandise`). If a code rollback is required before partial invoices are created, existing code ignores the new columns/table seamlessly. Once partial invoices exist in production, rolling back requires migrating/cancelling partial invoices first — therefore staging soak testing is mandatory.

---

## 14. Test Strategy

### 14.1 Backend Automated Tests (xUnit + EF Core InMemory + PostgreSQL Integration)

Add dedicated test suites inside `wood-app.api/tests/` (following the multi-tenant `WoodAppContext` pattern in `DeliveryNotePaymentStatusTests.cs` and `StockTransferTests.cs`):

1. **`MerchandiseSettingsTests.cs` (Phase A):**
   - Paginated/filtered `GET /api/Merchandise/settings` search by article ref, package ref, category, flags.
   - `PATCH /api/Merchandise/{id}/flags` and `bulk-flags` persist changes, create `tbl_audit_log` entries, enforce admin authorization, reject mutating `ArticleType.Service` flags, enforce tenant schema isolation.
   - Regression guard: `DocumentController.Update` on a sales BL does NOT overwrite `IsInvoicible` or `AllowNegativStock`; `InventoryController.CreateInventory` creates new merchandise with `IsInvoicible = true`.
2. **`NegativeStockValidationTests.cs` (Phase B):**
   - `AllowNegativStock = false`: BL creation & Direct Invoice creation blocked (HTTP 400) when `stock < qty`, `stock == 0`, or no `tbl_stock` row exists.
   - `AllowNegativStock = true`: BL creation & Direct Invoice creation succeed when `stock < qty`, when `stock == 0` (row absent/deleted → inserts `-qty`), and when stock is already negative (`-5 - 3 = -8`).
   - BL `Update` rollback on insufficient stock leaves pre-edit stock intact; BL `DeleteSoft` restores negative stock accurately.
   - `Avoir Client` `DeleteSoft` revert succeeds even when `tbl_stock` row was deleted at 0.
   - `GetStockQuantities(siteId)` returns accurate `AllowNegativeStock` and `isInvoicible`, and includes `AllowNegativStock = true` merchandises with 0/absent stock rows.
   - Existing regression suites MUST stay 100% green: `StockTransferTests` (37), `ProductionLaborTrackingTests` (29), `ServiceArticleTests` (5), `UnsoldMerchandiseAnalyticsTests` (6).
3. **`SelectiveAndPartialInvoicingTests.cs` (Phases C, D, E):**
   - **Non-invoicible exclusion:** BL with Fer (`IsInvoicible = true`) + Gravel (`IsInvoicible = false`) → Invoice contains ONLY Fer; original BL retains both lines and original totals; BL with only non-invoicible items rejected (HTTP 400).
   - **Fer / Bois / Ciment split scenario:**
     - Invoice 1 bills Fer (5,000 DT) → BL status = `PartiallyInvoiced`, `IsInvoiced = false`; Fer `quantity_invoiced = qty`, Bois/Ciment `quantity_invoiced = 0`.
     - Re-attempting to invoice Fer → rejected (HTTP 400/409).
     - Invoice 2 bills Bois (2,000 DT) + Ciment (1,000 DT) → BL status = `FullyInvoiced`, `IsInvoiced = true`.
     - Soft-deleting Invoice 1 → Fer becomes invoiceable again; BL reverts to `PartiallyInvoiced`; Invoice 2 unaffected.
   - **Multi-BL same-`MerchandiseId` grouped invoice:** BL-1 (Fer qty 10) + BL-2 (Fer qty 5) in one grouped invoice → allocations distinguish `BL-1.dm.Id` vs `BL-2.dm.Id`; cancelling invoice reverses both accurately.
   - **Financial & Ledger Invariants:**
     - Multi-rate VAT (7% + 19% + TransportFee 19%) + line discounts + grouped discount + fiscal stamp: verify `Sum(line.CostNetHT) == Invoice.TotalCostHTNetDoc`, `Sum(line.TvaValue) == Invoice.TotalCostTvaDoc`, `NetHT + TVA + Stamp == TotalCostNetTTCDoc` to 3 decimals.
     - Customer `AccountLedger` balance after partial invoice == `BL original TTC + Fiscal Stamp` (zero double-counting, zero lost debt), both after live sync AND after `ResyncAllLedgerAsync()`.
     - Ledger balance after invoice `DeleteSoft` == `BL original TTC`.
   - **Historical Compatibility:** Pre-migration invoiced BL (`IsInvoiced = true`, no allocations, legacy `/convert` direction) stays excluded from `invoiceable-bls` and renders correctly in list/detail/PDF.
   - **Concurrency Test (PostgreSQL test DB):** Two parallel `CreateInvoice` calls targeting the same BL line — exactly ONE succeeds and the second fails cleanly with conflict/insufficient remaining quantity (zero duplicate allocations).
   - **Existing Financial Regression Gates:** `DeliveryNotePaymentStatusTests` (10), `PaymentTreasuryAndAccountingTests` (6), `QwertyIntegrationTests` (9), `DocumentTransporterVehicleIntegrationTests` (6).

### 14.2 Frontend Automated & Manual Verification
- Add Vitest unit tests under `elance-app.ui/src/lib/__tests__/` for:
  - Dynamic grouped invoice financial calculation (HT, discounts, multi-rate VAT, stamp, excluded `IsInvoicible = false` lines).
  - `GroupedInvoiceLineSelector` disabled states (`Non facturable` vs `Déjà facturé`) and selection state transitions.
  - `DocumentFormShell` stock availability helper (`stockQuantity <= 0 && allowNegativeStock`).
- Run `npx tsc --noEmit`, `npm run lint`, and `npm run build` in `elance-app.ui/` and `dotnet test` in `wood-app.api/` at every phase gate.

---

## 15. Unresolved Questions and Decisions Requiring Approval

Before starting implementation of any phase, the following business and technical decisions require explicit stakeholder sign-off:

| # | Decision Area | Question | Options / Recommendation |
| :-: | :--- | :--- | :--- |
| **D1** | **Historical `IsInvoicible` Data Audit (`socobois` & other tenants)** | `InventoryController` previously created `Merchandise` rows with `isinvoicible = false`, and `v0.01` allowed `NULL`. How should existing `tbl_merchandise` rows be initialized before Phase C activates? | **Recommended:** Run a read-only SQL inspection on production schemas (`SELECT isinvoicible, COUNT(*) FROM tenant_*.tbl_merchandise GROUP BY 1`) first. Backfill `NULL -> TRUE` automatically; require explicit tenant confirmation before touching existing `FALSE` rows. |
| **D2** | **Scope of `AllowNegativStock` Beyond Sales** | Should `AllowNegativStock = true` authorize negative stock **only** on Customer Sales (BL & Direct Invoice), or also on Stock Transfers, Production Consumption, and Supplier Returns (`RMF`)? *(Note: `StockService.UpdateTransferAsync`/`ResendTransferAsync` and `ProductionService.ValidateOrderAsync` ALREADY honor `Merchandise.AllowNegativStock` today.)* | **Recommended:** Keep consistent per-merchandise `AllowNegativStock` behavior across Sales, Transfers, Production, and RMF — OR confirm if Transfers/RMF must remain strictly non-negative regardless of the flag (if so, pass an explicit `allowNegativePolicy` flag into `HandleTransaction`). |
| **D3** | **Wood Articles (`ListOfLength`) with Negative Stock** | When a wood merchandise has `AllowNegativStock = true` and `0` pieces remaining for a length, how should `WoodLengthsDialog` behave? | **Option 1 (Recommended):** Allow entering desired piece counts on any catalog length with a non-blocking warning banner (producing negative `RemainingPieces` in `GetWoodArticleStockDetails` until replenished by a purchase receipt). **Option 2:** Allow direct `m³` quantity entry without lengths. |
| **D4** | **Direct Invoice (`Facture directe`) & `IsInvoicible = false`** | On a **Direct Invoice** (`/sales/invoice/new`), should `IsInvoicible = false` merchandises be hidden/disabled in the article/stock selector and rejected by `POST /api/Document`? | **Recommended:** YES — block selecting/submitting `IsInvoicible = false` merchandise on Direct Customer Invoices (they can still be sold on Devis, BC, and BL). Confirm whether Supplier Invoices are unaffected (recommended: `IsInvoicible` applies to **customer** invoicing only). |
| **D5** | **Line-Level vs Quantity-Level Partial Invoicing** | In Phase D/E, is partial invoicing **whole-line selection** (e.g., check Fer, leave Bois & Ciment unchecked — matching the Fer/Bois/Ciment example), OR should users also be able to edit the **invoiced quantity** of a single line (e.g., invoice 3 out of 10 m³ of Bois)? | **Recommended:** Design the DB table (`tbl_invoice_bl_line_allocation.invoiced_quantity`) to support **partial quantities** from day 1, and confirm whether the Phase D/E UI exposes whole-line checkboxes first (simpler UX, zero wood-length split ambiguity) or also editable quantity inputs. |
| **D6** | **`LineType.TransportFee` Lines in Selective/Partial Invoicing** | Transport fee lines have `MerchandiseId = NULL` and currently default to `isinvoicible = true` (`DocumentController.cs:182, 899`). Should transport fees appear as selectable lines in grouped invoicing? | **Recommended:** YES — treat `TransportFee` lines as `IsInvoicible = true` and track them identically via their `tbl_document_merchandise.id`. |
| **D7** | **Payments on Partially Invoiced BLs** | When a BL has existing payments (e.g., 6,000 DT paid on an 8,000 DT BL) and is **partially** invoiced (e.g., 5,001 DT for Fer), how should payments behave? | **Option A (Recommended — safest):** Transfer BL payments to the invoice ONLY on **full** BL invoicing (100% of BL value invoiced in one shot); for **partial** invoicing (or BLs with non-invoicible lines), keep prior payments on the BL/customer recouvrement and allow direct payments on both the new invoice and the BL's uninvoiced remainder. **Option B:** Allow pro-rata / manual payment allocation during invoice creation. |
| **D8** | **Daily Grouped Invoicing (`Cross-Customer`) + Partial Invoicing** | Daily Grouped Invoicing currently lets a user bill BLs belonging to Customer A under Customer B (`Client Destinataire`), keeping Customer A's BL ledger entry intact and creating a synthetic payment on Customer B's invoice. Should Daily Grouped Invoicing keep cross-customer support under partial invoicing, and should optional global `discountPercent` / `isRounded` remain? | **Recommended:** Confirm whether cross-customer daily grouped invoicing is actively used by tenants (e.g., `socobois`). If retained, apply any global `discountPercent` proportionally to invoice lines server-side, fix `isRounded` persistence (or remove misleading checkbox), and fix the synthetic payment / ledger desync. |
| **D9** | **Settings → Stock Tab Permissions** | Who should be allowed to toggle `IsInvoicible` and `AllowNegativStock` in Settings → Stock? | **Option A (Recommended):** `Admin` and `SuperAdmin` only (matching `DailyCeilingTab` and `[Authorize(Roles = "Admin,SuperAdmin")]`). **Option B:** Any role with `configuration.canUpdate` or `stock.canUpdate`. |
| **D10** | **Pre-Existing Financial Bugs Scope** | This investigation uncovered several pre-existing bugs (`ReportService` double-counting invoiced BLs, `ResyncAllLedgerAsync` erasing bounced payment reversals, `DocumentController.Convert` double-counting ledger, `DeleteSoft` not restoring BL ledger/payments, batch modals setting `BillingStatus.Billed`). Should these be fixed proactively as part of Phase C/E? | **Recommended:** **YES** — fixing `BillingStatus.Billed`, `DeleteSoft` ledger/payment restoration, `AccountService` resync, and `ReportService` double-counting is essential to guarantee zero financial regressions when partial invoicing goes live. |

---

*End of Read-Only Investigation Report.*
