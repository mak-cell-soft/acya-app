# ACYA / Élancé — GATE 0 Verification Report
## Repository, Backend, Frontend & Staging Baseline

> **Execution Date:** 2026-12-08  
> **Reference Plan:** [ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md](ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md) (Revision 1.3)  
> **Scope:** GATE 0 ONLY — Strictly Read-Only Baseline Verification  
> **Overall GATE 0 Verdict:** **FAIL / BLOCKED** *(Do NOT proceed to GATE 1 or Phase A until blockers B1–B5 are resolved or formally dispositioned)*

---

## 1. Executive Summary & Criterion Status Matrix

| Step | GATE 0 Criterion | Status | Verified Result Summary |
| :-: | :--- | :---: | :--- |
| **1** | **Git Baseline (Option B Allowlist)** | **PASS** | Branch `main` at `b7e780fa`; `0` tracked modified files; `0` staged changes; ONLY the 2 allowlisted documentation files untracked. |
| **2a** | **Backend `dotnet test` (Standard Repo Path)** | **BLOCKED** | `dotnet` missing from default `$PATH` (located at `/home/ubuntu/.dotnet/dotnet`); standard `dotnet test` fails at NuGet restore (`Permission denied` on `root:root`-owned `wood-app.api/src/*/obj` and `tests/obj`/`bin`). |
| **2b** | **Backend `dotnet test` (Fresh HEAD Build via `/tmp`)** | **FAIL** | **469 total** (vs expected 455): **465 passed, 4 failed, 0 skipped** (`5 s`). **3 genuine pre-existing baseline failures** on HEAD (`MobileReleasesTests` ×1, `StockTransferTests` ×2) + 1 `/tmp` relative-path artifact (`DevicePushTokenRegistrationTests` ×1, which passed on the repo-local DLL). |
| **3a** | **Frontend `npx tsc --noEmit`** | **PASS** | Exit code `0` — zero TypeScript errors. |
| **3b** | **Frontend `npm run lint`** | **FAIL** | Exit code `1` — **1,722 pre-existing ESLint problems** (`1,204 errors`, `518 warnings`) across existing codebase. |
| **3c** | **Frontend `npm run build`** | **BLOCKED** | Exit code `1` — Turbopack failed fetching `DM Sans` from `https://fonts.googleapis.com` (offline / restricted outbound network in shell environment). |
| **4** | **Staging Environment & PostgreSQL Connectivity** | **BLOCKED** | No accessible staging environment or staging PostgreSQL instance from this host; `127.0.0.1:5432` refuses connections; `psql`/`pg_isready` not installed; non-root `docker ps` denied; root `docker-compose.yml` runs the production stack directly on this host. |
| **5** | **Final Git Verification** | **PASS** | `git status --porcelain -uall` confirms **zero** modifications introduced by GATE 0 (aside from this verification report). |

---

## 2. Step 1 — Initial Git Baseline (**PASS — Option B Allowlist**)

### Commands Executed (Read-Only)
- `git status --porcelain`
- `git status --porcelain -uall`
- `git branch --show-current`
- `git rev-parse HEAD` / `git log -1 --oneline`
- `git diff --stat` / `git diff --cached --stat`

### Verified Snapshot
- **Current Branch:** `main`
- **Current HEAD Commit:** `b7e780faad85f0b9077530743ffb97aa53102eb3` (`docs(git): add final Git consolidation and push report`, tracking `origin/main`)
- **Tracked Modified Files:** `0` (`git diff --stat` empty)
- **Staged Changes:** `0` (`git diff --cached --stat` empty)
- **Untracked Files (`git status --porcelain -uall`):**
  1. `docs/architecture/ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md`
  2. `docs/investigations/ACYA_MERCHANDISE_INVOICING_AND_NEGATIVE_STOCK_INVESTIGATION.md`

### Assessment
- **PASS (Option B Allowlist):** Zero unexpected tracked, staged, or untracked files exist anywhere in `wood-app.api/`, `elance-app.ui/`, `bo-acya-app/`, `scripts/`, or `docker-compose*.yml`.

---

## 3. Step 2 — Backend Baseline (**FAIL / BLOCKED**)

### 3.1 Environment Discovery
- Default shell `$PATH` does **not** include `dotnet` (`bash: dotnet: command not found`, exit code `127`).
- Installed toolchain located at `/home/ubuntu/.dotnet/dotnet`:
  - **.NET SDK:** `8.0.428` (`/home/ubuntu/.dotnet/sdk`)
  - **.NET Runtimes:** `Microsoft.NETCore.App 7.0.20`, `Microsoft.AspNetCore.App 7.0.20`, `Microsoft.NETCore.App 8.0.34`, `Microsoft.AspNetCore.App 8.0.34`
- **Filesystem Ownership Blocker:** Build output directories inside `wood-app.api/` are owned by **`root:root`** (`drwxr-xr-x`, dated Nov 21–26):
  - `wood-app.api/src/ms.webapp.api.acya.common/obj` (`root:root`)
  - `wood-app.api/src/ms.webapp.api.acya.core/obj` (`root:root`)
  - `wood-app.api/src/ms.webapp.api.acya.infrastructure/obj` (`root:root`)
  - `wood-app.api/tests/obj` (`root:root`)
  - `wood-app.api/tests/bin` & `wood-app.api/tests/bin/Debug/net7.0` (`root:root`)

### 3.2 Run 1 — Standard `dotnet test` (Blocked by `root:root` Permissions)
- **Command:** `dotnet test tests/ms.webapp.api.acya.tests.csproj --nologo --verbosity minimal`
- **Exit Code:** `1`
- **Error:**
  ```text
  NuGet.targets(174,5): error : Access to the path
  '/home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.common/obj/4239728f-cc73-489d-b6ce-a8af5c561e66.tmp'
  is denied. (Permission denied)
  ```

### 3.3 Run 2 — Fresh Build & Test of Current HEAD Using Isolated `/tmp` Artifacts (Zero Repo Writes)
To evaluate the true current HEAD (`b7e780fa`) without modifying any file or permission inside the repository, `dotnet test` was executed with MSBuild output redirected to a temporary directory (`/tmp/gate0-dotnet`, cleaned up immediately afterward):

- **Command:** `dotnet test tests/ms.webapp.api.acya.tests.csproj --nologo --verbosity minimal -p:UseArtifactsOutput=true -p:ArtifactsPath=/tmp/gate0-dotnet`
- **Exit Code:** `1`
- **Test Summary:**
  - **Total Tests:** `469` *(Note: Plan expected `455`; HEAD actually contains `469` test cases)*
  - **Passed:** `465` (`466` excluding the `/tmp` relative-path test below)
  - **Failed:** `4` (`3` genuine HEAD failures + `1` `/tmp` path-artifact failure)
  - **Skipped:** `0`
  - **Duration:** `5 s`
- **Compiler Warnings (2 pre-existing):**
  1. `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PdfTemplates/CommercialDocumentTemplate.cs(148,41)`: `warning CS8600`
  2. `wood-app.api/tests/ProductionLaborTrackingTests.cs(962,37)`: `warning CS8602`

#### Detailed Failing Tests (Do Not Fix in GATE 0 — Reported Verbatim)

| # | Test Name | Location | Error Message | Classification |
| :-: | :--- | :--- | :--- | :--- |
| **1** | `MobileReleasesTests.SendMobileAppInvitation_HtmlEncodes_InterpolatedData` | `wood-app.api/tests/MobileReleasesTests.cs:3506` | `Assert.True() Failure — Expected: True, Actual: False` | **Genuine Pre-Existing HEAD Failure** *(also fails on Nov 26 prebuilt DLL)* |
| **2** | `StockTransferTests.ResendTransfer_OldPinRejected_NewPinAccepted` | `wood-app.api/tests/StockTransferTests.cs:1308` | `Assert.True() Failure — Expected: True, Actual: False` | **Genuine Pre-Existing HEAD Failure** *(also fails on Nov 26 prebuilt DLL)* |
| **3** | `StockTransferTests.ConfirmTransfer_ShouldUseStockRepositoryWithCorrectIds` | `wood-app.api/tests/StockTransferTests.cs:97` | `ConfirmTransfer failed: Error confirming transfer: L'utilisateur #999 spécifié pour le mouvement de stock est introuvable ou inactif dans cette entreprise.` | **Genuine Pre-Existing HEAD Failure** *(also fails on Nov 26 prebuilt DLL)* |
| **4** | `DevicePushTokenRegistrationTests.MigrationAndBaselineSql_StructureVerified` | `wood-app.api/tests/DevicePushTokenRegistrationTests.cs:496` | `Migration file should exist at /tmp/src/ms.webapp.api.acya.infrastructure/Migrations/20261017170000_AddDevicePushTokens.cs` | **Artifact-Path Limitation Only** *(resolves repo root from `AppContext.BaseDirectory`; PASSED when executed via repo-local `--no-build` DLL)* |

### 3.4 Run 3 — Supplementary Reference (`dotnet test --no-build` on Pre-Existing Nov 26 DLL)
- **Exit Code:** `1` | **Total:** `453` | **Passed:** `450` | **Failed:** `3` | **Skipped:** `0` | **Duration:** `6 s`.
- **Note:** This prebuilt DLL (`wood-app.api/tests/bin/Debug/net7.0/ms.webapp.api.acya.tests.dll`) is **stale** (dated `Nov 26 20:05`, predating 35+ backend source/test file commits from Nov 30 and Dec 7). It confirms the same 3 genuine failures (#1–#3 above) and confirms test #4 passes when compiled inside the repository path.

---

## 4. Step 3 — Frontend Baseline (`elance-app.ui/`)

- **Toolchain:** Node `v20.18.1`, npm `9.2.0`, Next.js `16.4.6 (Turbopack)`
- **Directory Ownership:** `elance-app.ui/`, `.next/`, and `node_modules/` are owned by `ubuntu:ubuntu` (`drwxrwxr-x`).

### 4.1 TypeScript Check: `npx tsc --noEmit` — **PASS**
- **Exit Code:** `0`
- **Output:** Clean (zero errors, zero warnings).

### 4.2 Linting: `npm run lint` — **FAIL**
- **Exit Code:** `1`
- **Summary Output:**
  ```text
  > next-boilerplate@0.1.0 lint
  > eslint
  ...
  ✖ 1722 problems (1204 errors, 518 warnings)
    2 errors and 0 warnings potentially fixable with the `--fix` option.
  ```
- **Primary Pre-Existing Rule Categories Observed:**
  - `@typescript-eslint/no-explicit-any` (widespread across `src/services/`, `src/types/`, `src/app/`)
  - `react-hooks/preserve-manual-memoization` (React Compiler memoization diagnostics, e.g., `src/app/analytics/page.tsx:163`)
  - `@typescript-eslint/no-require-imports` (root helper scripts `replace-forest-with-blue.js`, `script.js`, `script2.js`, `script3.js`)
  - `@typescript-eslint/no-unused-vars` (warnings)

### 4.3 Production Build: `npm run build` — **BLOCKED (External Resource Unavailable)**
- **Exit Code:** `1`
- **Exact Output:**
  ```text
  ▲ Next.js 16.4.6 (Turbopack)
  ✓ Running next.config.ts took 144ms

    Creating an optimized production build ...
  Turbopack build encountered 1 warning:
  [next]/internal/font/google/dm_sans_78e3e10c.module.css
  Warning: Error while requesting resource
  There was an issue establishing a connection while requesting
  https://fonts.googleapis.com/css2?family=DM+Sans:wght@100..1000&display=swap

  > Build error occurred
  Error: Turbopack build failed with 1 error:
  [next]/internal/font/google/dm_sans_78e3e10c.module.css
  Error: next/font: error:
  Failed to fetch DM Sans from Google Fonts.
  If you are offline or behind a proxy, self-host the font with next/font/local,
  or set HTTP_PROXY/HTTPS_PROXY so Next.js can reach fonts.googleapis.com.

  Import trace:
    Server Component:
      [next]/internal/font/google/dm_sans_78e3e10c.module.css
      [next]/internal/font/google/dm_sans_78e3e10c.js
      ./src/app/layout.tsx
  ```
- **Limitation:** `src/app/layout.tsx` uses `next/font/google` (`DM Sans`), requiring live outbound HTTPS access to `fonts.googleapis.com` at build time, which is unreachable from this restricted shell environment. *(Note: Production Docker builds via `sudo docker compose build` on the host network may reach Google Fonts if outbound internet is enabled there, but local non-privileged `npm run build` in this shell cannot verify the production bundle.)*

---

## 5. Step 4 — Staging Availability & PostgreSQL Connectivity (**BLOCKED**)

All checks below were strictly **read-only**; zero SQL queries were executed, zero production endpoints were invoked, and zero secrets or credentials are disclosed.

### 5.1 Repository Environment & Compose Configuration
- **Root `docker-compose.yml`:** Configures the **production** stack (`ASPNETCORE_ENVIRONMENT=Production`, `NEXT_PUBLIC_API_URL=https://acya.site/api/`, `MultiTenancy__Enabled=true`), with services `postgres` (`wood-app-postgres`, `postgres:15-alpine`), `api` (`elance-app-api`, `127.0.0.1:8080`), `elance-app-ui` (`127.0.0.1:5000`), `admin-api` (`127.0.0.1:8082`), and `admin-ui` (`127.0.0.1:5002`).
  - `wood-app-postgres` intentionally **does not publish port `5432` to the host** (`# ports: - "5432:5432"` is commented out at `docker-compose.yml:15-16`); it is reachable only inside the internal `wood-app-network` Docker bridge.
  - `.env` (mode `0600`) and `.env.n8n` (mode `0600`) exist at the repo root alongside `.env.example` *(contents not printed or inspected for secrets)*.
- **Local Dev Compose (`wood-app.api/docker-compose.yml`):** Defines a local development stack (`ASPNETCORE_ENVIRONMENT=Development`, port `5432` exposed, plus `pgadmin`). Not currently running.
- **API `appsettings*.json` Structure (Non-Secret Keys Only):**
  - `appsettings.Development.json`: `MultiTenancy.Enabled = false`; keys `MasterConnection`, `WoodAppContextConnection`, `AppContextConnection`.
  - `appsettings.json`: `MultiTenancy` unset; empty `ConnectionStrings` (injected via container environment variables).
- **Preproduction / Staging Documentation (`docs/deployment/DEPLOYMENT.md:35`):** References a separate preproduction server (`preprod.acya.site` / `IP_DU_SERVEUR_PREPROD`) with `MultiTenancy.Enabled = false`, which does not mirror production's multi-tenant schema-per-tenant architecture. No `docker-compose.staging.yml` or staging environment configuration exists in the repository.

### 5.2 Host Runtime & PostgreSQL Connectivity Observations
- **Listening Ports (`ss -tlnp`):** Confirms production ports are active locally on this host (`127.0.0.1:8080`, `127.0.0.1:5000`, `127.0.0.1:8082`, `127.0.0.1:5002`, `127.0.0.1:5678`, `0.0.0.0:80`, `0.0.0.0:443`).
- **PostgreSQL Host TCP Check (`127.0.0.1:5432`):** **`Connection refused` (CLOSED / UNREACHABLE)** — confirms no local staging PostgreSQL instance is running on port 5432, and production `wood-app-postgres` is properly network-isolated.
- **Database CLI Tools:** Neither `psql` nor `pg_isready` is installed on the host `$PATH`.
- **Docker CLI Access:** Running `docker ps` as user `ubuntu` returns `permission denied while trying to connect to the Docker daemon socket at unix:///var/run/docker.sock` (Docker administration on this host requires `sudo`, per `docs/deployment/CONFIG-STEPS.md`).

### 5.3 Staging Readiness Assessment
- **BLOCKED:** There is currently **no accessible, isolated staging PostgreSQL instance** (with a multi-tenant cloned schema such as a `tenant_socobois` clone) reachable from this execution environment. Furthermore, GATE 1 read-only SQL execution requires either privileged/authorized access to the target PostgreSQL instance (e.g., via an authorized operator running `sudo docker exec -i wood-app-postgres psql ...`) or an isolated staging clone.

---

## 6. Environmental Limitations Summary

1. **`dotnet` Not on Default Non-Interactive `$PATH`:** Commands must export `DOTNET_ROOT="$HOME/.dotnet"` and `PATH="$HOME/.dotnet:$PATH"`.
2. **Root-Owned Backend Build Artifacts (`obj/` & `bin/`):** Prevents `ubuntu` from running standard `dotnet build` / `dotnet test` in `wood-app.api/`.
3. **Restricted Outbound Network for `next/font/google`:** Prevents local `npm run build` in `elance-app.ui/` from fetching `DM Sans` from `fonts.googleapis.com`.
4. **No `psql` / `pg_isready` & Non-Root Docker Socket Restriction:** Prevents automated non-privileged database connectivity probes or container inspection from this agent session.
5. **Production Host Co-Location:** The active workspace sits on the host running production ports (`80/443/5000/8080/5002/8082`), raising the criticality of never running unapproved DB/Docker operations here and provisioning an isolated staging DB before GATE 6.

---

## 7. Step 5 — Final Git Verification (**PASS**)

### Pre-Report Check (`git status --porcelain -uall` after removing `/tmp/gate0-dotnet`)
```text
?? docs/architecture/ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md
?? docs/investigations/ACYA_MERCHANDISE_INVOICING_AND_NEGATIVE_STOCK_INVESTIGATION.md
```
- `git diff --stat`: empty (`0` tracked files modified).
- `git diff --cached --stat`: empty (`0` staged changes).
- **Post-Report Expected State:** Identical, plus this single authorized deliverable file (`docs/architecture/ACYA_MERCHANDISE_INVOICING_GATE_0_VERIFICATION_REPORT.md`).

---

## 8. Overall GATE 0 Verdict & Blockers Requiring Resolution Before GATE 1

### Overall Verdict: **FAIL / BLOCKED**

GATE 0 **cannot be signed off as PASS** without explicit remediation or formal stakeholder disposition of the following **5 blockers**:

| Blocker ID | Area | Issue | Required Resolution / Decision Before Proceeding |
| :---: | :--- | :--- | :--- |
| **B1** | **Backend Build Ownership** | `wood-app.api/src/*/obj` and `wood-app.api/tests/{obj,bin}` are owned by `root:root`, breaking standard `dotnet test` as `ubuntu`. | Host admin resets ownership (`sudo chown -R ubuntu:ubuntu wood-app.api/src/*/obj wood-app.api/tests/obj wood-app.api/tests/bin`) so standard `dotnet test` runs cleanly in-place (which also resolves the `/tmp` relative-path failure in `DevicePushTokenRegistrationTests`). |
| **B2** | **3 Pre-Existing Failing Backend Tests** | Current HEAD has **3 failing tests** (`MobileReleasesTests.SendMobileAppInvitation_HtmlEncodes_InterpolatedData`, `StockTransferTests.ResendTransfer_OldPinRejected_NewPinAccepted`, `StockTransferTests.ConfirmTransfer_ShouldUseStockRepositoryWithCorrectIds`) out of **469** total tests (note: `StockTransferTests` is directly adjacent to Phase B negative stock!). | Decide whether to **(a)** fix these 3 pre-existing test regressions in a dedicated prerequisite PR before Phase A/B, OR **(b)** formally document and baseline them as known pre-existing failures (strongly recommended to fix the 2 `StockTransferTests` failures before Phase B!). Update plan baseline expectation from `455` to `469` tests. |
| **B3** | **1,204 Pre-Existing ESLint Errors** | `npm run lint` exits `1` globally (`1,204 errors, 518 warnings`). | Formally define the Phase A–E frontend lint gate as **zero ESLint errors on all newly added and modified files** (`npx eslint <touched files>`) rather than global repo `npm run lint`, until repo-wide lint debt is paid down separately. |
| **B4** | **Frontend `npm run build` Network Restriction** | Local `npm run build` fails fetching `DM Sans` from `fonts.googleapis.com` in this restricted shell. | Confirm how `npm run build` will be verified for Phase A–E gates (e.g., outbound proxy/network allowlist for `fonts.googleapis.com` during CI/build, Docker build verification, or self-hosted `next/font/local` in a separate chore). |
| **B5** | **Staging PostgreSQL & GATE 1 Execution Access** | No isolated staging multi-tenant PostgreSQL DB is accessible from this workspace (`127.0.0.1:5432` closed, no `psql`, no non-root Docker access). | **(1) For GATE 1:** Confirm whether an authorized operator will run the two read-only SQL audits (`Section 6.2`) directly via `sudo docker exec -i wood-app-postgres psql -U postgres -d wood-app-db` and paste the read-only `NOTICE` outputs for review.<br>**(2) For GATE 6 (Staging):** Provision or confirm access to an isolated staging PostgreSQL instance (e.g., cloned `tenant_socobois` schema on a non-production container/host) before Phase C/D/E testing. |

---

*End of GATE 0 Verification Report — Stopped per protocol. GATE 1 and SQL audits were NOT executed. Awaiting explicit stakeholder approval and blocker dispositions.*
