# ACYA / Élancé — Proposed GATE 0 Closure Record

> **Proposal Date:** 2026-12-08  
> **Governing Plan:** [ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md](ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md) (**Revision 1.4**)  
> **Proposal Status:** **`PROPOSED — PENDING EXPLICIT STAKEHOLDER SIGN-OFF`**  
> **Current Active GATE 0 Verdict:** **`BLOCKED — PENDING STAKEHOLDER APPROVAL OF B6 WAIVER & B5 GOVERNANCE`** *(Not changed to PASS without explicit stakeholder sign-off)*  
> **Historical Records Preserved Untouched:**  
> - [ACYA_MERCHANDISE_INVOICING_GATE_0_VERIFICATION_REPORT.md](ACYA_MERCHANDISE_INVOICING_GATE_0_VERIFICATION_REPORT.md)  
> - [ACYA_MERCHANDISE_INVOICING_GATE_0_REVERIFICATION_REPORT.md](ACYA_MERCHANDISE_INVOICING_GATE_0_REVERIFICATION_REPORT.md)  
> - [ACYA_GATE_0_B1_B2_REMEDIATION_REPORT.md](ACYA_GATE_0_B1_B2_REMEDIATION_REPORT.md)  
> - [ACYA_GATE_0_RESOLUTION_INVESTIGATION_REPORT.md](ACYA_GATE_0_RESOLUTION_INVESTIGATION_REPORT.md)

---

## 1. Purpose

This document consolidates all verified **GATE 0** evidence as of `2026-12-08` into a single decision-ready closure record so the stakeholder can formally review and sign off **GATE 0** (proposed outcome upon approval: **`GATE 0 = PASS WITH DOCUMENTED EXCEPTION (TEMPORARY B6 VITEST WAIVER)`**) and unlock **GATE 1**.

**No sign-off has been issued on behalf of the stakeholder.**

---

## 2. Consolidated GATE 0 Verification Matrix

| Gate Criterion / Blocker | Status | Verified Evidence & Limitations |
| :--- | :---: | :--- |
| **Git Baseline & Allowlist** | **PASS** | Branch `main` @ `b7e780fa`; `git diff --check` exit `0`; `0` staged changes; only 2 approved B2 test fixture files modified (`MobileReleasesTests.cs`, `StockTransferTests.cs`, `+27/-24`) + project investigation/plan/report docs; `0` unauthorized source, DB, dependency, or Docker modifications. |
| **B1 — Backend Environment & Ownership** | **PASS** | `DOTNET_ROOT=/home/ubuntu/.dotnet` (SDK `8.0.428`, runtimes `7.0.20` & `8.0.34`) active in login/interactive shells; all 10 `obj`/`bin` directories `ubuntu:ubuntu`; excluded PostgreSQL data directories (`postgres-data-new_2026_04_22`, `preprod-postgres-data`) untouched (`root:root`). |
| **B2 — Backend Regression Suite** | **PASS** | Standard in-place `dotnet test tests/ms.webapp.api.acya.tests.csproj --nologo --verbosity minimal`: **`469 total / 469 passed / 0 failed / 0 skipped`** (`6 s`, exit `0`). Zero production code weakened (`StockRepository.InsertFirstTransaction` active-user checks preserved). |
| **Frontend TypeScript (`tsc --noEmit`)** | **PASS** | `npx tsc --noEmit` exit `0` locally AND `Finished TypeScript in 42s` (`0` errors) inside the `node:20-alpine` Docker builder on HEAD `b7e780fa`. |
| **B3 — Two-Tier Touched-Files ESLint Gate** | **PASS** *(With Documented Limitations)* | `eslint.config.mjs` untouched. Tier 1 (`NOT APPLICABLE` — `0` new files). Tier 2 (`NOT APPLICABLE` on current tree; reproducibility **PASS** verified via isolated `/tmp` dry-run against `src/app/settings/page.tsx`).<br>**Documented Limitation:** Multi-line diagnostics (e.g., `react-hooks/preserve-manual-memoization`) can span untouched lines around an edited line; mitigated by combining diff-line overlap with `(ruleId, message)` baseline comparison against `git show main:<file>` and enforcing `errorCount_after <= errorCount_before`. |
| **B4 — Authoritative Docker Builder-Stage Build** | **PASS** *(Live Verified `2026-12-08`)* | Executed `sudo -n docker build --target builder --build-arg NEXT_PUBLIC_API_URL=https://acya.site/api/ ./elance-app.ui` directly against current HEAD `b7e780fa` (`2026-12-08T09:34:45Z`–`09:37:37Z`): **`EXIT_CODE=0`**, built `00cb6f3c42aa`, `npm ci` (`854` packages), `Next.js 16.4.6 (Turbopack)` compiled in `16.1s` (including `DM Sans` from Google Fonts), TypeScript `0` errors (`42s`), **`54/54` static pages generated in `1918ms`**. All 9 running production containers untouched. |
| **B6 — Frontend Vitest Suite** | **PROPOSED TEMPORARY WAIVER** *(Pending Approval)* | Local `npx vitest run` crashes at startup (missing `@rolldown/binding-wasm32-wasi` optional native binding + no `vitest.config.*` + 11 pre-existing `node:test` files). Vitest is **not** a runtime dependency. Temporary GATE 0 waiver proposed in Section 3 below; **mandatory remediation prerequisite before Phase A frontend tests / GATE 3**. |
| **B5 — Governance (GATE 1 Auth & GATE 6 Staging)** | **PENDING STAKEHOLDER DECISION** | Technical execution path verified (`ubuntu` has `sudo -n docker` access to `8cdff3364501_wood-app-postgres` / `wood-app-db`, distinct from `postgres-n8n`). Awaiting explicit stakeholder authorization for GATE 1 execution and confirmation of GATE 6 staging Option A vs Option B ([ACYA_GATE_6_STAGING_RECOMMENDATION.md](ACYA_GATE_6_STAGING_RECOMMENDATION.md)). |

---

## 3. Proposed Temporary GATE 0 Waiver for B6 (Vitest)

**Status:** **`PROPOSED — NOT YET APPROVED`**

> **Waiver Scope & Expiration Condition:**
> 1. **Waived Requirement:** Local `npx vitest run` execution is waived **solely for GATE 0 baseline closure**.
> 2. **No Dependency Drift:** No changes are made to `elance-app.ui/package.json`, `elance-app.ui/package-lock.json`, or `elance-app.ui/node_modules` during GATE 0 / GATE 1.
> 3. **Active Compensating Controls:** `npx tsc --noEmit` (**PASS**), Section 8.2 Two-Tier Touched-Files ESLint Gate (**ACTIVE**), and Section 8.3 authoritative Docker builder-stage build (**PASS**, `EXIT_CODE=0`) remain strictly enforced.
> 4. **Mandatory Expiration:** This waiver **expires prior to Phase A frontend implementation sign-off (GATE 3)**. Vitest (including `vitest.config.ts` with `@/*` alias resolution and a verified execution environment) MUST be operational so Phase A–E frontend unit tests run and pass before GATE 3.
> 5. **Recording Locations Upon Approval:** Recorded in the approved GATE 0 closure sign-off and reflected in the next plan revision (Section 8.3 and Section 10 GATE 0 / GATE 3 entries) — never applied silently.

---

## 4. Optional Git Housekeeping Decision (Non-Blocking)

The working tree currently holds only:
- 2 approved B2 test fixture files (`wood-app.api/tests/MobileReleasesTests.cs`, `wood-app.api/tests/StockTransferTests.cs`)
- Project investigation, architecture plan, and gate verification/readiness reports under `docs/`

Stakeholder may choose:
- **Keep as-is during GATE 1** (zero Git commits yet), OR
- **Commit cleanly on a dedicated PR/commit** (`test: fix stale mocks and inactive AppUser fixtures + add GATE 0 documentation`) once GATE 0 is signed off.

---

## 5. Stakeholder Sign-Off Block (Required to Change GATE 0 Status)

> **Instructions for Stakeholder:** Please confirm the decisions below in your reply. Until explicitly approved, GATE 0 remains unclosed and GATE 1 will not execute.

- [ ] **Decision 1 (B6 Waiver):** Approve the Section 3 temporary GATE 0 waiver for Vitest (mandatory before Phase A frontend tests / GATE 3).
- [ ] **Decision 2 (GATE 0 Formal Sign-Off):** Approve closing GATE 0 as **`GATE 0 = PASS WITH DOCUMENTED EXCEPTION (B6 WAIVER)`** based on verified B1 (`PASS`), B2 (`469/469 PASS`), `tsc` (`PASS`), B3 (`PASS` dry-run), and B4 (`EXIT_CODE=0 PASS` on HEAD `b7e780fa`).
- [ ] **Decision 3 (B5 — GATE 1 Authorization):** Authorize executing the strictly read-only **GATE 1** D1 and D8 SQL audits against `8cdff3364501_wood-app-postgres` (`-d wood-app-db`) using the exact transactions in [ACYA_GATE_1_EXECUTION_READINESS_REPORT.md](ACYA_GATE_1_EXECUTION_READINESS_REPORT.md) *(and specify whether to include the optional read-only Step 4 companion counts)*.
- [ ] **Decision 4 (B5 — GATE 6 Staging Selection):** Confirm preferred future GATE 6 staging strategy from [ACYA_GATE_6_STAGING_RECOMMENDATION.md](ACYA_GATE_6_STAGING_RECOMMENDATION.md): **Option A** (Dedicated non-production VPS) or **Option B** (Ephemeral isolated `-p acya-staging` Compose project on `vps-1d2bffb5`). *(Provisioning remains deferred until GATE 6.)*

---

*End of Proposed GATE 0 Closure Record — Awaiting explicit stakeholder sign-off.*
