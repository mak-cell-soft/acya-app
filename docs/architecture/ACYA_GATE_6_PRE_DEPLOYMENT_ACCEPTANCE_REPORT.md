# ACYA / Élancé — GATE 6 Pre-Deployment Acceptance Report
## Phase C — Hierarchical & Partial Merchandise Invoicing

**Date:** 2026-12-08  
**Reviewer mode:** Strictly read-only (no source edits, no production access, no merge/push/deploy)  
**Final Verdict:** **`CONDITIONAL PASS — EXPLICIT PREREQUISITES REMAIN`**

> Note on numbering: the governing plan (Rev 1.5) defines GATE 6 as staging sign-off and GATE 7 as production approval. This report is the stakeholder-defined "GATE 6 final pre-deployment acceptance"; it does not replace the plan's GATE 7 go-live authorization.

---

## 1. Executive Summary

The technical implementation is sound: all six GATE 5 findings are demonstrably resolved in commit `378cdfb`, `v0.48` is additive, idempotent, and safe against re-execution, and the 509/509 backend suite was reproduced during this review. No defect requiring remediation was found in the shipped code.

A clean PASS is **not** issued because three PASS conditions are not met:

1. **Business decisions Q1, Q2, C-03b have no formal recorded acceptance** (docs describe them as pending/recommended).
2. **No Phase C production deployment & rollback runbook exists** covering the items in the GATE 6 checklist (generic ordering only), and the DB-side rollback story has a non-trivial caveat (§9) that must be explicitly accepted.
3. Minor evidence-hygiene gaps (§3.3): the PG15 harness is not committed, and test names in the GATE 5 reports are inaccurate.

---

## 2. Exact Git Baseline

| Check | Result |
| :--- | :--- |
| Branch / HEAD | `feat/phase-c-invoicing-kickoff` @ `378cdfb784f029fee2e969eb792cf77b15515f54` — **matches expected SHA** |
| `main` / `origin/main` | `2bcd9c5ae686e18cfbee4de66f567e5605fe57a3` both — **matches production baseline** |
| Ancestry | `main` is an ancestor of HEAD → fast-forward possible |
| Commits ahead of main | 3: `e755da11`, `1a31af07`, `378cdfb7` |
| Feature commit on main? | No (`git branch --contains` → feature branch only) — no accidental merge |
| Working tree | Tracked files clean (`git diff HEAD` empty). 3 pre-existing **untracked** reports remain (`ACYA_GATE_4B_…`, `ACYA_PHASE_A1_PRODUCTION_…`, `ACYA_POST_PHASE_A_STOCK_…`); they are not part of the deployable commit set |
| Diff vs main | 43 files, +8761/−1251 (backend, frontend, v0.48 SQL, EF migration, docs, tests) |

---

## 3. GATE 5 Evidence Validation

### 3.1 F5-01 … F5-06 Verification Matrix (source inspected at `378cdfb`)

| Finding | Source verification | Status |
| :--- | :--- | :---: |
| **F5-01** | Both backfill `UPDATE`s in [`01_partial_merchandise_invoicing.sql`](file:///home/ubuntu/acya-app/wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql) and [`20261208150000_…cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/20261208150000_AddPartialMerchandiseInvoicingFoundation.cs) carry `NOT EXISTS (active allocation for d.id)`; line update also has `dm.quantity > 0 AND dm.quantity_invoiced = 0`. Identical logic in both paths. | **RESOLVED** |
| **F5-02** | In [`DocumentController.Convert`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs) the BL→customerInvoice delegation (≈L2779) now precedes the "Ghost" check (≈L2794). | **RESOLVED** |
| **F5-03** | `Update` returns `Conflict({code="INVOICE_ALLOCATED_FROM_BL_IMMUTABLE"})` when any allocation (active or soft-deleted) references the invoice, before `RemoveRange`. | **RESOLVED** |
| **F5-04** | [`InvoicingService.BuildSchemaSafeDocumentRowLockSql`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs#L1338) emits `… WHERE id = ANY(@blIds) ORDER BY id FOR UPDATE`; asserted at `InvoicingFoundationTests.cs:368`. | **RESOLVED** |
| **F5-05** | `CreateInvoice` opens one outer transaction around create + allocations + price history + `SyncLedgerForInvoiceAsync` + `UpdateCustomerBalanceAsync`, rolls back on failure/exception; `InvoicingService` joins ambient tx (`CurrentTransaction == null` check) in both create and reverse; reversal discovers affected BL ids and locks them (`ORDER BY id FOR UPDATE`, sorted) before mutating. `DeleteSoft` already runs inside a transaction. | **RESOLVED** |
| **F5-06** | [`invoice-math.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/lib/invoice-math.ts) uses direct numerator `PCT_100² − (PCT_100−line)(PCT_100−group)` / `PCT_100` half-away-from-zero, equivalent to C# `Round2(100 − (100−line)(1−group/100))` in [`InvoiceCalculationEngine`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoiceCalculationEngine.cs#L53). | **RESOLVED** |

### 3.2 Evidence ↔ commit correspondence
The GATE 5 PG15 campaign and automated suites were run on the working tree that was committed unchanged as `378cdfb` (tracked tree was clean immediately after commit; this review re-ran xUnit on that tree). Evidence corresponds to `378cdfb`.

### 3.3 Evidence-hygiene observations (non-blocking, no code impact)
- **E-1:** [`ACYA_GATE_5_REMEDIATION_REPORT.md`](file:///home/ubuntu/acya-app/docs/architecture/ACYA_GATE_5_REMEDIATION_REPORT.md) / [`…REVERIFICATION_REPORT.md`](file:///home/ubuntu/acya-app/docs/architecture/ACYA_GATE_5_REVERIFICATION_REPORT.md) cite test names that do not exist (`F5_01_…`, `F5_02_…`, `F5_03_…`, `F5_05_…`). Actual names: `MigrationV048_SqlAndEfMigration_ExcludeActivePhaseCAllocationsFromBackfill`, `ConvertEndpoint_PartiallyInvoicedBlWithSupplierReference_InvoicesRemainingBalanceCanonicalDirection`, `UpdateEndpoint_AllocatedCustomerInvoiceBlockedWith409_UnallocatedSoftDeletedAndSupplierAllowed`, `CreateInvoice_LedgerOrBalanceSyncFailure_TriggersAtomicErrorHandling`; Vitest: `matches C# MidpointRounding.AwayFromZero … (F5-06)`. Reports should be corrected.
- **E-2:** The real-PostgreSQL harness (`Gate5PgRunner`) lives only in the agent scratch directory, not in the repository. PG15 results (atomic rollbacks, deadlock-freedom, Probes A/B/C) are therefore not reproducible from Git. xUnit uses EF InMemory, which cannot prove rollback or `FOR UPDATE` behavior. Recommend committing the harness (e.g. under `wood-app.api/tests-integration/` or `scripts/`) or archiving it with the reports.
- **E-3 (low):** `CreateInvoice`'s catch block returns `ex.Message` to the client in the 500 body (`INVOICE_CREATION_FAILED`). Possible internal-detail disclosure; consider logging server-side and returning a generic message in a later hardening pass. Not a deployment blocker.

---

## 4. Migration `v0.48` Readiness

| # | Check | Finding |
| :-: | :--- | :--- |
| 1 | SQL ↔ EF consistent | Same DDL (table, 3 partial indexes, 2 columns) and identical guarded backfill. SQL iterates all schemas; EF uses `current_schema()` per tenant. **Consistent.** |
| 2 | Idempotent | `CREATE … IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`; backfill gated by `invoicing_status = 0` / `quantity_invoiced = 0`. Re-run is a no-op (PG15: run #2 → (0,0)). **Yes (both paths).** |
| 3 | Historical invoiced BLs | `type = 5` (`customerDeliveryNote`, verified in `DocumentTypes.cs`) with `isinvoiced = TRUE` and no active allocation → `invoicing_status = 2`, lines with `quantity > 0` → `quantity_invoiced = quantity`. Legacy conversion invoiced whole BLs, so this is accurate. **OK.** |
| 4 | Mixed BLs keep non-invoiceable lines | Phase C BLs always have active allocations once invoiced → excluded wholesale by `NOT EXISTS`. Probe C (PG15) confirmed `0.0000 → 0.0000`. **OK.** |
| 5 | Phase C allocations cannot be corrupted by re-run | Only rows lacking active allocations are touched; no statement writes to `tbl_invoice_bl_line_allocation`. **OK.** |
| 6 | Soft-deleted allocations | Understood: soft-deleted rows do not count as "active" for the guard; a BL reversed to NotInvoiced has `isinvoiced=false` so is not matched. FK `ON DELETE RESTRICT` means soft-deleted rows still pin invoice lines (hence F5-03 uses all references). **Residual theoretical edge:** a BL with `isinvoiced = TRUE`, `invoicing_status = 0`, and *only* soft-deleted allocations would be re-backfilled; the Phase C reversal recomputes both flags, so this state is not reachable via the application. Recommend a read-only pre-flight query to confirm zero such rows (§8). |
| 7 | 17 schemas | Loop covers `public` + every `tenant_%` schema and skips schemas lacking the two tables. GATE 4B recorded 17/17 schemas (public + 16 tenants) for v0.47. **Not re-counted live in this gate** (read-only, no prod access); must be re-verified in the pre-flight. |
| 8 | Unexpected UPDATE / destructive ops | Only two guarded `UPDATE`s; **no DROP/DELETE/TRUNCATE** in `Up`/SQL. **Caution:** EF `Down()` drops the allocation table and both columns (dev parity only) — must never be run in production. |
| — | Model snapshot | `InvoicingStatus` (default 0), `QuantityInvoiced` (`numeric(19,4)`, default 0), `InvoiceBlLineAllocation` present; consistent with SQL and `full_migration.sql` (new tenant provisioning includes columns and table). |
| — | **EF startup interplay** | `Program.cs` calls `Database.Migrate()` per tenant at API start. GATE 4B showed `tenant_oxylab` and `tenant_sotubois` fail EF migration (`42P07` on `20260831170000_AddVehicleExpenseTable`) so EF history is not updated there. SQL `v0.48` must therefore be the authoritative path and **must run before the new API starts**; the EF Up (idempotent) is a harmless duplicate on the other tenants. |

**Migration verdict:** unambiguous, additive, non-destructive. No STOP condition.

---

## 5. Business Decision Acceptance Status

| Decision | Implemented behavior | Technical verification | **Formal business acceptance** |
| :--- | :--- | :--- | :---: |
| **Q1** — no silent client TTC rounding | `isRounded` removed from daily grouped modal; `Header == Sum(Lines)+Stamp` | Code comment in modal; xUnit/Vitest | **NOT RECORDED** — docs state a stakeholder decision on `isRounded` (retire vs. persisted adjustment) is still needed; `socobois` ops reliance (Plan Q1) unconfirmed |
| **Q2** — active valid payment blocks invoice soft delete | `409 INVOICE_HAS_ACTIVE_PAYMENTS` | PG15 + xUnit. Plan recommended Option A with HTTP `400`; implementation uses `409` | **NOT RECORDED** (plan lists as recommendation only) |
| **C-03b** — cross-customer synthetic payment cap | `min(BL_valid_paid, BL_allocated_TTC)` | PG15 `synthAmt=1190` | **NOT RECORDED** |
| **D4** — supplier workflow isolated | Supplier path unchanged | xUnit | Approved decision in Plan Rev 1.5 |
| **D6** — TransportFee selectable/invoiceable | Always eligible in `InvoicingService` | xUnit | Approved decision in Plan Rev 1.5 |
| **D7** — payment transfer only on full single-BL | Guard in `CreateCustomerInvoiceFromBlsAsync` | PG15 D1–D7 | Approved decision in Plan Rev 1.5 |

> [!IMPORTANT]
> Q1, Q2 and C-03b are **business sign-off prerequisites**. Approval has not been assumed. The Readiness Report (§9) itself lists this stakeholder decision gate as open.

---

## 6. Automated Test Evidence

| Check | Recorded result | This review |
| :--- | :--- | :--- |
| Backend xUnit | 509/509 | **Reproduced: 509/509 passed, 0 failed, 0 skipped (8 s)** on clean `378cdfb` tree |
| Frontend Vitest | 29/29 (4 files) | Recorded only (source unchanged; Docker run not repeated) |
| `tsc --noEmit` | 0 errors | Recorded only |
| ESLint | 0 errors / 0 warnings | Recorded only |
| Next.js Docker builder | 54/54 pages | Recorded only |
| Real PG15 staging (GATE 5) | `FAILURES: 0`; 0 deadlocks; 4/4 atomic rollbacks; D1–D7 variance 0.000 DT | Recorded only; harness not in Git (E-2) |

`package-lock.json` and dependency versions untouched.

---

## 7. Production Deployment Readiness

No Phase C-specific production runbook exists in `docs/`. The only plan is §4 of `ACYA_PHASE_C_IMPLEMENTATION_AND_VERIFICATION_REPORT.md` (backup → migrate → API → UI). The Phase A GATE 4B report is a proven template.

| Required item | Documented? | Gap / note |
| :--- | :---: | :--- |
| Verified Restic backup | Partial | Daily 02:30 UTC Restic run exists and was verified in GATE 4B; Phase C needs a fresh, verified, post-freeze snapshot ID recorded |
| `pg_dump` + SHA-256 | Partial | Mentioned generically; Phase A procedure (`pg_restore --list`, 17/17 `tbl_merchandise`) reusable |
| `v0.48` on all 17 schemas | Partial | Script is ready; schema inventory/pre-flight not yet written |
| Schema-by-schema verification | **No** | Needs per-schema checks: table, 3 indexes, 2 columns, NULL/backfill counts, BL status counts vs. `isinvoiced` |
| API deploy / UI deploy | Partial | Order stated (migration → API → UI); targeted `docker compose build --no-cache api` / `up -d --no-deps` per AGENTS.md |
| API health, tenant HTTPS smoke, authN/Z | **No** | Not specified for Phase C |
| Single BL / customer grouped / daily grouped / partial→remaining invoicing | **No** | Not specified as production UAT |
| Payment & ledger reconciliation | **No** | Needs before/after customer balance + `ResyncAllLedgerAsync` dry comparison per tenant |
| Rollback | Partial | See §8 |

---

## 8. Rollback Readiness

**What is safe:** `v0.48` is purely additive (new nullable-free columns with defaults + new table). The previous API/UI images (`acya-app-api:pre-phase-a-20261208`, `acya-elance-app-ui:pre-phase-a1-20261208` + `latest`) are preserved; reverting containers does not require touching the schema. Pre-Phase C `api`/`ui` images must additionally be tagged (e.g. `pre-phase-c-<date>`) immediately before deploy.

**Critical caveat — an image rollback is not a full rollback once Phase C is used:**
- Until the first Phase C invoice is created, rolling back API+UI to Phase A.1 is clean (old code ignores new columns/table).
- After Phase C invoices/allocations exist, the old API knows nothing about allocations. It would treat partially-invoiced BLs as ordinary (`isinvoiced` semantics), could allow edits/deletes/re-invoicing of BLs that carry allocations, and could delete invoices without reversing allocations (FK `RESTRICT` would produce errors rather than silent loss, but ledger/BL status could diverge). Therefore after go-live the rollback path is **forward-fix or freeze invoicing**, not "revert images and carry on".
- **Never** use `Down()`, drop the allocation table/columns, delete allocation rows, or hand-edit `quantity_invoiced`/ledger as a casual rollback; these destroy audit traceability of financial records.
- **Full DB restore** from the pre-migration dump/Restic snapshot discards all business transactions after the snapshot. Acceptable only if executed within the maintenance window before any post-deploy business activity, or as a per-tenant restore with explicit stakeholder approval (Phase 11C tenant restore tooling exists).

**Recommended rollback decision tree for the runbook:**
1. Failure during `v0.48` (before API swap): migration is idempotent → fix and re-run; no restore needed. If a schema is inconsistent, restore only from dump with approval.
2. Failure after API/UI swap, **no Phase C invoices yet**: re-tag previous images and `up -d --no-deps api elance-app-ui`; leave schema in place.
3. Failure **after Phase C invoices exist**: stop customer invoicing (maintenance banner / restrict role), keep Phase C API, diagnose, deploy forward-fix; use `ReverseInvoiceAllocationsAsync` via the supported `DeleteSoft` path only for specific unpaid invoices with business approval. Image rollback only with a documented reconciliation of every Phase C invoice created.

---

## 9. Outstanding Risks and Prerequisites

### Mandatory prerequisites before production deployment
1. **P-1 Business sign-off (formal, recorded):** Q1 (`isRounded` retirement or adjustment approach), Q2 (409 delete block), C-03b (synthetic payment cap), including confirmation with `socobois` operations on cross-customer daily grouped behavior.
2. **P-2 Phase C deployment & rollback runbook** covering every §7 item above, with explicit database-rollback decision tree (§8) approved by the Release Owner; plan-level GATE 7 production authorization.
3. **P-3 Production pre-flight (read-only):** confirm 17 schemas; run read-only counts per schema (`isinvoiced=true & type=5`, status distribution, any BL with `isinvoiced=true`, `invoicing_status=0` and only soft-deleted allocations, expected 0); fresh verified Restic snapshot and `pg_dump` with SHA-256.
4. **P-4 Maintenance window & freeze** of customer invoicing during migration + API/UI swap.
5. **P-5 Authenticated UAT credentials/tenant** for post-deploy smoke tests (GATE 4B could not complete interactive authenticated UAT).

### Recommended (non-blocking)
- Commit the PG15 harness or archive with reports (E-2); correct test names in GATE 5 reports (E-1); generic 500 message in `CreateInvoice` (E-3).
- Optional separate maintenance: reconcile `__EFMigrationsHistory` for `tenant_oxylab` / `tenant_sotubois`.
- Consider adding the EF-migration-vs-SQL parity test beyond string presence.

### Residual risks
- InMemory xUnit cannot prove PostgreSQL-specific locking/rollback (mitigated by GATE 5 PG15 evidence).
- Phase C on a live production dataset has not been exercised beyond synthetic staging data.

---

## 10. Final Verdict

### **`CONDITIONAL PASS — EXPLICIT PREREQUISITES REMAIN`**

Technical readiness is **satisfied** (F5-01…F5-06 RESOLVED at `378cdfb`; v0.48 safe; 509/509 reproduced; production baseline untouched). Production deployment may proceed to plan-level GATE 7 **only after** prerequisites P-1 through P-5 are met and documented. This gate performed no deployment, merge, push, production access, or source modification.
