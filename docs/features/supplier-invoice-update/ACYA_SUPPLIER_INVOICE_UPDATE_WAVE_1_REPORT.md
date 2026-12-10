# ACYA — Supplier Invoice Update
## Implementation Wave 1 Report — Backend Hardening

- **Date (UTC):** `2026-12-10`
- **Scope:** Backend hardening of `PUT /api/Document/{id}` (Wave 1 only — zero frontend changes, zero database migrations, zero production deployment)
- **Reference Investigation:** [ACYA_SUPPLIER_INVOICE_UPDATE_INVESTIGATION.md](./ACYA_SUPPLIER_INVOICE_UPDATE_INVESTIGATION.md)
- **Test Tenant / Reference Invoice:** `socobois` / `FF-26-003`
- **Status:** **COMPLETE & VALIDATED (62/62 Backend Tests Passing)**

---

## 1. Phase 0 — Preflight Discrepancies & Resolutions

During preflight inspection before coding, four architectural details were refined compared to the initial investigation:

1. **Reusable Monetary Engine Found:** [`InvoiceCalculationEngine`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoiceCalculationEngine.cs#L12-L106) already exists with authoritative 3-decimal Tunisian millime fixed-point `decimal` arithmetic (`MidpointRounding.AwayFromZero`). Wave 1 reuses it directly instead of duplicating calculation logic.
2. **Existing RBAC Infrastructure:** [`PermissionHandler`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/PermissionsHelper/PermissionHandler.cs#L24-L92) and [`AppPermissionsMap.Purchases.CanUpdate`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Permissions/UserPermissions.cs#L51) already exist. Because `PUT /api/Document/{id}` serves both sales and purchase documents, placing a controller-level `[Authorize(Policy = "Purchases.CanUpdate")]` attribute would break customer document edits. Instead, `"Purchases.CanUpdate"` was registered in [`IdentityServiceExtentions.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Extentions/IdentityServiceExtentions.cs#L64) and enforced conditionally inside `DocumentController.Update` for all supplier documents (checking the **persisted DB `doc.Type`** as well as `dto.type` to prevent type-spoofing).
3. **Transaction Atomicity Gap Fixed:** `BalanceService.UpdateSupplierBalanceAsync` was previously invoked *after* `transaction.CommitAsync()` in `DocumentController.Update`. It was moved **inside** the transaction boundary (since `BalanceService` shares the scoped `WoodAppContext`) so any balance persistence failure rolls back the entire update.
4. **Structured Audit Logging:** `IAuditService` is a log-query/retention service; row-level auditing is handled by `AuditTrailInterceptor`. Wave 1 additionally writes an explicit structured `AuditLog` record (`Action = "UpdateSupplierInvoice"`) inside the same transaction capturing before/after HT, discount, TVA, TTC, `BillingStatus`, `ValidPaid`, and `StockMutated`.

---

## 2. Implemented Changes

### Phase 1 — Backend Authorization & Tenant Isolation
- Registered `"Purchases.CanUpdate"` policy in [`IdentityServiceExtentions.cs:64`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Extentions/IdentityServiceExtentions.cs#L64).
- Added [`SupplierInvoiceUpdateService.ValidateTenantIsolation`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/SupplierInvoiceUpdateService.cs#L95-L125): verifies JWT `tenant_slug` claim matches active `TenantContext.Slug` / `WoodAppContext.SchemaName`; fails closed with HTTP `403` (`TENANT_MISMATCH`).
- Added [`SupplierInvoiceUpdateService.HasPurchasesUpdatePermissionAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/SupplierInvoiceUpdateService.cs#L131-L185): enforces `purchases.canUpdate` using JWT `"Permissions"` claim with `tbl_user_permissions` DB fallback, `SuperAdmin`/`Admin` alignment with `PermissionHandler`, and fail-closed default (`403 FORBIDDEN_PURCHASES_UPDATE`).
- Added anti-spoofing document type check (`400 DOCUMENT_TYPE_MISMATCH`) so callers cannot send `dto.type = customerInvoice` against an existing `supplierInvoice` ID.
- Injected optional `TenantContext? tenantContext = null` into [`DocumentController`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L35-L55) (preserving 100% constructor backward compatibility).

### Phase 2 — Supplier Invoice Eligibility Guards
- Fixed the `IsInvoiced` / `InvoicingStatus` guard in [`DocumentController.Update`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L2423-L2428) so it applies only to source documents (`supplierReceipt`, `customerDeliveryNote`, orders), unblocking direct supplier invoices created with `IsInvoiced = true` (such as `FF-26-003`).
- Implemented [`SupplierInvoiceUpdateService.ValidateEligibilityAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/SupplierInvoiceUpdateService.cs#L191-L327), returning HTTP `409 Conflict` with structured `{ code, message, details }`:
  - `SUPPLIER_INVOICE_DELETED` — deleted invoice (`IsDeleted` or `DocStatus.Deleted`).
  - `SUPPLIER_INVOICE_LINKED_TO_RECEIPT` — linked `supplierReceipt` in **both** relationship directions (`Parent=Invoice/Child=Receipt` and `Parent=Receipt/Child=Invoice`).
  - `SUPPLIER_INVOICE_HAS_CREDIT_NOTES` — linked `supplierInvoiceReturn` or `TotalCreditNotes > 0`.
  - `SUPPLIER_INVOICE_HAS_RETURNS` — linked `supplierMerchandiseReturn`.
  - `SUPPLIER_INVOICE_HAS_HOLDING_TAX` — `WithHoldingTax == true` or `HoldingTaxId != null`.
  - `SUPPLIER_INVOICE_FULLY_PAID` — `validPaid >= currentNetPayable - 0.005m`.
  - `SUPPLIER_CHANGE_FORBIDDEN_WITH_PAYMENTS` — attempting to change `CounterPartId` while `validPaid > 0`.
  - `NEW_TOTAL_BELOW_PAID_AMOUNT` — server-recalculated `newNetPayable < validPaid - 0.005m`.
  - `DUPLICATE_SUPPLIER_REFERENCE` (HTTP `400`) — duplicate `SupplierReference` across active supplier invoices.

### Phase 3 — Authoritative Server-Side Monetary Recalculation
- Implemented [`SupplierInvoiceUpdateService.RecalculateSupplierInvoiceAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/SupplierInvoiceUpdateService.cs#L334-L470):
  - Rejects empty line lists (`EMPTY_INVOICE_LINES`), non-positive quantities (`INVALID_LINE_QUANTITY`), negative unit prices (`INVALID_LINE_UNIT_PRICE`), and out-of-range discounts (`INVALID_LINE_DISCOUNT`).
  - Resolves authoritative TVA rates from DB `Article.TVAs` (and `19%` default for `LineType.TransportFee`) and fiscal stamp duty from `AppVariables` (`TaxeId`).
  - Recalculates `CostHT`, `CostDiscountValue`, `CostNetHT`, `TvaValue`, `CostTTC`, and header `TotalCostHTNetDoc`, `TotalCostDiscountDoc`, `TotalCostTvaDoc`, `TotalCostNetTTCDoc` via `InvoiceCalculationEngine.Calculate` (3-decimal precision, `MidpointRounding.AwayFromZero`).
  - Persists `TaxeId`, `CreationDate`, `Currency`, and `ExchangeRate` while completely ignoring client-submitted line/header totals.

### Phase 4 — Stock Integrity & Zero-Delta Optimization
- Implemented [`SupplierInvoiceUpdateService.EvaluateStockImpactAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/SupplierInvoiceUpdateService.cs#L476-L611):
  - Pre-resolves target merchandises and compares old vs. new `(SalesSiteId, MerchandiseId, Quantity, ListOfLengths)`.
  - When unchanged (price/discount/header-only edits such as `FF-26-003`), sets `SkipStockMutation = true`, skipping both `revertStockByMerchandises` and `updateStockByMerchandises` so `tbl_stock` is untouched.
  - When quantities/merchandises/site change, computes per-`(MerchandiseId, SalesSiteId)` net delta and checks `currentStock + netDelta >= 0` whenever `AllowNegativStock == false`, rejecting unsafe reductions with HTTP `409` (`INSUFFICIENT_STOCK_FOR_UPDATE`) before any stock mutation occurs.

### Phase 5 — Chronological Purchase Price History Hardening
- Hardened [`DocumentController.RecordPriceHistory`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L3369-L3475) and added [`SupplierInvoiceUpdateService.RecomputeArticleLastPurchasePricesAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/SupplierInvoiceUpdateService.cs#L618-L716):
  - Checks **both** relationship directions for linked `supplierReceipt` / `customerDeliveryNote` so receipt-linked invoices never record duplicate price history.
  - Collects the union of `previousArticleIds` (including removed lines) and current line `ArticleId`s.
  - Recomputes `Article.LastPurchasePriceTTC` chronologically (`CreationDate DESC, DocumentId DESC, Id DESC`) across all valid non-deleted `supplierReceipt` and unlinked `supplierInvoice` lines (excluding deleted/abandoned/rejected documents). Older invoice edits never overwrite newer purchase prices; removed lines revert to the previous valid purchase price (or `0` if none exist).

### Phase 6 — Atomic Financial Consistency
- Inside a single DB transaction in [`DocumentController.Update`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L2400-L2992):
  1. Updates invoice header & server-recalculated lines.
  2. Recalculates `BillingStatus` via `RecalculateParentBillingStatusAsync(doc)` (preserving existing payment records untouched).
  3. Replaces supplier ledger Credit entry (`DeleteLedgerEntryAsync` + `AddLedgerEntryAsync`).
  4. Conditionally updates stock only when `!SkipStockMutation`.
  5. Updates `PurchasePriceHistories` and chronologically recomputes `Article.LastPurchasePriceTTC`.
  6. Calls `BalanceService.UpdateSupplierBalanceAsync` **inside** the transaction before commit.
  7. Persists structured `AuditLog` (`Action = "UpdateSupplierInvoice"`).
  8. On any exception, rolls back the transaction, logs via `_logger`, and returns generic HTTP `500` (`INTERNAL_SERVER_ERROR`) without exposing raw SQL/internal error details.

---

## 3. Files Modified & Created

| Action | File | Summary |
| :--- | :--- | :--- |
| **Created** | [`Services/SupplierInvoiceUpdateService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/SupplierInvoiceUpdateService.cs) | Tenant isolation, RBAC check, eligibility guards, server-side recalculation, zero-delta & negative-stock checks, chronological `LastPurchasePriceTTC` recomputation. |
| **Modified** | [`Controllers/DocumentController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs) | Hardened `PUT /api/Document/{id}` (`Update`), fixed `IsInvoiced` guard for invoices, integrated Phases 1–6 atomically, hardened `RecordPriceHistory`, added optional `TenantContext` constructor parameter. |
| **Modified** | [`Extentions/IdentityServiceExtentions.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Extentions/IdentityServiceExtentions.cs) | Registered `"Purchases.CanUpdate"` authorization policy. |
| **Created** | [`tests/SupplierInvoiceUpdateWave1Tests.cs`](file:///home/ubuntu/acya-app/wood-app.api/tests/SupplierInvoiceUpdateWave1Tests.cs) | 20 automated xUnit tests covering all 19 required scenarios + deleted invoice rejection. |

---

## 4. Security & Accounting Protections

- **Authentication & RBAC:** Enforces JWT authentication (`[Authorize]`), server-side `purchases.canUpdate` check for all supplier documents, and anti-type-spoofing validation (`DOCUMENT_TYPE_MISMATCH`).
- **Multi-Tenant Isolation:** Validates JWT `tenant_slug` against active `TenantContext` / `WoodAppContext.SchemaName` (`403 TENANT_MISMATCH`); all EF Core queries remain strictly scoped to `WoodAppContext.SchemaName`.
- **Zero Client Trust:** All supplier invoice line and header monetary totals are recomputed server-side from authoritative DB `Article.TVAs` and `AppVariables` stamp values.
- **No Sensitive Error Leakage:** Unhandled exceptions return a generic French `INTERNAL_SERVER_ERROR` payload while logging full diagnostics server-side.
- **Accounting Integrity for `FF-26-003`:** Preserves the `12,500.000 DT` payment untouched, locks supplier `FOUNDF_2`, rejects any `NewNetPayable < 12,500.000 DT`, skips stock mutation on price-only edits, synchronizes ledger/balance/`BillingStatus`, updates `PurchasePriceHistories` and `Article.LastPurchasePriceTTC`, and records a structured `AuditLog`.

---

## 5. Test Results

### Wave 1 Suite (`SupplierInvoiceUpdateWave1Tests`)
Command: `dotnet test tests/ms.webapp.api.acya.tests.csproj --filter "FullyQualifiedName~SupplierInvoiceUpdateWave1Tests"`
- **Result:** **20 Passed, 0 Failed, 0 Skipped**

| # | Test Case | Status |
| :-: | :--- | :-: |
| 1 | `Test01_UnpaidDirectInvoiceModification_SucceedsAndUpdatesAllSubsystems` | PASS |
| 2 | `Test02_PartiallyPaidInvoice_FF26003_PreservesPaymentRecalculatesBillingAndFixesMargin` | PASS |
| 3 | `Test03_NewTtcBelowPaidAmount_Returns409Conflict` | PASS |
| 4 | `Test04_FullyPaidInvoice_Returns409Conflict` | PASS |
| 5 | `Test05_InvoiceWithHoldingTaxRS_Returns409Conflict` | PASS |
| 6 | `Test06_InvoiceWithCreditNote_Returns409Conflict` | PASS |
| 7a | `Test07_InvoiceLinkedToGoodsReceipt_BothDirections_Returns409Conflict(True)` | PASS |
| 7b | `Test07_InvoiceLinkedToGoodsReceipt_BothDirections_Returns409Conflict(False)` | PASS |
| 8 | `Test08_InvoiceWithMerchandiseReturn_Returns409Conflict` | PASS |
| 9 | `Test09_SupplierChangeWithExistingPayments_Returns409Conflict` | PASS |
| 10–11 | `Test10_11_ServerSideMonetaryRecalculation_IgnoresTamperedFrontendTotals` | PASS |
| 12 | `Test12_ZeroStockDelta_PriceOnlyModification_SkipsStockMutation` | PASS |
| 13 | `Test13_NegativeStockProtection_BlocksUnsafeQuantityReduction` | PASS |
| 14 | `Test14_ChronologicalPurchasePrice_OlderInvoiceDoesNotOverwriteNewerPrice` | PASS |
| 15 | `Test15_RemovedInvoiceLine_RecomputesLastPurchasePriceForRemovedArticle` | PASS |
| 16 | `Test16_LedgerAndSupplierBalanceConsistency` | PASS |
| 17 | `Test17_FailureInsideTransaction_Returns500GenericAndDoesNotLeakInternalError` | PASS |
| 18 | `Test18_TenantIsolation_CrossTenantJwtRejectedWith403` | PASS |
| 19 | `Test19_BackendRbacEnforcement_RequiresPurchasesCanUpdate` | PASS |
| 20 | `Test20_DeletedInvoice_Returns409Conflict` | PASS |

### Regression Suites Verified
Command: `dotnet test tests/ms.webapp.api.acya.tests.csproj --filter "FullyQualifiedName~SupplierInvoiceUpdateWave1Tests|FullyQualifiedName~InvoicingFoundationTests|FullyQualifiedName~DeliveryNotePaymentStatusTests|FullyQualifiedName~MerchandiseSettingsTests|FullyQualifiedName~PaymentTreasuryAndAccountingTests|FullyQualifiedName~ServiceArticleTests"`
- **Result:** **62 Passed, 0 Failed, 0 Skipped**
- **Solution Build:** `dotnet build ms.webapp.api.acya.sln` → **0 Errors, 0 New Warnings**.

---

## 6. Remaining Risks & Compatibility Assessment

### Compatibility Assessment
- **100% Backward Compatible** with existing customer invoicing, delivery note, supplier receipt, supplier return, payment, and stock transfer workflows.
- No database schema changes or migrations required.
- `PUT /api/Document/{id}` response remains HTTP `200 OK` with `{ message, id, total_ht_net_doc, total_discount_doc, total_tva_doc, total_net_ttc, billingstatus, stockMutated }` (superset of previous `{ message }` payload).

### Remaining Risks
1. **Concurrent Payment + Invoice Update Race:** Under PostgreSQL `READ COMMITTED`, a concurrent payment posted at the exact millisecond of an invoice edit could race with the `validPaid` check. Adding PostgreSQL row-level locking (`SELECT ... FOR UPDATE` on `tbl_document`) can be considered if high concurrent supplier-invoice editing is expected.
2. **InMemory Test Transaction Semantics:** EF Core InMemory ignores transaction rollbacks; real PostgreSQL rollback verification should be executed in staging before production deployment.
3. **Frontend Not Yet Exposed:** Users cannot edit supplier invoices from Élancé until Wave 2 (Frontend Edit UI) is approved and implemented.

---

## 7. Recommended Next Phase

**Wave 2 — Frontend Supplier Invoice Edit Mode (Pending Review & Approval):**
1. Implement `/purchases/invoice/[id]/edit` (or shared `SupplierInvoiceForm` component) with `purchases.canUpdate` guard, partial-payment banner (`Déjà réglé` / `Nouveau reste à payer`), locked supplier selector when `total_paid > 0`, and client-side `newTotalTTC >= total_paid` preview validation.
2. Wire `"Modifier"` action in `/purchases` (`Factures` tab) with disabled tooltips for blocked invoices (fully paid, RS, credit notes, linked receipts, returns).
3. Update `useUpdateDocument` to invalidate `['profit-margins']`, `['analytics']`, `['articles']`, and `['payments']` alongside `['documents']` and `['stocks']`.
4. Verify `FF-26-003` end-to-end in staging (`socobois`) before production release.
