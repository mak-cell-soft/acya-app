# ACYA — Staging Git Consolidation Report (Step 2)

- **Date (UTC):** `2026-12-10`
- **Status:** **COMPLETED**
- **Branch Created & Pushed:** `feat/supplier-invoice-update-uat`
- **Immutable Commit SHA:** `9d55c0e726c78c07692974fd46ab7979c8bc4537`
- **Base Commit (`main`):** `12840b00` (`feat(ui): polish grouped invoice generation modal`)
- **Remote:** `origin` (`git@github.com:mak-cell-soft/acya-app.git`)
- **Production VPS Working Tree:** Restored cleanly to `main` (`0` modified tracked files)

---

## 1. Committed Scope (12 Files — Wave 1, Wave 2 & Step 1 Concurrency Only)

### Backend (Wave 1 + Step 1 Concurrency Hardening)
1. `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/SupplierInvoiceUpdateService.cs` *(new)*
2. `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs` *(modified)*
3. `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PaymentService.cs` *(modified)*
4. `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Extentions/IdentityServiceExtentions.cs` *(modified)*
5. `wood-app.api/tests/SupplierInvoiceUpdateWave1Tests.cs` *(new)*
6. `wood-app.api/tests/SupplierInvoiceConcurrencyTests.cs` *(new)*

### Frontend (Wave 2)
7. `elance-app.ui/src/lib/supplier-invoice-edit.ts` *(new)*
8. `elance-app.ui/src/app/purchases/invoice/[id]/edit/page.tsx` *(new)*
9. `elance-app.ui/src/app/purchases/page.tsx` *(modified)*
10. `elance-app.ui/src/hooks/use-documents.ts` *(modified)*
11. `elance-app.ui/src/lib/__tests__/supplier-invoice-edit.vitest.ts` *(new)*
12. `elance-app.ui/src/app/purchases/invoice/__tests__/supplier-invoice-edit.test.tsx` *(new)*

### Excluded Unrelated Files
All pre-existing untracked reports under `docs/architecture/` and `docs/infrastructure/`, as well as local investigation markdown reports, were **excluded** from the commit.

---

## 2. Pre-Commit Validation Results

| Layer | Validation | Result |
| :--- | :--- | :---: |
| **Backend** | `dotnet build ms.webapp.api.acya.sln` | **PASS (0 errors)** |
| **Backend** | Wave 1 + Concurrency + Payment tests (`29` tests) | **PASS (29/29)** |
| **Backend** | Combined regression suites (`InvoicingFoundationTests`, `DeliveryNotePaymentStatusTests`, `MerchandiseSettingsTests`, `ServiceArticleTests`) | **PASS (62/62)** |
| **Frontend** | `npx tsc --noEmit` | **PASS (0 errors)** |
| **Frontend** | `npx eslint` on all Wave 2 files | **PASS (0 errors, 0 warnings)** |
| **Frontend** | Vitest domain & fixed-point math (`11` tests) | **PASS (11/11)** |

---

## 3. Immutable Staging Image Tags to Use in Step 6
- Backend API: `acya-staging-api:9d55c0e7`
- Frontend UI: `acya-staging-ui:9d55c0e7`
