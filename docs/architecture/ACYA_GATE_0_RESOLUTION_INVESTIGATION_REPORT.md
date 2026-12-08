# ACYA / Élancé — GATE 0 Resolution & Investigation Report

> **Execution Date:** 2026-12-08 (`09:33–09:38 UTC`)  
> **Governing Plan:** [ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md](ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md) (**Revision 1.4** — *not modified*)  
> **Repository State:** Branch `main` @ `b7e780faad85f0b9077530743ffb97aa53102eb3`  
> **Safety Confirmation:** Zero production database connections, zero SQL executed, zero Compose operations, zero running containers restarted/modified, zero source/dependency/lockfile/Git-history edits.

---

## 1. Executive Summary

This investigation evaluated and resolved every technically resolvable **GATE 0** blocker without bypassing any governance or production safety boundary:

| Item | Previous Status (Re-Verification) | Current Status | Evidence Summary |
| :--- | :---: | :---: | :--- |
| **B1 — `.NET` Env & Build Ownership** | **PASS** | **PASS** *(Confirmed Unchanged)* | 10 `obj`/`bin` dirs `ubuntu:ubuntu`; PostgreSQL data dirs untouched; SDK `8.0.428` configured. |
| **B2 — Backend Regression Suite** | **PASS (`469/469`)** | **PASS (`469/469`)** *(Confirmed Unchanged)* | Zero code or test modifications since B2 verification (`git status` verified). |
| **Frontend TypeScript (`tsc --noEmit`)** | **PASS** | **PASS** *(Re-Verified Inside Docker Builder)* | Clean `0` TypeScript errors (`Finished TypeScript in 42s` inside `node:20-alpine` builder on HEAD `b7e780fa`). |
| **B3 — Two-Tier ESLint Gate** | **PASS (Dry-Run)** / **N/A (Tree)** | **PASS (Dry-Run)** / **N/A (Tree)** | Zero frontend source files modified; multi-line diagnostic overlap nuance documented. |
| **B4 — Docker Builder Verification** | **PENDING** | **RESOLVED — PASS (`EXIT_CODE=0`)** | Nov 26 evidence proved **stale** (16 frontend files + `Dockerfile` changed since `0d74eaea`). Executed isolated `sudo docker build --target builder --build-arg NEXT_PUBLIC_API_URL=https://acya.site/api/ ./elance-app.ui` on current HEAD `b7e780fa`: **`EXIT_CODE=0`**, `54/54` static pages, `DM Sans` fetched cleanly, all 9 running containers untouched. |
| **B6 — Frontend Vitest Startup Crash** | **BLOCKED** | **PROPOSED TEMPORARY GATE 0 WAIVER** | Non-runtime dev tool; zero dependencies/lockfiles touched; exact waiver wording prepared in Section 2 & [ACYA_GATE_0_CLOSURE_PROPOSAL.md](ACYA_GATE_0_CLOSURE_PROPOSAL.md) for stakeholder approval. |
| **B5 — Operator Path & Staging Choice** | **BLOCKED** | **OPERATOR PATH VERIFIED · GOVERNANCE PENDING** | Non-interactive `sudo -n docker` access and PostgreSQL container (`8cdff3364501_wood-app-postgres`) verified; awaiting explicit stakeholder GATE 0 sign-off, GATE 1 execution authorization, and GATE 6 Option A/B selection. |

---

## 2. B6 — Vitest Disposition & Proposed Temporary Waiver

### 2.1 Verified Facts `[VERIFIED]`
- Vitest is **not a runtime dependency** of ACYA (`elance-app.ui/Dockerfile` copies only `.next/standalone`, `.next/static`, and `public` into the production `runner` image — zero `devDependencies` ship to production).
- As independently corroborated in [ACYA_UNSOLD_MERCHANDISE_PRODUCTION_DEPLOYMENT_REPORT.md](../deployment/ACYA_UNSOLD_MERCHANDISE_PRODUCTION_DEPLOYMENT_REPORT.md) (`Section 4, L39–46`):
  - `elance-app.ui/` has **no `vitest.config.*`** and **no `"test"` script** in `package.json`.
  - All 11 pre-existing test files under `src/lib/` use `node:test` rather than Vitest APIs, and 3 `.tsx` test files require `@/*` alias configuration.
  - Additionally, the host workspace `elance-app.ui/node_modules/` lacks the optional Rolldown native/WASM binding (`@rolldown/binding-wasm32-wasi`), causing `npx vitest run` to crash at startup (`exit code 1`).
- **No dependencies, lockfiles (`package.json`, `package-lock.json`), or `node_modules` were modified.**
- Both **`npx tsc --noEmit`** and the **Section 8.2 Two-Tier Touched-Files ESLint Gate** remain fully active and enforced.

### 2.2 Proposed Temporary GATE 0 Waiver Wording (Pending Stakeholder Approval)

> **Proposed Temporary Waiver — B6 (Frontend Vitest Baseline at GATE 0):**
>
> *“For GATE 0 baseline closure only, local execution of `npx vitest run` in `elance-app.ui/` is temporarily waived without modifying frontend dependencies, `package-lock.json`, or `node_modules`. Frontend quality enforcement for GATE 0 and baseline readiness remains protected by `npx tsc --noEmit` (PASS), the Section 8.2 Two-Tier Touched-Files ESLint Gate (ACTIVE), and the Section 8.3 authoritative Docker builder-stage build (`EXIT_CODE=0`, PASS). This waiver is strictly temporary and expires automatically before Phase A frontend test execution: Vitest (including `vitest.config.ts` with `@/*` path aliases and a working dependency/container test execution path) MUST be operational and verified before Phase A frontend implementation and its corresponding automated tests are signed off at GATE 3.”*

### 2.3 Where the Waiver Should Be Recorded (Upon Stakeholder Approval)
1. **Proposal Stage (Now):** Recorded as **PENDING APPROVAL** in [ACYA_GATE_0_CLOSURE_PROPOSAL.md](ACYA_GATE_0_CLOSURE_PROPOSAL.md) Section 3.
2. **Upon Stakeholder Approval:**
   - Record the signed waiver inside the formal GATE 0 closure sign-off record.
   - Reflect the temporary waiver and Phase A/GATE 3 expiration condition in `docs/architecture/ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md` (Section 8.3 and Section 10 — GATE 0 & GATE 3 rows, via a targeted Revision 1.5 update if desired, **never silently**).

---

## 3. B4 — Docker Builder-Stage Verification

### 3.1 Forensic Audit of November 26 Historical Evidence `[VERIFIED]`

Inspected [ACYA_UNSOLD_MERCHANDISE_PRODUCTION_DEPLOYMENT_REPORT.md](../deployment/ACYA_UNSOLD_MERCHANDISE_PRODUCTION_DEPLOYMENT_REPORT.md) against `git log 0d74eaeae78cc47cdba5962b495a894714f22269..HEAD -- elance-app.ui/` and `git diff 0d74eaea..HEAD -- elance-app.ui/Dockerfile`:

| Evaluation Question | Finding | Verified Evidence |
| :--- | :---: | :--- |
| **Authentic & complete for Nov 26?** | **YES** | Deployed `0d74eaea` (`2026-11-26`), built `acya-elance-app-ui` (`sha256:72d44bbf891a1ca6...`), compiled `Next.js 16.4.6` in `16.3s`, generated `54/54` static pages. |
| **Concerns current frontend revision (`b7e780fa`)?** | **NO (STALE)** | **3 subsequent commits** (`52018f61` Nov 27, `d104cedc` Nov 30, `87682205` Dec 7) modified **16 files (`+1,102 / -149` lines)** inside `elance-app.ui/`, including `sales/page.tsx`, `document-detail-drawer.tsx`, `payment-status-display.tsx`, `stock-transfers-list.tsx`, and `next.config.ts`. |
| **Used the exact same Dockerfile & builder target?** | **NO (CHANGED)** | Commit `d104cedc` refactored `elance-app.ui/Dockerfile` (`RUN npm install` → `RUN npm ci`, added `ENV NEXT_TELEMETRY_DISABLED=1`, migrated `runner` stage to Next.js standalone `CMD ["node", "server.js"]` with `USER node`) and added `elance-app.ui/.dockerignore`. |
| **Build completed successfully on Nov 26?** | **YES** | Exit `0`, `54/54` static pages generated. |
| **`NEXT_PUBLIC_API_URL` supplied?** | **YES** | Supplied via `docker-compose.yml:117` (`NEXT_PUBLIC_API_URL=https://acya.site/api/`). |

**Historical Evidence Verdict:** **INSUFFICIENT FOR CURRENT HEAD (`b7e780fa`)** — live builder-stage verification against the current working tree was required.

### 3.2 Pre-Execution Safety Verification `[VERIFIED]`
Verified prior to invoking `docker build`:
- [x] Command targets **only** `--target builder` (no image tag overwritten, `acya-elance-app-ui` untouched).
- [x] Zero Docker Compose operations (`up`, `down`, `restart`, `prune` not used).
- [x] Zero running production containers restarted, replaced, or modified.
- [x] Disk space verified ample: `/dev/sda1` had **`66 GiB` free** (`32%` used of `96 GiB`); RAM had **`7.1 GiB` available** (`11 GiB` total); `6` vCPUs.
- [x] Docker daemon (`28.2.2`, `linux/amd64`) reachable via `sudo -n docker`; build context `./elance-app.ui` verified with `.dockerignore` excluding `node_modules`, `.next`, `.env*`.

### 3.3 Live Execution Evidence `[VERIFIED]`
- **Note on Builder Flag:** A first attempt passing `--progress=plain` exited immediately with code `125` (`unknown flag: --progress`) because the host uses the legacy Docker builder (BuildKit/buildx plugin is not installed).
- **Exact Command Executed:**
  ```bash
  sudo -n docker build \
    --target builder \
    --build-arg NEXT_PUBLIC_API_URL=https://acya.site/api/ \
    ./elance-app.ui
  ```
- **Start Timestamp (UTC):** `2026-12-08T09:34:45Z`
- **End Timestamp (UTC):** `2026-12-08T09:37:37Z` *(Duration: `2m 52s`)*
- **Exit Code:** **`0` (PASS)**
- **Key Build Output Excerpt:**
  - `Sending build context to Docker daemon  20.27MB`
  - `Step 1/9 : FROM node:20-alpine AS builder` (`11cedc39e663`)
  - `Step 4/9 : RUN npm ci` → `added 854 packages, and audited 855 packages in 1m`
  - `Step 6-7/9 : ARG/ENV NEXT_PUBLIC_API_URL`
  - `Step 9/9 : RUN npm run build`:
    - `▲ Next.js 16.4.6 (Turbopack)`
    - `✓ Running next.config.ts took 63ms`
    - `✓ Compiled successfully in 16.1s` *(including Google Fonts `DM Sans` fetch)*
    - `Finished TypeScript in 42s ...` (`0` errors)
    - `✓ Generating static pages using 5 workers (54/54) in 1918ms`
  - `Successfully built 00cb6f3c42aa`
- **Post-Build Non-Impact Verification:**
  - All 9 running containers confirmed completely untouched (`elance-app-ui Up 5 days`, `elance-app-api Up 5 days (healthy)`, `admin-elance-front Up 7 days`, `admin-elance-back Up 7 days`, `n8n Up 11 days`, `postgres-n8n Up 2 months (healthy)`, `8cdff3364501_wood-app-postgres Up 2 months (healthy)`, `acya-restore-test-pg Up 7 weeks`, `acya-restore-n8n-pg Up 7 weeks`).
  - Post-build disk space: `/dev/sda1` `32G` used / **`65G` available (`33%`)**.

**B4 Verdict:** **`RESOLVED — PASS (EXIT_CODE=0 ON CURRENT HEAD b7e780fa)`**

---

## 4. Actual Antigravity & Host Permissions Verification `[VERIFIED]`

Executed non-destructive diagnostics at `2026-12-08T09:33:52Z`–`09:34:18Z`:

### 4.1 Linux Permissions
- **`whoami`:** `ubuntu`
- **`id`:** `uid=1000(ubuntu) gid=1000(ubuntu) groups=1000(ubuntu),4(adm),24(cdrom),27(sudo),30(dip),103(lxd)`
- **`sudo -n -l`:**
  ```text
  User ubuntu may run the following commands on vps-1d2bffb5:
      (ALL : ALL) ALL
      (ALL) NOPASSWD: ALL
  ```
- **Assessment:** `ubuntu` has non-interactive `NOPASSWD` `sudo` privileges on `vps-1d2bffb5`. No sudoers changes or password workarounds were attempted or needed.

### 4.2 Docker Permissions
- **`command -v docker`:** `/usr/bin/docker`
- **Non-root `docker version`:** Client `28.2.2` (API `1.50`), Server access **denied** (`permission denied` on `unix:///var/run/docker.sock`, as `ubuntu` is not in the `docker` group).
- **Privileged `sudo -n docker version`:** **PASS** — `Client=28.2.2`, `Server=28.2.2`, `OS=linux/amd64`.

### 4.3 PostgreSQL Container Visibility (Zero Database Access / Zero SQL)
Executed `sudo -n docker ps --filter "name=postgres"` and safe metadata `docker inspect` (excluding `.Config.Env` — zero credentials or connection strings inspected):
- **`8cdff3364501_wood-app-postgres`** (`postgres:15-alpine`, `Up 2 months (healthy)`):
  - Compose Project/Service: `acya-app` / `postgres`
  - Network: `acya-app_wood-app-network`
  - Data Mount: `/home/ubuntu/acya-app/wood-app.api/postgres-data-new_2026_04_22 -> /var/lib/postgresql/data`
  - Confirmed target for GATE 1 (`-d wood-app-db`).
- **`postgres-n8n`** (`postgres:15-alpine`, `Up 2 months (healthy)`):
  - Compose Service: `postgres-n8n`, Network: `acya_n8n_network`, Volume: `postgres_n8n` (n8n only — excluded).
- **Restore-Test Containers (Excluded):** `acya-restore-test-pg` (`acya-restore-net`) and `acya-restore-n8n-pg` (`acya-restore-n8n-net`).

### 4.4 Is an Interactive or Separate Privileged Operator Action Still Necessary?
- **Technical Capability:** **NO.** This session (`ubuntu` with `sudo -n docker`) can technically execute the read-only GATE 1 `psql` commands non-interactively against `8cdff3364501_wood-app-postgres` (`-d wood-app-db`) without exposing passwords or requiring an external SSH session.
- **Governance Authorization:** **YES.** Explicit stakeholder sign-off closing GATE 0 and authorizing GATE 1 SQL execution remains **strictly mandatory** before any PostgreSQL connection is opened.

---

## 5. Facts vs Assumptions vs Recommendations

- **Verified Facts:**
  - `B1` (`PASS`), `B2` (`469/469 PASS`), `tsc` (`PASS`), `B3` (`PASS` dry-run), and now **`B4` (`EXIT_CODE=0 PASS` on HEAD `b7e780fa`)** are all independently verified green.
  - `sudo -n docker` works cleanly; `8cdff3364501_wood-app-postgres` (`wood-app-db`) is unambiguously distinct from `postgres-n8n`, `app-db-bo`, and restore-test containers.
  - Host `vps-1d2bffb5` has `65 GiB` free disk and `7.1 GiB` available RAM; zero running containers were impacted.
- **Assumptions Explicitly Avoided:**
  - Did **not** assume Nov 26 Docker build evidence covered current HEAD (forensic diff proved it did not, triggering live B4 build).
  - Did **not** assume GATE 0 sign-off or B6 waiver approval.
  - Did **not** assume a third staging VPS exists.
- **Recommendations:**
  1. Approve the proposed temporary **B6** Vitest waiver and sign off [ACYA_GATE_0_CLOSURE_PROPOSAL.md](ACYA_GATE_0_CLOSURE_PROPOSAL.md).
  2. Authorize executing **GATE 1** per [ACYA_GATE_1_EXECUTION_READINESS_REPORT.md](ACYA_GATE_1_EXECUTION_READINESS_REPORT.md) (confirming whether to include the optional read-only companion counts).
  3. Confirm **Option B** (or **Option A** if a dedicated VPS is available) from [ACYA_GATE_6_STAGING_RECOMMENDATION.md](ACYA_GATE_6_STAGING_RECOMMENDATION.md) for future GATE 6 staging.

---

*End of GATE 0 Resolution & Investigation Report — Zero PostgreSQL access, zero SQL, zero container restarts, zero code/dependency/Git changes.*
