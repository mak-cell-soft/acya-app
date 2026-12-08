# ACYA / Élancé — Formal GATE 0 Closure Report

> **Formal Closure Timestamp (UTC):** `2026-12-08T09:45:48Z`  
> **Governing Plan:** [ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md](ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md) (**Revision 1.4 → Revision 1.5**)  
> **Stakeholder Authorization:** Explicitly granted by stakeholder (`2026-12-08`) authorizing formal GATE 0 closure, temporary documented waiver for **B6 (Vitest)**, Option B staging decision (deferred to GATE 6), and read-only **GATE 1** execution against `wood-app-db`.  
> **Formal GATE 0 Verdict:** **`GATE 0 = CLOSED — PASS WITH DOCUMENTED EXCEPTION (TEMPORARY B6 VITEST WAIVER)`**  
> **GATE 1 Execution State at Moment of Closure:** **`NOT YET EXECUTED`** *(Zero PostgreSQL connections opened and zero SQL queries executed as of `2026-12-08T09:45:48Z`.)*

---

## 1. Stakeholder Authorization Record

On `2026-12-08`, the stakeholder explicitly authorized:
1. **Formal closure of GATE 0** based on verified evidence across B1, B2, TypeScript, B3, and B4.
2. **Temporary documented waiver for B6 (Vitest)** — strictly recorded as a temporary waiver (NOT a `PASS`), expiring automatically prior to Phase A frontend testing / **GATE 3**.
3. **GATE 6 Staging Strategy Decision:** Confirmed **Option B — isolated Docker staging environment on the production VPS** (per [ACYA_GATE_6_STAGING_RECOMMENDATION.md](ACYA_GATE_6_STAGING_RECOMMENDATION.md)), with provisioning **strictly deferred until GATE 6** (zero containers, volumes, networks, or databases authorized at this stage).
4. **GATE 1 Authorization:** Strictly **READ-ONLY** execution of D1, D8, and approved companion metrics against the verified production database `wood-app-db` (`8cdff3364501_wood-app-postgres`) inside explicit `BEGIN TRANSACTION READ ONLY` transactions.

---

## 2. Verified GATE 0 Evidence & Historical Report References

All prior historical reports remain preserved untouched:
- [ACYA_MERCHANDISE_INVOICING_GATE_0_VERIFICATION_REPORT.md](ACYA_MERCHANDISE_INVOICING_GATE_0_VERIFICATION_REPORT.md) *(Initial baseline identifying B1–B5)*
- [ACYA_GATE_0_BLOCKERS_INVESTIGATION_REPORT.md](ACYA_GATE_0_BLOCKERS_INVESTIGATION_REPORT.md) *(Root-cause analysis of B1–B5)*
- [ACYA_GATE_0_B1_B2_REMEDIATION_REPORT.md](ACYA_GATE_0_B1_B2_REMEDIATION_REPORT.md) *(B1 & B2 remediation — `469/469` passing)*
- [ACYA_MERCHANDISE_INVOICING_PLAN_REVISION_1_4_REPORT.md](ACYA_MERCHANDISE_INVOICING_PLAN_REVISION_1_4_REPORT.md) *(Plan Revision 1.4 update record)*
- [ACYA_MERCHANDISE_INVOICING_GATE_0_REVERIFICATION_REPORT.md](ACYA_MERCHANDISE_INVOICING_GATE_0_REVERIFICATION_REPORT.md) *(Formal re-verification identifying B6)*
- [ACYA_GATE_0_RESOLUTION_INVESTIGATION_REPORT.md](ACYA_GATE_0_RESOLUTION_INVESTIGATION_REPORT.md) *(Live B4 Docker builder verification + permissions diagnostics)*
- [ACYA_GATE_0_CLOSURE_PROPOSAL.md](ACYA_GATE_0_CLOSURE_PROPOSAL.md) *(Stakeholder review proposal)*
- [ACYA_GATE_1_EXECUTION_READINESS_REPORT.md](ACYA_GATE_1_EXECUTION_READINESS_REPORT.md) *(GATE 1 read-only execution plan)*
- [ACYA_GATE_6_STAGING_RECOMMENDATION.md](ACYA_GATE_6_STAGING_RECOMMENDATION.md) *(GATE 6 staging architecture comparison)*

### Final Confirmed GATE 0 Verification Matrix

| Check | Final Status | Verified Evidence Summary |
| :--- | :---: | :--- |
| **Git Baseline** | **PASS** | Branch `main` @ `b7e780fa`; `git diff --check` exit `0`; `0` staged changes; only the 2 approved B2 test fixture files (`MobileReleasesTests.cs`, `StockTransferTests.cs`) modified + project documentation under `docs/`. Zero unauthorized production source, migration, dependency, or Docker changes. |
| **B1 — `.NET` Env & Ownership** | **PASS** | `DOTNET_ROOT=/home/ubuntu/.dotnet` (SDK `8.0.428`, runtimes `7.0.20` & `8.0.34`) active; all 10 `obj`/`bin` build dirs owned by `ubuntu:ubuntu`; excluded PostgreSQL data dirs (`postgres-data-new_2026_04_22`, `preprod-postgres-data`) untouched (`root:root`). |
| **B2 — Backend Regression Suite** | **PASS** | Standard in-place `dotnet test tests/ms.webapp.api.acya.tests.csproj --nologo --verbosity minimal`: **`469 total / 469 passed / 0 failed / 0 skipped`** (`6 s`, exit `0`). All production validation rules preserved. |
| **TypeScript (`tsc --noEmit`)** | **PASS** | `npx tsc --noEmit` exit `0` locally AND `Finished TypeScript in 42s` (`0` errors) inside the `node:20-alpine` Docker builder on HEAD `b7e780fa`. |
| **B3 — Two-Tier ESLint Gate** | **PASS** *(Reproducibility Dry-Run)* | `eslint.config.mjs` unmodified. Tier 1 (`NOT APPLICABLE` — `0` new files); Tier 2 (`NOT APPLICABLE` on current tree; reproducibility dry-run verified on `src/app/settings/page.tsx` with documented multi-line diagnostic overlap mitigation). |
| **B4 — Docker Builder Verification** | **PASS** | Executed `sudo -n docker build --target builder --build-arg NEXT_PUBLIC_API_URL=https://acya.site/api/ ./elance-app.ui` on current HEAD `b7e780fa` (`2026-12-08T09:34:45Z`–`09:37:37Z`): **`EXIT_CODE=0`**, `Next.js 16.4.6 (Turbopack)` compiled in `16.1s` (including `DM Sans`), TypeScript `0` errors (`42s`), **`54/54` static pages in `1918ms`**, built `00cb6f3c42aa`. All 9 running production containers untouched. |
| **B6 — Frontend Vitest** | **TEMPORARY WAIVER** *(NOT a PASS)* | Local `npx vitest run` fails at startup due to missing optional Rolldown native/WASM binding (`@rolldown/binding-wasm32-wasi`) and missing `vitest.config.*`. Temporarily waived for GATE 0 only per Section 3 below. |
| **B5 — Ops Governance & Staging Choice** | **RESOLVED FOR GATE 0** | Host operator path verified (`ubuntu` + `sudo -n docker` → `8cdff3364501_wood-app-postgres` / `wood-app-db`), GATE 1 read-only execution explicitly authorized by stakeholder, and **Option B** selected for future GATE 6 staging (provisioning deferred until GATE 6). |

---

## 3. Formal B6 Temporary Waiver Record (Exception & Expiry)

> **Classification:** **`TEMPORARY WAIVER` (Explicitly NOT a `PASS`)**

- **Waived Item:** Local execution of `npx vitest run` in `elance-app.ui/` for GATE 0 baseline closure only.
- **Root Cause:** Pre-existing missing optional dependency (`@rolldown/binding-wasm32-wasi`) in host `elance-app.ui/node_modules/` and absence of `vitest.config.*` (Vitest is a dev-only tool and is **not** a runtime dependency of ACYA's standalone Next.js production image).
- **Zero Dependency Drift:** Neither `package.json`, `package-lock.json`, nor `node_modules` was modified during GATE 0 closure.
- **Active Compensating Controls:** `npx tsc --noEmit` (**PASS**), Section 8.2 Two-Tier Touched-Files ESLint Gate (**ACTIVE**), and Section 8.3 authoritative Docker builder-stage build (**PASS**, `EXIT_CODE=0`).
- **Mandatory Expiry Condition:** **This waiver expires automatically prior to Phase A frontend testing and GATE 3 sign-off.** Vitest (including `vitest.config.ts` with `@/*` path aliases and a working dependency or container execution path) MUST be operational and verified before Phase A frontend implementation and its corresponding automated tests are signed off at GATE 3.

---

## 4. Authorized GATE 1 Scope & Pre-Execution Confirmation

- **Authorized GATE 1 Scope:**
  - Strictly **READ-ONLY** audit against verified production container `8cdff3364501_wood-app-postgres` and database `wood-app-db` (distinct from `postgres-n8n`, `app-db-bo`, `acya-restore-test-pg`, and `acya-restore-n8n-pg`).
  - Four separate `BEGIN TRANSACTION READ ONLY` transactions with `SET default_transaction_read_only = on`, `SET LOCAL statement_timeout = '120s'`, `SET LOCAL lock_timeout = '5s'`, `SHOW transaction_read_only` (`on`), `SELECT current_database()` (`wood-app-db`), `ON_ERROR_STOP=1`, and `ROLLBACK`:
    1. Initial schema & target inventory.
    2. Exact Revision 1.4 **D1** merchandise flags historical audit.
    3. Exact Revision 1.4 **D8** grouped invoicing usage historical audit.
    4. Approved read-only **companion metrics** (total merchandise including deleted where supported, total BLs, total customer invoices, BLs linked to >1 invoice, and column-guarded non-PII `public.bo_tbl_enterprise` coverage).
- **Pre-Execution Confirmation:**
  - **Confirmed:** As of formal GATE 0 closure (`2026-12-08T09:45:48Z`), **GATE 1 has NOT yet been executed**, zero PostgreSQL connections have been opened, zero SQL queries have been run, and zero application source code, migrations, production services, or database states have been modified.

---

*End of Formal GATE 0 Closure Report — GATE 0 is formally CLOSED with documented temporary B6 waiver. Authorized to proceed immediately to strictly read-only GATE 1 execution.*
