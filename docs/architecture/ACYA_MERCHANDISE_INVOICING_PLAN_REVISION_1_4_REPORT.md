# ACYA / Élancé — Implementation Plan Revision 1.4 Execution Report

> **Execution Date:** 2026-12-08  
> **Updated Plan:** [ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md](ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md) (`Revision 1.3 → Revision 1.4`)  
> **Reference Reports:**  
> - [ACYA_GATE_0_BLOCKERS_INVESTIGATION_REPORT.md](ACYA_GATE_0_BLOCKERS_INVESTIGATION_REPORT.md)  
> - [ACYA_GATE_0_B1_B2_REMEDIATION_REPORT.md](ACYA_GATE_0_B1_B2_REMEDIATION_REPORT.md)  
> **Mission Scope:** Strictly Documentation-Only Update (No source code, tests, DB, Docker, staging, or Git history modified)

---

## 1. Summary of Changes Made

1. **Backend Baseline Updated (`455` → `469` Passing Tests):**
   - Updated the backend baseline across the plan to **469 total / 469 passed / 0 failed / 0 skipped** (in-place execution as `ubuntu`).
   - Recorded completion of **B1** (targeted ownership correction of the 10 `obj`/`bin` directories, preserving both excluded PostgreSQL data directories, plus `DOTNET_ROOT`/`PATH` configuration) and **B2** (fixing 3 stale test mocks/fixtures + normalizing 20 older `AppUser` fixtures in `StockTransferTests.cs` while preserving all production stock validation rules in `StockRepository.InsertFirstTransaction`), referencing [ACYA_GATE_0_B1_B2_REMEDIATION_REPORT.md](ACYA_GATE_0_B1_B2_REMEDIATION_REPORT.md).
2. **Frontend ESLint — Two-Tier Touched-Files Gate Formalized (Section 8.2):**
   - Replaced the outdated global `npm run lint` requirement with the approved **Two-Tier Gate** without modifying `eslint.config.mjs`:
     - **Tier 1 (Newly Added Files):** `npx eslint --no-warn-ignored --max-warnings=0` — **0 errors and 0 warnings**.
     - **Tier 2 (Modified Existing Files):** **0 errors on added/modified diff lines**, zero net increase in errors per file, zero unjustified net increase in warnings, and no unrelated legacy refactoring forced by untouched lines.
3. **Frontend Split Build Verification Strategy Formalized (Section 8.3):**
   - **Local Development Gate:** `npx tsc --noEmit` + Two-Tier ESLint Gate + relevant Vitest unit tests.
   - **Authoritative Production Bundle Gate:** `sudo docker build --target builder --build-arg NEXT_PUBLIC_API_URL=https://acya.site/api/ ./elance-app.ui` on a host with outbound network access (using existing `elance-app.ui/Dockerfile`, never restarting or replacing running production containers).
   - Documented explicitly that self-hosting `DM Sans` (`next/font/local`) is optional and outside this project's current scope.
4. **GATE 0 Closure Criteria & GATE 1 Blocking Rules Updated (Section 10):**
   - Recorded exact blocker states in **GATE 0**: **B1 RESOLVED**, **B2 RESOLVED (`469 / 469`)**, **B3 FORMALIZED**, **B4 FORMALIZED**, **B5 PENDING**.
   - Kept **GATE 0 explicitly NOT declared PASS yet** — formal re-verification and sign-off are required after Revision 1.4 before GATE 1 opens.
   - Explicitly stated **GATE 1 REMAINS BLOCKED** until GATE 0 is formally re-verified and signed off, an authorized host operator is designated, both D1 and D8 SQL audits are run inside explicit `BEGIN TRANSACTION READ ONLY` transactions, and captured `NOTICE` evidence is reviewed.
5. **GATE 6 Isolated Staging Architecture Added (Section 9.3 & GATE 6):**
   - Documented the approved isolated staging design: dedicated non-production host preferred, otherwise separate Docker Compose project (`-p acya-staging`), dedicated PostgreSQL container/volume/network/credentials, zero production volume or network sharing, sanitized `tenant_socobois` clone (preferentially from verified Restic backup), and disabled/mocked external integrations (SMTP, n8n, Mailgun, FCM, TEJ).
   - Noted explicitly that staging provisioning is **NOT authorized** in this mission.
6. **Revision History Updated:**
   - Added the **1.4** entry while preserving all prior entries (**1.0, 1.1, 1.2, 1.3**) and all existing architectural, financial, ledger, concurrency, and rollback controls intact.

---

## 2. Approved Decisions Incorporated

| Decision | Status in Revision 1.4 | Plan Location |
| :---: | :--- | :--- |
| **BD1 (B1)** | Incorporated as **RESOLVED** (10 `obj`/`bin` dirs re-owned to `ubuntu:ubuntu`; Postgres dirs untouched; `DOTNET_ROOT`/`PATH` configured) | Header, Rev History, Section 8.1, Section 10 (GATE 0) |
| **BD2 (B2)** | Incorporated as **RESOLVED** (`469 / 469` passing in-place; production stock validation preserved) | Header, Rev History, Phase A/E §9, Section 8.1, Section 10 (GATE 0, 3, 4, 5, 6) |
| **BD3 (B3 & B4)** | Incorporated as **FORMALIZED** (Two-Tier ESLint Gate + Split Local/Docker Builder-Stage Build Strategy; `DM Sans` self-hosting out-of-scope) | Rev History, Phase A/E §9, Sections 8.2 & 8.3, Section 10 (GATE 0, 3, 6) |
| **BD4 (B5 — GATE 1)** | Incorporated as **BLOCKED / PENDING OPERATOR EXECUTION** (requires formal GATE 0 re-verification + explicit operator designation + read-only transaction execution) | Rev History, Section 10 (GATE 0 & GATE 1) |
| **BD5 (B5 — GATE 6)** | Incorporated as **FORMALIZED ARCHITECTURE** (dedicated host preferred or `-p acya-staging`, zero prod volume/network sharing, sanitized `tenant_socobois` clone, mocked external integrations; provisioning deferred) | Rev History, Section 9.3, Section 10 (GATE 6) |

---

## 3. Sections Updated in Implementation Plan

- **Document Header & Revision History** (`L4–L24`)
- **Table of Contents** (`L46–L54`)
- **Phase A — §9 Existing Regression Tests to Preserve** (`L258–L260`)
- **Phase E — §9 Existing Regression Tests to Preserve** (`L659–L661`)
- **Section 8 — Testing Matrix & Frontend Verification Gates** (expanded into `8.1`, `8.2`, `8.3`)
- **Section 9 — Deployment, Rollback & Staging Strategy** (added `9.3 GATE 6 Isolated Staging Architecture`, preserving `9.1` & `9.2` unchanged)
- **Section 10 — Execution & Approval Gates (GATE 0–GATE 7)** (updated GATE 0, GATE 1, GATE 3, GATE 4, GATE 5, GATE 6)
- **Document Footer** (`Revision 1.4`)

---

## 4. Documentation Integrity & Consistency Checks

| Check | Result | Evidence |
| :--- | :---: | :--- |
| **Zero stale `455` test counts** | **PASS** | `grep -n '\b455\b'` matches **only** the Revision 1.4 changelog line documenting the update `"from 455 to 469"`. |
| **Zero outdated global `npm run lint` requirements** | **PASS** | `grep -n 'npm run lint'` returned **0 matches**. |
| **Zero broken Table of Contents Markdown anchors** | **PASS** | Python GitHub-slug verifier checked every `[text](#anchor)` link against all headings: `BROKEN_GITHUB_ANCHORS: []`. |
| **Revision History integrity** | **PASS** | Sequential unique entries `1.0`, `1.1`, `1.2`, `1.3`, `1.4` — zero duplicates, zero contradictions. |
| **Core Architecture Preserved Untouched** | **PASS** | Financial reconciliation rules (Sections 7.1–7.4), `v0.48` unified allocation model, D7 payment transfer rules, Q3/Q6 credit-note rules, concurrency row/advisory locks, and Section 9.1/9.2 deployment/rollback rules preserved verbatim. |
| **GATE 0 / GATE 1 Status Consistency** | **PASS** | Header, Section 10, and Footer all consistently state GATE 0 is pending formal re-verification (NOT yet PASS) and GATE 1 remains BLOCKED. |

---

## 5. Git Verification

Executed after updating the plan:
- `git diff --check`: **PASS** (`exit code 0`, zero whitespace/formatting issues).
- `git diff --stat`: confirms **only** the prior B2 test files (`wood-app.api/tests/MobileReleasesTests.cs`, `wood-app.api/tests/StockTransferTests.cs`) show tracked diffs — **zero** new tracked code/test/config modifications were made in this mission!
- Untracked documentation files: only `docs/architecture/ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md` was updated and `docs/architecture/ACYA_MERCHANDISE_INVOICING_PLAN_REVISION_1_4_REPORT.md` created.

---

## 6. Remaining Blockers Before GATE 1

1. **Formal GATE 0 Re-Verification & Sign-Off:** Re-verify GATE 0 against Revision 1.4 (and decide whether to commit the B2 test fixture changes + documentation baseline before or as part of GATE 0 closure).
2. **B5 — GATE 1 Operator Designation:** Explicitly designate the authorized host operator who will run the read-only D1 and D8 SQL audits inside `BEGIN TRANSACTION READ ONLY` once GATE 0 is signed off.
3. **B5 — GATE 6 Staging Environment Decision:** Confirm host selection (dedicated non-production host vs isolated `-p acya-staging` Compose project) prior to GATE 6 provisioning approval.

---

*End of Revision 1.4 Execution Report — Stopped per protocol. Awaiting explicit approval before proceeding to GATE 0 re-verification.*
