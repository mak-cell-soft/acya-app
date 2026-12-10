# ACYA Élancé — Supplier Invoice Update Investigation

- **Investigation Date (UTC):** `2026-12-10`
- **Investigation Mode:** **STRICTLY READ-ONLY** (Zero source code edits, zero DB writes, zero migrations, zero deployments)
- **Test Tenant:** `socobois` (`tenant_socobois`)
- **Reference Invoice:** `FF-26-003` (Supplier: `FOUNDF_2`, Date: `09/12/2026`, Direct Supplier Invoice, Status: `Validated`, Total HT: `101,228.746 DT`, Total TTC: `120,463.208 DT`, Paid: `12,500.000 DT`, Remaining: `107,963.208 DT`, No Goods Receipt)
- **Overall Recommendation:** **READY WITH RESTRICTIONS**

---

## Executive Summary

An incorrect purchase price was entered on direct supplier invoice `FF-26-003`, inflating unit purchase costs and producing negative margins on the profitability dashboard.

This read-only investigation established four critical facts:

1. **An update endpoint already exists, but is unexposed in the UI and currently broken/unsafe for supplier invoices:**
   - `PUT /api/Document/{id}` ([`DocumentController.Update`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L2296-L2767)), [`documentService.update`](file:///home/ubuntu/acya-app/elance-app.ui/src/services/components/document.service.ts#L66-L69), and [`useUpdateDocument`](file:///home/ubuntu/acya-app/elance-app.ui/src/hooks/use-documents.ts#L171-L188) already exist, while `/purchases/invoice/[id]/edit` does not exist.
   - **Blocker bug:** Direct supplier invoices created via Élancé set `isinvoiced: true` ([`new/page.tsx:753`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/purchases/invoice/new/page.tsx#L753)), which causes `DocumentController.Update` ([`L2368-L2372`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L2368-L2372)) to **unconditionally reject** them with `400 Bad Request ("Cannot edit an invoiced or partially invoiced document.")`.
   - **Critical safety gaps:** `DocumentController.Update` lacks guards for existing payments (`validPaid > newNetPayable`), withholding tax (RS), credit notes (`TotalCreditNotes`), linked goods receipts, merchandise returns, server-side total recalculation, `BillingStatus` recalculation, and backend RBAC permission checks.
2. **Updating the supplier invoice lines WILL directly fix the profitability dashboard:**
   - The profitability dashboard (`GET /api/DeepSearch/profit-margins`) reads purchase costs **live from `tbl_document_merchandise`** (`CostNetHT / Quantity`) for all non-deleted `supplierReceipt` and **direct (unlinked) `supplierInvoice`** documents — NOT from `tbl_merchandise` (which stores no prices) and NOT from `tbl_article.lastpurchaseprice_ttc`.
   - Updating only the invoice header (`tbl_document`) would **not** fix profitability; the `tbl_document_merchandise` lines must be updated.
   - Additionally, `RecordPriceHistory(doc)` updates `tbl_purchase_price_history` and `tbl_article.lastpurchaseprice_ttc`, which also fixes the Excel Profitability Report (`ReportService.GetProfitabilityReportData`), Unsold Merchandise fallback valuation (`AnalyticsService`), and Production cost defaults.
3. **No database schema migration is required:** All required tables, relationships, payment summaries, ledger entries, price histories, and EF Core audit trails (`IAuditable` → `AuditLogs`) are already in place.
4. **`FF-26-003` CAN be safely corrected** via the proposed restricted update implementation, provided the new `TotalCostNetTTCDoc` remains $\ge 12,500.000\text{ DT}$ (the already-paid amount) and the backend guards, `IsInvoiced` fix, `BillingStatus` recalculation, and safe `LastPurchasePriceTTC` recomputation are implemented first.

---

## 1. Existing Architecture

### 1.1 Frontend (`elance-app.ui` — Next.js 16 / React 19 / TypeScript 5)
- **Purchases Hub:** [`elance-app.ui/src/app/purchases/page.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/purchases/page.tsx#L127-L2331) manages all purchase document tabs (`order`, `receipt`, `invoice`, `credit-note`, `return`).
  - Edit actions are wired only for `receipt` (`/purchases/receipt/${id}/edit`, [`L1807-L1814`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/purchases/page.tsx#L1807-L1814)) and `return` (`/purchases/return/${id}/edit`, [`L1883-L1890`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/purchases/page.tsx#L1883-L1890)).
  - For `invoice` (`activeTab === 'invoice'`), the action menu ([`L1790-L1904`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/purchases/page.tsx#L1790-L1904)) offers Print, PDF, Règlements, Apply RS, Generate Credit Note, Return Merchandise, and Delete — **no Edit action**.
- **Direct Supplier Invoice Creation:** [`elance-app.ui/src/app/purchases/invoice/new/page.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/purchases/invoice/new/page.tsx#L92-L1696) is a standalone stateful form (`useState` + imperative `validateForm()`, no React Hook Form / Zod) supporting:
  - Header metadata (supplier, `supplierReference`, sales site, `docDate`, currency + exchange rate, stamp tax `Taxe`, withholding tax `RS`).
  - Dynamic merchandise grid (`MerchandRow`, [`L67-L90`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/purchases/invoice/new/page.tsx#L67-L90)) supporting `LineType.Merchandise` and `LineType.TransportFee`, excluding `ArticleType.Service` ([`L113-L116`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/purchases/invoice/new/page.tsx#L113-L116)).
  - Dimensional dialogs: [`WoodLengthsDialog`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/wood-lengths-dialog.tsx), [`WoodBdLengthsDialog`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/wood-bd-lengths-dialog.tsx), and [`GlassSurfaceDialog`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/shared/glass-surface-dialog.tsx).
  - Submits to `POST /api/Document` via `documentService.add(documentPayload)` ([`L796`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/purchases/invoice/new/page.tsx#L796)).
- **Existing Reusable Edit Patterns:**
  - [`elance-app.ui/src/app/purchases/receipt/[id]/edit/page.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/purchases/receipt/%5Bid%5D/edit/page.tsx#L91-L1707): Nearly identical to `invoice/new/page.tsx`; loads via `documentService.getById(id)`, hydrates `MerchandRow[]`, guards `hasPermission('purchases', 'canUpdate')`, submits via `documentService.update(id, payload)`.
  - [`elance-app.ui/src/components/purchases/supplier-return-form.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/purchases/supplier-return-form.tsx): Shared create/edit component pattern accepting `editDocumentId?: number`.
  - [`elance-app.ui/src/components/sales/document-form-shell.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/document-form-shell.tsx#L134-L141): Shared sales create/edit shell using `useDocumentById` + `useUpdateDocument`.
  - [`elance-app.ui/src/lib/invoice-math.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/lib/invoice-math.ts#L1-L423): Fixed-point BigInt math engine mirroring backend 3-decimal millime rounding (`divRoundHalfAwayFromZero`).

### 1.2 Backend (`wood-app.api` — ASP.NET Core .NET 7 / EF Core 7 / PostgreSQL 15)
- **Multi-Tenancy:** Schema-per-tenant (`WoodAppContext` resolves `tenant_{slug}`, e.g., `tenant_socobois`, via `SubdomainTenantResolver` and `TenantModelCacheKeyFactory`). All document, payment, ledger, stock, and price-history tables live inside the tenant schema.
- **Document Lifecycle Controller:** [`DocumentController`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L18) inherits from [`BaseApiController`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/BaseApiController.cs#L6-L10) (`[Authorize]`, `[Route("api/[controller]")]`).
  - **Note on Authorization:** `[Authorize]` enforces JWT authentication only; granular RBAC permissions (`purchases.canUpdate`) are currently checked only on the frontend (`usePermissionGuard()`), not on `DocumentController.Update`.
- **Automatic Audit Trail:** Both `Document` and `DocumentMerchandise` implement `IAuditable`; [`AuditTrailInterceptor`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Audit/AuditTrailInterceptor.cs#L76-L148) automatically captures `AuditLogs` rows on `SaveChangesAsync`.
- **Supporting Domain Services:**
  - [`DocumentRepository`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/DocumentRepository.cs) — stock add/revert (`updateStockByMerchandises`, `revertStockByMerchandises`), length ID persistence, supplier reference uniqueness lookup.
  - [`AccountService`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/AccountService.cs) — `tbl_account_ledger` entries (`AddLedgerEntryAsync`, `DeleteLedgerEntryAsync`, `SyncLedgerForInvoiceAsync`).
  - [`BalanceService`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/BalanceService.cs) — persistent supplier/customer balance updates (`UpdateSupplierBalanceAsync`).
  - [`DocumentPaymentSummaryService`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/DocumentPaymentSummaryService.cs) — authoritative read-time enrichment of `total_paid`, `remaining_balance`, `billingstatus`, `isPaid`, and `payment_summary`.
  - [`PaymentService`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PaymentService.cs) — payment creation, updates, deletion, cash register balance checks, and `RecalculateDocumentBillingStatusAsync`.

---

## 2. Relevant Source Files and Line References

### Frontend (`elance-app.ui/`)
| Area | File | Key Lines / Symbols |
| :--- | :--- | :--- |
| Purchases Hub & Row Actions | [`src/app/purchases/page.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/purchases/page.tsx) | `PurchasesPage` (L127), `tabToDocType` (L242–257), Invoice actions (L1790–1904) |
| Direct Supplier Invoice Create | [`src/app/purchases/invoice/new/page.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/purchases/invoice/new/page.tsx) | `MerchandRow` (L67–90), `calculateRowCalculations` (L291–314), `totals` (L633–654), `validateForm` (L657–698), `handleSubmit` (L701–800; `isinvoiced: true` at L753) |
| Supplier Receipt Edit (Template) | [`src/app/purchases/receipt/[id]/edit/page.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/purchases/receipt/%5Bid%5D/edit/page.tsx) | `EditSupplierReceiptPageContent` (L91), hydration (L257–368), `documentService.update` (L842–883) |
| Supplier Return Form (Shared) | [`src/components/purchases/supplier-return-form.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/purchases/supplier-return-form.tsx) | `SupplierReturnForm` (`editDocumentId?: number`), `documentService.update` (L547) |
| BR → Invoice Conversion Modal | [`src/components/purchases/supplier-receipt-to-invoice-modal.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/purchases/supplier-receipt-to-invoice-modal.tsx) | `SupplierReceiptToInvoiceModal` (L53), `createInvoice` (L150–185) |
| Supplier Credit Note Modal | [`src/components/purchases/supplier-credit-note-modal.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/purchases/supplier-credit-note-modal.tsx) | `SupplierCreditNoteModal` (L45) |
| Detail Drawer (Read-Only) | [`src/components/sales/document-detail-drawer.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/document-detail-drawer.tsx) | `DocumentDetailDrawer` (L48) |
| Document API Service | [`src/services/components/document.service.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/services/components/document.service.ts) | `add` (L12–15), `getById` (L61–64), `update` (L66–69), `delete` (L39–42) |
| Document React Query Hooks | [`src/hooks/use-documents.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/hooks/use-documents.ts) | `useDocumentById` (L160–166), `useUpdateDocument` (L171–188) |
| Fixed-Point Invoice Math | [`src/lib/invoice-math.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/lib/invoice-math.ts) | `divRoundHalfAwayFromZero` (L84–94), `computeSingleLineEstimate` (L259–304) |
| Profitability Dashboard UI | [`src/app/analytics/page.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/analytics/page.tsx) | `useProfitMargins` (L141–151), `renderProfitMarginsAnalytics` (L828–895, L1353–1383) |
| Deep Search Margins Tab | [`src/app/sales/deep-search/page.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/sales/deep-search/page.tsx) | `useProfitMargins` (L214–221), margins table (L1284+) |
| Deep Search Service & Hook | [`src/services/components/deep-search.service.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/services/components/deep-search.service.ts) | `ProfitMarginItem` (L52–64), `getProfitMargins` (L115–130) |
| Domain Types | [`src/types/document.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/types/document.ts) | `DocumentTypes` (L9–22), `DocStatus` (L52–69), `BillingStatus` (L90–94), `Document` (L189–240) |

### Backend (`wood-app.api/`)
| Area | File | Key Lines / Symbols |
| :--- | :--- | :--- |
| Document Controller | [`Controllers/DocumentController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs) | `Add` (L988–1556), `DeleteSoft` (L1564–1750), `CreateInvoice` (L1761–2145), `GetInvoiceById` (L2150–2246), **`Update` (L2296–2767)**, `Convert` (L2769–2923), `CreateCreditNote` (L2932–2986), `RecalculateParentBillingStatusAsync` (L2988–3008), `RecordPriceHistory` (L3107–3196) |
| Profitability Endpoint | [`Controllers/DeepSearchController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DeepSearchController.cs) | **`GetProfitMargins` (L430–628)** |
| Holding Tax (RS) Controller | [`Controllers/HoldingTaxController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/HoldingTaxController.cs) | `ApplyToDocument` (L39–113), `RemoveFromDocument` (L115–159) |
| Payment Summary Service | [`Services/DocumentPaymentSummaryService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/DocumentPaymentSummaryService.cs) | `EnrichDtosAsync` (L22–352), `ComputeNetPayable` (L354–360), `ComputePaymentStatus` (L362–380) |
| Payment Service | [`Services/PaymentService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PaymentService.cs) | `CreateAsync` (L108–170), `RecalculateDocumentBillingStatusAsync` (L588–615) |
| Account Ledger Service | [`Services/AccountService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/AccountService.cs) | `AddLedgerEntryAsync` (L22–111), `DeleteLedgerEntryAsync` (L113–124) |
| Profitability Excel Report | [`Services/ReportService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/ReportService.cs) | `GetProfitabilityReportData` (L98–164) |
| Analytics Service | [`Services/AnalyticsService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/AnalyticsService.cs) | `GetMonthlyRevenueAsync` (L162–194, placeholder `0.25m`), Unsold valuation (L580–653) |
| Document Repository | [`Repositories/DocumentRepository.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/DocumentRepository.cs) | `updateStockByMerchandises` (L101–147), `revertStockByMerchandises` (L152–200) |
| Stock Repository | [`Repositories/StockRepository.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/StockRepository.cs) | `HandleTransaction(Stock, bool bypassNegativeCheck = false)` (L107–146) |
| Core Entities | [`Entities/Document.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Entities/Document.cs), [`Entities/DocumentMerchandise.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Entities/DocumentMerchandise.cs), [`Entities/Product/Article.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Entities/Product/Article.cs) | `Document` (L10–195), `DocumentMerchandise` (L7–99), `Article.LastPurchasePriceTTC` (L23) |
| Baseline SQL Schema | [`db/FullDb_Migration/full_migration.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/FullDb_Migration/full_migration.sql) | `tbl_holding_tax` (L155), `tbl_account_ledger` (L234), `tbl_document` (L249), `tbl_document_document_relationship` (L299), `tbl_payments` (L307), `tbl_article` (L353), `tbl_merchandise` (L401), `tbl_document_merchandise` (L425), `tbl_stock` (L478), `tbl_purchase_price_history` (L749) |

---

## 3. Existing API Endpoints

### Document Endpoints (`api/Document`)
| Method | Route | Handler | Purpose & Supplier Invoice Relevance |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/Document` | `Add` (`L988`) | Creates direct supplier invoice (`type = 3`, prefix `FF`), updates stock, ledger, balance, price history, and `Article.LastPurchasePriceTTC`. |
| `GET` | `/api/Document/{id}` | `GetInvoiceById` (`L2150`) | Fetches full invoice with lines, wood lengths, relationships, and enriched `payment_summary`. |
| `PUT` | `/api/Document/{id}` | **`Update` (`L2296`)** | **Existing update endpoint — NOT exposed in UI for supplier invoices.** Currently rejects `IsInvoiced == true` (`L2368`) and lacks accounting/RS/payment/receipt guards. |
| `PATCH` | `/api/Document/UpdateStatus/{id}` | `UpdateStatus` (`L3012`) | Updates `DocStatus` and optional `SupplierReference` only. |
| `DELETE` | `/api/Document/DeleteSoft/{id}` | `DeleteSoft` (`L1564`) | Soft-deletes document (`IsDeleted = true`), reverts stock, deletes ledger entry. Lacks payment/RS guards for supplier invoices. |
| `POST` | `/api/Document/createinvoice` | `CreateInvoice` (`L1761`) | Creates supplier invoice from 1+ `supplierReceipt` documents (`Parent = invoice, Child = receipt`). |
| `POST` | `/api/Document/{parentId}/convert` | `Convert` (`L2769`) | Converts a `supplierReceipt` into a `supplierInvoice` (`Parent = receipt, Child = invoice`, `bypassStockUpdate = true`). |
| `POST` | `/api/Document/{parentId}/credit-note` | `CreateCreditNote` (`L2932`) | Creates `supplierInvoiceReturn` (`type = 8`), links `Parent = invoice, Child = creditNote`, increments `parent.TotalCreditNotes`, recalculates `BillingStatus`. |
| `POST` | `/api/Document/search-purchases` | `SearchPurchases` (`L699`) | Paginated purchase search (defaults to `supplierInvoice`). |
| `GET` | `/api/Document/ParentsWithChildren` | `GetParentDocumentsWithChildren` (`L2254`) | Returns supplier invoices grouped with child receipts. |

### Related Endpoints
- **Payments (`api/Payments`):** `GET document/{documentId}`, `POST /api/Payments`, `PUT {id}`, `DELETE {id}`, `PATCH {paymentId}/link-invoice/{invoiceId}`, `POST {id}/reject`.
- **Holding Tax / RS (`api/HoldingTax`):** `POST apply-to-document/{documentId}`, `DELETE remove-from-document/{documentId}`, `GET all`.
- **Accounting (`api/Accounting`):** `GET balance/{counterpartId}`, `GET statement/{counterpartId}`, `POST resync-all`.
- **Profitability (`api/DeepSearch`):** `GET /api/DeepSearch/profit-margins?dateFrom=&dateTo=&month=&year=&costMethod=lastPrice|cmp`.

---

## 4. Database Relationships

All tables reside within each tenant's isolated PostgreSQL schema (`tenant_{slug}`).

```mermaid
erDiagram
    tbl_document ||--o{ tbl_document_merchandise : "has lines (documentid)"
    tbl_merchandise ||--o{ tbl_document_merchandise : "referenced by (merchandiseid)"
    tbl_article ||--o{ tbl_merchandise : "master catalog (articleid)"
    tbl_document_merchandise ||--o| tbl_quantity_mouvements : "wood dimensions"
    tbl_quantity_mouvements ||--o{ tbl_list_of_lengths : "piece lengths"
    tbl_document ||--o{ tbl_payments : "payments (documentid)"
    tbl_holding_tax ||--o{ tbl_document : "RS (holdingtaxid)"
    tbl_appvariable ||--o{ tbl_document : "stamp duty (taxeid)"
    tbl_counter_part ||--o{ tbl_document : "supplier (counterpartid)"
    tbl_counter_part ||--o{ tbl_account_ledger : "ledger entries"
    tbl_document ||--o{ tbl_document_document_relationship : "parent_document_id"
    tbl_document ||--o{ tbl_document_document_relationship : "child_document_id"
    tbl_document ||--o{ tbl_purchase_price_history : "iddocument"
    tbl_article ||--o{ tbl_purchase_price_history : "idarticle"
    tbl_merchandise ||--o{ tbl_stock : "stock by site (idmerchandise)"
```

### Persistence Breakdown
| Concept | Table & Columns | Snapshot vs. Reference |
| :--- | :--- | :--- |
| **Invoice Header** | `tbl_document` (`id`, `type=3`, `docnumber`, `supplierreference`, `creationdate`, `totalcostpriceht`, `totalcosttva`, `totalcostdiscount`, `totalcostpricettc`, `total_credit_notes`, `taxeid`, `withholdingtax`, `holdingtaxid`, `docstatus`, `billingstatus`, `isinvoiced`, `isdeleted`) | Snapshot of totals persisted on document save. |
| **Invoice Lines & Purchase Prices** | `tbl_document_merchandise` (`id`, `documentid`, `merchandiseid`, `quantity`, `unitprice_ht`, `cost_ht`, `discount_percentage`, `cost_discount_value`, `cost_net_ht`, `tva_value`, `cost_ttc`, `line_type`) | **Transactional snapshot** per line. `tbl_merchandise` itself stores **zero** price/cost columns. |
| **VAT Calculations** | `tbl_document_merchandise.tva_value` + `tbl_document.totalcosttva`; rate comes from `tbl_article.idtva` → `tbl_appvariable.value` | Snapshot per line & header. |
| **Payments** | `tbl_payments` (`id`, `documentid`, `customerid` [supplier ID], `amount`, `paymentdate`, `paymentmethod`, `isdeleted`) + `tbl_payment_instrument` (`bank_settlement_status`) | Independent of invoice lines; linked strictly to `tbl_document.id` (`documentid`). |
| **Financial Credits (Avoirs)** | Child `tbl_document` (`type = 8`, `supplierInvoiceReturn`) linked via `tbl_document_document_relationship` (`parent = invoice, child = creditNote`) + denormalized sum on `tbl_document.total_credit_notes` | Linked to invoice header; total TTC is cached in `parent.total_credit_notes`. |
| **Withholding Tax (RS)** | `tbl_holding_tax` (`Id`, `TaxPercentage`, `TaxValue`, `NewAmountDocValue`, `isSigned`, `Reference`) referenced by `tbl_document.holdingtaxid` + separate `"RS"` row in `tbl_account_ledger` | **Fixed snapshot** (`TaxValue` & `NewAmountDocValue` are NOT auto-recalculated when invoice TTC changes). |
| **Merchandise Returns** | Child `tbl_document` (`type = 12`, `supplierMerchandiseReturn`) linked via `tbl_document_document_relationship` (`parent = invoice, child = return`), reverses stock and updates `parent.total_credit_notes` | Linked to invoice header + stock movements. |
| **Goods Receipts (BR)** | `tbl_document` (`type = 2`, `supplierReceipt`) linked via `tbl_document_document_relationship` (`Parent = invoice, Child = receipt` via `CreateInvoice`; or `Parent = receipt, Child = invoice` via `Convert`) | Two-direction relationship depending on creation path. Direct invoices have **no** receipt link. |
| **Article Last Purchase Price & History** | `tbl_article.lastpurchaseprice_ttc` & `tbl_purchase_price_history` (`idarticle`, `iddocument`, `pricevalue` [HT], `transactiondate`) | Updated by `RecordPriceHistory(doc)` on `Add` and `Update`. |
| **Supplier Ledger** | `tbl_account_ledger` (`counterpartid`, `type='supplierInvoice'`, `relatedid=doc.Id`, `credit=TotalCostNetTTCDoc`, `debit=0`) | Replaced on `Update` via `DeleteLedgerEntryAsync` + `AddLedgerEntryAsync`. |

---

## 5. Purchase-Cost Calculation Flow

When a **direct supplier invoice** is created (`POST /api/Document`) or updated (`PUT /api/Document/{id}`):

1. **Line-Level Persistence (`tbl_document_merchandise`):**
   - Frontend computes per-line `cost_ht`, `cost_discount_value`, `cost_net_ht`, `tva_value`, `cost_ttc` from `unit_price_ht`, `quantity`, `discount_percentage`, and `tva_percentage`.
   - Backend persists these values verbatim onto `tbl_document_merchandise` (**defect:** no server-side recalculation).
2. **Transactional Price History & Article Master Update (`RecordPriceHistory`, [`DocumentController.cs:3107-3196`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L3107-L3196)):**
   - Skips only if `doc` is a child of a `supplierReceipt` (`r.ChildDocumentId == doc.Id && r.ParentDocument.Type == supplierReceipt`). Direct supplier invoices proceed.
   - Deletes existing `tbl_purchase_price_history` rows for `doc.Id` and inserts new rows with `PriceValue = dm.UnitPriceHT`.
   - Sets `article.LastPurchasePriceTTC = (double)(dm.CostTTC / dm.Quantity)` for each `LineType.Merchandise` line.
   - **Edge-case defect in `RecordPriceHistory`:**
     - If an edited invoice is **older** than another purchase for the same article, `RecordPriceHistory` still overwrites `Article.LastPurchasePriceTTC` with the older invoice's price.
     - If an article line is **removed** from the invoice during edit, `Article.LastPurchasePriceTTC` is not rolled back to the previous purchase price.
3. **Stock Valuation & Cost Consumers:**
   - **Profitability Dashboard (`DeepSearchController.GetProfitMargins`):** Reads **directly from `tbl_document_merchandise`** (`supplierReceipt` + unlinked `supplierInvoice`).
   - **Stock Valuation (`StockService.cs:1810-1895`):** Reads directly from `tbl_document_merchandise` (`supplierReceipt` + unlinked `supplierInvoice`).
   - **Unsold Merchandise Valuation (`AnalyticsService.cs:580-653`):** Reads `tbl_document_merchandise` first (`LastPurchaseDoc`), falling back to `Article.LastPurchasePriceTTC / (1 + TVA)`.
   - **Profitability Excel Report (`ReportService.cs:98-164`):** Reads `Article.LastPurchasePriceTTC / 1.19`.
   - **Production Cost Defaults (`ProductionRepository.cs:195,335,521`):** Reads `Article.LastPurchasePriceTTC`.

---

## 6. Profitability Calculation Flow

The profitability dashboard in Élancé ([`analytics/page.tsx:828-895`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/analytics/page.tsx#L828-L895) and [`sales/deep-search/page.tsx:1284+`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/sales/deep-search/page.tsx#L1284)) calls **`GET /api/DeepSearch/profit-margins`** ([`DeepSearchController.cs:430-628`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DeepSearchController.cs#L430-L628)):

```text
[1] Sales Lines (date-filtered)
    tbl_document_merchandise WHERE Document.Type IN (customerInvoice, uninvoiced customerDeliveryNote)
    AND !Document.IsDeleted AND LineType == Merchandise
    → Grouped by Merchandise.ArticleId

[2] Purchase Lines (ALL-TIME, no date filter)
    tbl_document_merchandise WHERE Document.Type IN (supplierReceipt, supplierInvoice)
    AND !Document.IsDeleted AND LineType == Merchandise
    AND NOT (supplierInvoice linked as Parent to a supplierReceipt)
    → Grouped by Merchandise.ArticleId

[3] Per-Article Calculations:
    - Selling Price HT Net:
        unitNetSell = UnitPriceHT * (1 - effectiveDiscount% / 100)
        TotalSalesHTNet = SUM(unitNetSell * Quantity)
        AverageSellingPriceHTNet = TotalSalesHTNet / QuantitySold

    - Purchase Cost HT Net (per costMethod):
        * "lastPrice" (DEFAULT):
            latest = PurchaseLines.OrderByDescending(Document.CreationDate).First()
            unitPurchaseCostHT = (latest.CostNetHT > 0 ? latest.CostNetHT : latest.UnitPriceHT * (1 - latest.DiscountPercentage/100) * latest.Quantity) / latest.Quantity
        * "cmp" (Weighted Average):
            unitPurchaseCostHT = SUM(lineNetCostHT) / SUM(line.Quantity)
        TotalPurchaseCostHTNet = unitPurchaseCostHT * QuantitySold

    - Margin per Article:
        MarginHT = Round(TotalSalesHTNet - TotalPurchaseCostHTNet, 3)
        MarginPercentage = TotalSalesHTNet > 0 ? Round((MarginHT / TotalSalesHTNet) * 100, 2) : 0

[4] Global Totals:
    TotalSalesHTNet = SUM(items.TotalSalesHTNet)
    TotalPurchaseCostHTNet = SUM(items.TotalPurchaseCostHTNet)
    TotalMarginHT = Round(TotalSalesHTNet - TotalPurchaseCostHTNet, 3)
    GlobalMarginPercentage = TotalSalesHTNet > 0 ? Round((TotalMarginHT / TotalSalesHTNet) * 100, 2) : 0
```

### Root Cause of the Negative Margin & Verification of Fix
- **Exact Responsible Data Source:** `tbl_document_merchandise.cost_net_ht` (and `unitprice_ht`) on `FF-26-003`. Because `FF-26-003` is a direct `supplierInvoice` with no linked `supplierReceipt` and is dated `09/12/2026` (latest purchase), `GetProfitMargins` selects `FF-26-003`'s inflated line cost as `unitPurchaseCostHT` under `lastPrice` (and heavily skews `cmp`), causing `TotalPurchaseCostHTNet >> TotalSalesHTNet` and producing a negative `MarginHT` and negative `GlobalMarginPercentage`.
- **Will modifying `FF-26-003` correct the profitability dashboard?** **YES — immediately upon recalculation**, provided:
  1. `tbl_document_merchandise` lines (`UnitPriceHT`, `CostHT`, `CostNetHT`, `TvaValue`, `CostTTC`) are updated (header-only updates have zero effect on profitability).
  2. `RecordPriceHistory` updates `tbl_purchase_price_history` and recomputes `tbl_article.lastpurchaseprice_ttc` (fixing the Excel profitability report as well).
  3. Frontend `useUpdateDocument` invalidates `['profit-margins']`, `['analytics']`, and `['articles']` in addition to `['documents']` and `['stocks']`.

*(Note: `AnalyticsService.GetMonthlyRevenueAsync` at [`AnalyticsService.cs:181`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/AnalyticsService.cs#L181) uses a static `revenue * 0.25m` estimate and is unaffected by purchase prices.)*

---

## 7. Risks and Accounting Implications

### 7.1 Payment & Balance Integrity
- **How Paid & Remaining Amounts Are Calculated** ([`DocumentPaymentSummaryService.cs:354-380`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/DocumentPaymentSummaryService.cs#L354-L380)):
  - `NetPayable = Round3(TotalCostNetTTCDoc - (WithHoldingTax ? HoldingTaxes.TaxValue : 0) - TotalCreditNotes)`
  - `ValidPaid = SUM(tbl_payments.amount WHERE documentid = doc.Id AND !isdeleted AND instrument.bank_settlement_status != 'BOUNCED')`
  - `RemainingBalance = MAX(0, Round3(NetPayable - ValidPaid))`
- **Payments are independent of invoice lines:** `tbl_payments` references only `documentid` and `customerid` (supplier ID). Changing invoice line prices does **not** corrupt payment rows, **provided**:
  - `NewNetPayable >= ValidPaid` (otherwise the supplier is overpaid and `RemainingBalance` clamps to `0` while silently hiding an overpayment discrepancy in the ledger!).
  - `CounterPartId` (supplier) is **not** changed when payments exist (otherwise `tbl_payments.customerid` would point to the old supplier while the invoice points to a new supplier).
  - `BillingStatus` is recalculated via `RecalculateParentBillingStatusAsync(doc)` ([`DocumentController.cs:2988-3008`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L2988-L3008)) — currently **missing** from `Update`!
- **Ledger & Supplier Balance Synchronization:** `DocumentController.Update` ([`L2677-L2687`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L2677-L2687), [`L2712`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L2712)) already deletes the old `AccountLedgers` row for `(doc.Id, "supplierInvoice")`, inserts a new Credit row with the updated `TotalCostNetTTCDoc`, and calls `_balanceService.UpdateSupplierBalanceAsync(...)`. This keeps the supplier statement and balance mathematically consistent.

### 7.2 High-Risk Dependencies
| Dependency | Risk if Invoice Is Modified |
| :--- | :--- |
| **Withholding Tax (RS)** | `tbl_holding_tax.TaxValue` and `NewAmountDocValue` are fixed snapshots, and a separate `"RS"` Debit entry exists in `tbl_account_ledger` (plus potential signed/TEJ-declared certificate `isSigned = true`). Changing TTC invalidates the RS base and certificate. |
| **Financial Credits (`supplierInvoiceReturn`)** | `parent.TotalCreditNotes` is a cached sum of child credit note TTCs; reducing invoice TTC could make `TotalCreditNotes + ValidPaid > TotalCostNetTTCDoc` or invalidate the credit note's referenced amounts. |
| **Merchandise Returns (`supplierMerchandiseReturn`)** | Child return documents reference returned quantities/prices from the invoice and reverse stock; editing the parent invoice creates quantity/price divergence and stock inconsistencies. |
| **Goods Receipts (`supplierReceipt`)** | Linked invoices do not move stock (`impactsStock = false`). Editing prices/quantities on a receipt-linked invoice causes the invoice to diverge from the underlying `supplierReceipt` lines (which are used by `GetProfitMargins` for cost calculation instead of the linked invoice!). |
| **Direct Invoice Stock Reversal** | `Update` calls `revertStockByMerchandises` (`bypassNegativeCheck: true`) then `updateStockByMerchandises`. If quantities are reduced on items already sold, stock can silently go negative even when `AllowNegativStock = false`. |
| **Client-Trusted Totals** | `Update` currently persists `dto.total_ht_net_doc`, `dto.total_net_ttc`, `dto.total_tva_doc`, `dto.total_discount_doc`, and line totals without server-side recalculation. |
| **Missing Header Fields in `Update`** | `Update` currently ignores `CreationDate`, `TaxeId` (stamp duty), `Currency`, and `ExchangeRate`. |
| **Duplicate `SupplierReference`** | `Add` checks uniqueness of `SupplierReference` per `DocumentTypes`, but `Update` does not. |
| **Missing Backend RBAC** | `DocumentController.Update` checks `[Authorize]` only; any authenticated user could call `PUT /api/Document/{id}` without `purchases.canUpdate`. |

### 7.3 Business Rules Evaluation Matrix (7 Scenarios)

| # | Scenario | Permission | Classification | Rationale & Conditions |
| :-: | :--- | :--- | :---: | :--- |
| **1** | **Unpaid direct supplier invoice** (no RS, no credits, no receipts, no returns) | **ALLOW (Full Edit)** | **SAFE** | No downstream financial or stock dependents. Validate server-side totals, `SupplierReference` uniqueness, and stock non-negativity if quantities decrease. |
| **2** | **Partially paid direct supplier invoice** (no RS, no credits, no receipts, no returns) | **ALLOW WITH RESTRICTIONS** | **CONDITIONALLY SAFE** | Allow editing prices, discounts, tax/stamp, and lines **only if**: (a) `CounterPartId` (supplier) is locked; (b) `NewNetPayable >= ValidPaid`; (c) `BillingStatus` is recalculated (`PartiallyBilled` or `Billed` if `NewNetPayable == ValidPaid`); (d) if quantities change, enforce stock non-negativity check (recommended: restrict to price/discount/metadata or warn on quantity change). |
| **3** | **Fully paid supplier invoice** (`ValidPaid >= NetPayable - 0.005`) | **BLOCK** | **UNSAFE** | Settlement is closed. Reducing TTC creates an overpayment; increasing TTC re-opens a closed payable without treasury traceability. Require deleting/adjusting payments or issuing a credit note / complementary invoice. |
| **4** | **Invoice with financial credits (`supplierInvoiceReturn` / `TotalCreditNotes > 0`)** | **BLOCK** | **UNSAFE** | Linked credit notes are legally/financially anchored to the original invoice totals. Require soft-deleting the credit note first (if unpaid) or issuing an adjusting credit note. |
| **5** | **Invoice with withholding tax (RS)** (`WithHoldingTax == true` or `HoldingTaxId != null`) | **BLOCK** | **UNSAFE** | RS `TaxValue`, `NewAmountDocValue`, `"RS"` ledger entry, and potentially signed/TEJ-exported fiscal certificate (`isSigned`) depend on invoice TTC. User must remove RS first (if unsigned & undeclared) before editing, then re-apply RS. |
| **6** | **Invoice linked to goods receipts (`supplierReceipt`)** | **BLOCK** | **UNSAFE** | Source of truth for quantities and purchase costs (in `GetProfitMargins`) is the `supplierReceipt`, not the invoice. Editing the invoice alone would NOT fix profitability and would desynchronize invoice vs. receipt totals. Must edit the receipt (after unlinking/deleting invoice) or issue a credit note. |
| **7** | **Invoice associated with merchandise returns (`supplierMerchandiseReturn`)** | **BLOCK** | **UNSAFE** | Returned stock quantities and credit values depend on original invoice lines. Editing would corrupt return traceability and inventory reconciliation. |

---

## 8. Proposed Frontend Implementation

1. **Create Edit Route:**
   - Add `elance-app.ui/src/app/purchases/invoice/[id]/edit/page.tsx` (or refactor shared form logic from [`purchases/invoice/new/page.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/purchases/invoice/new/page.tsx) into a reusable `src/components/purchases/supplier-invoice-form.tsx` accepting `editDocumentId?: number`, mirroring [`SupplierReturnForm`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/purchases/supplier-return-form.tsx)).
2. **Hydration & Restriction Banner (Edit Mode):**
   - Guard route with `hasPermission('purchases', 'canUpdate')`.
   - Load invoice via `useDocumentById(invoiceId)` (`GET /api/Document/{id}`).
   - Check eligibility flags (ideally returned by backend or derived from DTO: `payment_summary`, `withholdingtax`, `total_credit_notes`, linked receipts/returns):
     - If blocked (Fully Paid, RS applied, Credit Note exists, Receipt-linked, or Merchandise Return exists), display a clear French explanation banner and disable submission (or redirect with toast).
     - If **Partially Paid** (`total_paid > 0`):
       - Display an amber accounting notice showing `Déjà réglé : X DT` and `Nouveau reste à payer : Y DT`.
       - **Lock** the Supplier (`selectedSupplier`) selector and `docnumber`.
       - Optionally lock Sales Site and display a real-time validation error if `newTotalTTC < total_paid`.
       - Show a confirmation dialog summarizing old vs. new HT/TVA/TTC and remaining balance before submitting.
3. **Wire Edit Action in Purchases Hub:**
   - In [`elance-app.ui/src/app/purchases/page.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/purchases/page.tsx#L1790-L1904), add a `"Modifier"` menu item for `activeTab === 'invoice'` gated by `hasPermission('purchases', 'canUpdate')`, disabled with a tooltip explaining why when the invoice is fully paid, has RS, has credit notes, is linked to a BR, or has returns.
4. **React Query Cache Invalidation:**
   - Update [`useUpdateDocument`](file:///home/ubuntu/acya-app/elance-app.ui/src/hooks/use-documents.ts#L171-L188) to also invalidate `['profit-margins']`, `['analytics']`, `['articles']`, and `['payments']` so the profitability dashboard and article purchase prices refresh immediately.

---

## 9. Proposed Backend Implementation

Harden [`DocumentController.Update`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L2296-L2767) (and extract supplier-invoice validation/recalculation into a dedicated service method, e.g., `ISupplierInvoiceUpdateService` or within `InvoicingService` per Clean Architecture guidelines):

1. **Fix `IsInvoiced` Guard (`L2368`):**
   - Restrict `if (doc.IsInvoiced || doc.InvoicingStatus != InvoicingStatus.NotInvoiced)` to **source documents only** (`supplierReceipt`, `customerDeliveryNote`, `supplierOrder`, `customerOrder`), **not** `supplierInvoice` or `customerInvoice`.
   - Also fix `new/page.tsx:753` (or backend `Add`) so newly created unpaid supplier invoices initialize `BillingStatus = BillingStatus.NotBilled` consistently.
2. **Add Backend Permission Check:**
   - Enforce `purchases.canUpdate` (for supplier documents) from authenticated user permissions, not just `[Authorize]`.
3. **Add Supplier Invoice Eligibility Guards (inside the DB transaction):**
   - Load `doc` with `HoldingTaxes`, `Taxes`, `ParentDocuments`, `ChildDocuments`.
   - Reject (`409 Conflict` with structured `{ code, message }`) if `doc.Type == DocumentTypes.supplierInvoice` and ANY of the following hold:
     - `doc.IsDeleted || doc.DocStatus == DocStatus.Deleted` → `DOCUMENT_DELETED`
     - Linked to any non-deleted `supplierReceipt` (either direction in `DocumentDocumentRelationships`) → `SUPPLIER_INVOICE_LINKED_TO_RECEIPT`
     - Linked to any non-deleted `supplierInvoiceReturn` or `doc.TotalCreditNotes > 0` → `SUPPLIER_INVOICE_HAS_CREDIT_NOTES`
     - Linked to any non-deleted `supplierMerchandiseReturn` → `SUPPLIER_INVOICE_HAS_RETURNS`
     - `doc.WithHoldingTax || doc.HoldingTaxId != null` → `SUPPLIER_INVOICE_HAS_HOLDING_TAX`
   - Compute `validPaid` from `tbl_payments` (`!IsDeleted && BankSettlementStatus != "BOUNCED"`):
     - Compute current `netPayable = DocumentPaymentSummaryService.ComputeNetPayable(...)`.
     - If `validPaid >= netPayable - 0.005m` (fully paid) → reject with `SUPPLIER_INVOICE_FULLY_PAID`.
     - If `validPaid > 0.001m` (partially paid):
       - Reject if `dto.counterpart?.id != doc.CounterPartId` → `SUPPLIER_CHANGE_FORBIDDEN_WITH_PAYMENTS`.
       - After server-side recalculation of `newTotalTTC`, reject if `newTotalTTC < validPaid - 0.005m` → `NEW_TOTAL_BELOW_PAID_AMOUNT`.
4. **Server-Side Totals & Line Recalculation:**
   - Recompute each line's `CostHT`, `CostDiscountValue`, `CostNetHT`, `TvaValue`, and `CostTTC` server-side from `Quantity`, `UnitPriceHT`, `DiscountPercentage`, and the authoritative TVA rate (`Article.Tva` / `19%` for `TransportFee`), rounded to 3 decimals (`MidpointRounding.AwayFromZero`).
   - Recompute header `TotalCostHTNetDoc`, `TotalCostDiscountDoc`, `TotalCostTvaDoc`, and `TotalCostNetTTCDoc` (including `TaxeId` stamp duty amount from `AppVariables`).
5. **Persist Missing Header Fields & Validate Uniqueness:**
   - Validate `SupplierReference` uniqueness for `doc.Type` excluding `doc.Id`.
   - Persist `doc.TaxeId` (stamp duty), `doc.CreationDate` (if edited and valid), `doc.Currency`, and `doc.ExchangeRate`.
6. **Smart Stock Handling (Zero-Delta Skip + Negative-Stock Protection):**
   - Compare old vs. new `(MerchandiseId, Quantity, SalesSiteId)` and `ListOfLengths`:
     - If **unchanged** (price/discount/header-only edit, as in `FF-26-003`), **skip** `revertStockByMerchandises` and `updateStockByMerchandises` entirely!
     - If quantities or merchandises changed on a direct invoice, validate that the net delta will not cause negative stock for any merchandise with `AllowNegativStock == false` before committing.
7. **Recalculate `BillingStatus`:**
   - Call `await RecalculateParentBillingStatusAsync(doc)` before `SaveChangesAsync()` so `tbl_document.billingstatus` stays in sync (`NotBilled` / `PartiallyBilled` / `Billed`).
8. **Fix `RecordPriceHistory(doc)` for `Article.LastPurchasePriceTTC`:**
   - Collect all affected `ArticleId`s (union of old lines and new lines).
   - After replacing `PurchasePriceHistories` for `doc.Id`, for each affected `ArticleId`, query the **chronologically latest** non-deleted `supplierReceipt` or unlinked `supplierInvoice` line and set `article.LastPurchasePriceTTC = latest.CostTTC / latest.Quantity` (never blindly overwriting with an older invoice's price).
9. **Audit Logging:**
   - In addition to `AuditTrailInterceptor` row-level logs, emit a structured summary audit entry via `IAuditService` recording `OldTotalTTC → NewTotalTTC`, `OldTotalHT → NewTotalHT`, `ValidPaid`, and `UpdatedById`.

---

## 10. Required Database Changes

**None.** No new tables, columns, or SQL migrations are required.

All required structures already exist in [`full_migration.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/FullDb_Migration/full_migration.sql):
- `tbl_document` (totals, `taxeid`, `withholdingtax`, `holdingtaxid`, `total_credit_notes`, `billingstatus`, `docstatus`, `currency`, `exchange_rate`)
- `tbl_document_merchandise` (line unit prices, discounts, net HT, TVA, TTC)
- `tbl_payments` & `tbl_payment_instrument` (independent payment tracking & bounce status)
- `tbl_account_ledger` (supplier debit/credit entries)
- `tbl_purchase_price_history` & `tbl_article.lastpurchaseprice_ttc`
- `tbl_document_document_relationship` (receipts, credit notes, returns)
- `"AuditLogs"` (automatic EF Core audit trail)

---

## 11. Recommended Validation Rules

1. **Authorization:** User must hold `purchases.canUpdate` permission within the active tenant (`X-Tenant-Slug`).
2. **Document Type & State:** Document must exist in the active tenant schema, not be soft-deleted (`!IsDeleted`), and match route `id == dto.id`.
3. **Immutability Locks (HTTP `409 Conflict`):**
   - Reject if linked to `supplierReceipt` (either relationship direction).
   - Reject if linked to `supplierInvoiceReturn` or `TotalCreditNotes > 0`.
   - Reject if linked to `supplierMerchandiseReturn`.
   - Reject if `WithHoldingTax == true` or `HoldingTaxId != null`.
   - Reject if fully paid (`validPaid >= currentNetPayable - 0.005m`).
4. **Partial Payment Constraints (HTTP `400` / `409`):**
   - Supplier (`CounterPartId`) cannot be changed when `validPaid > 0`.
   - Recalculated `newTotalTTC` must satisfy `newTotalTTC >= validPaid - 0.005m`.
5. **Line & Pricing Constraints (HTTP `400`):**
   - At least 1 line item required.
   - No `ArticleType.Service` articles on supplier documents.
   - `Quantity > 0`, `UnitPriceHT >= 0`, `0 <= DiscountPercentage <= 100`.
   - Wood articles (non-`BB` subcategory) must have a non-empty `PackageReference` and valid `ListOfLengths`.
   - `SupplierReference` must be non-empty and unique among active `supplierInvoice` documents (excluding `doc.Id`).
6. **Stock Safety:** If quantities are reduced on a direct invoice, resulting stock at `SalesSiteId` must be $\ge 0$ for any merchandise where `AllowNegativStock == false`.

---

## 12. Test Scenarios

### Backend Unit & Integration Tests (`ms.webapp.api.acya.tests`)
1. **Unpaid direct supplier invoice price update:** Updates `tbl_document`, `tbl_document_merchandise`, `tbl_account_ledger`, `tbl_purchase_price_history`, `tbl_article.lastpurchaseprice_ttc`, and supplier balance; `GetProfitMargins` reflects the new purchase cost immediately; stock unchanged when quantities unchanged.
2. **Partially paid direct supplier invoice (`FF-26-003` scenario):**
   - Case A (`NewTotalTTC > ValidPaid`): Succeeds; `ValidPaid` unchanged; `RemainingBalance = NewTotalTTC - ValidPaid`; `BillingStatus = PartiallyBilled`; ledger Credit updated to `NewTotalTTC`; profitability margin flips from negative to positive.
   - Case B (`NewTotalTTC == ValidPaid`): Succeeds; `BillingStatus` transitions to `Billed` (`Paid`); `RemainingBalance = 0`.
   - Case C (`NewTotalTTC < ValidPaid`): Rejected with `409 NEW_TOTAL_BELOW_PAID_AMOUNT`; DB rolled back completely.
   - Case D (Attempt to change `CounterPartId` while partially paid): Rejected with `409 SUPPLIER_CHANGE_FORBIDDEN_WITH_PAYMENTS`.
3. **Blocked scenarios (all return `409 Conflict` with rollback):**
   - Fully paid supplier invoice.
   - Supplier invoice with RS (`WithHoldingTax = true`).
   - Supplier invoice with financial credit note (`supplierInvoiceReturn` / `TotalCreditNotes > 0`).
   - Supplier invoice linked to `supplierReceipt` (both `Parent=Invoice` and `Parent=Receipt` directions).
   - Supplier invoice linked to `supplierMerchandiseReturn`.
4. **Price history chronology test:** Updating an *older* supplier invoice does NOT overwrite `Article.LastPurchasePriceTTC` from a *newer* supplier invoice/receipt. Removing an article line restores `Article.LastPurchasePriceTTC` from the previous latest purchase.
5. **Server-side math tamper test:** Tampered client `total_net_ttc` is ignored; server recalculates authoritative HT, TVA, stamp, and TTC.
6. **Stock delta protection test:** Reducing quantity on a direct invoice whose stock was already sold is blocked when `AllowNegativStock == false`.
7. **Multi-tenant isolation test:** Updating an invoice ID belonging to `tenant_socobois` cannot be triggered or read from another tenant schema.

### Frontend / E2E Verification
8. Edit button visible in `/purchases` (Factures tab) only for users with `purchases.canUpdate`, disabled with tooltip for blocked invoices.
9. Navigating to `/purchases/invoice/[id]/edit` hydrates all lines, wood lengths, stamp tax, and shows the partial-payment banner with locked supplier.
10. After saving, navigating to `/analytics` and `/sales/deep-search` (Marges tab) immediately displays corrected purchase costs and positive margins without manual reload.

---

## 13. Explicit Assessment of `FF-26-003` (`socobois`)

| Attribute | Observed Value | Eligibility Check |
| :--- | :--- | :--- |
| Invoice Number | `FF-26-003` | Direct `supplierInvoice` (`type = 3`) |
| Supplier | `FOUNDF_2` | Locked during edit |
| Date | `09/12/2026` | Latest purchase date (directly drives `lastPrice` profitability) |
| Total HT / Total TTC | `101,228.746 DT` / `120,463.208 DT` | `101,228.746 × 1.19 + 1.000 DT timbre = 120,463.208 DT` |
| Paid / Remaining | `12,500.000 DT` / `107,963.208 DT` | **Partially Paid** (`120,463.208 - 12,500.000 = 107,963.208` → confirms `RS = 0` and `TotalCreditNotes = 0`) |
| Goods Receipt | None | Direct invoice — **eligible** (and is the exact cost source read by `GetProfitMargins`) |
| Status | `Validated` | Created with `isinvoiced: true` in DB (requires the `L2368` guard fix) |

### Verdict for `FF-26-003`
- **Can `FF-26-003` safely be corrected through the proposed implementation?** **YES**, under one strict condition:
  - **Condition:** The corrected `Total TTC` of `FF-26-003` must be **$\ge 12,500.000\text{ DT}$** (the amount already paid to `FOUNDF_2`).
  - **What will happen upon saving the corrected purchase price on `FF-26-003`:**
    1. `tbl_document_merchandise` lines will store the corrected `UnitPriceHT`, `CostHT`, `CostNetHT`, `TvaValue`, and `CostTTC`.
    2. `tbl_document` header totals (`TotalCostHTNetDoc`, `TotalCostTvaDoc`, `TotalCostNetTTCDoc`) will update to the corrected values.
    3. `tbl_payments` (`12,500.000 DT`) will remain untouched; `RemainingBalance` will automatically become `NewTotalTTC - 12,500.000 DT` (and `BillingStatus` will remain `PartiallyBilled`, or become `Billed` if `NewTotalTTC == 12,500.000 DT`).
    4. `tbl_account_ledger` Credit entry for `FF-26-003` and `FOUNDF_2`'s supplier balance will automatically update to the corrected payable.
    5. `tbl_stock` will **not** be disturbed (quantities unchanged → zero stock delta).
    6. `tbl_purchase_price_history` and `tbl_article.lastpurchaseprice_ttc` will update to the corrected purchase price.
    7. **Profitability Dashboard (`GET /api/DeepSearch/profit-margins`)** will immediately recalculate using `FF-26-003`'s corrected `CostNetHT / Quantity`, eliminating the negative margin distortion.
  - **Fallback if the corrected `Total TTC` is `< 12,500.000 DT`:** The proposed guard will safely block the edit. In that scenario, the accountant must either reduce/delete the `12,500.000 DT` payment first (to match the real invoice total) or issue a Supplier Credit Note (`Avoir Fournisseur`) for the overpayment difference.

---

## Final Recommendation

### **READY WITH RESTRICTIONS**

The existing ACYA Élancé architecture already contains the database schema, ledger synchronization, payment summary engine, price-history pipeline, and `PUT /api/Document/{id}` endpoint required to support supplier invoice modification with **zero database migrations**.

However, implementation **must not** merely expose the existing `PUT /api/Document/{id}` endpoint in the UI. It must proceed under the following mandatory restrictions:
1. Fix the `IsInvoiced` guard in `DocumentController.Update` so it applies only to source documents (`supplierReceipt`, `customerDeliveryNote`, orders), not invoices.
2. Enforce the 7-scenario accounting guard matrix server-side (blocking fully paid, RS-bearing, credit-noted, receipt-linked, and returned invoices; enforcing `NewNetPayable >= ValidPaid` and locked supplier on partially paid invoices).
3. Add server-side line/header total recalculation, `RecalculateParentBillingStatusAsync`, `TaxeId`/`CreationDate` persistence, chronological `Article.LastPurchasePriceTTC` recalculation, zero-delta stock skip / negative-stock protection, and backend `purchases.canUpdate` authorization.
4. Build the restricted `/purchases/invoice/[id]/edit` UI with clear partial-payment indicators and invalidate `['profit-margins']`, `['analytics']`, and `['articles']` on mutation success.
