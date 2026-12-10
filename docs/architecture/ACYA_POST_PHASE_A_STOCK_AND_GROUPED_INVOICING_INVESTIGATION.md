# ACYA / Élancé — Post-Phase A Functional Investigation Report
## Stock Settings UI, Merchandise Invoice Eligibility & Grouped Invoicing

- **Investigation Date (UTC):** `2026-12-08`
- **Investigation Mode:** **STRICTLY READ-ONLY** (Source code inspection, live production schema metadata read-only check, and architecture cross-reference; zero code, DB, deployment, or Git modifications)
- **Production Git Baseline:** `main @ 1bccdad3a9e94ef09269afa1063b8cd9194d3692`
- **Governing Architecture Reference:**
  - [ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md](file:///home/ubuntu/acya-app/docs/architecture/ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md) — **Revision 1.5**
  - [ACYA_GATE_4B_PHASE_A_PRODUCTION_DEPLOYMENT_REPORT.md](../deployment/production/ACYA_GATE_4B_PHASE_A_PRODUCTION_DEPLOYMENT_REPORT.md)
  - [ACYA_MERCHANDISE_INVOICING_GATE_1_READ_ONLY_AUDIT_REPORT.md](file:///home/ubuntu/acya-app/docs/architecture/ACYA_MERCHANDISE_INVOICING_GATE_1_READ_ONLY_AUDIT_REPORT.md)
  - [ACYA_PHASE_A_IMPLEMENTATION_REPORT.md](file:///home/ubuntu/acya-app/docs/architecture/ACYA_PHASE_A_IMPLEMENTATION_REPORT.md)
  - [ACYA_GATE_3_FINAL_REVERIFICATION_REPORT.md](file:///home/ubuntu/acya-app/docs/architecture/ACYA_GATE_3_FINAL_REVERIFICATION_REPORT.md)

---

## 1. Executive Summary

Following the GATE 4B production deployment of **Phase A** (`Settings → Stock` + `v0.47` merchandise defaults/index), this strictly read-only investigation audited four stakeholder-reported issues across the live frontend, backend, and PostgreSQL schema.

### Summary of Confirmed Findings & Severity Classification

| ID | Issue | Severity | Classification | Core Root Cause |
| :---: | :--- | :---: | :--- | :--- |
| **C-01** | `IsInvoicible = false` is **not respected** by Grouped Daily Invoicing, Customer Grouped Invoicing, Single BL Conversion, or Direct Customer Invoicing | **CRITICAL** | **Planned Phase C Scope — Exposed Immediately by Live Phase A UI** | Phase A intentionally scoped only master-data flag management (`Plan Rev 1.5 L213`). None of the four invoicing endpoints (`CreateInvoice`, `Convert`, `Add`, `Update`) or frontend modals read or enforce `tbl_merchandise.isinvoicible`. Additionally, `CreateInvoice` blindly trusts client totals and `GetByType`/`MapDocumentToDto` re-aggregate all child BL lines. |
| **C-02** | Server-side financial & security bypass in `POST /api/Document/createinvoice` | **CRITICAL** | **Pre-Existing Architecture Defect** | `CreateInvoice` persists client-supplied header totals (`total_ht_net_doc`, `total_tva_doc`, `total_discount_doc`, `total_net_ttc`) without recalculating from DB lines, has no DB transaction or row locking (`FOR UPDATE`), and never verifies `IsInvoicible`, `!IsDeleted`, or `!IsInvoiced` on child BLs. |
| **D-01** | Selective line-level and partial-quantity invoicing are **0% implemented** | **HIGH** | **Planned Phase C/D/E Scope** | All invoicing modals select entire BLs only (`docChildrenIds: number[]`). The database lacks `tbl_invoice_bl_line_allocation`, `tbl_document.invoicing_status`, and `tbl_document_merchandise.quantity_invoiced` (all scheduled in `v0.48` / Phases C–E). |
| **B-01** | All 4 Stock Settings filter dropdowns display raw internal values (`all`, `true`, `false`, numeric category IDs) instead of French labels | **MEDIUM** | **Phase A UI Defect** | [stock-tab.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/components/settings/stock-tab.tsx#L368-L456) uses `@base-ui/react/select` with self-closing `<SelectValue placeholder="..." />` and no explicit label `children` or `items` map. Unlike Radix UI, Base UI renders the raw `value` string (`"all"`, `"true"`, `"false"`, `"15"`) directly. |
| **A-01** | `Stock` tab wraps alone onto a second navigation row in `/settings` | **MEDIUM** | **Phase A UI Layout Defect** | [settings/page.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/app/settings/page.tsx#L112-L166) places 8 wide triggers (`px-8 py-3.5 gap-3`, plus inherited `flex-1` from [tabs.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/components/ui/tabs.tsx#L66)) inside a `flex-wrap` `TabsList`, exceeding standard desktop content width (~1,370px total) and stranding the 8th tab (`Stock`) as an orphan on row 2. |
| **A-02** | Settings tab triggers use Radix `data-[state=active]:` selector on a Base UI `Tabs` primitive | **LOW** | **Pre-Existing UI Styling Mismatch** | [tabs.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/components/ui/tabs.tsx#L3) wraps `@base-ui/react/tabs` (`data-active`), so the `data-[state=active]:bg-corp-blue-600` classes in [settings/page.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/app/settings/page.tsx#L115-L161) never match; active tabs fall back to `tabs.tsx`'s neutral `data-active:bg-background`. |

> **Key Architectural Context:**  
> Issues **A-01** and **B-01** are small, self-contained **Phase A UI polish defects** that can be fixed rapidly and safely with zero database or financial impact.  
> Issues **C-01 / C-02** and **D-01** are **NOT Phase A regressions** — Revision 1.5 explicitly excluded invoicing enforcement from Phase A (`L213`) and designed `v0.48` + `IInvoicingService` in **Phases C, D, and E** to solve them without corrupting customer ledgers, payments, credit notes, or cross-customer grouped invoices. However, because Phase A now exposes the `IsInvoicible` toggle to Admins in production, prioritizing the **Phase A UI hotfix** followed immediately by **Phase C** (or Phase B → Phase C per stakeholder priority) is strongly recommended.

---

## 2. Reproduction Scenario and Evidence

### 2.1 Issue A — Stock Tab Wrapped Alone on Row 2
- **Navigation:** `/settings` logged in as `Admin` or `SuperAdmin` on standard desktop viewport (`1280px–1536px` with sidebar visible).
- **Observed Code Evidence:** [settings/page.tsx:112-166](file:///home/ubuntu/acya-app/elance-app.ui/src/app/settings/page.tsx#L112-L166) renders 8 `<TabsTrigger>` items (`Entreprise`, `Paramètres`, `Numérotation`, `Audit`, `Impression`, `Fonctions / Postes`, `Plafond Journalier`, `Stock`), each with `px-8` (`64px` horizontal padding) + `20px` icon + `12px` gap + `whitespace-nowrap` + `flex-1` (inherited from [tabs.tsx:66](file:///home/ubuntu/acya-app/elance-app.ui/src/components/ui/tabs.tsx#L66)). Combined minimum width is ~`1,370px`, forcing the 8th tab (`Stock`) onto a second row alone.

### 2.2 Issue B — Raw `all` Displayed in All 4 Filter Dropdowns
- **Navigation:** `/settings?tab=stock` as `Admin` / `SuperAdmin`.
- **Observed Code Evidence:**
  - Initial filter state in [stock-tab.tsx:73-76](file:///home/ubuntu/acya-app/elance-app.ui/src/components/settings/stock-tab.tsx#L73-L76): `categoryFilter = 'all'`, `woodFilter = 'all'`, `invoicibleFilter = 'all'`, `negativeStockFilter = 'all'`.
  - All 4 dropdowns render `<SelectValue placeholder="..." />` with no children and no `items` prop ([stock-tab.tsx:380,405,427,449](file:///home/ubuntu/acya-app/elance-app.ui/src/components/settings/stock-tab.tsx#L380-L449)).
  - [select.tsx:4,21-29](file:///home/ubuntu/acya-app/elance-app.ui/src/components/ui/select.tsx#L21-L29) wraps `@base-ui/react/select` (`SelectPrimitive.Value`), which displays the literal `value` string (`"all"` initially, and `"true"`, `"false"`, or numeric category IDs such as `"12"` upon selection) whenever no `children` or `items` map is supplied.

### 2.3 Issue C — Confirmed Stakeholder Reproduction of `IsInvoicible = false` Ignored by Grouped Invoicing
Tracing the exact 7-step production reproduction step-by-step against deployed code (`1bccdad3`):

1. **BL created with one merchandise item** → Persisted in `tbl_document` (`type = 5`, `isinvoiced = false`) and `tbl_document_merchandise` (`merchandiseid = M`). `tbl_document_merchandise` has no `isinvoicible` column; the flag lives solely on `tbl_merchandise.isinvoicible`.
2. **Merchandise edited via Settings → Stock (`IsInvoicible = false`)** → `PATCH /api/Merchandise/{id}/flags` persists `tbl_merchandise.isinvoicible = FALSE` and writes an `AuditLogs` entry. *(Phase A worked as designed.)*
3. **User opens Grouped Daily Invoicing (`CustomerBatchConversionModal`)** → Calls `GET /api/Document/_type?_type=5` ([customer-batch-conversion-modal.tsx:133-148](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/customer-batch-conversion-modal.tsx#L133-L148)).
4. **`DocumentController.GetByType`** ([DocumentController.cs:182](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L182)) returns the BL with `merchandises[0].isinvoicible = false` — **accurately reflecting the updated master-data value**.
5. **Frontend filters BLs ONLY by date, `!doc.isinvoiced`, and `!doc.isdeleted`** ([customer-batch-conversion-modal.tsx:138-147](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/customer-batch-conversion-modal.tsx#L138-L147)) — completely ignoring `doc.merchandises[*].isinvoicible`. The BL remains selectable.
6. **Frontend computes invoice totals from full BL headers** (`bl.total_ht_net_doc`, `bl.total_tva_doc`, `bl.total_net_ttc`) ([customer-batch-conversion-modal.tsx:215-240](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/customer-batch-conversion-modal.tsx#L215-L240)) and posts `{ invoiceDoc, docChildrenIds: [bl.id] }` to `POST /api/Document/createinvoice`.
7. **Backend `DocumentController.CreateInvoice`** ([DocumentController.cs:1743-1862](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L1743-L1862)) saves the client-computed totals verbatim, loads `childDocuments` **without** `.Include(dm => dm.Merchandise)`, marks `childDocument.IsInvoiced = true`, and blindly clones every `DocumentMerchandise` row onto the new `customerInvoice`.

---

## 3. Root Cause Analysis for Each Issue

### 3.1 Issue A — Stock Tab Position (`MEDIUM`)

- **File:** [elance-app.ui/src/app/settings/page.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/app/settings/page.tsx#L111-L167) and [elance-app.ui/src/components/ui/tabs.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/components/ui/tabs.tsx#L26-L78)
- **Root Cause:**
  1. `SettingsPage` renders 8 top-level `TabsTrigger` buttons for `Admin`/`SuperAdmin` inside `max-w-[1400px]`.
  2. Each trigger overrides padding to `px-8 py-3.5` (`64px` horizontal padding per tab) with `gap-3` and `w-5 h-5` icons, while inheriting `flex-1 whitespace-nowrap` from `tabs.tsx:66`.
  3. At typical desktop widths (`1280px–1536px` minus ~`260px` sidebar), the first 7 tabs consume ~100% of available row width, pushing `Stock` onto row 2 alone. Furthermore, `flex-1` causes the lone wrapped trigger to stretch awkwardly across the second row.
- **Architectural Assessment — First-Level Tab vs. Sub-Tab of `Paramètres`:**
  - [ParamsTab](file:///home/ubuntu/acya-app/elance-app.ui/src/components/settings/params-tab.tsx#L25-L198) (`?tab=params&section=...`) is accessible to **non-Admin** users holding the `configuration` permission ([settings/page.tsx:67](file:///home/ubuntu/acya-app/elance-app.ui/src/app/settings/page.tsx#L67)), and groups lookup tables (`Taxes & TVA`, `Dimensions`, `Catégories`, `Transporteurs`, `Banques`, `Flux & Automations`).
  - By contrast, `Plafond Journalier` (`ceiling`) and `Stock` (`stock`) are strictly **Admin / SuperAdmin governance tabs** (`ADMIN_ONLY_SETTINGS_TABS = ['ceiling', 'stock']`).
  - **Recommended UI Solution (Option 1 — Strongly Recommended):** Keep `Stock` as a **first-level Admin tab** (preserving `/settings?tab=stock`, clean RBAC isolation, and all Phase A tests/URLs) and make the top `TabsList` compact and cleanly responsive:
    - Override `flex-1` with `flex-none` (or `shrink-0`) on each `TabsTrigger`.
    - Compact trigger padding from `px-8 py-3.5 gap-3` to `px-4 xl:px-5 py-2.5 gap-2 text-xs xl:text-sm` (matching `ParamsTab`'s clean density).
    - Use `flex items-center overflow-x-auto no-scrollbar` (or `flex-nowrap overflow-x-auto` below `xl`, fitting all 8 tabs cleanly on **1 single row** at `>= 1280px` with zero orphan wrap).
    - Optionally align active styling with Base UI's `data-active:` attribute (resolving LOW finding `A-02`).
  - **Alternative (Option 2):** Nest `Stock` inside `ParamsTab` (`?tab=params&section=stock`) with `isAdmin` gating and a backward-compatible redirect from `?tab=stock`. *Not recommended* because it mixes Admin-only governance into a `configuration`-permission tab and already adds a 7th sub-tab inside `ParamsTab` (which would re-introduce wrapping there on smaller screens).

### 3.2 Issue B — Filter Labels Displaying `all` (`MEDIUM`)

- **File:** [elance-app.ui/src/components/settings/stock-tab.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/components/settings/stock-tab.tsx#L368-L456) and [elance-app.ui/src/components/ui/select.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/components/ui/select.tsx#L4-L29)
- **Root Cause:**
  1. The application uses `@base-ui/react/select` (`v1.x`), **not** `@radix-ui/react-select`.
  2. In Base UI, `<Select.Value>` renders the raw `value` string directly unless either:
     - Explicit label text is passed as `children` to `<SelectValue>{label}</SelectValue>` (the pattern already used in [customer-batch-conversion-modal.tsx:591-600](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/customer-batch-conversion-modal.tsx#L591-L600) and [bl-to-invoice-modal.tsx:328-331](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/bl-to-invoice-modal.tsx#L328-L331)), **or**
     - An `items` lookup map (`Record<string, string>`) is passed to `<Select items={...}>`.
  3. In `stock-tab.tsx`, `'all'`, `'true'`, `'false'`, and `String(cat.id)` are **internal technical filter values** (converted to `undefined | true | false | number` in `query` at `L91-110` before calling `GET /api/Merchandise/settings`). Because all four `<SelectValue />` tags are self-closing, Base UI prints the raw internal values directly inside the trigger:

| Filter Dropdown | Internal Technical Values | Currently Displayed in Trigger | Expected French Label in Trigger |
| :--- | :--- | :--- | :--- |
| Catégorie (`L368-390`) | `'all'`, `String(cat.id)` | `all`, `12`, `15` | `Toutes catégories`, `{cat.description \|\| cat.reference}` |
| Type article (`L393-412`) | `'all'`, `'true'`, `'false'` | `all`, `true`, `false` | `Tous types`, `Articles bois`, `Hors bois` |
| Facturabilité (`L415-434`) | `'all'`, `'true'`, `'false'` | `all`, `true`, `false` | `Facturation : Tous`, `Facturable`, `Non facturable` |
| Stock négatif (`L437-456`) | `'all'`, `'true'`, `'false'` | `all`, `true`, `false` | `Stock négatif : Tous`, `Autorisé`, `Bloqué` |

- **Audit of Other Potential Untranslated Strings on `StockTab`:**
  - Verified all remaining text in [stock-tab.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/components/settings/stock-tab.tsx), [use-merchandise.ts](file:///home/ubuntu/acya-app/elance-app.ui/src/hooks/use-merchandise.ts), and [table-pagination.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/components/shared/table-pagination.tsx).
  - KPI headers, table columns, tooltips, bulk action buttons, empty/error states, and Sonner toasts are **100% in French**.
  - `TablePagination` (`L41`) uses `<SelectValue placeholder={pageSize} />`, which displays correctly only because the internal value (`"25"`) equals the displayed numeric label (`25`).
  - Minor cosmetic note: Row label at `stock-tab.tsx:721` displays abbreviated `"Non fact."` (consistent with compact table cell width `min-w-[76px]`, vs `"Non facturable"` in dropdown).
  - **API Contract Preservation:** Fixing `<SelectValue>` rendering preserves `'all' | 'true' | 'false'` internal state and `GET /api/Merchandise/settings` query parameters with zero API change.

### 3.3 Issue C — `IsInvoicible` Not Respected by Grouped & Individual Invoicing (`CRITICAL`)

- **Root Cause (Layered):**
  1. **Architectural Boundary (Revision 1.5):** Phase A deliberately stopped at master-data flag configuration (`Plan Rev 1.5 Section 5, Phase A, L213: "Excluded: Behavioral enforcement of AllowNegativStock (Phase B) or IsInvoicible (Phase C)"`).
  2. **Frontend Grouped & Single Modals:**
     - [CustomerBatchConversionModal](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/customer-batch-conversion-modal.tsx#L133-L299) (Daily Grouped), [CustomerSingleBatchConversionModal](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/customer-single-batch-conversion-modal.tsx#L137-L285) (Customer Grouped), and [BLToInvoiceModal](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/bl-to-invoice-modal.tsx#L90-L157) (Single BL → Invoice) never inspect `bl.merchandises` or `isinvoicible`, sum whole-BL header totals, and submit `{ invoiceDoc, docChildrenIds }`.
  3. **Frontend Direct Invoice Creation:**
     - [DocumentFormShell](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/document-form-shell.tsx#L1364) does not filter or block `isInvoicible === false` merchandises when creating/editing a `customerInvoice`, and even hardcodes `item.isinvoicible = true` in the outgoing payload (`L1364`).
  4. **Backend Invoice Creation & Conversion Endpoints (ZERO Server-Side Enforcement):**
     - `POST /api/Document/createinvoice` ([DocumentController.cs:1642-1969](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L1642-L1969)) trusts client-computed totals (`L1743-1746`), loads child BLs without `Merchandise` (`L1824-1827`), clones all `DocumentMerchandises` unconditionally (`L1840-1861`), and marks every BL `IsInvoiced = true` (`L1831`).
     - `POST /api/Document/{parentId}/convert` ([DocumentController.cs:2531-2670](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L2531-L2670)) delegates to `Add(dto, bypassStockUpdate: parentMovedStock)` with zero `IsInvoicible` check.
     - `POST /api/Document` (`Add`, [DocumentController.cs:1179-1312](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L1179-L1312)) and `PUT /api/Document/{id}` (`Update`, [DocumentController.cs:2260-2350](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L2260-L2350)) preserve existing `Merchandise.IsInvoicible` flags (Phase A fix), but **never reject** `IsInvoicible == false` lines on `DocumentTypes.customerInvoice`.
  5. **Backend Invoice Read Leak:**
     - `DocumentController.GetByType` ([DocumentController.cs:123-148](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L123-L148)) and `MapDocumentToDto` ([DocumentController.cs:826-851](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L826-L851)) ignore `invoice.DocumentMerchandises` whenever `ChildDocuments.Any()` is true and re-aggregate **every line from every child BL** — which would leak excluded non-invoicible lines back into invoice list views unless fixed alongside `CreateInvoice`.

### 3.4 Issue D — Selective and Partial Merchandise Invoicing (`HIGH`)

- **Root Cause:** The existing data model and API contracts are strictly **whole-document binary**:
  - `GenerateInvoiceDto` ([GenerateInvoiceDto.cs:9-17](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/GenerateInvoiceDto.cs#L9-L17)) accepts only `DocumentDto? invoiceDoc` and `int[]? docChildrenIds` — there is no line-ID or quantity selection contract.
  - Live production database (`tenant_socobois` verified read-only) has only binary `tbl_document.isinvoiced (boolean)` and `tbl_document_document_relationship (parent_document_id, child_document_id)`. Neither `tbl_invoice_bl_line_allocation`, `tbl_document.invoicing_status`, nor `tbl_document_merchandise.quantity_invoiced` exists yet (all planned in migration `v0.48` under Phase C).
  - Neither `CustomerBatchConversionModal` nor `CustomerSingleBatchConversionModal` displays BL merchandise lines at all — they render a flat table of 1 row per BL (`Sélection | Client | Document | Date | Montant TTC`).

---

## 4. Exact Frontend Components and Backend Services Involved

### Frontend Components & Services

| Component / File | Role in Issues A–D | Exact Lines |
| :--- | :--- | :--- |
| [settings/page.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/app/settings/page.tsx) | Top-level Settings tabs (`TabsList`, `ADMIN_ONLY_SETTINGS_TABS`) | `L21-22`, `L111-167` |
| [tabs.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/components/ui/tabs.tsx) | Base UI `Tabs` wrapper (`flex-1`, `data-active:`) | `L3`, `L26-78` |
| [params-tab.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/components/settings/params-tab.tsx) | Reference sub-tab architecture inside `Paramètres` | `L25`, `L176-198` |
| [stock-tab.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/components/settings/stock-tab.tsx) | Stock settings filters with missing `<SelectValue>` labels | `L73-76`, `L368-456` |
| [select.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/components/ui/select.tsx) | Base UI `SelectPrimitive.Value` wrapper | `L4`, `L21-29` |
| [customer-batch-conversion-modal.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/customer-batch-conversion-modal.tsx) | Daily Grouped Invoicing modal (cross-customer, `discountPercent`, `isRounded`, whole-BL only, `isservice: true`, hardcoded `billingstatus: Billed` & `updatedbyid: 1`) | `L126-161`, `L214-319`, `L355-409` |
| [customer-single-batch-conversion-modal.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/customer-single-batch-conversion-modal.tsx) | Customer Grouped Invoicing modal (single-customer date range, whole-BL only, hardcoded `billingstatus: Billed` & `updatedbyid: 1`) | `L133-164`, `L211-288` |
| [bl-to-invoice-modal.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/bl-to-invoice-modal.tsx) | Single BL → Invoice modal (calls `/Document/createinvoice`, whole-BL only) | `L90-180` |
| [document-form-shell.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/document-form-shell.tsx) | Direct Customer Invoice creation/edit form (hardcodes `item.isinvoicible = true`, no non-invoicible guard) | `L1336-1369` |
| [sales/page.tsx](file:///home/ubuntu/acya-app/elance-app.ui/src/app/sales/page.tsx) | Hosts `CustomerBatchConversionModal`, `CustomerSingleBatchConversionModal`, `BLToInvoiceModal`, and BL invoicing status badges | `L66-68`, `L257-260`, `L1702-1730` |

### Backend Controllers, Services & Entities

| Component / File | Role in Issues C & D | Exact Lines |
| :--- | :--- | :--- |
| [DocumentController.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs) | `GetByType` (`L52-218`), `MapDocumentToDto` (`L825-925`), `Add` (`L1120-1330`), `DeleteSoft` (`L1525-1632`), `CreateInvoice` (`L1642-1969`), `GetInvoiceById` (`L1974-2068`), `Update` (`L2117-2350`), `Convert` (`L2531-2670`) | All listed |
| [GenerateInvoiceDto.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/GenerateInvoiceDto.cs) | Whole-BL-only payload (`invoiceDoc`, `docChildrenIds`) | `L9-17` |
| [AccountService.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/AccountService.cs) | `SyncLedgerForInvoiceAsync` (deletes full same-customer BL debit) & `ResyncAllLedgerAsync` (binary `IsInvoiced`, drops `PAYMENT_REJECTED`, drops cross-customer BLs) | `L263-390` |
| [DocumentPaymentSummaryService.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/DocumentPaymentSummaryService.cs) | 1:1 `Dictionary<int, LinkedInvoiceProjection>` per BL (cannot represent multi-invoice partial splits) | `L63-152`, `L257-320` |
| [PaymentService.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PaymentService.cs) | `EnsureNotInvoicedDeliveryNote` & `GetCustomerRecouvrementAsync` assume binary `IsInvoiced` | `L303`, `L550-572`, `L717`, `L840-875` |
| [ReportService.cs](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/ReportService.cs) & `DeepSearchController.cs` | Sales/margin analytics assume binary `IsInvoiced` (double-counting risk on partially invoiced BLs) | Per Rev 1.5 §7.4 |

---

## 5. Relevant API Endpoints and SQL / Database Schema

### Relevant API Endpoints

| Endpoint | Current Implementation | `IsInvoicible` Check? | Line-Level Selection? |
| :--- | :--- | :---: | :---: |
| `GET /api/Document/_type?_type=5` | Returns ALL customer BLs in tenant with full object graph (`AsSplitQuery`); projects live `isinvoicible = dm.Type == TransportFee \|\| dm.Merchandise.IsInvoicible` (`L182`) | Read-only projection only; no filter | N/A |
| `POST /api/Document/createinvoice` | Creates customer/supplier invoice from `docChildrenIds[]`; trusts client totals; clones all child lines; sets `childDocument.IsInvoiced = true`; transfers/synthesizes payments; syncs ledger | **NO** | **NO** |
| `POST /api/Document/{parentId}/convert` | Converts single parent doc via `Add(dto, bypassStockUpdate)`; stores inverted relationship `Parent=BL, Child=Invoice`; sets `parentDoc.IsInvoiced = true` | **NO** | **NO** |
| `POST /api/Document` (`type = 6`) | Creates direct `customerInvoice`; Phase A prevents clobbering `Merchandise.IsInvoicible`, but does NOT reject `IsInvoicible = false` items | **NO** | Direct lines |
| `PUT /api/Document/{id}` (`type = 6`) | Updates `customerInvoice`; preserves `Merchandise.IsInvoicible`, does NOT reject `IsInvoicible = false` items | **NO** | Direct lines |
| `DELETE /api/Document/DeleteSoft/{id}` | Soft-deletes invoice, resets `blDoc.IsInvoiced = false` if no other active invoice, deletes invoice ledger entry (does **not** restore BL ledger entry!) | N/A | N/A |

### Verified Production Database Schema (`tenant_socobois`, Read-Only Check `2026-12-08`)

- **`tbl_merchandise`:** `id (integer)`, `isinvoicible (boolean NOT NULL DEFAULT true)`, `allownegativstock (boolean NOT NULL DEFAULT false)`, `isdeleted (boolean NOT NULL)` + `idx_tbl_merchandise_settings_flags (isdeleted, isinvoicible, allownegativstock)`.
- **`tbl_document`:** `id (integer)`, `type (integer)`, `isinvoiced (boolean NOT NULL)` *(binary only)*, `billingstatus (integer NOT NULL)`, `isservice (boolean NOT NULL)`, `counterpartid (integer)`, `isdeleted (boolean NOT NULL DEFAULT false)`, `total_credit_notes (numeric DEFAULT 0)`. **No `invoicing_status` column exists yet.**
- **`tbl_document_merchandise`:** `id (integer)`, `documentid (integer NOT NULL)`, `merchandiseid (integer NULL)` *(NULL for `TransportFee`)*, `quantity (numeric NOT NULL)`, `discount_percentage (numeric NOT NULL)`, `cost_net_ht (numeric NOT NULL)`, `tva_value (numeric NOT NULL)`, `cost_ttc (numeric NOT NULL)`. **No `isinvoicible` column (master-data authoritative) and no `quantity_invoiced` column exists yet.**
- **`tbl_document_document_relationship`:** `parent_document_id (integer)`, `child_document_id (integer)`. Only tracks document-to-document links, not line-to-line allocations.
- **`tbl_invoice_bl_line_allocation`:** **Does not exist yet** (scheduled in `v0.48` / Phase C).

---

## 6. Current Behavior vs. Expected Business Behavior (Direct Answers to All 8 Questions)

| # | Investigation Question | Current Behavior (Live Prod `1bccdad3`) | Expected Business Behavior |
| :---: | :--- | :--- | :--- |
| **1** | Does the grouped invoicing BL retrieval query filter out non-invoiceable merchandise? | **NO.** Calls `GET /api/Document/_type?_type=5` and filters client-side solely on `creationdate`, `!isinvoiced`, `!isdeleted`. | Dedicated `GET /api/Document/invoiceable-bls` (or server-side filtering) evaluates live `tbl_merchandise.isinvoicible` and marks non-invoicible lines ineligible (excluding BLs with 0 eligible remaining lines). |
| **2** | Does the backend validate `IsInvoicible` again during invoice creation? | **NO.** `CreateInvoice` does not even join `tbl_merchandise` (`L1824-1827`). | `InvoicingService` MUST reload authoritative DB `tbl_merchandise.isinvoicible` inside the transaction, exclude `IsInvoicible == false` lines (`TransportFee` allowed per D6), and reject HTTP `400` if 0 invoiceable lines remain (or if a caller explicitly requests a non-invoicible line). |
| **3** | Is eligibility checked using current master-data value or a historical value stored in the BL? | **Neither is checked.** `tbl_document_merchandise` has no `isinvoicible` column; `GetByType` projects live `tbl_merchandise.isinvoicible`. | Must check **current master-data `tbl_merchandise.isinvoicible`** at invoice generation time, regardless of whether the flag changed before or after BL creation. |
| **4** | If a BL contains both invoiceable and non-invoiceable merchandise, does the system include the entire BL? | **YES.** All lines are cloned onto the invoice, full BL header totals are billed, and `bl.IsInvoiced = true`. | Invoice MUST include **only** the `IsInvoicible = true` (and `TransportFee`) lines, recalculate HT/Discount/TVA/Stamp/TTC server-side in `decimal`, leave the original BL untouched, and preserve uninvoiced commercial debt on the BL ledger. |
| **5** | Can a BL containing only non-invoiceable merchandise still appear in grouped invoicing selection? | **YES.** Appears normally and can be converted into a full customer invoice. | Must NOT be invoiceable; excluded from selectable BLs (or shown as having 0 invoiceable lines with selection disabled) and rejected server-side with HTTP `400` if submitted. |
| **6** | Does the frontend calculate invoice totals using all BL lines, including non-invoiceable items? | **YES.** All 3 conversion modals sum `bl.total_ht_net_doc`, `bl.total_tva_doc`, `bl.total_net_ttc` directly from BL headers. | Frontend preview must calculate totals strictly from eligible/selected lines (matching backend `decimal` rounding to `0.000 DT`), and backend must independently compute final persisted totals. |
| **7** | Can a direct API request bypass the eligibility restriction? | **YES — on all 4 invoice endpoints** (`createinvoice`, `{id}/convert`, `POST /Document`, `PUT /Document/{id}`). | **Impossible.** Server-side enforcement in `InvoicingService` (BL→Invoice) and `DocumentController.Add`/`Update` (Direct Customer Invoice) must reject any non-invoicible merchandise regardless of client payload. |
| **8** | Does the same issue exist in individual invoicing workflows? | **YES — across every customer invoicing path:** `BLToInvoiceModal` (`/createinvoice`), `CustomerSingleBatchConversionModal` (`/createinvoice`), `POST /Document/{id}/convert`, and Direct Customer Invoice (`DocumentFormShell` → `POST/PUT /Document`). | Must be enforced uniformly across **all** customer invoicing workflows (while keeping `supplierInvoice` independent of `IsInvoicible` per Revision 1.5 Decision D4). |

---

## 7. Security and Server-Side Enforcement Analysis

Even if the frontend modals were patched to hide non-invoicible BLs or lines, **the current backend remains completely bypassable** due to four server-side gaps:

1. **Zero Server-Side `IsInvoicible` Enforcement (`CRITICAL`):**
   - `POST /api/Document/createinvoice` never inspects `tbl_merchandise.isinvoicible`.
   - `POST /api/Document` (`Add`), `PUT /api/Document/{id}` (`Update`), and `POST /api/Document/{parentId}/convert` accept `customerInvoice` payloads referencing `IsInvoicible = false` merchandises.
2. **Client-Side Financial Tampering Vulnerability (`CRITICAL`):**
   - `DocumentController.CreateInvoice` (`L1743-1746`) writes `genDto.invoiceDoc.total_ht_net_doc`, `total_tva_doc`, `total_discount_doc`, and `total_net_ttc` directly to `tbl_document` without recomputing from DB lines, unit prices, or tax rates. An authenticated user or buggy client can persist an invoice whose header totals do not match its lines (already evidenced in production by `DiscountDivergent = 7/7` in `tenant_socobois`).
3. **Missing State, Transaction & Concurrency Guards (`HIGH`):**
   - `CreateInvoice` does NOT wrap invoice insert + line cloning + BL flag update + payment transfer in an explicit DB transaction (`BeginTransactionAsync`).
   - `CreateInvoice` does NOT verify `!childDocument.IsDeleted` or `!childDocument.IsInvoiced` before invoicing a BL — a direct API call can invoice a deleted or already-invoiced BL twice!
   - `lock (_repository)` (`L1711`) locks a Scoped repository instance (ineffective across concurrent HTTP requests); concurrent requests can collide on document numbering or create duplicate invoices for the same BL lines.
4. **Hardcoded Audit Attribution (`MEDIUM`):**
   - Both `CustomerBatchConversionModal` (`L288`) and `CustomerSingleBatchConversionModal` (`L271`) hardcode `updatedbyid: 1`, and `CreateInvoice` trusts `genDto.invoiceDoc.updatedbyid` instead of resolving the authenticated user from JWT claims.

---

## 8. Financial Integrity Risks & Historical Compatibility Analysis

Enforcing `IsInvoicible = false` in grouped invoicing **cannot** be treated as a simple `Where(dm => dm.Merchandise.IsInvoicible)` filter without addressing these verified production financial mechanics (confirmed by GATE 1 live audit data):

| Financial Mechanism | Live Production Evidence (GATE 1) | Risk If Naive Filtering Is Applied Without Phase C/E Accounting Rules | Required Preservation / Safe Rule |
| :--- | :--- | :--- | :--- |
| **Cross-Customer Grouped Invoicing** | Active in `tenant_socobois` (`6/7` BL invoices, `10/12` cross-customer links) and `public` (`2/2`, `4` links) | Deleting or mis-attributing cross-customer BL ledger debits corrupts balances on both original BL customers and the billed recipient customer. *(Note: `ResyncAllLedgerAsync` already has a pre-existing bug skipping cross-customer invoiced BLs!)* | Preserve cross-customer daily grouped invoicing. Keep cross-customer BL ledger debits intact on original customers' ledgers in both `SyncLedgerForInvoiceAsync` and `ResyncAllLedgerAsync`. |
| **Partial / Excluded-Line BL Ledger Debt** | `tenant_socofeb` has **`184 / 278`** active `isinvoicible = FALSE` merchandises (`public`: `9`, `tenant_tucobois`: `1`) | Currently `AccountService.SyncLedgerForInvoiceAsync` (`L282-285`) **deletes the entire BL ledger entry** for same-customer invoices. If a 10,000 DT BL has 4,000 DT non-invoicible goods excluded and produces a 6,000 DT invoice, deleting the BL ledger entry **silently erases 4,000 DT of legitimate customer debt!** | Use Revision 1.5 §7.2 formula: `BL_Uninvoiced_Gross_TTC(B) = max(0, B.TotalTTC - Sum(same-customer active invoiced_ttc))`. Update BL ledger Debit to the uninvoiced remainder (`4,000 DT`); delete only when `<= 0.005 DT`. Never subtract `B.TotalCreditNotes` from BL Debit (prevents credit-note double-deduction). |
| **Synthetic `Règlement Facture Groupée` Payments** | `3` active synthetic payments in `tenant_socobois` (`DocumentController.cs:1915-1939`) | Currently `CreateInvoice` sums **all** non-bounced payments on every child BL and transfers (same customer) or creates a synthetic payment (cross-customer) for the full sum — even if part of the BL was excluded (`IsInvoicible = false`) or unbilled! That over-credits the invoice and breaks customer balances. | Preserve historical synthetic payments untouched. Per Decision **D7**, transfer same-customer BL payments ONLY when a BL transitions `NotInvoiced → FullyInvoiced` in a single 100%-BL invoice (zero excluded lines). Otherwise keep BL payments on the BL and reconcile excess credit via §7.2 (`AvailableCustomerCredits`). Cap/reconcile cross-customer synthetic payments strictly to allocated invoiced amounts (or require explicit stakeholder sign-off before altering cross-customer synthetic payment behavior). |
| **`DailyBatchSig` (`isservice = true`) & `DiscountDivergent`** | `7/7` BL invoices in `tenant_socobois` (`DailyBatchSig = 7`, `DiscountDivergent = 7`); `1/1` in `tenant_socofeb` | Currently grouped `discountPercent` reduces header HT/TVA only, while cloned lines retain un-discounted amounts (`Sum(Lines) != Header`). With excluded lines, header-only math diverges further and breaks Qwerty accounting & printed TVA breakdowns. | Compute invoice lines & headers authoritatively server-side in `decimal` (`MidpointRounding.AwayFromZero`, 3 decimals), applying grouped `discountPercent` proportionally to each included line (`EffectiveDiscountPct`) so `Sum(Line NetHT) == Header NetHT` and `Sum(Line TVA) == Header TVA` to `0.000 DT`. Do not retroactively alter historical invoices. |
| **`WholeDinarProxy` (`isRounded` checkbox)** | `1` invoice in `tenant_socobois` (`customer-batch-conversion-modal.tsx:239-240`) | Currently `isRounded` modifies only `total_net_payable` on the DTO (which `CreateInvoice` does not persist separately from `TotalCostNetTTCDoc`), or creates a hidden rounding gap between `HT + TVA + Stamp` and `TTC`. | Confirm with `socobois` ops (Revision 1.5 Decision **Q1**) whether `isRounded` is still needed; if kept, model it transparently without breaking `HT + TVA + Stamp == TTC` accounting invariants. |
| **VAT, Discounts & Fiscal Stamp (`TransportFee`)** | `TransportFee` has `19%` TVA (`D6`); `print-utils.ts:88-93` mislabels `TransportFee` VAT | Recalculating partial/filtered BL invoices must preserve per-line VAT rates (`7%`, `13%`, `19%`), include `TransportFee` (`19%`), preserve per-line discounts, and apply Fiscal Stamp once at invoice header level (`TotalCostNetTTCDoc = NetHT + TVA + Stamp`). | Centralize in `InvoiceCalculationEngine` (`decimal`); fix `print-utils.ts` `TransportFee` 19% VAT breakdown. |
| **Existing BL-to-Invoice Links & Payment Summaries** | `0` inverted links in prod (`GATE 1`); `DocumentPaymentSummaryService` uses 1:1 `Dictionary<int, LinkedInvoiceProjection>` | If a BL is partially invoiced across 2+ invoices (Phase E), 1:1 `linkedInvoiceByBlId` drops 2nd+ invoices, and `DocumentController.DeleteSoft` fails to restore BL ledger entries on invoice cancellation. | Preserve all existing `tbl_document_document_relationship` rows untouched. Add `tbl_invoice_bl_line_allocation` (`v0.48`) in Phase C; upgrade `DocumentPaymentSummaryService` to `linked_invoices[]` + `invoicing_summary` in Phase E; restore BL ledger entries in `DeleteSoft` in Phase C. |
| **Pre-Existing Unpaid Batch Invoice Bug** | Both batch modals send `billingstatus: BillingStatus.Billed` (`customer-batch-conversion-modal.tsx:277`) | Unpaid grouped invoices are saved as `Billed` (Paid), hiding them from `GetCustomerRecouvrementAsync` until overwritten! | Fix both modals to send `BillingStatus.NotBilled` (server computes final status from actual valid transferred payments) and resolve `updatedbyid` from JWT claims. |

---

## 9. Gap Analysis Against Implementation Plan Revision 1.5

### Capability Matrix — Current Production vs. Revision 1.5 Target

| Capability | Current Production (`1bccdad3`) | Revision 1.5 Target Phase | Gap Summary |
| :--- | :---: | :---: | :--- |
| **Settings → Stock UI & Master-Data Flag Protection** | **LIVE** *(with 2 minor UI bugs: A-01 tab wrap, B-01 `<SelectValue>` raw labels)* | **Phase A** | Fix A-01 & B-01 via small Phase A UI hotfix. |
| **Negative Stock Enforcement (`AllowNegativStock`)** | **NOT IMPLEMENTED** (`GetStockQuantities` does not yet project `isInvoicible` or `allowNegativeStock`) | **Phase B** | Direct Invoice frontend picker also depends on `GetStockQuantities` accurately projecting `isInvoicible`! |
| **Complete BL Invoicing (Single & Multi-BL)** | **LIVE** *(legacy whole-BL, client-computed totals)* | Existing (hardened in **Phase C**) | Lacks DB transaction, row locks, server-side `decimal` recalculation, and `!IsDeleted`/`!IsInvoiced` checks. |
| **Exclusion of Non-Invoiceable Merchandise (`IsInvoicible = false`)** | **0% IMPLEMENTED** | **Phase C** (`v0.48` + `IInvoicingService`) | Missing across Direct Invoice (`Add`/`Update`), Single BL (`BLToInvoiceModal`/`Convert`), Daily Grouped, and Customer Grouped; `GetByType`/`MapDocumentToDto` leak child BL lines; ledger/reporting/delete reversal not allocation-aware. |
| **Selective Merchandise-Line Invoicing** | **0% IMPLEMENTED** | **Phase D** | Missing `GET /api/Document/invoiceable-bls`, `selectedLines[]` DTO contract, `document_merchandise_id` exposure, and shared `GroupedInvoiceLineSelector` component. |
| **Partial-Quantity Invoicing & Unbilled Retention** | **0% IMPLEMENTED** | **Phase C** (`v0.48` schema) + **Phase D** (backend qty support) + **Phase E** (multi-invoice lifecycle, `409 Conflict`, Recouvrement, `DocumentPaymentSummaryService`, `DeepSearch`) | `tbl_invoice_bl_line_allocation`, `invoicing_status`, `quantity_invoiced`, `FOR UPDATE` concurrency guard, multi-invoice summaries, and §7.2 payment/credit-note reconciliation not yet built. |

---

## 10. Recommended Remediation Architecture

Preserve the **Revision 1.5 unified architecture** — do **not** implement quick client-side workarounds or throwaway backend patches that bypass `v0.48` allocations and risk corrupting ledgers or historical compatibility:

1. **Immediate Phase A UI Hotfix (Zero DB / Zero Financial Risk):**
   - **Fix Issue A-01 (`settings/page.tsx`):** Keep `Stock` as a first-level Admin tab; update `TabsTrigger` classes to `flex-none px-4 xl:px-5 py-2.5 gap-2` with `overflow-x-auto` fallback on `TabsList` so all 8 tabs fit cleanly on **one single row** on standard desktop viewports; align active state with Base UI `data-active:` styling (`A-02`).
   - **Fix Issue B-01 (`stock-tab.tsx`):** Pass explicit French display labels inside `<SelectValue>{...}</SelectValue>` (or Base UI `<Select items={...}>`) for all 4 filters (`categoryFilter`, `woodFilter`, `invoicibleFilter`, `negativeStockFilter`) while keeping internal state values (`'all' | 'true' | 'false' | catId`) and API contracts 100% unchanged. Add Vitest assertions verifying rendered French trigger labels in both default (`all`) and selected (`true`, `false`, category ID) states.
2. **Phase B (`AllowNegativStock` + `GetStockQuantities` Projection):**
   - Populates accurate `allowNegativeStock` and `isInvoicible` on `POST /api/Stock/GetBySite` (needed by `DocumentFormShell` for both Phase B negative stock and Phase C direct-invoice `IsInvoicible` gating).
3. **Phase C (`v0.48` Allocation Schema + `IInvoicingService` + Server-Side `IsInvoicible` Enforcement — Resolves CRITICAL Issue C):**
   - Deploy permanent additive `v0.48` schema (`tbl_invoice_bl_line_allocation`, `tbl_document.invoicing_status`, `tbl_document_merchandise.quantity_invoiced`, idempotent historical backfill).
   - Introduce `IInvoicingService` + `InvoiceCalculationEngine` (`decimal`, 3-decimal `MidpointRounding.AwayFromZero`) inside `BeginTransactionAsync()` + `SELECT ... FOR UPDATE` + `pg_advisory_xact_lock`.
   - Enforce `IsInvoicible == false` **server-side** on:
     - `POST /api/Document/createinvoice` (automatic line exclusion + HTTP `400` if 0 invoiceable lines remain + authoritative server-side totals + line-proportional grouped discount).
     - `POST /api/Document/{parentId}/convert` (unify BL→Invoice through `IInvoicingService`, canonical `Parent = Invoice, Child = BL`).
     - `POST /api/Document` & `PUT /api/Document/{id}` (HTTP `400 MERCHANDISE_NOT_INVOICIBLE` on `customerInvoice`; `supplierInvoice` unaffected per D4; `TransportFee` allowed per D6).
   - Fix `GetByType` / `MapDocumentToDto` to read `d.DocumentMerchandises` first (eliminating excluded-line leakage on invoice lists).
   - Fix `AccountService.SyncLedgerForInvoiceAsync`, `ResyncAllLedgerAsync`, `DocumentController.DeleteSoft`, `ReportService`, and batch modal bugs (`BillingStatus.NotBilled`, JWT `updatedbyid`).
   - Update all 3 conversion modals (`CustomerBatchConversionModal`, `CustomerSingleBatchConversionModal`, `BLToInvoiceModal`) to preview included vs. excluded (`IsInvoicible = false`) lines and recalculated totals, and gate `DocumentFormShell` for Direct Customer Invoices.
4. **Phases D & E (Selective Line & Partial-Quantity Invoicing — Resolves Issue D):**
   - **Phase D:** Add `GET /api/Document/invoiceable-bls`, extend `GenerateInvoiceDto` with optional `selectedLines[]`, and embed shared `GroupedInvoiceLineSelector` across all 3 conversion modals.
   - **Phase E:** Activate multi-invoice-per-BL lifecycle (`409 Conflict` duplicate guard, BL edit/delete lock when `InvoicingStatus != NotInvoiced`, `DocumentPaymentSummaryService` `linked_invoices[]`, `PaymentService` §7.2 prepayment/credit-note reconciliation, `DeepSearchController`, 3-state BL UI badges), verified on Option B staging (`tenant_socobois` clone) at GATE 6 before production release at GATE 7.

---

## 11. Proposed Implementation Phases and Dependencies

| Order | Work Package | Scope | Dependencies | Risk Level |
| :---: | :--- | :--- | :--- | :---: |
| **Step 1** | **Phase A.1 — UI Hotfix (Issues A & B)** | Fix `/settings` single-row tab layout (`A-01`/`A-02`) + Base UI `<SelectValue>` French labels on all 4 filters (`B-01`) + Vitest tests | Stakeholder approval only; zero DB migration | **LOW** |
| **Step 2** | **Phase B — Negative Stock Management** | `StockRepository.GetStockQuantities` (projects `allowNegativeStock` & `isInvoicible`), `HandleTransaction`, `InsertFirstTransaction`, wood lengths, `DocumentFormShell` | Phase A deployed (done); stakeholder approval | **MEDIUM** |
| **Step 3** | **Phase C — `IsInvoicible` Enforcement & `v0.48` Allocation Foundation (Resolves Issue C)** | `v0.48` migration, `IInvoicingService`, server-side `IsInvoicible` enforcement on all 4 invoicing endpoints, `decimal` calculation engine, ledger/report/modal fixes, conversion modal non-invoicible preview | Phase A + GATE 4 sign-off (**Q1** `isRounded` confirmation with `socobois`, **Q2** paid-invoice deletion policy, cross-customer synthetic payment rule); `GetStockQuantities` `isInvoicible` projection (can be pulled into C if stakeholder prioritizes C ahead of B!) | **HIGH** *(Financial & DB)* |
| **Step 4** | **Phase D — Selective Grouped Invoicing (Resolves Issue D, Part 1)** | `GET /api/Document/invoiceable-bls`, `selectedLines[]` API contract, shared `GroupedInvoiceLineSelector` across all 3 modals | Phase C (`v0.48` + `IInvoicingService`) + GATE 5 | **MEDIUM** |
| **Step 5** | **Phase E — Partial Grouped Invoicing & Full Reconciliation (Resolves Issue D, Part 2)** | Multi-invoice `DocumentPaymentSummaryService`, `PaymentService` §7.2 reconciliation, `409 Conflict` concurrency test on Option B staging (`tenant_socobois` clone), `DeepSearchController`, 3-state UI badges | Phases C + D + **Q6** Finance sign-off + GATE 6 staging soak | **HIGH** *(Financial & Concurrency)* |

> **Scheduling Option Note for Stakeholder:** If blocking `IsInvoicible = false` in production invoicing is more urgent than Negative Stock (Phase B), **Step 3 (Phase C)** can be executed **immediately after Step 1 (Phase A.1 UI Hotfix)** by including the 2-line `isInvoicible` projection in `StockRepository.GetStockQuantities` — with zero conflict with Phase B!

---

## 12. Regression Test Scenarios

### A. Phase A.1 UI Hotfix Verification (Issues A & B)
1. **Settings Tab Layout (`settings/page.tsx`):** Verify all 8 tabs render on a single horizontal row at `>= 1280px` with zero lone wrapped tab; verify non-Admin users still see only 6 tabs (`ceiling` & `stock` hidden) and URL `?tab=stock` redirects/falls back to `enterprise`.
2. **Filter Trigger Labels (`stock-tab.tsx` Vitest):**
   - On initial render, all 4 `<SelectTrigger>` buttons display `"Toutes catégories"`, `"Tous types"`, `"Facturation : Tous"`, `"Stock négatif : Tous"` — **never** `"all"`.
   - Selecting `'true'`, `'false'`, and a specific category ID displays `"Articles bois"`, `"Hors bois"`, `"Facturable"`, `"Non facturable"`, `"Autorisé"`, `"Bloqué"`, and the category name — **never** `"true"`, `"false"`, or numeric IDs.
   - Verify underlying API query params (`isWood=true`, `isInvoicible=false`, `categoryId=12`, omitted when `'all'`) remain 100% unchanged.

### B. Phase C — `IsInvoicible` Enforcement & Financial Integrity (Issue C)
3. **Stakeholder Exact Reproduction (Post-BL Flag Flip):** Create BL with 1 merchandise (`IsInvoicible = true`), flip merchandise to `IsInvoicible = false` in `Settings → Stock`, attempt Daily Grouped / Customer Grouped / Single BL invoicing → BL is non-selectable in UI and rejected with HTTP `400` via direct `POST /api/Document/createinvoice`.
4. **Mixed BL Automatic Exclusion:** BL with `Fer` (`IsInvoicible = true`, `5,000 DT`) + `Gravier` (`IsInvoicible = false`, `3,000 DT`) + `TransportFee` (`200 DT`, `19%` TVA) → generated invoice contains ONLY `Fer` + `TransportFee`; server-side `decimal` totals ignore tampered client totals; original BL lines & totals remain untouched; `GetByType` / `GetInvoiceById` / `GetPdf` show ONLY `Fer` + `TransportFee` (never leaking `Gravier`); `AccountLedger` retains `3,000 DT` Debit on BL + invoice Debit (`0.000 DT` lost debt).
5. **Direct Customer Invoice & Edit Rejection (API Bypass Proof):** Direct `POST /api/Document` and `PUT /api/Document/{id}` with `type = customerInvoice` containing an `IsInvoicible = false` merchandise (even with spoofed `isinvoicible: true` in payload) → rejected with HTTP `400 MERCHANDISE_NOT_INVOICIBLE`.
6. **Supplier Invoice Independence (D4):** `POST /api/Document` (`supplierInvoice`) and `BR → supplierInvoice` succeed normally even when `Merchandise.IsInvoicible = false`.
7. **Historical Compatibility & `DeleteSoft` Reversal:** Pre-Phase C invoiced BLs (including `tenant_socobois` cross-customer grouped invoices with `Règlement Facture Groupée` synthetic payments and `tenant_socofeb`'s 184 `FALSE` merchandises) remain untouched and reconcile cleanly. Soft-deleting a Phase C invoice reverses `tbl_invoice_bl_line_allocation`, resets `quantity_invoiced`, and restores BL ledger Debit.
8. **Grouped Discount Line Consistency:** Daily grouped invoice with `discountPercent = 5%` distributes discount proportionally across included lines so `Sum(Line NetHT) == Header NetHT` and `Sum(Line TVA) == Header TVA` (`0.000 DT` variance in PDF and Qwerty export); unpaid batch invoice persists `BillingStatus.NotBilled` and appears in Recouvrement.

### C. Phases D & E — Selective & Partial Merchandise Invoicing (Issue D)
9. **Multi-Invoice Split Across Time:** Single BL (`Fer` 5,000 + `Bois` 2,000 + `Ciment` 1,000) → Invoice 1 selects `Fer` (`BL = PartiallyInvoiced`), Invoice 2 selects `Bois` + `Ciment` (`BL = FullyInvoiced`); `Fer` disabled with `Déjà facturé — FA-...` on second run; cancelling Invoice 1 re-enables `Fer` without affecting Invoice 2.
10. **Partial Quantity & Duplicate Concurrency Protection:** Two concurrent PostgreSQL HTTP requests attempting to invoice the same BL line simultaneously → exactly 1 succeeds (`200 OK`) and 1 fails (`409 Conflict LINE_ALREADY_INVOICED`); zero duplicate allocation rows.
11. **Ledger & Recouvrement Exact Identity (`0.000 DT` Variance):** Execute Revision 1.5 Scenarios **7.3.A** (pre-paid & under-paid BL), **7.3.B** (invoice-linked credit note), and **7.3.C** (BL-linked credit note) and verify `AccountLedger == ResyncAllLedgerAsync == NetRecouvrementDue` to `0.000 DT` with zero negative receivables.
