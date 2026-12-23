# ACYA / Élancé — Stock Movement Timeline Investigation Report

**Date:** 2026-12-16  
**Scope:** `/stock?tab=timeline` — Read-Only Architecture, Localization, Reconciliation & UX Investigation  
**Tenant Inspected (Read-Only):** `tenant_socobois`  
**Status:** INVESTIGATION COMPLETE (No Stock Timeline Code Modified)

---

## 1. Executive Summary

An end-to-end read-only investigation of the Stock Movement Timeline (`/stock?tab=timeline`) was performed across the PostgreSQL schema (`tenant_socobois`), ASP.NET Core backend (`wood-app.api`), REST API, and Next.js frontend (`elance-app.ui`).

### Key Findings

1. **No Dedicated Stock Movement Ledger Table:** Although `StockMovement` and `StockMovementHistory` POCOs exist in `ms.webapp.api.acya.core`, they are **not registered in `WoodAppContext`** and no `tbl_stock_movement` table exists in PostgreSQL. Instead, `StockMovementService.BuildTimeline()` reconstructs the entire movement timeline dynamically on each request by joining `tbl_document_merchandise`, `tbl_document`, `tbl_merchandise`, `tbl_document_document_relationship`, and `tbl_stock_transfer`, then comparing against `tbl_stock`.
2. **Root Cause of the 210 PCS Discrepancy (580 / 150 / 220 / 430) — Confirmed Empirically & Mathematically:**
   - **Article identified in `tenant_socobois`:** `MS-18280-BLANC` (`MDF STR BLANC 18MM`, `article_id = 10`, `merchandise_id = 4`, `site_id = 1`, unit `PCS`).
   - **Actual stock is NOT corrupted:** All 24 stock-impacting movements sum to **`+580 PCS` (entries) − `150 PCS` (exits) = `430 PCS`**, which **matches `tbl_stock.quantity = 430 PCS` exactly**.
   - **The 210 PCS discrepancy is a genuine backend sorting/tie-breaking defect in `StockMovementService.cs`:**
     - `BuildTimeline()` queries movements ordered **only** by `OrderBy(x => x.CreationDate)` with **no secondary tie-breaker** (`DocumentId` / `dm.Id`).
     - Documents created via date-only pickers share identical timestamps (`2026-12-09 00:00:00`). Six movements share the latest date (`2026-12-09 00:00:00`): `BL-26-024 (-10)`, `BL-26-025 (-15)`, `BL-26-026 (-10)`, `BL-26-029 (-5)`, `BL-26-030 (-6)`, and `FF-26-003 (+250)`.
     - After computing the forward running balance (which ends at `430 PCS`), line 247 calls `filtered.OrderByDescending(r => r.Date).ToList()`. Because LINQ `OrderByDescending` is a **stable sort**, the six tied rows on `2026-12-09 00:00:00` remain in their **original ascending-pass order** rather than being reversed.
     - When PostgreSQL returns `BL-26-030 (-6)` first among the six tied rows (following the previous day's closing balance of `226 PCS`), its `QuantityAfter` is **`220 PCS`**. After the stable descending sort, `BL-26-030` remains at index `0`.
     - `ReconcileAsync()` (line 305) takes `timeline.OrderByDescending(t => t.Date).FirstOrDefault().QuantityAfter`, picking **`220 PCS`** instead of the true chronological final balance **`430 PCS`**, producing a **false discrepancy of `|220 - 430| = 210 PCS`**.
3. **Additional Structural Defects Identified:**
   - Unvalidated (`Pending`) inventories are included in the timeline even though they do not mutate `tbl_stock`.
   - `supplierInvoiceReturn` (financial supplier credit note, `AVF`) is wrongly included in `stockImpactingTypes` even though `DocumentController` explicitly excludes it from stock mutations.
   - Production movements (`productionConsumption`, `productionOutput`) and direct `POST /api/Stock/transactions` adjustments mutate `tbl_stock` directly without creating `tbl_document` records, making them invisible to the timeline.
   - Service documents (`Isservice = true`), `ArticleType.Service` articles, and non-merchandise lines (`line_type != Merchandise`) are not filtered out of `BuildTimeline()`.
4. **English Strings Originating from Raw Enums & Backend Descriptions:**
   - `CUSTOMERDELIVERYNOTE` and `SUPPLIERRECEIPT` originate from `StockMovementService.cs:225` (`mov.Type?.ToString()`) rendered directly in an `uppercase` `<Badge>` in `stock-timeline-panel.tsx:504–512` without mapping through `DocTypes_FR`.
   - `Updated movement for document` originates from `DocumentController.cs:2903` (financial ledger entry in `tbl_account_ledger`, addressed in Workstream 1).

---

## 2. Architecture and Data Flow

### End-to-End Trace

```text
PostgreSQL (tenant_socobois)
 ├── tbl_document_merchandise  (line quantities, merchandiseid, documentid)
 ├── tbl_document              (docnumber, type, stocktransactiontype, creationdate, docstatus, isdeleted, salessiteid)
 ├── tbl_merchandise           (articleid, packagereference, isdeleted)
 ├── tbl_document_document_relationship (links invoices <-> BL / BR)
 ├── tbl_stock_transfer        (transfer status, exit/receipt document links, counterpart site)
 └── tbl_stock                 (live current quantity per merchandise + site)
        │
        ▼
Backend Service & Repositories (wood-app.api)
 ├── StockMovementService.cs   (BuildTimeline, GetSummaryAsync, ReconcileAsync)
 ├── DocumentRepository.cs     (updateStockByMerchandises, revertStockByMerchandises)
 ├── StockRepository.cs        (HandleTransaction, InsertFirstTransaction, UpdateStock)
 ├── StockService.cs           (inter-site transfers)
 └── ProductionService.cs      (direct consumption/output stock mutations)
        │
        ▼
REST API Controller (StockMovementController.cs — route: api/StockMovement)
 ├── GET /api/StockMovement/timeline?merchandiseId=&salesSiteId=&from=&to=
 ├── GET /api/StockMovement/timeline/by-package?packageNumber=&salesSiteId=&from=&to=
 ├── GET /api/StockMovement/summary?merchandiseId=&salesSiteId=
 ├── GET /api/StockMovement/reconcile?merchandiseId=&salesSiteId=
 └── GET /api/StockMovement/sites
        │
        ▼
Frontend API Client & React Query (elance-app.ui)
 ├── src/services/components/stock-movement-timeline.service.ts
 ├── src/types/stock.ts (StockMovementTimeline, StockMovementSummary, StockMovementReconciliation)
 ├── src/app/stock/page.tsx (reads ?tab=timeline, renders <StockTimelinePanel />)
 └── src/components/stock/stock-timeline-panel.tsx (direct useQuery calls, timeline list + summary + audit card)
```

### Component Inventory

| Layer | File | Responsibility |
| :--- | :--- | :--- |
| **Route** | `elance-app.ui/src/app/stock/page.tsx` | Reads `?tab=timeline` (lines 69–85), renders `<StockTimelinePanel />` (line 237) |
| **Timeline UI** | `elance-app.ui/src/components/stock/stock-timeline-panel.tsx` | Site/article/package selectors, date filters, vertical timeline cards, Synthèse Flux card, Audit de Cohérence card |
| **Frontend Service** | `elance-app.ui/src/services/components/stock-movement-timeline.service.ts` | Axios wrappers for `/StockMovement/*` endpoints |
| **Frontend Hooks** | `elance-app.ui/src/hooks/use-stock.ts` | Stock list/transfer/alert hooks (note: timeline queries are invoked inline via `useQuery` inside `stock-timeline-panel.tsx`, not extracted into `use-stock.ts`) |
| **Frontend Types** | `elance-app.ui/src/types/stock.ts` | `StockMovementTimeline`, `StockMovementSummary`, `StockMovementReconciliation` (lines 156–180) |
| **API Controller** | `wood-app.api/.../Controllers/StockMovementController.cs` | Exposes 5 `GET` endpoints under `api/StockMovement` |
| **Timeline Service** | `wood-app.api/.../Services/StockMovementService.cs` | Dynamic timeline reconstruction, running balance, summary, and reconciliation |
| **Stock Mutation** | `wood-app.api/.../Repositories/DocumentRepository.cs` & `StockRepository.cs` | Applies/reverts `tbl_stock.quantity` on document create/update/delete |
| **Transfer Service** | `wood-app.api/.../Services/StockService.cs` | Creates exit/receipt `stockTransfer` documents and updates `tbl_stock` |
| **Production Service** | `wood-app.api/.../Services/ProductionService.cs` | Direct `tbl_stock` mutations for manufacturing consumption/output |
| **Inventory Controller** | `wood-app.api/.../Controllers/InventoryController.cs` | Creates `Pending` inventories and overwrites `tbl_stock.quantity` upon validation |

---

## 3. Movement Types

Source enums:
- Backend `DocumentTypes`: `wood-app.api/src/ms.webapp.api.acya.common/DocumentTypes.cs` (values 1–14)
- Backend `TransactionType`: `wood-app.api/src/ms.webapp.api.acya.common/TransactionType.cs` (`Add = 1`, `Retrieve = 2`, `None = 3`)
- Direction mapper: `wood-app.api/src/ms.webapp.api.acya.common/Helpers.cs` (`GetTransactionType`, lines 115–143)
- Frontend enums: `elance-app.ui/src/types/document.ts` (values 1–12; `13` and `14` are not yet declared)

| Movement / Document Type | Enum ID | Prefix | Business Meaning | Source Document | Quantity Calculation | Direction | Effect on `tbl_stock` | Included in Timeline? | Cancellation / Deletion Behavior |
| :--- | :---: | :---: | :--- | :--- | :--- | :---: | :--- | :---: | :--- |
| `supplierOrder` | 1 | `SO` | Bon de commande fournisseur | `tbl_document` | Line `dm.Quantity` | None | **None** (`noStockTypes`, `DocumentController.cs:1512`) | No | Soft-delete (`IsDeleted = true`) |
| `supplierReceipt` | 2 | `SR` / `BR` | Bon de réception fournisseur | `tbl_document` | Line `dm.Quantity` | `+` (`Add`) | **`+Quantity`** | **Yes** | `revertStockByMerchandises` (`-Quantity`) + `IsDeleted = true` (removed from timeline) |
| `supplierInvoice` | 3 | `FF` | Facture fournisseur (directe ou groupée) | `tbl_document` | Line `dm.Quantity` | `+` (`Add`) | **`+Quantity` only if direct** (not linked to `SR`) | **Yes** (skipped if linked to `SR`) | Reverts stock only if direct (not linked to `SR`) + `IsDeleted = true` |
| `customerOrder` | 4 | `CO` | Bon de commande client | `tbl_document` | Line `dm.Quantity` | None | **None** (`noStockTypes`, `DocumentController.cs:1514`) | No | Soft-delete (`IsDeleted = true`) |
| `customerDeliveryNote` | 5 | `BL` | Bon de livraison client | `tbl_document` | Line `dm.Quantity` | `-` (`Retrieve`) | **`-Quantity`** | **Yes** | `revertStockByMerchandises` (`+Quantity`) + `IsDeleted = true` (removed from timeline) |
| `customerInvoice` | 6 | `FC` | Facture client (directe ou groupée) | `tbl_document` | Line `dm.Quantity` | `-` (`Retrieve`) | **`-Quantity` only if direct** (not linked to `BL`) | **Yes** (skipped if linked to `BL`) | Reverts stock only if direct (not linked to `BL`) + `IsDeleted = true` |
| `stockTransfer` | 7 | `TS` | Transfert inter-dépôts | `tbl_stock_transfer` + 2 `tbl_document` (exit + receipt) | Line `dm.Quantity` | Exit: `-` / Receipt: `+` | Exit **`-Quantity`** on creation; Receipt **`+Quantity`** only on `Confirmed` (`Status = 2`) | **Yes** (excludes `Rejected`/`Cancelled`, excludes unconfirmed receipts) | Reject/Cancel restores origin stock; both docs excluded from timeline |
| `supplierInvoiceReturn` | 8 | `AVF` | Avoir financier fournisseur | `tbl_document` | Line `dm.Quantity` | None (financial only) | **None** (`noStockTypes`, `DocumentController.cs:1515, 1683, 2548`) | **BUG: Yes** (`StockMovementService.cs:83`) | Soft-delete only (no stock revert) |
| `customerInvoiceReturn` | 9 | `AV` | Avoir / retour client | `tbl_document` | Line `dm.Quantity` | `+` (`Add`) | **`+Quantity`** | **Yes** | `revertStockByMerchandises` (`-Quantity`) + `IsDeleted = true` |
| `inventory` | 10 | `INV` | Inventaire physique / correction | `tbl_document` | Absolute counted stock; `delta = dm.Quantity - runningTotal` | `+/-` (re-baseline) | On `PUT /api/Inventory/{id}/validate`: **overwrites** `tbl_stock.quantity = dm.Quantity` | **Yes** (**BUG:** includes unvalidated `Pending` inventories too) | Soft-delete; validated inventories cannot be un-validated |
| `customerQuote` | 11 | `DV` | Devis client | `tbl_document` | Line `dm.Quantity` | None | **None** (`noStockTypes`) | No | Soft-delete (`IsDeleted = true`) |
| `supplierMerchandiseReturn` | 12 | `RMF` | Retour marchandise fournisseur | `tbl_document` | Line `dm.Quantity` | `-` (`Retrieve`) | **`-Quantity`** | **Yes** | `revertStockByMerchandises` (`+Quantity`) + `IsDeleted = true` |
| `productionConsumption` | 13 | — | Consommation matières premières (OF) | **None** (`ProductionService.cs:186–192`) | `ProductionOrderInput.Quantity` | `-` (`Retrieve`) | **`-Quantity`** via `_stockRepo.HandleTransaction` | **BUG: No** (invisible) | `CancelOrderAsync` re-adds inputs (`+Quantity`) |
| `productionOutput` | 14 | — | Entrée produit fini (OF) | **None** (`ProductionService.cs:212–218`) | `ProductionOrderOutput.Quantity` | `+` (`Add`) | **`+Quantity`** via `_stockRepo.HandleTransaction` | **BUG: No** (invisible) | `CancelOrderAsync` deducts outputs (`-Quantity`) |
| Direct stock adjustment | — | — | Ajustement manuel via `POST /api/Stock/transactions` | **None** (`StockController.cs:121`) | Request `Quantity` | `+` / `-` | Direct mutation of `tbl_stock` | **No** (invisible) | No reversal document |

---

## 4. Database Structure

All tables reside per-tenant inside `tenant_{slug}` (e.g., `tenant_socobois`).

| Table | Key Columns | Relationships & Notes |
| :--- | :--- | :--- |
| `tbl_stock` | `id`, `idmerchandise`, `idsite`, `quantity`, `minimumstock`, `type`, `creationdate`, `updatedate`, `updatedbyid` | Authoritative live stock per `(idmerchandise, idsite)`. **Note:** `StockRepository.UpdateStock()` (lines 220–223) physically deletes the row when `quantity == 0`. |
| `tbl_merchandise` | `id`, `articleid`, `packagereference`, `description`, `isdeleted`, `allownegativstock` | Represents a physical lot/package (or `"Standard"`/`"Standart"`/empty for non-lotted articles) linked to `tbl_article`. |
| `tbl_article` | `id`, `reference`, `description`, `unit`, `iswood`, `articletype`, `isdeleted` | Master product catalog. `unit` (`PCS`, `m³`, etc.) and `articletype` (`Product` vs `Service`). |
| `tbl_document` | `id`, `docnumber`, `type`, `stocktransactiontype`, `docstatus`, `isdeleted`, `isservice`, `salessiteid`, `creationdate`, `updatedate`, `description` | Commercial and inventory documents. `creationdate` is often stored at midnight (`00:00:00`) when entered via date picker. |
| `tbl_document_merchandise` | `id`, `documentid`, `merchandiseid`, `quantity`, `line_type`, `creation_date`, `update_date` | Document line items. `line_type`: `1 = Merchandise`, `2 = TransportFee`. |
| `tbl_document_document_relationship` | `parent_document_id`, `child_document_id` | Links grouped invoices (`FF`/`FC`) to source `BR`/`BL` documents so the timeline does not double-count stock. |
| `tbl_stock_transfer` | `id`, `exit_document_id`, `receipt_document_id`, `status`, `transfer_date` | Tracks inter-warehouse transfer lifecycle (`Pending = 1`, `Confirmed = 2`, `Rejected = 3`, `Cancelled = 4`). |

**Missing Table Note:** `Entities/StockMovement.cs` and `Entities/History/StockMovementHistory.cs` exist in `ms.webapp.api.acya.core` but are **unmapped** in `WoodAppContext.cs` and have no SQL table in `wood-app.api/db/`.

---

## 5. Backend Calculation Logic

### 5.1 Timeline Construction (`StockMovementService.BuildTimeline`, lines 37–248)
1. **Standard-package grouping (lines 47–69):** If the requested `Merchandise.PackageReference` is null, empty, `"Standart"`, or `"Standard"` (case-insensitive, **without trimming literal `"` quotes**), all non-deleted `Merchandise` rows for the same `ArticleId` matching those values are grouped into `matchingMerchandiseIds`.
2. **Database query (lines 90–110):**
   ```csharp
   var movements = await movementsQuery.OrderBy(x => x.CreationDate).ToListAsync();
   ```
   Filters by `matchingMerchandiseIds`, `d.SalesSiteId == salesSiteId`, `!d.IsDeleted`, `!m.IsDeleted`, and `stockImpactingTypes.Contains(d.Type.Value)`. **No secondary sort key** (`DocumentId`, `dm.Id`, or `UpdateDate`) is applied.
3. **Deduplication & transfer filtering (lines 133–179):**
   - Excludes `customerInvoice` / `supplierInvoice` if linked in `tbl_document_document_relationship` to a `customerDeliveryNote` or `supplierReceipt`.
   - Excludes `stockTransfer` documents if `Status` is `Rejected` or `Cancelled`, and excludes `ReceiptDocument` if `Status != Confirmed`.
4. **Running balance accumulation (lines 181–203):**
   - Initializes `double runningTotal = 0;` (no separate opening stock).
   - For `DocumentTypes.inventory`: `delta = mov.Quantity - runningTotal; runningTotal = mov.Quantity;`.
   - For all other types: `delta = mov.StockTransactionType == TransactionType.Retrieve ? -mov.Quantity : mov.Quantity; runningTotal += delta;`.
5. **Date filtering & final ordering (lines 234–247):**
   - Applies `from`/`to` **after** running balance calculation.
   - Returns `filtered.OrderByDescending(r => r.Date).ToList();` (**stable sort** — preserves ascending-pass order among rows sharing the same `Date`).

### 5.2 Summary Calculation (`StockMovementService.GetSummaryAsync`, lines 250–300)
- `CurrentStock`: `SUM(tbl_stock.quantity)` for `standardMerchIds` (or single `merchandiseId`) at `salesSiteId`.
- Calls `BuildTimeline(..., from: null, to: null)` (always all-time, ignoring UI date filters).
- `TotalIn = timeline.Where(t => t.QuantityDelta > 0).Sum(t => t.QuantityDelta)`
- `TotalOut = Math.Abs(timeline.Where(t => t.QuantityDelta < 0).Sum(t => t.QuantityDelta))`

### 5.3 Reconciliation Calculation (`StockMovementService.ReconcileAsync`, lines 302–345)
- Calls `BuildTimeline(..., from: null, to: null)`.
- `var latest = timeline.OrderByDescending(t => t.Date).FirstOrDefault();` (line 305)
- `double computed = latest?.QuantityAfter ?? 0;` (line 337)
- `actual`: `SUM(tbl_stock.quantity)` for `standardMerchIds` (or single `merchandiseId`) at `salesSiteId`.
- `IsReconciled = Math.Abs(computed - actual) < 0.001` (line 343).

---

## 6. Frontend Implementation

File: `elance-app.ui/src/components/stock/stock-timeline-panel.tsx`

- **Data fetching (lines 173–217):** Fires 3 independent `useQuery` calls:
  - `stockMovementTimelineService.getTimeline(merchandiseId, siteId, fromDate, toDate)` (or `getTimelineByPackage`)
  - `stockMovementTimelineService.getSummary(merchandiseId, siteId)` (no date filters passed)
  - `stockMovementTimelineService.reconcile(merchandiseId, siteId)` (no date filters passed)
- **Timeline card rendering (lines 471–560):**
  - Displays `movement.documentNumber` as plain text (not clickable / no link to source document).
  - Displays `movement.documentType` directly inside an `uppercase` `<Badge>` (lines 504–512).
  - Displays `movement.description` verbatim.
  - Displays `movement.date` via `new Date(movement.date).toLocaleString('fr-FR')` (shows `00:00:00` for date-only documents).
  - Displays `quantityDelta` and `Stock après: {quantityAfter} {detectedUnit}`.
- **Summary & Audit cards (lines 568–669):**
  - **Synthèse Flux:** `Total Entrées` (`summaryData.totalIn`), `Total Sorties` (`summaryData.totalOut`), `Balance en Stock` (`summaryData.currentStock`).
  - **Audit de Cohérence:** `Calculé (Timeline)` (`reconciliationData.computedQuantity`), `Réel (Base de données)` (`reconciliationData.stockQuantity`), and `ÉCART DÉTECTÉ` (`Math.abs(computedQuantity - stockQuantity)`).

---

## 7. Translation Origins

| Observed English Text | Exact Source Location | Origin Mechanism | Proposed French Terminology |
| :--- | :--- | :--- | :--- |
| `CUSTOMERDELIVERYNOTE` | `StockMovementService.cs:225` (`mov.Type?.ToString()`) + `stock-timeline-panel.tsx:504–512` (`uppercase` badge) | Raw C# enum name sent by API, uppercased by CSS, never mapped via `DocTypes_FR` | **Bon de Livraison** |
| `SUPPLIERRECEIPT` | `StockMovementService.cs:225` + `stock-timeline-panel.tsx:504–512` | Raw C# enum name sent by API, uppercased by CSS, never mapped via `DocTypes_FR` | **Réception Fournisseur** |
| `SUPPLIERINVOICE` / `CUSTOMERINVOICE` | `StockMovementService.cs:225` + `stock-timeline-panel.tsx:504–512` | Same raw enum rendering | **Facture Fournisseur** / **Facture Client** |
| `STOCKTRANSFER` | `StockMovementService.cs:225` + `stock-timeline-panel.tsx:504–512` | Same raw enum rendering | **Transfert de Stock** (or **Transfert Sortie / Entrée**) |
| `INVENTORY` | `StockMovementService.cs:225` + `stock-timeline-panel.tsx:504–512` | Same raw enum rendering | **Inventaire Physique** |
| `CUSTOMERINVOICERETURN` | `StockMovementService.cs:225` + `stock-timeline-panel.tsx:504–512` | Same raw enum rendering | **Avoir / Retour Client** |
| `SUPPLIERMERCHANDISERETURN` | `StockMovementService.cs:225` + `stock-timeline-panel.tsx:504–512` | Same raw enum rendering | **Retour Marchandise Fournisseur** |
| `PRODUCTIONCONSUMPTION` / `PRODUCTIONOUTPUT` | `DocumentTypes.cs:13–14` (missing from `DocTypes_FR`) | Missing frontend enum & label | **Consommation Production** / **Entrée Production** |
| `Updated movement for document` | `DocumentController.cs:2903` (financial `tbl_account_ledger` write on `PUT`) | Hardcoded English string in backend controller (fixed for Supplier Dashboard & new writes in Workstream 1) | **Mise à jour du mouvement pour le document {docNumber}** |
| `Unknown` | `StockMovementService.cs:213, 215, 225` | Hardcoded English fallback for site name / doc type | **Inconnu** |

---

## 8. Stock Reconciliation Findings

### Reported Figures
- **Total entries:** `580 PCS`
- **Total exits:** `150 PCS`
- **Calculated timeline balance:** `220 PCS`
- **Actual stock:** `430 PCS`
- **Difference:** `210 PCS`

### Empirical Production Evidence (`tenant_socobois`, Read-Only)
Querying `tenant_socobois` identifies the exact article:
- **Article:** `MS-18280-BLANC` — `MDF STR BLANC 18MM` (`article_id = 10`, `unit = PCS`)
- **Merchandise:** `id = 4` (`packagereference = 'Standard'`, `isdeleted = false`)
- **Site:** `idsite = 1`
- **Live `tbl_stock.quantity`:** **`430 PCS`**
- **Opening stock:** `0 PCS` (first movement `BR-26-002` on `2026-08-19` adds `+300 PCS`)

All 24 stock-impacting movements (after excluding invoices linked to BL/BR via `tbl_document_document_relationship`):
- **Entries (3 documents):** `BR-26-002 (+300)` + `FF-26-002 (+30)` + `FF-26-003 (+250)` = **`580 PCS`**
- **Exits (21 documents):** 20 `BL` documents + 1 direct `FC-26-005 (-3)` = **`150 PCS`**
- **Net cumulative balance:** `580 - 150` = **`430 PCS`** (matches `tbl_stock.quantity = 430 PCS` with **0 PCS true variance**).

### Exact Mechanism Producing `220 PCS` and `210 PCS` Difference

At the end of `2026-12-08`, the cumulative running balance is **`226 PCS`**.  
On the latest date **`2026-12-09 00:00:00`**, **6 documents share the exact same timestamp**:

| `doc_id` | `docnumber` | Type | `creationdate` | `updatedate` | `dm_id` | Delta |
| :---: | :--- | :--- | :--- | :--- | :---: | :---: |
| 45 | `FF-26-003` | `supplierInvoice` (direct) | `2026-12-09 00:00:00` | `2026-12-10 11:24:48` | 110 | `+250` |
| 46 | `BL-26-024` | `customerDeliveryNote` | `2026-12-09 00:00:00` | `2026-12-09 08:02:04` | 75 | `-10` |
| 47 | `BL-26-025` | `customerDeliveryNote` | `2026-12-09 00:00:00` | `2026-12-09 08:02:44` | 77 | `-15` |
| 48 | `BL-26-026` | `customerDeliveryNote` | `2026-12-09 00:00:00` | `2026-12-09 08:03:36` | 80 | `-10` |
| 55 | `BL-26-029` | `customerDeliveryNote` | `2026-12-09 00:00:00` | `2026-12-09 11:41:48` | 95 | `-5` |
| 56 | `BL-26-030` | `customerDeliveryNote` | `2026-12-09 00:00:00` | `2026-12-09 11:54:53` | 99 | `-6` |

1. Because `StockMovementService.cs:110` runs `OrderBy(x => x.CreationDate)` with **no tie-breaker**, PostgreSQL returns the 6 tied `2026-12-09 00:00:00` rows in arbitrary heap/plan order.
2. When `BL-26-030 (-6)` is processed first among the 6 tied rows:
   - Row 1 (`BL-26-030`, `-6`): `runningTotal = 226 - 6` = **`220 PCS`** (`QuantityAfter = 220`).
   - Rows 2–6 (`-10 - 15 - 10 - 5 + 250 = +210`): `runningTotal = 220 + 210` = **`430 PCS`** (`QuantityAfter = 430`).
3. Line 247 runs `filtered.OrderByDescending(r => r.Date).ToList()`. Because LINQ `OrderByDescending` is a **stable sort**, the 6 tied rows on `2026-12-09 00:00:00` **are NOT reversed** — `BL-26-030 (QuantityAfter = 220)` stays at **index `0`**!
4. `ReconcileAsync()` (line 305) selects `timeline.OrderByDescending(t => t.Date).FirstOrDefault().QuantityAfter`, returning **`220 PCS`** instead of **`430 PCS`**, falsely flagging an **`ÉCART DÉTECTÉ : 210 PCS`**.

### Classification
- **Verdict:** **Genuine backend calculation/sorting defect** in `StockMovementService.BuildTimeline()` and `StockMovementService.ReconcileAsync()`.
- **Stock integrity:** `tbl_stock` (`430 PCS`) for `MS-18280-BLANC` is **accurate** — there are no missing movements, no duplicate movements, no cancelled-document leaks, and no unit conversion errors for this article.
- **Secondary observation on `2026-08-19 00:00:00`:** The same missing tie-breaker also causes `BL-26-002 (-5)` and `BL-26-001 (-4)` to be ordered before `BR-26-002 (+300)`, producing artificial negative running balances (`-5`, `-9`) before the initial receipt on the same date.

---

## 9. Identified Defects

| Priority | Defect | Location | Impact |
| :---: | :--- | :--- | :--- |
| **P0 (Critical)** | **Stable-sort tie-breaking bug on equal `CreationDate` + missing deterministic tie-breaker** | `StockMovementService.cs:110, 247, 305` | False reconciliation discrepancies (e.g., 210 PCS on `MS-18280-BLANC`), inverted running balances on same-day movements, and phantom negative historical balances. |
| **P1 (High)** | **Unvalidated (`Pending`) inventories included in timeline** | `StockMovementService.cs:90–108` | Draft/pending inventory documents overwrite `runningTotal` in the timeline even though `tbl_stock` is only updated on `DocStatus.Validated`. |
| **P1 (High)** | **`supplierInvoiceReturn` (`AVF`) wrongly included in `stockImpactingTypes`** | `StockMovementService.cs:83` | Financial supplier credit notes do not touch `tbl_stock` (`DocumentController.cs:1515`), causing real reconciliation drift whenever an `AVF` exists. |
| **P1 (High)** | **Production movements & direct stock adjustments invisible to timeline** | `ProductionService.cs:186–218`, `StockController.cs:121`, `StockMovementService.cs:77–88` | Any article used in manufacturing (`productionConsumption`/`productionOutput`) or adjusted via `POST /api/Stock/transactions` will show a genuine reconciliation discrepancy. |
| **P2 (Medium)** | **Raw English enum names (`CUSTOMERDELIVERYNOTE`, `SUPPLIERRECEIPT`) rendered in UI** | `StockMovementService.cs:225`, `stock-timeline-panel.tsx:504–512` | Poor French UX consistency across all movement types. |
| **P2 (Medium)** | **Service documents / service articles / non-merchandise lines not excluded** | `StockMovementService.cs:90–97` | `d.Isservice`, `ArticleType.Service`, and `dm.LineType != LineType.Merchandise` are skipped by `DocumentRepository` but not filtered in `BuildTimeline`. |
| **P2 (Medium)** | **Quoted `"Standard"` package reference mismatch** | `StockMovementService.cs:48–57, 260–269, 312–321` | Literal quotes around `"Standard"` are stripped in `GetTimelineByPackageAsync` and frontend, but not in `BuildTimeline`/`GetSummaryAsync`/`ReconcileAsync`. |
| **P3 (Low)** | **Summary KPIs ignore UI date filters without visual clarification** | `stock-timeline-panel.tsx:200–217` | Filtering by date updates the timeline list while `Total Entrées` / `Total Sorties` still show all-time totals, which can confuse users. |

---

## 10. Recommended UX Improvements

1. **Consistent French Localization:** Map every `documentType` through `DocTypes_FR` (adding `productionConsumption` and `productionOutput` to `src/types/document.ts`), replace `"Unknown"` with `"Inconnu"`, and format transfer direction explicitly (`Transfert — Sortie vers {site}` / `Transfert — Entrée depuis {site}`).
2. **Clickable Source Document Navigation:** Turn each movement's `documentNumber` into a link/button navigating directly to the source document view (BL, BR, FF, FC, Transfert, Inventaire) so users can inspect or audit any line immediately.
3. **Clear Entry / Exit & Category Visuals:**
   - Distinct color-coded badges and direction icons for **Entrée (`+`)**, **Sortie (`-`)**, **Transfert (`⇄`)**, and **Inventaire (`=`)**.
   - Show **Stock avant → Stock après** (or clearly label `Solde après mouvement`) with `tabular-nums` alignment for fast visual scanning.
4. **Clearer Date & Ordering Display:** For date-only documents (`00:00:00`), display the date cleanly without misleading `00:00:00` timestamps, and optionally display the document's creation/validation time (`updatedate`) in a tooltip or secondary label.
5. **Reconciliation Clarity & Transparency:**
   - Clearly label the **Synthèse Flux** card as `Cumul global (tout historique)` (or provide a toggle between *Période filtrée* and *Historique complet*).
   - In **Audit de Cohérence**, show the formula breakdown (`Entrées − Sorties = Solde calculé` vs `Stock actuel`) and, if a real discrepancy exists, surface a helpful hint (e.g., pending inventory, direct adjustment, or production movement).
6. **Clean Empty & Error States:** Fix minor French typos in `stock-timeline-panel.tsx` (e.g., line 453 `pour retracez` → `pour retracer`, line 654 `VERIFICATION OK` → `VÉRIFICATION OK`).

---

## 11. Proposed Implementation Plan

### Phase 1 — Backend Calculation & Reconciliation Fixes (P0 / P1)
1. **Deterministic Chronological Ordering & True Reverse Display (`StockMovementService.cs`):**
   - Order ascending by `(d.CreationDate, d.Id, dm.Id)` (or `(d.CreationDate, d.UpdateDate, d.Id, dm.Id)`, prioritizing entries before exits if needed on identical midnight timestamps — or using `d.UpdateDate` / `d.Id` consistently).
   - Assign a sequential `sequenceIndex` during the forward loop (or call `result.Reverse()` after computing `runningTotal`) instead of `filtered.OrderByDescending(r => r.Date)`.
   - In `ReconcileAsync()`, compute `computed` from the **final element of the forward chronological sequence** (or highest `sequenceIndex`), eliminating the stable-sort tie-breaking bug permanently.
2. **Filter Accuracy (`StockMovementService.cs`):**
   - Remove `DocumentTypes.supplierInvoiceReturn` from `stockImpactingTypes`.
   - For `DocumentTypes.inventory`, require `d.DocStatus == DocStatus.Validated` (and `d.StockTransactionType != TransactionType.None`).
   - Exclude `d.Isservice == true`, `dm.Type != LineType.Merchandise`, and `ArticleType.Service`.
   - Normalize `PackageReference` by trimming quotes `"` consistently across `BuildTimeline`, `GetSummaryAsync`, and `ReconcileAsync`.
3. **Unit & Integration Tests (`wood-app.api/tests/`):**
   - Add xUnit tests covering multiple same-timestamp movements (`CreationDate = YYYY-MM-DD 00:00:00`) asserting `ComputedQuantity == TotalIn - TotalOut == StockQuantity`.
   - Add tests for `Pending` vs `Validated` inventories and `supplierInvoiceReturn` exclusion.

### Phase 2 — Frontend Localization & UX Polish (P2 / P3)
1. Add `productionConsumption` and `productionOutput` to `DocumentTypes` and `DocTypes_FR` in `elance-app.ui/src/types/document.ts`.
2. Map `movement.documentType` through `DocTypes_FR` in `stock-timeline-panel.tsx` (removing raw enum display).
3. Add source-document navigation links, clear `Historique complet` scope labels on summary KPIs, and fix French copy typos.
4. Extract timeline React Query hooks into `elance-app.ui/src/hooks/use-stock.ts` for consistency with frontend conventions.

### Phase 3 — Future Architectural Enhancement (Optional / Post-Release)
- Evaluate persisting an append-only `tbl_stock_movement` ledger (using the existing `StockMovement` entity) populated atomically inside `StockRepository.HandleTransaction` so that production consumptions/outputs, direct adjustments, and historical snapshots are captured natively with exact UTC timestamps.

---

## 12. Files Likely to Require Modification

### Backend (`wood-app.api`)
- `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/StockMovementService.cs`
- `wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/StockMovementTimelineDto.cs` *(if adding sequence/document-type metadata)*
- `wood-app.api/tests/StockMovementServiceTests.cs` *(new unit test suite)*

### Frontend (`elance-app.ui`)
- `elance-app.ui/src/components/stock/stock-timeline-panel.tsx`
- `elance-app.ui/src/types/document.ts`
- `elance-app.ui/src/types/stock.ts`
- `elance-app.ui/src/hooks/use-stock.ts` *(optional hook extraction)*
