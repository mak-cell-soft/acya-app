# ACYA / Élancé — Phase C Implementation Readiness Report
## Non-Invoicible Enforcement, Authoritative Calculation Engine & `v0.48` Allocation Foundation

- **Date (UTC):** `2026-12-08`
- **Development Branch:** `feat/phase-c-invoicing-kickoff` (branched from `feat/phase-a1-ui-hotfix @ 2bcd9c5a`; approved production baseline `main @ 1bccdad3a9e94ef09269afa1063b8cd9194d3692` untouched)
- **Production Status:** **NOT DEPLOYED / MIGRATION `v0.48` NOT EXECUTED** (Strictly development branch artifacts + read-only schema pre-validation)
- **Governing Plan:** [ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md](file:///home/ubuntu/acya-app/docs/architecture/ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md) — **Revision 1.5**
- **Status:** **`FOUNDATION IMPLEMENTED & VALIDATED (490/490 TESTS) — BLOCKED ON STAKEHOLDER DECISIONS Q1, Q2 & C-03 CUTOVER APPROVAL`**

---

## 1. Executive Summary

All **decision-independent** backend foundations for **Phase C** have been implemented and verified on `feat/phase-c-invoicing-kickoff`, without inventing answers to unresolved stakeholder decisions (**Q1**, **Q2**, **Q6**) and without touching production databases, containers, historical invoices, or Phase B code:

1. **C-01 (Direct Customer Invoice Enforcement & Read-Projection Fix):** Live on branch — `POST /api/Document` (`Add`) and `PUT /api/Document/{id}` (`Update`) now enforce authoritative DB `tbl_merchandise.isinvoicible` for `DocumentTypes.customerInvoice` (returning HTTP `400 MERCHANDISE_NOT_INVOICIBLE` even if the client spoofs `isinvoicible: true`), while preserving `TransportFee` (D6) and `supplierInvoice` independence (D4). `GetByType` and `MapDocumentToDto` now read `d.DocumentMerchandises` first so excluded child BL lines can never reappear in invoice list views.
2. **C-02 (Unified `InvoiceCalculationEngine` & `IInvoicingService`):** Implemented and registered in DI — pure `decimal` arithmetic rounded to 3 Tunisian millimes (`MidpointRounding.AwayFromZero`), proportional grouped-discount line propagation (`0.000 DT` header-vs-line variance), BL eligibility evaluation (`EvaluateBlLinesEligibilityAsync`), strict schema-validated PostgreSQL `FOR UPDATE` row-lock SQL generator, and tenant-scoped `pg_advisory_xact_lock` key hashing.
3. **C-04 (`v0.48` Unified Allocation Foundation):** Prepared and synchronized across SQL migration (`01_partial_merchandise_invoicing.sql`), EF Core migration (`20261208150000_AddPartialMerchandiseInvoicingFoundation`), `WoodAppContextModelSnapshot.cs`, `full_migration.sql`, entities, and EF configurations. Read-only pre-validation across all **17 live production schemas** confirmed `0` schema collisions and exact deterministic backfill scope (`19` invoiced BLs / `23` lines total).
4. **C-03 & C-05 (Ledger/Payments Cutover & Unresolved Decisions Q1, Q2, Q6):** Intentionally **NOT** cut over yet. Wiring `CreateInvoice` / `Convert` / `DeleteSoft` / `SyncLedgerForInvoiceAsync` / `ResyncAllLedgerAsync` / synthetic grouped payment reconciliation awaits explicit stakeholder sign-off on **Q1** (`isRounded`), **Q2** (paid-invoice cancellation policy), and the C-03 cross-customer synthetic payment & ledger cutover gate.

---

## 2. Files Changed on `feat/phase-c-invoicing-kickoff`

### New Files Created

| File | Work Package | Purpose |
| :--- | :---: | :--- |
| [wood-app.api/src/ms.webapp.api.acya.common/InvoicingStatus.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.common/InvoicingStatus.cs) | `C-04` | 3-state BL invoicing enum (`NotInvoiced = 0`, `PartiallyInvoiced = 1`, `FullyInvoiced = 2`). |
| [wood-app.api/src/ms.webapp.api.acya.core/Entities/InvoiceBlLineAllocation.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Entities/InvoiceBlLineAllocation.cs) | `C-04` | Permanent `IAuditable` line-level allocation entity linking invoice lines to source BL lines. |
| [wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Documents/InvoiceBlLineAllocationConfiguration.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Documents/InvoiceBlLineAllocationConfiguration.cs) | `C-04` | EF Core mapping for `tbl_invoice_bl_line_allocation`, `CHECK (invoiced_quantity > 0)`, `RESTRICT` FKs, and 3 partial active indexes (`WHERE is_deleted = false`). |
| [wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql](file:///home/ubuntu/acya-app/wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql) | `C-04` | Multi-tenant, strictly idempotent, additive SQL migration (`tenant_%` + `public`). SHA-256: `9888aaf2fd994d10ea9aaeb5c76ccb349eb766102107dc04ca891f45485042b1`. |
| [wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/20261208150000_AddPartialMerchandiseInvoicingFoundation.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/20261208150000_AddPartialMerchandiseInvoicingFoundation.cs) | `C-04` | Schema-aware EF Core migration (`current_schema()`) synchronized 1:1 with `v0.48` SQL. |
| [wood-app.api/src/ms.webapp.api.acya.core/Interfaces/IInvoicingService.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Interfaces/IInvoicingService.cs) | `C-01`, `C-02` | Authoritative invoicing service contract and calculation/eligibility DTOs. |
| [wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoiceCalculationEngine.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoiceCalculationEngine.cs) | `C-02` | Pure `decimal` 3-decimal (`MidpointRounding.AwayFromZero`) calculation engine per Revision 1.5 §7.1. |
| [wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs) | `C-01`, `C-02` | Authoritative DB `IsInvoicible` validation (direct + BL), allocation-aware remaining-qty checks, schema-safe `FOR UPDATE` SQL & tenant-scoped advisory lock key generator. |
| [wood-app.api/tests/InvoicingFoundationTests.cs](file:///home/ubuntu/acya-app/wood-app.api/tests/InvoicingFoundationTests.cs) | Tests | 9 unit/integration tests covering `InvoiceCalculationEngine`, `InvoicingService`, direct invoice rejection (`Add`/`Update`), `supplierInvoice` & `BL` allowance, and `GetByType` read-projection non-leakage. |

### Existing Files Modified

| File | Work Package | Summary of Change |
| :--- | :---: | :--- |
| [wood-app.api/src/ms.webapp.api.acya.core/Entities/Document.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Entities/Document.cs) | `C-04` | Added `InvoicingStatus` property (`default = InvoicingStatus.NotInvoiced`). |
| [wood-app.api/src/ms.webapp.api.acya.core/Entities/DocumentMerchandise.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Entities/DocumentMerchandise.cs) | `C-04` | Added `QuantityInvoiced` (`decimal`) and computed `QuantityRemainingToInvoice`. |
| [wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Documents/DocumentConfiguration.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Documents/DocumentConfiguration.cs) | `C-04` | Mapped `invoicing_status` with `.HasDefaultValue(InvoicingStatus.NotInvoiced).ValueGeneratedNever()` (preventing F-01-class EF sentinel bugs). |
| [wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Documents/DocumentMerchandiseConfiguration.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Documents/DocumentMerchandiseConfiguration.cs) | `C-04` | Mapped `quantity_invoiced` (`numeric(19,4)`, `.HasDefaultValue(0m).ValueGeneratedNever()`) and ignored computed `QuantityRemainingToInvoice`. |
| [wood-app.api/src/ms.webapp.api.acya.infrastructure/WoodAppContext.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/WoodAppContext.cs) | `C-04` | Added `DbSet<InvoiceBlLineAllocation> InvoiceBlLineAllocations`. |
| [wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/WoodAppContextModelSnapshot.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/WoodAppContextModelSnapshot.cs) | `C-04` | Synchronized snapshot with `Document.InvoicingStatus`, `DocumentMerchandise.QuantityInvoiced`, and `InvoiceBlLineAllocation`. |
| [wood-app.api/db/FullDb_Migration/full_migration.sql](file:///home/ubuntu/acya-app/wood-app.api/db/FullDb_Migration/full_migration.sql) | `C-04` | Updated new-tenant provisioning baseline with `invoicing_status`, `quantity_invoiced`, `tbl_invoice_bl_line_allocation`, and 3 partial active indexes. |
| [wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Extentions/ApplicationServiceExtentions.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Extentions/ApplicationServiceExtentions.cs) | `C-02` | Registered `services.AddScoped<IInvoicingService, InvoicingService>()`. |
| [wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs) | `C-01` | Injected `IInvoicingService`; added server-side `IsInvoicible` rejection in `Add` and `Update` for `customerInvoice`; fixed `GetByType` & `MapDocumentToDto` to read `d.DocumentMerchandises` first (legacy fallback only when empty). |

---

## 3. Architecture Decisions & Implementation Status by Work Package

### C-01 — Server-Side Invoice Eligibility Matrix

| Path | Current Status on `feat/phase-c-invoicing-kickoff` | Remaining Cutover Work (Pending Q1/Q2/C-03 Sign-Off) |
| :--- | :--- | :--- |
| `POST /api/Document` (`Add`, `customerInvoice`) | **IMPLEMENTED & TESTED** — rejects DB `IsInvoicible == false` with HTTP `400 MERCHANDISE_NOT_INVOICIBLE` (ignores spoofed client `isinvoicible`; preserves D4 `supplierInvoice` & D6 `TransportFee`). | Frontend `DocumentFormShell` picker gating (requires `isInvoicible` projection in `StockRepository.GetStockQuantities`). |
| `PUT /api/Document/{id}` (`Update`, `customerInvoice`) | **IMPLEMENTED & TESTED** — rejects DB `IsInvoicible == false` before mutating `DocumentMerchandises`. | None (backend enforced). |
| `GET /api/Document/_type` & `MapDocumentToDto` | **IMPLEMENTED & TESTED** — reads `invoice.DocumentMerchandises` first; legacy child-BL fallback only when `DocumentMerchandises` is empty. | None. |
| `POST /api/Document/createinvoice` | **FOUNDATION READY** (`InvoicingService.EvaluateBlLinesEligibilityAsync` + `InvoiceCalculationEngine` + `BuildSchemaSafeDocumentRowLockSql` tested). | Wire `CreateInvoice` through `IInvoicingService.CreateInvoiceFromDocumentsAsync` inside explicit DB transaction once **Q1** & **C-03** synthetic payment/ledger rules are approved; update `CustomerBatchConversionModal`, `CustomerSingleBatchConversionModal`, `BLToInvoiceModal` to preview excluded lines + fix `billingstatus: NotBilled` & JWT `updatedbyid`. |
| `POST /api/Document/{parentId}/convert` | **FOUNDATION READY.** | Unify `customerDeliveryNote → customerInvoice` through `IInvoicingService` (canonical `Parent = Invoice, Child = BL`, eliminating double-counted ledger) alongside `CreateInvoice` cutover. |

### C-02 — Financial Calculation & Concurrency Architecture
- **Authoritative Decimal Engine ([InvoiceCalculationEngine.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoiceCalculationEngine.cs)):**
  - Every line computes `CostHT = Round3(q * UnitPriceHT)`, `EffectiveDiscountPct = 100 - (100 - lineDisc) * (1 - groupDisc / 100)` (rounded to 2 decimals), `CostDiscountValue = Round3(CostHT * EffectiveDiscountPct / 100)`, `CostNetHT = Round3(CostHT - CostDiscountValue)`, `TvaValue = Round3(CostNetHT * tvaRate / 100)`, `CostTTC = Round3(CostNetHT + TvaValue)`.
  - `TransportFee` lines default to `19%` TVA per Decision **D6**.
  - Document header equals exact sum of lines (`Header NetHT == Sum(Line NetHT)`, `Header TVA == Sum(Line TVA)`, `Header TTC == Header NetHT + Header TVA + FiscalStamp`), permanently eliminating `DiscountDivergent` on all newly generated invoices.
- **Row-Level Locking & Advisory Numbering ([InvoicingService.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs)):**
  - `BuildSchemaSafeDocumentRowLockSql` enforces strict regex `^[a-z][a-z0-9_]{0,62}$` on `WoodAppContext.SchemaName` (tested against SQL injection strings) and parameterizes `@blIds`.
  - `ComputeTenantPrefixAdvisoryLockKey` hashes `(schemaName, prefix)` via SHA-256 to a 64-bit integer for `pg_advisory_xact_lock`, preventing cross-tenant lock contention and replacing ineffective `lock (_repository)`.

---

## 4. Tests Executed and Results

| Suite | Command | Total | Passed | Failed | Skipped |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Full Backend xUnit Suite** (including all 481 existing tests + 9 new `InvoicingFoundationTests`) | `dotnet test tests/ms.webapp.api.acya.tests.csproj --verbosity minimal` | **490** | **490** | **0** | **0** |

### New Phase C Tests Verified (`InvoicingFoundationTests.cs` — `9 / 9 PASS`)
1. `InvoiceCalculationEngine_GuaranteesExactDecimalInvariants_WithMultiRateVatGroupedDiscountAndStamp`
2. `EvaluateBlLinesEligibility_ExcludesNonInvoicibleAfterPostBlFlagFlip_AndRejectsAllNonInvoicibleBl` *(direct proof of stakeholder reproduction scenario)*
3. `EvaluateBlLinesEligibility_MixedBl_IncludesInvoicibleAndTransportFee_ExcludesNonInvoicible_AndRespectsAllocations`
4. `EvaluateBlLinesEligibility_RejectsDeletedAndAlreadyInvoicedBls`
5. `InvoicingService_RowLockSqlAndAdvisoryLockKey_ValidateSchemaAndIsolateTenants`
6. `DocumentController_Add_RejectsNonInvoicibleOnDirectCustomerInvoice_EvenWhenClientSpoofsTrue`
7. `DocumentController_Add_AllowsNonInvoicibleOnSupplierInvoiceAndCustomerDeliveryNote`
8. `DocumentController_Update_RejectsAddingNonInvoicibleMerchandiseToCustomerInvoice`
9. `DocumentController_GetByType_ReadsOwnInvoiceLinesFirst_NeverLeakingExcludedChildBlLines`

*(All 481 pre-existing regression tests — including `StockTransferTests`, `ProductionLaborTrackingTests`, `DeliveryNotePaymentStatusTests`, `PaymentTreasuryAndAccountingTests`, `QwertyIntegrationTests`, `ServiceArticleTests`, and `MerchandiseSettingsTests` — passed with zero regressions.)*

---

## 5. Database Migration Design (`v0.48`) & Read-Only Production Pre-Validation

- **SQL Artifact:** [wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql](file:///home/ubuntu/acya-app/wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql)
- **SHA-256:** `9888aaf2fd994d10ea9aaeb5c76ccb349eb766102107dc04ca891f45485042b1`
- **EF Core Twin:** [20261208150000_AddPartialMerchandiseInvoicingFoundation.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/20261208150000_AddPartialMerchandiseInvoicingFoundation.cs)
- **Provisioning Twin:** [full_migration.sql](file:///home/ubuntu/acya-app/wood-app.api/db/FullDb_Migration/full_migration.sql)
- **Properties:** Schema-loop across `tenant_%` and `public`; 100% additive; strictly idempotent (`IF NOT EXISTS`, guarded backfill `WHERE invoicing_status = 0` / `quantity_invoiced = 0`); zero destructive DDL; zero mutations to historical invoices, payments, or `tbl_merchandise` flags.

### Read-Only Pre-Validation Against All 17 Live Schemas (`wood-app-db`, `2026-12-08T14:53:45Z`)

| Schema | `tbl_document` & `tbl_document_merchandise` Present | Existing `v0.48` Collisions | Pre-Phase C Invoiced BLs (`type=5, isinvoiced=TRUE`) | BL Lines to Backfill (`quantity_invoiced = quantity`) |
| :--- | :---: | :---: | :---: | :---: |
| `tenant_socobois` | `TRUE` | `0` | `14` | `18` |
| `public` | `TRUE` | `0` | `4` | `4` |
| `tenant_socofeb` | `TRUE` | `0` | `1` | `1` |
| *Other 14 tenant schemas* | `TRUE` (`14/14`) | `0` | `0` | `0` |
| **Total (17 / 17 Schemas)** | **`17 / 17`** | **`0`** | **`19`** | **`23`** |

### Backup & Rollback Plan for Future `v0.48` Execution
1. **Pre-Migration Backup:** Full custom-format `pg_dump -Fc` verified with `pg_restore --list` + SHA-256 + tagged pre-Phase C Docker images (`api` & `elance-app-ui`).
2. **Execution:** Run `01_partial_merchandise_invoicing.sql` twice (`ON_ERROR_STOP=1`, `lock_timeout='10s'`) to prove Run 1 exact backfill counts (`19` BLs / `23` lines) and Run 2 `0`-row idempotency.
3. **Rollback:** Because `v0.48` is 100% additive, application rollback requires ONLY targeted container image restoration while preserving `v0.48` schema state; never auto-execute `Down()` or `DROP TABLE` on production.

---

## 6. Financial Integrity Safeguards (C-03 Design Blueprint)

Before wiring `CreateInvoice`, `Convert`, `DeleteSoft`, and `AccountService` into production, the following non-negotiable Revision 1.5 §7.2 safeguards will be implemented as one atomic unit:

1. **Zero Lost BL Debt (`AccountService.SyncLedgerForInvoiceAsync` & `ResyncAllLedgerAsync`):**
   - Replace full deletion of same-customer BL ledger debits with `BL_Uninvoiced_Gross_TTC(B) = max(0, Round3(B.TotalTTC - Sum(active same-customer invoiced_ttc)))`.
   - Delete BL ledger entry **only** when `BL_Uninvoiced_Gross_TTC(B) <= 0.005 DT`; otherwise update the BL ledger Debit in place to preserve uninvoiced/non-invoicible commercial debt.
   - **Never subtract `B.TotalCreditNotes`** from BL ledger Debit (each `customerInvoiceReturn` posts its own standalone Credit entry; subtracting it again would double-deduct!).
   - Fix pre-existing `ResyncAllLedgerAsync` defects: preserve `"PAYMENT_REJECTED"` debits for `BOUNCED` instruments, preserve cross-customer invoiced BLs on original customers' ledgers, and include `supplierMerchandiseReturn`.
2. **Payment Transfer Guard (Decision D7) & Synthetic Payments:**
   - Transfer same-customer BL payments to the invoice **only** when the BL transitions `NotInvoiced → FullyInvoiced` in a single 100%-BL invoice (zero excluded non-invoicible lines). When lines are excluded, preserve BL payments on the BL and reconcile excess credits per §7.2.
   - Preserve all historical synthetic `'Règlement Facture Groupée'` payments untouched. For new cross-customer grouped invoices containing excluded non-invoicible lines, cap/align synthetic payment allocation strictly to the invoiced share (subject to stakeholder confirmation below).
3. **Invoice Cancellation Reversal (`DocumentController.DeleteSoft`):**
   - Soft-delete `tbl_invoice_bl_line_allocation` rows, recompute `quantity_invoiced`, `invoicing_status`, and `isinvoiced` on affected BLs, and restore affected BL ledger entries (`BL_Uninvoiced_Gross_TTC`) inside the same DB transaction.
4. **Analytics & Modal Hygiene:**
   - Update `ReportService` (`L55, 83`) to count `(line.Quantity - line.QuantityInvoiced)` on BLs (eliminating double-counting).
   - Fix `CustomerBatchConversionModal` & `CustomerSingleBatchConversionModal` to send `BillingStatus.NotBilled` (unpaid invoices visible in Recouvrement) and resolve `UpdatedById` strictly from authenticated JWT claims instead of hardcoded `1`.

---

## 7. Outstanding Stakeholder Decisions Required (C-05)

No assumptions were fabricated for these unresolved business decisions. Formal stakeholder sign-off is required before cutting over `CreateInvoice` / `DeleteSoft` / `AccountService`:

| Decision ID | Open Business Question | Live Production Context | Concrete Implementation Impact | Recommended Option (For Approval) |
| :---: | :--- | :--- | :--- | :--- |
| **Q1** | **`isRounded` (`Arrondir le Net à Payer TTC`) in Daily Grouped Invoicing** | `WholeDinarProxy = 1` confirmed in `tenant_socobois` (GATE 1). Currently `CustomerBatchConversionModal` rounds `total_net_payable` client-side only (`L239`), which `CreateInvoice` does not persist separately from `TotalCostNetTTCDoc`. | Determines whether `InvoiceCalculationEngine` removes `isRounded` (strict `HT + TVA + Stamp == TTC` accounting integrity) or models a transparent fiscal rounding adjustment line/discount so `Sum(Lines) + Stamp == TTC` still balances to `0.000 DT`. | Confirm with `socobois` ops: **(a) Recommended:** Retire `isRounded` checkbox (strict `0.000 DT` fiscal balance) OR **(b)** convert rounding delta into an explicit proportional HT discount adjustment so VAT/HT/TTC remain mathematically balanced. |
| **Q2** | **Policy for Soft-Deleting / Cancelling Already-Paid Invoices (`DeleteSoft`)** | Currently `DeleteSoft` soft-deletes an invoice even if direct or transferred payments exist on `tbl_payments.documentid = invoice.Id`, leaving orphaned payments attached to a deleted invoice. | Determines whether `DeleteSoft` (a) **blocks deletion** (HTTP `409 Conflict`) whenever any non-deleted valid payment is attached to the invoice (requiring explicit payment reversal first), or (b) auto-returns single-BL transferred payments back to the BL while blocking deletion if direct invoice payments exist. | **(a) Recommended (Strict Audit Safety):** Block `DeleteSoft` with HTTP `409` if any active non-deleted payment exists on the invoice (user must delete/unlink the payment first), ensuring clean accounting audit trail. |
| **Q6** | **BL-Linked Credit Note Reconciliation Rule (Required Before Phase E)** | Currently `CreateCreditNote` increments `BL.TotalCreditNotes` and posts a standalone Credit ledger entry. | Does NOT block Phase C `IsInvoicible` enforcement, but MUST be finalized before Phase E activates multi-invoice partial BL splits (`PaymentService.GetCustomerRecouvrementAsync` & `EnsureNotInvoicedDeliveryNote`): confirm whether a BL-linked credit note reduces only remaining uninvoiced receivable (without reopening already-invoiced `quantity_invoiced`, per §7.2 Table Row B). | **Recommended:** Approve Revision 1.5 §7.2 Table Row B (BL credit note never mutates `quantity_invoiced` allocations; reduces uninvoiced BL receivable with excess surfaced in `AvailableCustomerCredits`, preserving `0.000 DT` ledger variance). |
| **C-03b** *(Clarification)* | **Cross-Customer Grouped Invoice With Excluded Non-Invoicible Lines + Synthetic Payment** | `tenant_socobois` actively creates cross-customer daily grouped invoices (`6/7` BL invoices, `3` synthetic `'Règlement Facture Groupée'` payments). | When a cross-customer grouped invoice includes a BL that had a direct BL payment AND also has an excluded `IsInvoicible = false` line, confirm whether synthetic payment amount is capped at `min(BL_paid, BL_invoiced_TTC)` (instead of full `BL_paid`). | **Recommended:** Cap cross-customer synthetic payment contribution per BL at `min(BL_valid_paid, BL_allocated_invoiced_TTC)` so an invoice can never be over-credited by payments covering excluded non-invoicible goods. |

---

## 8. Risks and Dependencies

1. **Dependency on `StockRepository.GetStockQuantities` (`isInvoicible` projection):**
   - Per Part 3 rules, **no Phase B code** was touched in this task.
   - Backend enforcement on `POST /api/Document` and `PUT /api/Document/{id}` is already 100% active on `feat/phase-c-invoicing-kickoff`, so no client can bypass `IsInvoicible = false` on direct customer invoices.
   - For the frontend `DocumentFormShell` picker to visually badge/disable `isInvoicible === false` items before submit, either Phase B must populate `StockQuantityDto.isInvoicible` first, OR the 1-line projection `isInvoicible = s.Merchandises.IsInvoicible` in `StockRepository.GetStockQuantities` can be authorized as part of Phase C cutover.
2. **Pre-Existing EF History Gap on `tenant_oxylab` & `tenant_sotubois` (`20260831170000_AddVehicleExpenseTable`):**
   - Documented in GATE 4B report Section 12. When `v0.48` is later deployed, executing `01_partial_merchandise_invoicing.sql` directly guarantees all 17 schemas receive `v0.48` DDL regardless of EF history on those 2 schemas, while reconciling `20260831170000_AddVehicleExpenseTable` remains an optional housekeeping step.
3. **Historical Compatibility:**
   - All pre-Phase C historical invoices (`tenant_socobois`, `tenant_socofeb`, `public`) remain 100% untouched. `GetByType`/`MapDocumentToDto` preserve legacy fallback when `d.DocumentMerchandises` is empty.

---

## 9. Recommended Next Execution Gates

1. **Immediate (Low-Risk Quick Win) — Deploy Phase A.1 UI Hotfix:**
   - Review [ACYA_PHASE_A1_UI_HOTFIX_IMPLEMENTATION_REPORT.md](file:///home/ubuntu/acya-app/docs/architecture/ACYA_PHASE_A1_UI_HOTFIX_IMPLEMENTATION_REPORT.md) (`feat/phase-a1-ui-hotfix @ 2bcd9c5a`).
   - Fast-forward merge `feat/phase-a1-ui-hotfix` → `main` and perform targeted `elance-app-ui` rebuild ONLY (zero DB or API impact) to immediately resolve Issues `A-01`, `A-02`, and `B-01` in production.
2. **Decision Gate (Stakeholder Sign-Off on Q1, Q2, C-03b, plus `GetStockQuantities.isInvoicible`):**
   - Stakeholder approves decisions **Q1**, **Q2**, and **C-03b** (and optionally **Q6**).
3. **Phase C Completion Gate (on `feat/phase-c-invoicing-kickoff`):**
   - Wire `DocumentController.CreateInvoice`, `Convert`, `DeleteSoft`, `AccountService.SyncLedgerForInvoiceAsync` / `ResyncAllLedgerAsync`, `ReportService`, and the 3 frontend conversion modals (`CustomerBatchConversionModal`, `CustomerSingleBatchConversionModal`, `BLToInvoiceModal`) + `DocumentFormShell` direct-invoice guard.
   - Complete full `InvoicingAndFinancialIntegrityTests.cs` + Vitest tests + GATE 3-style independent review before authorizing `v0.48` migration and Phase C production rollout.
