# ACYA / Élancé — GATE 0 Remediation Report (B1 & B2)
## Backend Environment Ownership & Backend Test Baseline

> **Execution Date:** 2026-12-08  
> **Approved Scope:** Decisions **BD1 (B1)** and **BD2 (B2)** from [ACYA_GATE_0_BLOCKERS_INVESTIGATION_REPORT.md](ACYA_GATE_0_BLOCKERS_INVESTIGATION_REPORT.md)  
> **Reference Plan:** [ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md](ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md) (Revision 1.3 — *not modified*)  
> **Remediation Result:** **PASS — B1 & B2 FULLY RESOLVED (`469 / 469` Backend Tests Passing In-Place as `ubuntu`)**  
> **Remaining GATE 0 Blockers:** **B3**, **B4**, **B5** *(pending stakeholder disposition / Revision 1.4 update)*

---

## 1. Phase 1 — B1: Backend Build Ownership & `.NET` Environment

### 1.1 Preflight Verification
- **Current User:** `ubuntu` (`uid=1000(ubuntu) gid=1000(ubuntu)`)
- **Repository Path:** `/home/ubuntu/acya-app`
- **Preflight Status:** All 10 target `obj`/`bin` directories existed and matched `drwxr-xr-x root:root`.

### 1.2 Targeted Ownership Verification (Before vs After)

Executed targeted `sudo chown -R ubuntu:ubuntu` strictly on the **10 approved build artifact directories**:

| # | Directory Path | Before | After | Remaining `root` Files Inside |
| :-: | :--- | :---: | :---: | :---: |
| 1 | `wood-app.api/src/ms.webapp.api.acya.common/obj` | `drwxr-xr-x root:root` | `drwxr-xr-x ubuntu:ubuntu` | `0` |
| 2 | `wood-app.api/src/ms.webapp.api.acya.common/bin` | `drwxr-xr-x root:root` | `drwxr-xr-x ubuntu:ubuntu` | `0` |
| 3 | `wood-app.api/src/ms.webapp.api.acya.core/obj` | `drwxr-xr-x root:root` | `drwxr-xr-x ubuntu:ubuntu` | `0` |
| 4 | `wood-app.api/src/ms.webapp.api.acya.core/bin` | `drwxr-xr-x root:root` | `drwxr-xr-x ubuntu:ubuntu` | `0` |
| 5 | `wood-app.api/src/ms.webapp.api.acya.infrastructure/obj` | `drwxr-xr-x root:root` | `drwxr-xr-x ubuntu:ubuntu` | `0` |
| 6 | `wood-app.api/src/ms.webapp.api.acya.infrastructure/bin` | `drwxr-xr-x root:root` | `drwxr-xr-x ubuntu:ubuntu` | `0` |
| 7 | `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/obj` | `drwxr-xr-x root:root` | `drwxr-xr-x ubuntu:ubuntu` | `0` |
| 8 | `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/bin` | `drwxr-xr-x root:root` | `drwxr-xr-x ubuntu:ubuntu` | `0` |
| 9 | `wood-app.api/tests/obj` | `drwxr-xr-x root:root` | `drwxr-xr-x ubuntu:ubuntu` | `0` |
| 10 | `wood-app.api/tests/bin` | `drwxr-xr-x root:root` | `drwxr-xr-x ubuntu:ubuntu` | `0` |

### 1.3 Confirmation of Excluded PostgreSQL Data Directories

Verified before and after via `stat -c "%A %U:%G %y %n"`:

| Excluded Directory | Before | After | Modified? |
| :--- | :--- | :--- | :---: |
| `wood-app.api/postgres-data-new_2026_04_22` | `drwxr-xr-x root:root 2026-06-08 19:16:47.420280028 +0000` | `drwxr-xr-x root:root 2026-06-08 19:16:47.420280028 +0000` | **NO (Untouched)** |
| `wood-app.api/preprod-postgres-data` | `drwxr-xr-x root:root 2026-06-06 13:51:15.061327800 +0000` | `drwxr-xr-x root:root 2026-06-06 13:51:15.061327800 +0000` | **NO (Untouched)** |

### 1.4 `DOTNET_ROOT` and `PATH` Configuration Verification
- Idempotently appended to `/home/ubuntu/.profile` and `/home/ubuntu/.bashrc` (neither previously contained `DOTNET_ROOT`):
  ```bash
  # .NET SDK configuration
  export DOTNET_ROOT="$HOME/.dotnet"
  export PATH="$DOTNET_ROOT:$DOTNET_ROOT/tools:$PATH"
  ```
- **Login shell verification (`bash -lc 'command -v dotnet && dotnet --info'`):**
  - `command -v dotnet` → `/home/ubuntu/.dotnet/dotnet`
  - `.NET SDK:` `8.0.428` (`linux-x64`, `Host: 8.0.34`, runtimes `7.0.20` and `8.0.34`)
- **Interactive shell verification (`bash -ic 'command -v dotnet && dotnet --version'`):**
  - `/home/ubuntu/.dotnet/dotnet` → `8.0.428`

---

## 2. Phase 2 — B2: Backend Test Fixture Corrections

Zero production source files were modified. `StockRepository.InsertFirstTransaction` and all production validation rules remain 100% intact.

### 2.1 `wood-app.api/tests/MobileReleasesTests.cs`
- **Test:** `SendMobileAppInvitation_HtmlEncodes_InterpolatedData` (lines `3479-3485`)
- **Change:** Updated mock HTTP 200 JSON response from `"{\"success\":true}"` to `"{\"success\":true,\"messageId\":\"<msg-mobile-encode-1@acya.site>\"}"` to match the response contract enforced by `N8nEmailService.DispatchEmailPayloadAsync` (`N8nEmailService.cs:291-310`).
- **Assertions Preserved:** All HTML encoding checks (`&lt;`, `&gt;`, `&amp;`, `&quot;`, `DoesNotContain("<script>")`) remain untouched.

### 2.2 `wood-app.api/tests/StockTransferTests.cs`
- **Failing Test Fixtures Fixed (3 `AppUser` instances across 2 failing tests):**
  1. `ConfirmTransfer_ShouldUseStockRepositoryWithCorrectIds` (`L71`): `new AppUser { Id = 999, Login = "confirmer", IsActive = true }`
  2. `ResendTransfer_OldPinRejected_NewPinAccepted` (`L1257-1258`): `userOrigin` (`Id = 1251`) and `userDest` (`Id = 1252`) both set `IsActive = true`.
- **Treatment of Older Dormant `AppUser` Fixtures:**
  - Every `new AppUser` instantiation across `StockTransferTests.cs` (`L138` through `L1471`) was individually inspected before editing.
  - **Verified Count:** **20 older non-failing `AppUser` fixtures** existed without `IsActive = true` *(earlier investigation noted "21" before recounting `L1257`/`L1258` separately; exact count is 20 non-failing + 3 in the 2 failing tests = **23 total `AppUser` lines updated**)*.
  - **Inactive-User Test Exclusion Check:** Verified **0** tests in `StockTransferTests.cs` intentionally test inactive users (the unauthorized-user tests at `L807`, `L1396`, and `L1433` test site-mismatch authorization `IdSalesSite` 902/1183/1192 vs origin site, not `IsActive = false`).
  - All 20 older fixtures (`L138`, `406`, `469`, `532`, `595`, `660`, `722`, `764`, `807`, `849`, `901`, `981`, `1052`, `1123`, `1189`, `1321`, `1358`, `1396`, `1433`, `1471`) were normalized to `IsActive = true` so they match the 9 newer tests (`L1572–L2004`) and will not become brittle during Phase B.

---

## 3. Phase 3 — In-Place Backend Test Verification (**PASS**)

Executed as user `ubuntu` in a login shell (`bash -lc`) directly inside `/home/ubuntu/acya-app/wood-app.api`:

```bash
dotnet test tests/ms.webapp.api.acya.tests.csproj --nologo --verbosity minimal
```

### Verified Execution Results
- **Exit Code:** `0` (**PASS**)
- **Restore & Build:** Restored and compiled all 5 projects cleanly in-place under `wood-app.api/src/*/bin/Debug/net7.0/` and `wood-app.api/tests/bin/Debug/net7.0/` with zero permission errors.
- **Test Summary:**
  - **Total:** `469`
  - **Passed:** **`469`**
  - **Failed:** **`0`**
  - **Skipped:** **`0`**
  - **Duration:** `6 s`
- **Pre-Existing Compiler Warnings (2, unchanged):**
  - `CommercialDocumentTemplate.cs(148,41)`: `CS8600`
  - `ProductionLaborTrackingTests.cs(962,37)`: `CS8602`
- **Note:** `DevicePushTokenRegistrationTests.MigrationAndBaselineSql_StructureVerified` also passed automatically once compiled in-place inside the repository tree.

---

## 4. Phase 4 — Git Diff & Safety Verification (**PASS**)

- **`git diff --check`:** Exit code `0` (zero whitespace or formatting defects).
- **`git diff --stat`:**
  ```text
  wood-app.api/tests/MobileReleasesTests.cs |  5 +++-
  wood-app.api/tests/StockTransferTests.cs  | 46 +++++++++++++++----------------
  2 files changed, 27 insertions(+), 24 deletions(-)
  ```
- **Safety Checklist:**
  - [x] Zero production application source files modified (`wood-app.api/src/`, `elance-app.ui/`, `bo-acya-app/` untouched).
  - [x] Zero database files, schemas, or migrations modified or executed.
  - [x] Zero Docker configurations modified; zero containers built or restarted.
  - [x] Zero Git commits, pushes, resets, or history modifications performed.
  - [x] `docs/architecture/ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md` not modified.
  - [x] GATE 1 SQL audits NOT executed; staging NOT provisioned; Phase A NOT started.

---

## 5. Remaining GATE 0 Blockers (B3, B4, B5)

With **B1** and **B2** fully resolved (`469 / 469` backend tests passing in-place as `ubuntu`), the remaining items awaiting explicit stakeholder approval before closing GATE 0 and advancing to GATE 1 are:

| Blocker | Status | Required Approval / Action |
| :---: | :---: | :--- |
| **B3** | Pending Plan Revision 1.4 | Approve adopting the **Two-Tier Touched-Files ESLint Gate** (Tier 1: `--max-warnings=0` on new files; Tier 2: 0 errors on diff lines + no net increase on modified legacy files) in Plan Revision 1.4. |
| **B4** | Pending Plan Revision 1.4 | Approve the **Split Frontend Build Verification Strategy** (local `npx tsc --noEmit` + Two-Tier ESLint + Vitest per phase; host-network `sudo docker build --target builder ... ./elance-app.ui` for full Next.js/Turbopack bundle & `DM Sans` verification). |
| **B5** | Pending Ops Authorization | (1) Authorize updating Implementation Plan to **Revision 1.4** and re-closing **GATE 0**. (2) Authorize an operator to execute the **GATE 1** read-only SQL audits inside `BEGIN TRANSACTION READ ONLY` (Section 5 of the blockers investigation report). (3) Approve the **GATE 6** isolated staging architecture (`-p acya-staging`, sanitized `tenant_socobois` clone). |

---

*End of GATE 0 B1 & B2 Remediation Report — Stopped per protocol. Awaiting further stakeholder approval.*
