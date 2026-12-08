# ACYA / Élancé — GATE 5
## Independent Phase C Technical, Security & Financial Integrity Review

**Review Date (UTC):** 2026-12-08  
**Audited Branch & Commit:** `feat/phase-c-invoicing-kickoff @ 1a31af0767c21dd1b07fde2e19025cb889dcea23`  
**Approved Production Baseline (Verified Untouched):** `main == origin/main == 2bcd9c5ae686e18cfbee4de66f567e5605fe57a3`  
**Companion Staging Report:** [ACYA_GATE_5_POSTGRESQL_CONCURRENCY_AND_FINANCIAL_VALIDATION.md](file:///home/ubuntu/acya-app/docs/architecture/ACYA_GATE_5_POSTGRESQL_CONCURRENCY_AND_FINANCIAL_VALIDATION.md)

---

## 1. Executive Summary & Final Gate Verdict

### FINAL GATE 5 VERDICT: **`CONDITIONAL PASS — SPECIFIC REMEDIATIONS REQUIRED`**

An independent, strictly non-modifying technical, security, database migration, real PostgreSQL 15 concurrency, financial integrity, frontend, and automated-test audit of Phase C (**Hierarchical BL → Merchandise → Quantity Selection**) was completed.

**What Passed:**
- Core hierarchical architecture, all 12 backend validation rules, and authoritative C# `decimal` server-side recalculation are sound.
- **Real PostgreSQL 15.18 (`read committed`) concurrency testing** across 5 mandatory scenarios proved genuine `SELECT ... FOR UPDATE` row-level lock serialization (observed `744.222 ms` lock wait on Process `221` until Process `219` committed, followed by clean `ROLLBACK` and HTTP `409 OVER_INVOICING_OR_ALREADY_INVOICED`), tenant-scoped sequential numbering via `pg_advisory_xact_lock`, zero cross-tenant contention, complete transaction rollback on failure, and clean soft-delete allocation & ledger reversal.
- **Financial integrity reconciliation (D1–D7)** passed on real PostgreSQL 15 with `0.000 DT` live-vs-resync variance for §7.2 `BL_Uninvoiced_Gross_TTC`, Decision D7 payment transfer guard, Decision C-03b cross-customer synthetic payment cap, Decision Q2 active payment deletion block (`HTTP 409`), `ReportService` zero double-counting, and Decision D4 supplier workflow isolation.
- **All automated tests** were independently reproduced fresh on `1a31af07` (`505/505` backend xUnit, `28/28` frontend Vitest, `0` TypeScript errors, `0` ESLint errors/warnings, clean Next.js 16.4.6 Docker builder).

**Why `PASS` Cannot Yet Be Granted:**
Independent source inspection combined with adversarial probes on real PostgreSQL 15 reproduced **2 HIGH-severity** and **3 MEDIUM-severity** defects (plus **2 LOW-severity** observations) that must be remediated and re-verified before GATE 6:
1. **`F5-01` (HIGH):** Re-running `v0.48/01_partial_merchandise_invoicing.sql` after Phase C goes live corrupts `quantity_invoiced` (`0.0000 -> 5.0000`) on excluded non-invoiceable lines of Phase C mixed BLs (reproduced on PG15).
2. **`F5-02` (HIGH):** `DocumentController.Convert` runs its legacy ghost-document check BEFORE delegating BL → Invoice to `InvoicingService`, breaking partial-BL re-conversion via `/convert` and inserting an inverted `(Parent=BL, Child=Invoice)` relationship (reproduced on PG15).
3. **`F5-03` (MEDIUM):** `DocumentController.Update` lacks an explicit guard for Phase C allocated invoices and crashes with an unhandled HTTP `500` PostgreSQL FK violation (`fk_tbl_invoice_bl_line_allocation_invoice_line`) (reproduced on PG15).
4. **`F5-04` (MEDIUM):** `BuildSchemaSafeDocumentRowLockSql` omits `ORDER BY id` before `FOR UPDATE`, introducing deadlock risk (`40P01`) on concurrent overlapping multi-BL grouped invoices.
5. **`F5-05` (MEDIUM):** `CreateInvoice` runs `SyncLedgerForInvoiceAsync` outside `InvoicingService`'s committed DB transaction, and `ReverseInvoiceAllocationsAsync` does not acquire `FOR UPDATE` locks on affected BLs before recomputing quantities/statuses.

---

## 2. Exact Git Baseline & Production Safety Verification

- `main`: `2bcd9c5ae686e18cfbee4de66f567e5605fe57a3`
- `origin/main`: `2bcd9c5ae686e18cfbee4de66f567e5605fe57a3`
- `feat/phase-c-invoicing-kickoff`: `1a31af0767c21dd1b07fde2e19025cb889dcea23`
- **Source Code Mutated During Review:** **NONE** (`0` tracked files modified).
- **Production Safety:** Zero production deployments, zero production DB commands, zero `v0.48` execution on production, zero production container restarts, and all rollback images (`pre-phase-a1-20261208`, `pre-phase-a-20261208`) preserved intact.

---

## 3. Reviewed Files Inventory

### Backend
- [`InvoicingService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs)
- [`InvoiceCalculationEngine.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoiceCalculationEngine.cs)
- [`DocumentController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs) & [`BaseApiController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/BaseApiController.cs)
- [`AccountService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/AccountService.cs)
- [`ReportService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/ReportService.cs)
- [`DocumentRepository.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/DocumentRepository.cs) & [`Program.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Program.cs)
- [`InvoiceableBlDto.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/InvoiceableBlDto.cs), [`GenerateInvoiceDto.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/GenerateInvoiceDto.cs), [`DocumentConfiguration.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Documents/DocumentConfiguration.cs), [`DocumentMerchandiseConfiguration.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Documents/DocumentMerchandiseConfiguration.cs), [`InvoiceBlLineAllocationConfiguration.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Documents/InvoiceBlLineAllocationConfiguration.cs)
- [`01_partial_merchandise_invoicing.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql), [`20261208150000_AddPartialMerchandiseInvoicingFoundation.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/20261208150000_AddPartialMerchandiseInvoicingFoundation.cs), [`full_migration.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/FullDb_Migration/full_migration.sql), [`WoodAppContextModelSnapshot.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/WoodAppContextModelSnapshot.cs)

### Frontend
- [`hierarchical-bl-invoice-selector.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/hierarchical-bl-invoice-selector.tsx)
- [`invoice-math.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/lib/invoice-math.ts)
- [`bl-to-invoice-modal.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/bl-to-invoice-modal.tsx)
- [`customer-single-batch-conversion-modal.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/customer-single-batch-conversion-modal.tsx)
- [`customer-batch-conversion-modal.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/customer-batch-conversion-modal.tsx)
- [`sales/page.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/sales/page.tsx)
- [`document.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/types/document.ts) & [`document.service.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/services/components/document.service.ts)

---

## 4. Independent Verification Matrix — 12 Backend Validation Rules

| # | Backend Validation Rule | Code Location | Independent Verification Result |
| :-: | :--- | :--- | :--- |
| 1 | Tenant schema ownership & isolation | [`WoodAppContext`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/WoodAppContext.cs), [`InvoicingService.cs:575-599, 1273-1293`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs#L575-L599) | **VERIFIED** — Schema allow-list regex `^[a-z][a-z0-9_]{0,62}$`, parameterized `@blIds`, cross-tenant BL returns `404 BL_NOT_FOUND` (PG15 + xUnit). |
| 2 | BL exists, non-deleted, `customerDeliveryNote` | [`InvoicingService.cs:595-611`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs#L595-L611) | **VERIFIED** — Returns `404 BL_NOT_FOUND`, `400 BL_DELETED`, `400 INVALID_SOURCE_DOCUMENT_TYPE`. |
| 3 | Customer match unless `allowCrossCustomer = true` | [`InvoicingService.cs:614-618`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs#L614-L618) | **VERIFIED** — Returns `400 BL_CUSTOMER_MISMATCH` when `false`; preserves daily cross-customer grouped invoicing when `true`. |
| 4 | Requested line belongs to specified BL | [`InvoicingService.cs:659-664`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs#L659-L664) | **VERIFIED** — Returns `400 LINE_BL_MISMATCH`. |
| 5 | Merchandise exists & not deleted | [`InvoicingService.cs:669-673`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs#L669-L673) | **VERIFIED** — Returns `400 MERCHANDISE_DELETED`. |
| 6 | Authoritative DB `tbl_merchandise.isinvoicible` reload | [`InvoicingService.cs:676-684`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs#L676-L684) | **VERIFIED** — Client flag never trusted; explicit selection returns `400 MERCHANDISE_NOT_INVOICIBLE`; `TransportFee` & `Service` allowed (D6). |
| 7 | Positive quantity (`qty > 0`) | [`InvoicingService.cs:531-534`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs#L531-L534) | **VERIFIED** — Returns `400 INVALID_QUANTITY`. |
| 8 | Quantity `<= remaining_quantity` (inside locked tx) | [`InvoicingService.cs:687-707`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs#L687-L707) | **VERIFIED** — Returns `409 OVER_INVOICING_OR_ALREADY_INVOICED` with `{ sourceBlLineId, requestedQuantity, remainingQuantity }` (PG15 + xUnit). |
| 9 | Duplicate `source_bl_line_id` rejection | [`InvoicingService.cs:527-530`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs#L527-L530) | **VERIFIED** — Returns `400 DUPLICATE_ALLOCATION_LINE`. |
| 10 | PostgreSQL `FOR UPDATE` + `pg_advisory_xact_lock` | [`InvoicingService.cs:575-580, 843-850, 1273-1293`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs#L575-L580) | **VERIFIED WITH FINDING (`F5-04`)** — Works on PG15 (`744.222 ms` verified lock wait); add `ORDER BY id` before `FOR UPDATE` to prevent multi-BL deadlocks. |
| 11 | Server-side authoritative `decimal` recalculation | [`InvoicingService.cs:789-802`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs#L789-L802), [`InvoiceCalculationEngine.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoiceCalculationEngine.cs) | **VERIFIED** — Client totals/prices completely ignored; `Header == Sum(Lines) + Stamp` enforced in 3-decimal `MidpointRounding.AwayFromZero`. |
| 12 | Transactional persistence & rollback | [`InvoicingService.cs:571, 1112, 1131`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs#L571) | **VERIFIED WITH FINDING (`F5-05`)** — Core invoice/allocation rollback verified on PG15; ledger sync in `DocumentController.CreateInvoice` runs post-commit. |

---

## 5. Detailed Findings Register (Security, Migration, Integrity & Code Quality)

### `F5-01` — **HIGH** — Migration `v0.48` Post-Phase C Re-Run Corrupts Excluded Non-Invoiceable Lines
- **File & Method:** [`wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql:109-118`](file:///home/ubuntu/acya-app/wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql#L109-L118) and [`20261208150000_AddPartialMerchandiseInvoicingFoundation.cs:90-98`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/20261208150000_AddPartialMerchandiseInvoicingFoundation.cs#L90-L98)
- **Exact Affected Behavior:** `UPDATE tbl_document_merchandise dm SET quantity_invoiced = dm.quantity FROM tbl_document d WHERE dm.documentid = d.id AND d.isinvoiced = TRUE AND d.type = 5 AND dm.quantity_invoiced = 0` assumes every `isinvoiced = TRUE` BL is pre-Phase C and had 100% of its lines invoiced. In Phase C, a mixed BL whose eligible lines are 100% invoiced also has `d.isinvoiced = TRUE`, while its excluded non-invoiceable lines legitimately have `quantity_invoiced = 0`. Re-running `v0.48` after Phase C deployment marks those non-invoiceable lines as fully invoiced, corrupting line counters and causing `ReportService` to drop their uninvoiced sales volume!
- **Reproduction Scenario:** Invoice eligible line `10006` of mixed BL `1006` (`BL-FIN-MIX`, which also contains non-invoiceable line `10007` qty `5`). Re-execute `01_partial_merchandise_invoicing.sql`.
- **Evidence (Real PG15 Staging Probe C):** `Non-invoicible line 10007 qty_invoiced BEFORE=0.0000, AFTER=5.0000`.
- **Recommended Remediation:** Guard the `UPDATE` with `AND dm.quantity > 0 AND NOT EXISTS (SELECT 1 FROM %I.tbl_invoice_bl_line_allocation a WHERE a.source_bl_document_id = d.id)` in both `01_partial_merchandise_invoicing.sql` and `20261208150000_AddPartialMerchandiseInvoicingFoundation.cs`.

### `F5-02` — **HIGH** — `DocumentController.Convert` Legacy Ghost-Check Breaks Partial BL Re-Conversion & Injects Inverted Relationship
- **File & Method:** [`DocumentController.cs:2748-2793`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L2748-L2793) (`Convert`)
- **Exact Affected Behavior:** The legacy "Ghost document" check (lines 2748–2779) runs **before** the Phase C delegation (line 2783). When `POST /api/Document/{parentId}/convert` is called on a `PartiallyInvoiced` BL with `dto.supplierReference == parent.DocNumber`, it finds the first partial invoice, sees no legacy `(Parent=BL, Child=Invoice)` link (because Phase C stores canonical `(Parent=Invoice, Child=BL)`), inserts a duplicate **inverted** relationship `(Parent=BL, Child=Invoice)`, and returns `200 "Conversion relationship restored."` without invoicing the remaining balance.
- **Reproduction Scenario:** Partially invoice `BL-PROBE-CONV` (`id=1008`, 4/10 qty → `FC-26-009`), then call `POST /api/Document/1008/convert` with `type = customerInvoice` and `supplierReference = "BL-PROBE-CONV"`.
- **Evidence (Real PG15 Staging Probe A):** `HTTP 200 | { id = 2009, docRef = FC-26-009, message = Conversion relationship restored. } | line10010.QtyInvoiced=4.0000`.
- **Recommended Remediation:** Move the `if (parent.Type == DocumentTypes.customerDeliveryNote && dto.type == DocumentTypes.customerInvoice)` delegation block to immediately after line 2743 (before the legacy ghost-document check).

### `F5-03` — **MEDIUM** — `DocumentController.Update` Returns Unhandled HTTP `500` FK Violation on Allocated Customer Invoices
- **File & Method:** [`DocumentController.cs:2352-2356, 2465-2467`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L2352-L2356) (`Update`)
- **Exact Affected Behavior:** `PUT /api/Document/{id}` only guards `doc.IsInvoiced || doc.InvoicingStatus != InvoicingStatus.NotInvoiced` (BL state). When called on a Phase C allocated `customerInvoice`, it attempts `_context.DocumentMerchandises.RemoveRange(doc.DocumentMerchandises)`, triggering PostgreSQL FK violation `23503` on `fk_tbl_invoice_bl_line_allocation_invoice_line` (`ON DELETE RESTRICT`) and returning an unhandled HTTP `500`.
- **Reproduction Scenario:** Issue `PUT /api/Document/2007` against Phase C invoice `FC-26-007`.
- **Evidence (Real PG15 Staging Probe B + PG15 Log):** `HTTP 500 | An error occurred: An error occurred while saving the entity changes.` / PG15 log: `ERROR: update or delete on table "tbl_document_merchandise" violates foreign key constraint "fk_tbl_invoice_bl_line_allocation_invoice_line"`.
- **Recommended Remediation:** Check `if (doc.Type == DocumentTypes.customerInvoice && await _context.InvoiceBlLineAllocations.AnyAsync(a => a.InvoiceDocumentId == doc.Id && !a.IsDeleted))` inside `Update` and return clean HTTP `400`/`409` (`INVOICE_ALLOCATED_FROM_BL_IMMUTABLE`).

### `F5-04` — **MEDIUM** — Non-Deterministic Row-Lock Order in `BuildSchemaSafeDocumentRowLockSql`
- **File & Method:** [`InvoicingService.cs:1273-1281`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs#L1273-L1281) (`BuildSchemaSafeDocumentRowLockSql`)
- **Exact Affected Behavior:** Emits `SELECT id FROM "{schemaName}".tbl_document WHERE id = ANY(@blIds) FOR UPDATE` without `ORDER BY id`. Under concurrent overlapping multi-BL grouped invoices (e.g., Tx1 locking `{10, 20}` while Tx2 locks `{20, 10}` via bitmap/heap scan), PostgreSQL does not guarantee deterministic tuple lock ordering without `ORDER BY id`, creating a deadlock (`40P01`) risk.
- **Evidence:** Source inspection + PG15 logged statement `SELECT id FROM "tenant_socobois".tbl_document WHERE id = ANY($1) FOR UPDATE`.
- **Recommended Remediation:** Append `ORDER BY id` before `FOR UPDATE`: `SELECT id FROM "{schemaName}".tbl_document WHERE id = ANY(@blIds) ORDER BY id FOR UPDATE`.

### `F5-05` — **MEDIUM** — Post-Commit Ledger Sync on `CreateInvoice` & Missing BL Row Locks on `ReverseInvoiceAllocationsAsync`
- **File & Method:** [`DocumentController.cs:1775-1805`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L1775-L1805) (`CreateInvoice`) and [`InvoicingService.cs:1136-1265`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs#L1136-L1265) (`ReverseInvoiceAllocationsAsync`)
- **Exact Affected Behavior:**
  1. `InvoicingService.CreateCustomerInvoiceFromBlsAsync` commits its transaction before `DocumentController.CreateInvoice` executes `SyncLedgerForInvoiceAsync` and `UpdateCustomerBalanceAsync`. A failure between commit and ledger sync leaves invoice + allocations committed without corresponding `tbl_account_ledger` updates (unlike `DeleteSoft`, which runs ledger sync inside its transaction).
  2. `ReverseInvoiceAllocationsAsync` does not acquire `FOR UPDATE` locks on `affectedBlIds` on PostgreSQL before recomputing `QuantityInvoiced` and `InvoicingStatus`, leaving a narrow race window if an invoice is deleted at the exact instant another invoice is being created against the same BL.
- **Recommended Remediation:**
  1. Support joining an ambient transaction (or invoke `SyncLedgerForInvoiceAsync` inside the same transaction boundary via callback/service injection) so invoice creation + allocations + ledger updates commit atomically.
  2. Acquire `BuildSchemaSafeDocumentRowLockSql` (`ORDER BY id FOR UPDATE`) on `affectedBlIds` inside `ReverseInvoiceAllocationsAsync` when `_context.Database.IsNpgsql()`.

### `F5-06` — **LOW** — Midpoint Combined Discount Preview Rounding Difference (`0.01%`) in Frontend `invoice-math.ts`
- **File & Method:** [`invoice-math.ts:271-278`](file:///home/ubuntu/acya-app/elance-app.ui/src/lib/invoice-math.ts#L271-L278) vs [`InvoiceCalculationEngine.cs:52-54`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoiceCalculationEngine.cs#L52-L54)
- **Exact Affected Behavior:** When `(100 - lineDisc) * (100 - groupDisc)` ends in exact `.5` (e.g., `lineDisc = 3%`, `groupDisc = 5.5%` → `91.665`), `invoice-math.ts` rounds `91.665` up to `91.67` and subtracts from `100` (`8.33%`), whereas C# computes `100 - 91.665 = 8.335` and rounds away from zero to `8.34%`. Backend remains authoritative (zero financial error); only UI estimate preview can differ by 0.01% on exact midpoints.
- **Recommended Remediation:** Compute numerator directly as `PCT_100 * PCT_100 - (PCT_100 - lineDiscScaled) * (PCT_100 - groupDiscScaled)` and divide with `divRoundHalfAwayFromZero(..., PCT_100)` to achieve 100.00% bit-exact parity with C# even on midpoints.

### `F5-07` — **LOW** — Server-Side Granular Role/Ownership Defense-in-Depth on `DocumentController`
- **File & Method:** [`DocumentController.cs:60-83, 1564, 1761, 2735`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L60-L83)
- **Exact Affected Behavior:** All endpoints require valid JWT (`[Authorize]` on `BaseApiController`), are strictly tenant-isolated via `WoodAppContext.SchemaName`, and `CreateInvoice` overrides client `updatedbyid` from JWT `NameIdentifier`. However, module-level `canAdd`/`canDelete` and non-admin BL ownership checks are enforced in frontend UI (`sales/page.tsx`) rather than server-side (matching pre-existing `DocumentController` architecture across the ERP).
- **Recommended Remediation (Defense-in-Depth / Future Wave):** Enforce server-side `UserPermissions` (`sales.canAdd` / `sales.canDelete`) consistently across `DocumentController` endpoints.

---

## 6. GATE 5E — Frontend Functional Review & GATE 5F — Business Decision Validation

### Frontend Functional Review (`GATE 5E`)
- **Hierarchical UX & State:** Inspected [`hierarchical-bl-invoice-selector.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/hierarchical-bl-invoice-selector.tsx), [`invoice-math.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/lib/invoice-math.ts), all 3 conversion modals, and [`sales/page.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/app/sales/page.tsx):
  - Native `<input type="checkbox">` with `ref.indeterminate` & `aria-checked="mixed"` accurately handles checked/unchecked/indeterminate/disabled parent BL states.
  - Collapse/expand cleanly preserves custom quantities and line toggles via lifted `selectionState` overrides keyed by modal filter key (`useQuery` with `staleTime: 0`, zero `setState-in-effect`).
  - Default selection checks only `is_selectable` lines; `Non facturable`, `Déjà facturé`, and `Supprimé` lines remain visible, unchecked, disabled, with consistent French badges and labels.
  - All 3 workflows (`BLToInvoiceModal`, `CustomerSingleBatchConversionModal`, `CustomerBatchConversionModal`) use the same shared component, real `useAuthStore()` user ID, `BillingStatus.NotBilled`, `TND`, and structured `409`/`422` toast error handling with automatic list refresh on `409` conflict.
  - `sales/page.tsx` accurately separates `isBlPartiallyInvoiced` vs `isBlFullyInvoiced`, shows the `Partiel` badge, keeps `"Facturer le solde"` enabled, and keeps edit/delete locked.
  - Only parity nuance found: `F5-06` (LOW) on exact midpoint combined discount preview.

### Business Decision Validation (`GATE 5F`)
- **Q1 (`isRounded`):** Verified completely removed from [`customer-batch-conversion-modal.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/customer-batch-conversion-modal.tsx); invoice header and line totals strictly satisfy `Header == Sum(Lines) + Stamp`. **Recommended permanent policy:** Permanently retire silent client-side TTC rounding; if dinar rounding is ever required by business, model it only as an explicit persisted HT adjustment/discount line so TEJ e-invoicing XML and accounting remain strictly balanced.
- **Q2 (Paid Invoice Soft-Deletion):** Verified on real PG15 (`409 INVOICE_HAS_ACTIVE_PAYMENTS` blocks valid active payments; deleted or `BOUNCED`-only payments allow reversal & deletion). Zero deviation from documented policy.
- **C-03b (Cross-Customer Synthetic Payment Cap):** Verified on real PG15 (`min(BL_valid_paid, BL_allocated_invoiced_TTC)` capped at `1,190.000 DT` on `2,380.000 DT` paid mixed BL; original Customer A BL debit preserved intact at `2,380.000 DT` before & after `ResyncAllLedgerAsync`). Zero deviation from documented policy.

---

## 7. GATE 5G — Independent Automated Test Reproduction (Fresh on `1a31af07`)

| Suite | Exact Command | UTC Window | Duration | Result |
| :--- | :--- | :--- | :---: | :--- |
| **Backend xUnit** | `dotnet test tests/ms.webapp.api.acya.tests.csproj --verbosity minimal` | `16:09:39Z → 16:10:01Z` | `22 s` (`10 s` run) | **PASS — 505 / 505 passed, 0 failed, 0 skipped** |
| **Frontend Vitest** | `sudo -n docker run --rm -v .../elance-app.ui:/src:ro node:20-alpine sh -c "... && npx vitest run"` | `16:09:49Z → 16:10:30Z` | `41 s` (`9.59 s` run) | **PASS — 4 / 4 files, 28 / 28 passed** |
| **TypeScript + ESLint** | `npx tsc --noEmit && npx eslint <8 Phase C files>` | `16:09:59Z → 16:10:14Z` | `15 s` | **PASS — 0 TS errors, 0 ESLint errors/warnings** |
| **Next.js Docker Builder** | `sudo -n docker build --target builder -t acya-elance-app-ui:gate5g-repro . && sudo -n docker rmi ...` | `16:10:20Z → 16:11:36Z` | `76 s` (`19.7 s` compile, `45 s` TS, `2.1 s` 54/54 pages) | **PASS — Clean production build; temp tag removed** |

---

## 8. Epistemic Classification (Facts vs. Evidence vs. Gaps)

- **Verified Facts:** Exact Git baseline (`main == origin/main == 2bcd9c5a`, `feat/phase-c-invoicing-kickoff == 1a31af07`), zero production modifications, all 12 backend validation paths verified in source, `F5-01` through `F5-07` verified in source and (for `F5-01`/`F5-02`/`F5-03`) reproduced live on PostgreSQL 15.18.
- **Test Evidence:** Real PostgreSQL 15.18 staging logs (`744.222 ms` `ShareLock` wait on `FOR UPDATE`, `pg_advisory_xact_lock`, clean `ROLLBACK`), all 5 concurrency scenarios passed, D1–D7 financial reconciliation tables passed (`0.000 DT` variance), plus fresh GATE 5G automated reproduction (`505/505` xUnit, `28/28` Vitest, `0` TS/ESLint, clean Next.js build).
- **Assumptions:** Staging database seeded 3 schemas (`public`, `tenant_socobois`, `tenant_piqbit`) using exact pre-v0.48 `full_migration.sql` from `main`; production holds 17 schemas (`public` + 16 `tenant_*`) that share the same table structure (verified in Phase A GATE 4B).
- **Missing Evidence:** Live multi-BL overlapping deadlock stress test (relevant to `F5-04`) and staging end-to-end browser Playwright/UI session against a running staging API + UI stack.
- **Deferred Items:** Server-side granular `UserPermissions` enforcement across `DocumentController` (`F5-07`), future Phase D/E allocation history drill-down UI, and any future persisted `isRounded` HT adjustment feature (pending Q1 stakeholder decision).

---

## 9. Required Remediation Before GATE 6

To transition from **`CONDITIONAL PASS`** to **`PASS — READY FOR GATE 6 REVIEW`**, authorize a tightly scoped **GATE 5 Remediation Pass** on `feat/phase-c-invoicing-kickoff` addressing:
1. **`F5-01` (HIGH — Mandatory):** Guard `v0.48` line backfill `UPDATE` with `AND dm.quantity > 0 AND NOT EXISTS (SELECT 1 FROM %I.tbl_invoice_bl_line_allocation a WHERE a.source_bl_document_id = d.id)` in both SQL script and EF migration.
2. **`F5-02` (HIGH — Mandatory):** Move `DocumentController.Convert` BL → Invoice delegation ahead of the legacy ghost-document check.
3. **`F5-03` (MEDIUM — Mandatory):** Guard `DocumentController.Update` against editing customer invoices with active `tbl_invoice_bl_line_allocation` rows (return clean HTTP `409`).
4. **`F5-04` (MEDIUM — Mandatory):** Add `ORDER BY id` before `FOR UPDATE` in `BuildSchemaSafeDocumentRowLockSql`.
5. **`F5-05` (MEDIUM — Mandatory):** Include `SyncLedgerForInvoiceAsync` inside the atomic creation transaction boundary (or shared transaction scope) and acquire `ORDER BY id FOR UPDATE` on affected BLs in `ReverseInvoiceAllocationsAsync`.
6. **`F5-06` (LOW — Recommended):** Fix midpoint rounding expression in `invoice-math.ts` for 100% parity with `InvoiceCalculationEngine.cs`.

Following remediation, re-run the real PostgreSQL 15 probes (`Probe A`, `Probe B`, `Probe C`) + concurrency Scenarios 1–5 + automated suites to confirm clean **`PASS`** for GATE 6.
