# ACYA / Élancé — GATE 0 Blockers Investigation Report (B1–B5)

> **Date:** 2026-12-08  
> **Reference Plan:** [ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md](ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md) (Revision 1.3 — *not modified*)  
> **Reference Baseline:** [ACYA_MERCHANDISE_INVOICING_GATE_0_VERIFICATION_REPORT.md](ACYA_MERCHANDISE_INVOICING_GATE_0_VERIFICATION_REPORT.md)  
> **Status:** INVESTIGATION & PREPARATION ONLY — NO REMEDIATION EXECUTED  
> **Safety Confirmation:** Zero application source files, tests, ESLint configs, fonts, Docker files, permissions, database records, or Git history were modified. Neither GATE 1 nor Phase A was executed.

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Detailed B1–B5 Investigation](#2-detailed-b1b5-investigation)
3. [Three Backend Test Root-Cause Analyses (B2)](#3-three-backend-test-root-cause-analyses-b2)
4. [Recommended Minimal Corrective Actions](#4-recommended-minimal-corrective-actions)
5. [GATE 1 Authorized Operator Execution Procedure (B5)](#5-gate-1-authorized-operator-execution-procedure-b5)
6. [GATE 6 Isolated Staging Architecture Proposal (B5)](#6-gate-6-isolated-staging-architecture-proposal-b5)
7. [Proposed Revision 1.4 Changes to Implementation Plan](#7-proposed-revision-14-changes-to-implementation-plan)
8. [Remaining Decisions Requiring Stakeholder Approval](#8-remaining-decisions-requiring-stakeholder-approval)

---

## 1. Executive Summary

All five GATE 0 blockers (**B1–B5**) have been investigated to verified root causes with **zero** production regressions discovered:

| Blocker | Root Cause (Verified) | Severity | Effort to Resolve |
| :-: | :--- | :---: | :--- |
| **B1** | 10 `obj`/`bin` build artifact directories under `wood-app.api/` are owned by `root:root` because prior `dotnet build`/`test` runs executed inside a root Docker container mounting `wood-app.api` at `/src`. Additionally, `/home/ubuntu/.dotnet` is not exported in `~/.bashrc` or `~/.profile`. | **Medium** | **< 2 min** (targeted host admin `chown` on the 10 `obj`/`bin` directories — strictly excluding the two PostgreSQL data folders!) |
| **B2** | All **3 failing backend tests** (out of **469** on HEAD) are **100% outdated/incomplete test fixtures/mocks — ZERO application regressions:**<br>• `MobileReleasesTests` (×1): mock HTTP JSON omits `"messageId"` required after commit `8a572c78` (Nov 26).<br>• `StockTransferTests` (×2): legacy test `AppUser` fixtures omit `IsActive = true` required by `StockRepository.InsertFirstTransaction` since commit `469546a0` (Oct 14). | **Low (Easy Fix)** | **< 10 min** (3 single-line fixture/mock updates in a tiny prerequisite PR → restores **469 / 469 passing**) |
| **B3** | ESLint v9 flat config reports `1,204` pre-existing repo-wide errors, **including 2–50 pre-existing errors inside the exact Phase A–E target files** (e.g., `document-form-shell.tsx` has 50 errors). A naive whole-file lint gate would block Phase B/C; a **two-tier gate** (strict `--max-warnings=0` on new files + diff-line zero-error & no-net-increase check on modified files) enforces zero new errors without modifying `eslint.config.mjs`. | **Low** | **Immediate** (policy update in Revision 1.4; zero config edits) |
| **B4** | Local `npm run build` failure (`DM Sans` from `fonts.googleapis.com`) is **100% exclusively caused by restricted outbound network access** in the local agent sandbox shell. Verified from `docs/deployment/ACYA_UNSOLD_MERCHANDISE_PRODUCTION_DEPLOYMENT_REPORT.md:56-59` that the production Docker build (`node:20-alpine`, `v20.20.2`) reaches Google Fonts and compiles cleanly (`54/54` pages in `16.3 s`). Self-hosting `DM Sans` is **optional**, not required. | **Low** | **Immediate** (split local `tsc` + touched-file lint from Docker-network `npm run build` gate in Revision 1.4) |
| **B5** | Production PostgreSQL (`wood-app-postgres`) is properly network-isolated (host port `5432` closed) and non-root Docker access is restricted. **GATE 1** requires an authorized host operator to run the two read-only SQL audits inside an explicit `READ ONLY` transaction via `sudo docker exec`. **GATE 6** requires a dedicated, isolated staging PostgreSQL container (separate volume, network, credentials, sanitized clone of `tenant_socobois`). | **High (Ops)** | **GATE 1:** 5 min operator run once approved.<br>**GATE 6:** Isolated staging compose profile prior to Phase C/D/E soak tests. |

---

## 2. Detailed B1–B5 Investigation

### 2.1 B1 — Backend Build Ownership & `DOTNET_ROOT` / `PATH`

#### Exact Affected Build Directories (`root:root`, `drwxr-xr-x`)
Verified via `find wood-app.api -maxdepth 5 -type d -user root`:

| # | Directory Path | Current Owner | Permissions | Latest Timestamp | Safe to Re-Own to `ubuntu:ubuntu`? |
| :-: | :--- | :---: | :---: | :---: | :---: |
| 1 | `wood-app.api/src/ms.webapp.api.acya.common/obj` | `root:root` | `drwxr-xr-x` | `2026-11-21 06:37` | **YES** |
| 2 | `wood-app.api/src/ms.webapp.api.acya.common/bin` | `root:root` | `drwxr-xr-x` | `2026-11-21 06:37` | **YES** |
| 3 | `wood-app.api/src/ms.webapp.api.acya.core/obj` | `root:root` | `drwxr-xr-x` | `2026-11-26 20:05` | **YES** |
| 4 | `wood-app.api/src/ms.webapp.api.acya.core/bin` | `root:root` | `drwxr-xr-x` | `2026-11-26 20:05` | **YES** |
| 5 | `wood-app.api/src/ms.webapp.api.acya.infrastructure/obj` | `root:root` | `drwxr-xr-x` | `2026-11-26 20:05` | **YES** |
| 6 | `wood-app.api/src/ms.webapp.api.acya.infrastructure/bin` | `root:root` | `drwxr-xr-x` | `2026-11-26 20:05` | **YES** |
| 7 | `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/obj` | `root:root` | `drwxr-xr-x` | `2026-11-26 20:05` | **YES** |
| 8 | `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/bin` | `root:root` | `drwxr-xr-x` | `2026-11-26 20:05` | **YES** |
| 9 | `wood-app.api/tests/obj` | `root:root` | `drwxr-xr-x` | `2026-11-26 20:05` | **YES** |
| 10 | `wood-app.api/tests/bin` | `root:root` | `drwxr-xr-x` | `2026-11-26 20:05` | **YES** |

> **CRITICAL EXCLUSIONS — DO NOT TOUCH OR CHOWN THESE DIRECTORIES:**
> - `wood-app.api/postgres-data-new_2026_04_22` (`root:root`, `2026-06-08 19:16`) — **LIVE PRODUCTION PostgreSQL data volume** mounted in `docker-compose.yml:23`! Changing ownership here would break the live database!
> - `wood-app.api/preprod-postgres-data` (`root:root`, `2026-06-06 13:51`) — Legacy/preprod PostgreSQL data directory!

#### Root Cause of `root:root` Ownership (Verified Evidence)
- Stack traces produced by running `dotnet test --no-build` against `wood-app.api/tests/bin/Debug/net7.0/ms.webapp.api.acya.tests.dll` (dated `2026-11-26 20:05`) contain container-internal source paths:
  `at ... in /src/tests/MobileReleasesTests.cs:line 3506` and `in /src/tests/StockTransferTests.cs:line 97`.
- This proves `dotnet build`/`dotnet test` was previously executed via a Docker SDK container (`mcr.microsoft.com/dotnet/sdk:7.0` with `WORKDIR /src`, matching `wood-app.api/Dockerfile:18`) bind-mounting `wood-app.api/` as container `root` (UID 0), leaving root-owned `obj/` and `bin/` directories on the host.

#### `DOTNET_ROOT` and `PATH` Configuration for `ubuntu`
- Verified binary: `/home/ubuntu/.dotnet/dotnet` (`.NET SDK 8.0.428`; runtimes `7.0.20` and `8.0.34`).
- Verified via `grep -n -i "dotnet" ~/.bashrc ~/.profile ~/.bash_profile /etc/profile /etc/environment`: **zero** shell startup files currently configure `DOTNET_ROOT` or add `/home/ubuntu/.dotnet` to `$PATH`.
- **Required Configuration (for `ubuntu` user `~/.profile` & `~/.bashrc`, plus explicit export in non-interactive shells):**
  ```bash
  export DOTNET_ROOT="$HOME/.dotnet"
  export PATH="$DOTNET_ROOT:$DOTNET_ROOT/tools:$PATH"
  ```

---

### 2.2 B3 — Frontend ESLint Gate Analysis

#### Current Configuration (`elance-app.ui/eslint.config.mjs` & `package.json`)
- ESLint `^9` flat config (`eslint.config.mjs:1-18`) extending `eslint-config-next/core-web-vitals` and `eslint-config-next/typescript`, ignoring `.next/**`, `out/**`, `build/**`, `next-env.d.ts`.
- Global `npm run lint` reports **1,722 problems (1,204 errors, 518 warnings)** across the repo.
- **Measured Pre-Existing ESLint Baseline on Target Phase A–E Files (Read-Only Run):**

| Planned Target File | Phase(s) | Pre-Existing Errors | Pre-Existing Warnings |
| :--- | :---: | :---: | :---: |
| `src/app/settings/page.tsx` | A | `2` | `0` |
| `src/components/sales/document-form-shell.tsx` | B, C | `50` | `14` |
| `src/components/sales/wood-lengths-dialog.tsx` | B | `6` | `1` |
| `src/components/sales/bl-to-invoice-modal.tsx` | C, D | `6` | `0` |
| `src/components/sales/customer-batch-conversion-modal.tsx` | C, D | `9` | `10` |
| `src/components/sales/customer-single-batch-conversion-modal.tsx` | C, D | `8` | `10` |
| `src/app/sales/page.tsx` | E | `6` | `8` |
| `src/components/sales/document-detail-drawer.tsx` | E | `6` | `1` |
| `src/components/print/print-utils.ts` | C | `10` | `0` |

> **Critical Insight:** Every single existing file we will edit in Phases A–E already has between `2` and `50` pre-existing ESLint errors (mostly `@typescript-eslint/no-explicit-any`). Running bare `npx eslint <modified-file>` with a strict exit-0 requirement would force rewriting 50+ unrelated lines in `document-form-shell.tsx` (violating minimal-diff discipline).

#### Proposed Two-Tier Touched-Files ESLint Gate (Zero `eslint.config.mjs` Modification)

1. **Identify Newly Added vs Modified Frontend Files (relative to `main`):**
   ```bash
   # Newly added (staged or untracked) TS/TSX/JS/JSX files under elance-app.ui/src/
   NEW_FILES=$( {
     git diff --name-only --diff-filter=A main -- 'elance-app.ui/src/**/*.{ts,tsx,js,jsx}'
     git ls-files --others --exclude-standard -- 'elance-app.ui/src/**/*.{ts,tsx,js,jsx}'
   } | sort -u | sed 's|^elance-app.ui/||' )

   # Modified existing tracked TS/TSX/JS/JSX files under elance-app.ui/src/
   MODIFIED_FILES=$( git diff --name-only --diff-filter=M main -- 'elance-app.ui/src/**/*.{ts,tsx,js,jsx}' \
     | sort -u | sed 's|^elance-app.ui/||' )
   ```
2. **Tier 1 — Newly Added Files (Strict Zero-Error & Zero-Warning Gate):**
   ```bash
   cd elance-app.ui && npx eslint --no-warn-ignored --max-warnings=0 $NEW_FILES
   ```
   - Must exit `0` (**0 errors AND 0 warnings**). Covers `stock-tab.tsx`, `use-merchandise.ts`, `merchandise.ts`, `grouped-invoice-line-selector.tsx`, and all new test files.
3. **Tier 2 — Modified Existing Files (Zero New Errors on Changed Lines + No Net Increase):**
   - Run `npx eslint --no-warn-ignored --format json $MODIFIED_FILES` and cross-check every reported message line against `git diff -U0 main -- elance-app.ui/<file>` added/modified line numbers:
     - **FAIL** if ANY ESLint **error** (`severity === 2`) falls on an added/modified line.
     - **FAIL** if any modified file's total `errorCount` increases compared to its `main` baseline (`errorCount_after > errorCount_before`).
     - **Warnings** on modified lines are printed explicitly in the gate report (never suppressed or hidden) and must not increase net warning count without justification; pre-existing errors/warnings on untouched legacy lines do not block minimal surgical edits.

---

### 2.3 B4 — Frontend Production Build (`DM Sans` / `elance-app.ui/src/app/layout.tsx`)

#### Findings (Verified)
- **Dependency Source:** `elance-app.ui/src/app/layout.tsx:2,7-11` imports `DM_Sans` from `next/font/google` (`subsets: ["latin"]`, `display: "swap"`, `variable: "--font-dm-sans"`).
- **Is the Failure Exclusively Outbound Network Restriction?** **YES (100% Verified):**
  - During GATE 0, `npx tsc --noEmit` exited `0` and Turbopack reported **zero** code/CSS/TS compilation errors — the sole error was `Failed to fetch DM Sans from Google Fonts` (`https://fonts.googleapis.com/css2?family=DM+Sans:wght@100..1000&display=swap`).
- **Does the Production Docker Build Have Network Access?** **YES (Verified):**
  - `docs/deployment/ACYA_UNSOLD_MERCHANDISE_PRODUCTION_DEPLOYMENT_REPORT.md:30-35, 50-60` confirms that `elance-app.ui/Dockerfile` (`FROM node:20-alpine AS builder`, Node `v20.20.2`, npm `10.8.2`, `RUN npm run build`) executed on the production host via `sudo docker compose build --no-cache elance-app-ui` and **passed** (`✓ Compiled successfully in 16.3s`, `54/54` static pages generated, including `DM Sans` from Google Fonts).
- **Can Existing GitHub CI Validate `elance-app.ui` Builds?** **NO (Verified Legacy Workflow):**
  - `.github/workflows/ci-pr.yml` triggers only on `branches: [dev, master]` (active branch is `main`) and runs `pnpm install --frozen-lockfile` / `pnpm run build` at the monorepo root (where no `package.json` or `pnpm-lock.yaml` exists). It does **not** currently build `elance-app.ui/`.
- **Is Self-Hosting `DM Sans` Necessary?** **NO — Optional Future Improvement Only.**
  - Self-hosting `DM Sans` via `next/font/local` is **not** required to resolve B4 or unblock GATE 0 / Phases A–E.
  - **Recommended B4 Build Verification Strategy:**
    1. **Local Agent / Dev Sandbox Gate (per phase):** `npx tsc --noEmit` (exit `0`) + Two-Tier Touched-Files ESLint Gate + Vitest unit tests.
    2. **Authoritative Production Bundle Gate (prior to GATE 6 / GATE 7 deploy):** Build the `elance-app-ui` Docker builder stage on the host network (e.g., `sudo docker build --target builder --build-arg NEXT_PUBLIC_API_URL=https://acya.site/api/ ./elance-app.ui`), which validates full Next.js `16.4.6` Turbopack compilation, static page generation, and Google Fonts fetch without touching any running container!

---

### 2.4 B5 — Staging & PostgreSQL Access Analysis

- Verified host facts (read-only):
  - Production stack runs via root `docker-compose.yml` on this host (`wood-app-postgres` / `8cdff3364501_wood-app-postgres`, `elance-app-api` / `wood-app-api`, `elance-app-ui`, `admin-elance-back`, `admin-elance-front`, plus `n8n` / `postgres-n8n`).
  - Production `postgres` does not expose port `5432` to the host (`127.0.0.1:5432` closed).
  - Non-root user `ubuntu` cannot access `/var/run/docker.sock` (`permission denied`); host `psql`/`pg_isready` are not installed.
  - `docs/deployment/ACYA_UNSOLD_MERCHANDISE_PRODUCTION_DEPLOYMENT_REPORT.md:26, 89` confirms active tenant schemas include `tenant_socofeb`, `tenant_piqbit`, `tenant_tucobois`, `tenant_mansour_construction` (plus `tenant_socobois` / others registered in `public.bo_tbl_enterprise`), and notes an existing restore-test container pattern (`acya-restore-test-pg`) used historically for backup verification.
  - Complete GATE 1 operator procedure and GATE 6 isolated staging architecture are detailed in Sections 5 and 6 below.

---

## 3. Three Backend Test Root-Cause Analyses (B2)

Every one of the 3 failing tests on HEAD (`b7e780fa`, 469 total tests) was traced end-to-end through test code, production code, and Git commit history. **All 3 are verified stale/incomplete test fixtures/mocks — ZERO application regressions.**

---

### 3.1 Test 1: `MobileReleasesTests.SendMobileAppInvitation_HtmlEncodes_InterpolatedData`

- **Test Location:** `wood-app.api/tests/MobileReleasesTests.cs:3470-3518`
- **Failing Assertion:** Line `3506` — `Assert.True(result);` (`Expected: True, Actual: False`).
- **Production Code Trace:**
  - `N8nEmailService.SendMobileAppInvitationAsync` (`N8nEmailService.cs:31-79`) builds HTML-encoded email body and calls `DispatchEmailPayloadAsync` (`L77`), returning `result.Status == EmailDispatchStatus.Accepted` (`L78`).
  - `N8nEmailService.DispatchEmailPayloadAsync` (`N8nEmailService.cs:244-310`) parses the HTTP 200 response JSON and enforces:
    1. `success === true` (`L279-289`), AND
    2. A non-empty string `"messageId"` or `"id"` (`L291-310`); if missing, returns `EmailDispatchResult.Rejected("HTTP 200: Missing Mailgun message identifier in email service response.")`.
- **Originating Commit (Verified via `git log`):**
  - Commit `8a572c78` (`2026-11-26`: *"fix(email): repair n8n workflow expressions and harden N8nEmailService response validation"*) introduced the mandatory `"messageId"` check in `N8nEmailService.cs` and updated `PasswordResetAndEmailSecurityTests.cs` (and sibling test `SendMobileAppInvitation_UsesRawTemplate_AndIncludesSubjectAndHtml` at `MobileReleasesTests.cs:3415` has `"{\"success\":true,\"messageId\":\"<msg-mobile-1@acya.site>\"}"`).
  - Line `3482` of `SendMobileAppInvitation_HtmlEncodes_InterpolatedData` was missed and still mocks:
    ```csharp
    Content = new StringContent("{\"success\":true}", Encoding.UTF8, "application/json")
    ```
- **Classification:** **Incomplete / Outdated Test Mock** *(NOT an application regression)*.
- **Related Tests Checked:** All 4 `SendMobileAppInvitation_*` tests in `MobileReleasesTests.cs` (`L3403`, `L3470`, `L3521`, `L3551`): only `L3470` omits `"messageId"`.
- **Minimal Correction (Do NOT apply yet):**
  - At `wood-app.api/tests/MobileReleasesTests.cs:3482`, change:
    ```csharp
    Content = new StringContent("{\"success\":true,\"messageId\":\"<msg-mobile-encode-1@acya.site>\"}", Encoding.UTF8, "application/json")
    ```

---

### 3.2 Test 2: `StockTransferTests.ConfirmTransfer_ShouldUseStockRepositoryWithCorrectIds`

- **Test Location:** `wood-app.api/tests/StockTransferTests.cs:63-99`
- **Failing Assertion:** Line `97` — `Assert.True(result.Success, $"ConfirmTransfer failed: {result.Message}");`
- **Exact Error Returned:**
  `ConfirmTransfer failed: Error confirming transfer: L'utilisateur #999 spécifié pour le mouvement de stock est introuvable ou inactif dans cette entreprise.`
- **Production Code Trace:**
  1. `StockService.ConfirmTransferAsync(1, 999)` (`StockService.cs:350-420`) loads `transfer` and calls `_repository.UpdateStockForTransfer(null, transfer.ReceiptDocument!.Id)` (`L373`).
  2. `StockRepository.UpdateStockForTransfer` (`StockRepository.cs:252-295`) calls `HandleDocStock(receiptDoc)` (`L292`), which sets `UpdatedById = 999` (`L340`) and calls `HandleTransaction(stockTransaction)` (`L343`).
  3. Destination site `2` has no existing `Stock` row for `MerchandiseId = 10` → calls `InsertFirstTransaction(transaction)` (`StockRepository.cs:153-183`).
  4. Line `173` executes:
     ```csharp
     var userExists = await context.AppUsers.AnyAsync(u => u.Id == transaction.UpdatedById && u.IsActive);
     ```
  5. Because `AppUser.IsActive` (`AppUser.cs:15`) has no C# initializer, it defaults to `false`. Line `71` of the test constructs `new AppUser { Id = 999, Login = "confirmer" }` without `IsActive = true`, so `userExists` is `false` and `InsertFirstTransaction` intentionally throws `InvalidOperationException`!
- **Originating Commit (Verified via `git log`):**
  - Commit `469546a0` (`2026-10-14`: *"feat(production): roll out labor tracking and enforce tenant-safe stock audit identities"*) added active-user enforcement in `StockRepository.InsertFirstTransaction:173-177` (explicitly verified by `ProductionLaborTrackingTests.cs`!).
- **Classification:** **Incomplete / Outdated Test Fixture** *(NOT an application regression — production stock audit identity integrity check is working strictly as designed!)*.
- **Phase B Relevance:** **CRITICAL.** Phase B modifies `StockRepository.InsertFirstTransaction` to honor `AllowNegativStock` while **explicitly preserving** the `UpdatedById > 0` and `u.IsActive` integrity checks. Fixing this test fixture (NOT weakening `InsertFirstTransaction`) guarantees clean Phase B regression protection.
- **Minimal Correction (Do NOT apply yet):**
  - At `wood-app.api/tests/StockTransferTests.cs:71`, change:
    ```csharp
    var user = new AppUser { Id = 999, Login = "confirmer", IsActive = true };
    ```

---

### 3.3 Test 3: `StockTransferTests.ResendTransfer_OldPinRejected_NewPinAccepted`

- **Test Location:** `wood-app.api/tests/StockTransferTests.cs:1249-1310`
- **Failing Assertion:** Line `1308` — `Assert.True(confirmNewResult.Success);` (`Expected: True, Actual: False`).
- **Production Code Trace:**
  1. Lines `1257-1258` construct `userOrigin` (`Id = 1251`) and `userDest` (`Id = 1252`) **without `IsActive = true`** (`IsActive` defaults to `false`).
  2. **Act 1 (`L1296`):** `ResendTransferAsync(1551, resendRequest)` mutates origin `Stock` (`Quantity = 100 → 90`) directly via `_context.Stocks` (never invokes `InsertFirstTransaction`) → succeeds and generates `newPin`.
  3. **Act 2 (`L1302`):** `ConfirmTransferAsync(1551, 1252, "6666")` fails early on PIN check (`"Incorrect code"`) → passes assertion.
  4. **Act 3 (`L1307`):** `ConfirmTransferAsync(1551, 1252, newPin)` passes PIN check, calls `UpdateStockForTransfer(null, 1452)` → `HandleDocStock(receiptDoc)` (`receiptDoc.UpdatedById = 1251`) → destination site `1152` has no `Stock` row → `InsertFirstTransaction` (`StockRepository.cs:173`) rejects inactive user `#1251` → caught at `StockService.cs:414-419` → returns `StockTransferResult.Fail(...)` → fails `Assert.True(confirmNewResult.Success)` at `L1308`.
- **Classification:** **Incomplete / Outdated Test Fixture** *(exact same root cause as Test 2 — NOT an application regression)*.
- **Related Tests & Latent Risk Audit (`StockTransferTests.cs`):**
  - All 9 newer tests added after commit `469546a0` (`L1572`, `1621`, `1672`, `1735`, `1784`, `1831`, `1909`, `1959`, `2004`) set `IsActive = true`.
  - **21 other older tests** in `StockTransferTests.cs` (`L138` through `L1471`) omit `IsActive = true` on `new AppUser { ... }`. They pass today only because their execution paths do not trigger `InsertFirstTransaction` (e.g., stock already exists, or transfer is rejected/failed before stock insert). Normalizing those older `AppUser` fixtures to `IsActive = true` prevents latent test brittleness during Phase B.
- **Minimal Correction (Do NOT apply yet):**
  - Required immediately at `wood-app.api/tests/StockTransferTests.cs:1257-1258`:
    ```csharp
    var userOrigin = new AppUser { Id = 1251, Login = "originUser", IdSalesSite = 1151, IsActive = true };
    var userDest = new AppUser { Id = 1252, Login = "destUser", IdSalesSite = 1152, IsActive = true };
    ```
  - Optional cleanliness in same prerequisite PR: set `IsActive = true` on the remaining 21 older `new AppUser` fixtures in `StockTransferTests.cs` (`L138–L1471`, excluding any test specifically testing inactive users — verified none exist in `StockTransferTests.cs`).

---

## 4. Recommended Minimal Corrective Actions

Execute in this exact order **only after stakeholder approval**:

| Order | Blocker | Action | Owner | Expected Outcome |
| :-: | :-: | :--- | :--- | :--- |
| **1** | **B1** | Host admin reclaims ownership of **ONLY** the 10 `obj`/`bin` build artifact directories (NEVER touching `postgres-data-new_2026_04_22` or `preprod-postgres-data`):<br>`sudo chown -R ubuntu:ubuntu /home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.common/{obj,bin} /home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.core/{obj,bin} /home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/{obj,bin} /home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/{obj,bin} /home/ubuntu/acya-app/wood-app.api/tests/{obj,bin}`<br>And add `export DOTNET_ROOT="$HOME/.dotnet"` + `export PATH="$DOTNET_ROOT:$DOTNET_ROOT/tools:$PATH"` to `ubuntu`'s `~/.profile` & `~/.bashrc`. | Host Admin | Standard `dotnet test tests/ms.webapp.api.acya.tests.csproj` compiles and runs in-place cleanly (469 tests, resolving the `/tmp` path failure in `DevicePushTokenRegistrationTests` automatically). |
| **2** | **B2** | Apply the 3 one-line test fixture/mock updates in `MobileReleasesTests.cs:3482` and `StockTransferTests.cs:71, 1257-1258` (plus optional normalization of older `StockTransferTests.cs` `AppUser` fixtures) in a dedicated tiny prerequisite commit (`test: fix stale mock and inactive AppUser fixtures in MobileReleasesTests and StockTransferTests`). | Developer | `dotnet test` reaches **469 / 469 passing (0 failed, 0 skipped)** — 100% green backend baseline before Phase A. |
| **3** | **B3** | Adopt the **Two-Tier Touched-Files ESLint Gate** (Section 2.2) in Plan Revision 1.4 without touching `eslint.config.mjs`. | Tech Lead | 0 errors & 0 warnings on all new frontend files; 0 errors on added/modified lines + no net increase in modified legacy files. |
| **4** | **B4** | Adopt the **Split Frontend Build Verification Strategy** (Section 2.3) in Plan Revision 1.4: local `npx tsc --noEmit` + touched-files lint + Vitest per phase, and Docker builder-stage build (`sudo docker build --target builder ... ./elance-app.ui`) on host network for full Next.js/Turbopack bundle & font verification. | Tech Lead | Deterministic frontend build verification without requiring offline font refactoring. |
| **5** | **B5** | Authorize and execute the **GATE 1 Read-Only Operator Procedure** (Section 5) and approve the **GATE 6 Isolated Staging Architecture** (Section 6) before Phase C/D/E soak verification. | Ops / Release Owner | GATE 1 D1 & D8 audit evidence captured safely with zero DB mutations; staging roadmap locked before GATE 6. |

---

## 5. GATE 1 Authorized Operator Execution Procedure (B5)

> **DO NOT EXECUTE YET.** This procedure is prepared for an authorized host operator to execute **only after GATE 0 blockers B1–B5 are approved/dispositioned and GATE 1 is formally authorized.**

### Safety Guarantees Enforced
- **Explicit Read-Only Transaction:** Every audit executes with `SET default_transaction_read_only = on;` AND `BEGIN TRANSACTION READ ONLY; ... ROLLBACK;` — PostgreSQL itself enforces at the engine level that **any** `INSERT`, `UPDATE`, `DELETE`, `ALTER`, `CREATE`, `DROP`, or migration statement is immediately rejected.
- **Zero Credential Exposure:** Runs inside the existing PostgreSQL container via local peer/socket authentication (`psql -U postgres -d wood-app-db`) — no passwords or connection strings appear in shell history, logs, or reports.
- **Zero Container Modification:** Read-only `docker exec` only; container is never restarted, rebuilt, or reconfigured.

### Exact Operator Steps (Once Approved)

1. **Confirm Target Container Name & Target Database (Read-Only):**
   ```bash
   sudo docker ps --filter "name=postgres" --format "table {{.Names}}\t{{.Image}}\t{{.Status}}"
   ```
   *(Verify exact container name — e.g. `wood-app-postgres` or `8cdff3364501_wood-app-postgres` — and confirm target database is `wood-app-db`, NOT `postgres-n8n`.)*

2. **Confirm Available Schemas in Target Database (Read-Only Transaction):**
   ```bash
   sudo docker exec -i <POSTGRES_CONTAINER_NAME> psql -U postgres -d wood-app-db -v ON_ERROR_STOP=1 <<'SQL'
   BEGIN TRANSACTION READ ONLY;
   SELECT current_database() AS target_db, current_user AS db_user, now() AS audit_utc;
   SELECT schema_name
   FROM information_schema.schemata
   WHERE schema_name LIKE 'tenant_%' OR schema_name = 'public'
   ORDER BY schema_name;
   ROLLBACK;
   SQL
   ```

3. **Execute Audit 1 (D1 — Historical `tbl_merchandise` Flags & Schema-Drift Check) Inside Explicit Read-Only Transaction:**
   - Wrap the exact **Audit 1 (D1)** `DO $$ ... END $$;` block from Section 6.2 of [ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md](ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md) (Revision 1.3) in:
     ```bash
     sudo docker exec -i <POSTGRES_CONTAINER_NAME> psql -U postgres -d wood-app-db -v ON_ERROR_STOP=1 <<'SQL'
     SET default_transaction_read_only = on;
     BEGIN TRANSACTION READ ONLY;
     -- <Paste exact Revision 1.3 Section 6.2 Audit 1 (D1) DO $$ ... END $$; block here>
     ROLLBACK;
     SQL
     ```
   - Capture the full `NOTICE:` output into a redacted GATE 1 evidence report (no customer names, no passwords, no connection strings — only schema names, column nullability, `ActiveTotal` / `TotalRows_DeletionStatusUnknown`, `TRUE`/`FALSE`/`NULL` counts, and any `INCOMPLETE SCHEMA` lines).

4. **Execute Audit 2 (D8 — Multi-Tenant Cross-Customer Grouped Invoicing, `discountPercent` & `isRounded` Proxies) Inside Explicit Read-Only Transaction:**
   - Wrap the exact **Audit 2 (D8)** `DO $$ ... END $$;` block from Section 6.2 of Revision 1.3 in:
     ```bash
     sudo docker exec -i <POSTGRES_CONTAINER_NAME> psql -U postgres -d wood-app-db -v ON_ERROR_STOP=1 <<'SQL'
     SET default_transaction_read_only = on;
     BEGIN TRANSACTION READ ONLY;
     -- <Paste exact Revision 1.3 Section 6.2 Audit 2 (D8) DO $$ ... END $$; block here>
     ROLLBACK;
     SQL
     ```
   - Also check whether `public.bo_tbl_enterprise` lives in `wood-app-db` vs `app-db-bo` (if separate, run a read-only `SELECT "Slug", "SchemaName", "IsActive" FROM public.bo_tbl_enterprise ORDER BY "Slug";` against `app-db-bo` — **strictly excluding `"ConnectionString"`** so no credentials are ever printed!) to confirm active tenant status.

5. **Corroborate `isRounded` With Operations:**
   - Because `isRounded` was never persisted in DB, confirm directly with tenant operations (e.g., `socobois`) whether anyone relies on the `isRounded` checkbox or cross-customer daily grouped invoicing.

---

## 6. GATE 6 Isolated Staging Architecture Proposal (B5)

> **DO NOT PROVISION YET.** This architecture defines the safe, zero-production-impact staging environment required ahead of **GATE 6** (Phase C/D/E migration, rollback, concurrency, and financial reconciliation verification).

### 6.1 Isolation Design Principles
- **Separate Compose File & Project Name:** `docker-compose.staging.yml` invoked strictly with `-p acya-staging` (completely isolated from the production Compose project — eliminates any accidental cross-project container interference).
- **Separate PostgreSQL Container & Ephemeral/Dedicated Volume:**
  - Container: `acya-staging-postgres` (`postgres:15-alpine`).
  - Volume: dedicated named volume `acya_staging_pgdata` (NEVER mounting `./wood-app.api/postgres-data-new_2026_04_22` or any production volume!).
  - Bound to localhost-only non-conflicting port: `127.0.0.1:5439:5432`.
- **Isolated Network & Dedicated Credentials:**
  - Dedicated bridge network `acya-staging-network` (zero bridge peering with `wood-app-network` or `n8n`!).
  - Dedicated staging credentials stored in a non-committed `.env.staging` (`chmod 600`) with freshly generated staging-only `POSTGRES_PASSWORD` and `JWT_SECRET_MAIN` — outbound SMTP, n8n webhooks, Mailgun, TEJ, and FCM push dispatch **disabled / pointed to blackhole mocks** so staging can never send real emails, push notifications, or TEJ filings!
- **Isolated API & UI Containers (Optional Full-Stack Staging):**
  - `acya-staging-api` on `127.0.0.1:18080:80` (`ASPNETCORE_ENVIRONMENT=Staging`, `MultiTenancy__Enabled=true`).
  - `acya-staging-ui` on `127.0.0.1:15000:3000` pointing to staging API.

### 6.2 Controlled Clone & Sanitization of `tenant_socobois`
1. Take a read-only schema + data dump of `tenant_socobois` (plus the `public.bo_tbl_enterprise` row for `socobois` only — rewriting `"ConnectionString"` to staging credentials!) from either the latest verified Restic backup snapshot (preferred — zero load on live Postgres!) or a read-only `pg_dump --schema=tenant_socobois`.
2. Restore into `acya-staging-postgres` database `wood-app-staging-db`.
3. Run a deterministic **staging sanitization script** inside `acya-staging-postgres` ONLY:
   - Anonymize PII in `tenant_socobois.tbl_counter_part` (`email`, `phonenumber`, `address` → synthetic placeholders) and `tbl_app_user` (`email`, `passwordhash`/`passwordsalt` → staging test password; clear `passwordresettoken`), while preserving exact numeric financial data (documents, lines, payments, ledger, stocks, merchandises) for realistic reconciliation testing!
   - Clear any device push tokens (`tbl_device_push_token`) and outbound email retry queues.

### 6.3 Staging Verification Protocol (GATE 6 Evidence)
1. **Baseline Snapshot:** Record pre-migration customer balances (`AccountService.GetCurrentBalanceAsync`) and `tbl_merchandise` counts on staging.
2. **Migration Idempotency Test:** Run `v0.47` and `v0.48` SQL scripts **twice** (confirming zero errors on re-run), then start `acya-staging-api` (confirming EF Core startup `Database.Migrate()` succeeds with zero errors!).
3. **Functional & Financial Reconciliation Suite:**
   - Execute Section 7.3 numerical scenarios (`7.3.A` 8,000/6,000/5,001 split + cancel, `7.3.B` invoice-linked credit note, `7.3.C` BL-linked credit note) and verify `AccountLedger == ResyncAllLedgerAsync == NetRecouvrementDue` to **`0.000 DT`**.
   - Execute **real PostgreSQL concurrency test** (2 parallel `POST /api/Document/createinvoice` requests targeting the exact same BL line) verifying 1× `200 OK`, 1× `409 Conflict`, 0 duplicate allocations, and unique sequential invoice numbers.
4. **Rollback Drill:** Verify container image rollback behavior both before and after partial invoice creation/reversal on staging.

---

## 7. Proposed Revision 1.4 Changes to Implementation Plan

> **Note:** `docs/architecture/ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md` has **NOT** been modified yet. Below are the exact proposed updates for **Revision 1.4** upon stakeholder approval:

1. **Revision History & Header:** Bump to **Revision 1.4**, documenting GATE 0 baseline findings and B1–B5 resolution criteria.
2. **Backend Test Baseline Update (Sections 5A–5E, 8, 10):**
   - Update expected total test count from **`455`** to **`469`** discovered tests on HEAD (`b7e780fa`).
   - Document the **3 pre-existing fixture/mock failures** identified in GATE 0 (`MobileReleasesTests.SendMobileAppInvitation_HtmlEncodes_InterpolatedData`, `StockTransferTests.ConfirmTransfer_ShouldUseStockRepositoryWithCorrectIds`, `StockTransferTests.ResendTransfer_OldPinRejected_NewPinAccepted`) and record the approved resolution path (prerequisite 3-line fixture fix PR bringing baseline to `469/469`, plus B1 host-admin ownership fix on the 10 `obj`/`bin` directories and `DOTNET_ROOT`/`PATH` setup).
3. **Frontend Two-Tier ESLint Gate (Sections 5A–5E, 8, 10):**
   - Replace generic global `npm run lint` requirement (currently failing with 1,204 pre-existing repo errors) with the **Two-Tier Touched-Files ESLint Gate**:
     - Tier 1 (New files): `npx eslint --no-warn-ignored --max-warnings=0 <new-files>` (0 errors, 0 warnings).
     - Tier 2 (Modified existing files): zero errors on any added/modified diff lines + no net increase in errors/warnings per file.
4. **Frontend Build Verification Strategy (Sections 5A–5E, 8, 10):**
   - Explicitly split local sandbox verification (`npx tsc --noEmit` + Two-Tier ESLint + Vitest) from authoritative production bundle verification (`sudo docker build --target builder --build-arg NEXT_PUBLIC_API_URL=https://acya.site/api/ ./elance-app.ui` on host network with Google Fonts access), noting `DM Sans` self-hosting as an optional future chore outside Phases A–E.
5. **GATE 0 & GATE 1 Explicit Prerequisites (Section 10):**
   - Add explicit **B1–B5 Resolution Criteria** to GATE 0 sign-off:
     - B1 resolved (10 `obj`/`bin` dirs owned by `ubuntu:ubuntu`, `DOTNET_ROOT` configured, standard `dotnet test` succeeds in-place).
     - B2 resolved (or formally waived) — recommended: 3 fixture fixes applied → `469/469` green.
     - B3 & B4 gates formally adopted in Revision 1.4.
     - B5 operator path confirmed for GATE 1, and GATE 6 staging architecture approved.
   - Add explicit rule: **GATE 1 remains strictly BLOCKED** until GATE 0 is signed off AND explicit operator authorization is granted to run the read-only SQL audits inside `BEGIN TRANSACTION READ ONLY` against `wood-app-db`.
   - Reference Section 5 (GATE 1 read-only operator procedure) and Section 6 (GATE 6 isolated staging architecture) from this report.

---

## 8. Remaining Decisions Requiring Stakeholder Approval

| # | Blocker / Topic | Decision Required Before Proceeding | Recommended Choice |
| :-: | :---: | :--- | :--- |
| **BD1** | **B1 (Ownership Fix)** | Authorize host administrator to run targeted `sudo chown -R ubuntu:ubuntu` on **only** the 10 `obj`/`bin` directories listed in Section 2.1 (strictly excluding `postgres-data-new_2026_04_22` and `preprod-postgres-data`) and export `DOTNET_ROOT` in `ubuntu`'s shell profile. | **Approve** (mandatory to run standard `dotnet test` cleanly in-place). |
| **BD2** | **B2 (3 Pre-Existing Test Fixtures)** | Approve a tiny dedicated prerequisite PR fixing the 3 stale test mocks/fixtures (`MobileReleasesTests.cs:3482` + `StockTransferTests.cs:71, 1257-1258`), and decide whether to also normalize the 21 older dormant `AppUser` fixtures in `StockTransferTests.cs` (`L138–L1471`) now or defer them. | **Approve fixing all 3 failing tests immediately** (and normalizing the 21 older `StockTransferTests.cs` `AppUser` fixtures to `IsActive = true`) so GATE 0 passes at **469 / 469 (100% green)**. |
| **BD3** | **B3 & B4 (Frontend Gates)** | Approve updating Plan Revision 1.4 with the Two-Tier Touched-Files ESLint Gate (B3) and Split Local + Docker Builder-Stage Build Verification Strategy (B4), keeping `DM Sans` self-hosting deferred. | **Approve** (zero config/layout churn, strict quality on all new/modified code). |
| **BD4** | **B5 (GATE 1 Execution)** | Authorize applying Revision 1.4 to the implementation plan, re-running GATE 0 once BD1–BD3 are complete, and designate the authorized operator who will run the Section 5 read-only SQL audits for GATE 1. | **Approve** sequence: Plan Rev 1.4 → BD1/BD2 → Re-verify GATE 0 (PASS) → Authorized Operator runs GATE 1. |
| **BD5** | **B5 (GATE 6 Staging Provisioning)** | Confirm whether the isolated `acya-staging-postgres` container (Section 6) will be provisioned on this host (separate Compose project `-p acya-staging`, localhost port `5439`, isolated volume/network, sanitized `tenant_socobois` clone from Restic backup) or on the dedicated preprod host (`preprod.acya.site`) prior to GATE 6. | **Dedicated non-production host if available; otherwise isolated `-p acya-staging` container restored from Restic backup** (zero production volume or network sharing). |

---

*End of GATE 0 Blockers Investigation Report — No remediation, plan update, GATE 1 audit, or Phase A work was executed. Awaiting explicit stakeholder approval.*
