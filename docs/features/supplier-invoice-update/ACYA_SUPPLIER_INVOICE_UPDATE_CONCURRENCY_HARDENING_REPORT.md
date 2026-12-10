# ACYA — Supplier Invoice Update
## Step 1 Report — Payment Concurrency Hardening (`SELECT ... FOR UPDATE`)

- **Date (UTC):** `2026-12-10`
- **Scope:** Phase 8 / Step 1 — Pessimistic PostgreSQL row-level locking across `DocumentController.Update`, `PaymentService.CreateAsync`, and `PaymentService.UpdateAsync`
- **Production Impact:** **ZERO** (no production deployments, no production DB changes, no migrations)
- **Status:** **IMPLEMENTED & UNIT-VALIDATED (Live Staging PostgreSQL 15 Execution Pending Step 3/5 Staging VPS & DB)**

---

## 1. Concurrency Protection Implemented

### Shared Row-Locking Primitive
Added [`SupplierInvoiceUpdateService.LockDocumentsForUpdateAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/SupplierInvoiceUpdateService.cs#L85-L120):
- **Relational Guard:** Executes `SELECT ... FOR UPDATE` on relational providers (PostgreSQL / Npgsql); safe no-op on EF Core InMemory.
- **Validated Tenant Schema:** Validates `WoodAppContext.SchemaName` against strict allow-list regex `^[a-zA-Z_][a-zA-Z0-9_]*$` before constructing the schema-qualified table reference (`"{schemaName}".tbl_document`), preventing SQL injection and cross-tenant lock access.
- **Parameterized Document ID:** Binds `docId` via `ExecuteSqlRawAsync(sql, docId)` (`@p0`).
- **Deadlock Prevention:** Deduplicates and sorts multiple document IDs in **ascending ID order** (`OrderBy(id => id)`), guaranteeing deterministic lock ordering when reassigning a payment between documents.

### Protected Endpoints & Services
1. **[`DocumentController.Update`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs#L2400-L2410):**
   - Calls `LockDocumentsForUpdateAsync(_context, id)` immediately after `BeginTransactionAsync()`, before loading `doc`, evaluating `validPaid`, recalculating totals, or checking `newNetPayable >= validPaid - 0.005m`.
2. **[`PaymentService.CreateAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PaymentService.cs#L155-L185):**
   - Calls `LockDocumentsForUpdateAsync(_context, createDto.DocumentId)` immediately after `BeginTransactionAsync()`.
   - Re-reads `lockedDoc` (`AsNoTracking().Include(d => d.HoldingTaxes)`) and `lockedTotalPaid` **inside** the transaction after acquiring the lock, and re-validates `paymentAmount <= lockedRemaining + 0.005m`.
3. **[`PaymentService.UpdateAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PaymentService.cs#L406-L442):**
   - Calls `LockDocumentsForUpdateAsync(_context, oldDocumentId ?? 0, newDocumentId ?? 0)` in ascending ID order immediately after `BeginTransactionAsync()`.
   - Re-reads `lockedTargetDoc` and `lockedTotalPaidOnTarget` after acquiring the lock, and re-validates `lockedUpdateAmount <= lockedRemaining + 0.005m`.

---

## 2. Files Modified & Created

| Action | File | Summary |
| :--- | :--- | :--- |
| **Modified** | [`Services/SupplierInvoiceUpdateService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/SupplierInvoiceUpdateService.cs) | Added `LockDocumentsForUpdateAsync` with schema allow-list validation and ascending ID lock ordering. |
| **Modified** | [`Controllers/DocumentController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs) | Acquires `FOR UPDATE` row lock at start of `Update` transaction before reading totals/payments. |
| **Modified** | [`Services/PaymentService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PaymentService.cs) | Acquires `FOR UPDATE` row lock and re-reads/revalidates remaining balance inside `CreateAsync` and `UpdateAsync` transactions. |
| **Created** | [`tests/SupplierInvoiceConcurrencyTests.cs`](file:///home/ubuntu/acya-app/wood-app.api/tests/SupplierInvoiceConcurrencyTests.cs) | Schema SQL-injection rejection test, InMemory no-op test, and live PostgreSQL 15 concurrency blocking test (`ACYA_STAGING_PG_CONNECTION`). |

---

## 3. Validation Status

- **Code & Unit Tests:** Verified via `dotnet test --filter "FullyQualifiedName~SupplierInvoiceUpdateWave1Tests|FullyQualifiedName~SupplierInvoiceConcurrencyTests|FullyQualifiedName~PaymentTreasuryAndAccountingTests"` (all unit & payment regression tests passing).
- **Live PostgreSQL 15 Concurrency Gate:** **PENDING** — EF Core InMemory tests are explicitly **not** considered sufficient to validate PostgreSQL `FOR UPDATE` locking. Once the isolated staging PostgreSQL 15 instance is provisioned (Steps 3 & 5), run:
  ```bash
  ACYA_STAGING_PG_CONNECTION="Host=<staging-pg>;Port=5432;Database=wood-app-db-staging;Username=acya_staging;Password=<staging-pass>" \
  ACYA_STAGING_CONCURRENCY_DOC_ID="<isolated-test-doc-id>" \
  ACYA_STAGING_TENANT_SLUG="socobois" \
  dotnet test wood-app.api/tests/ms.webapp.api.acya.tests.csproj --filter "FullyQualifiedName~PostgreSql_ConcurrentInvoiceUpdateAndPaymentCreate_NeverProducesOverpayment"
  ```
