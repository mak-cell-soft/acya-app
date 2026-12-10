# ACYA / Élancé — Phase A.1 Controlled Production Deployment Report

- **Date / Deployment Window (UTC):** `2026-12-08T15:06:13Z` → `2026-12-08T15:09:53Z`
- **Production Host:** `vps-1d2bffb5` (`/home/ubuntu/acya-app`)
- **Deployed Scope:** **Targeted Frontend UI Hotfix ONLY (`elance-app-ui`)** — Phase A.1 (`A-01`, `A-02`, `B-01`)
- **Git Baseline Before:** `main @ 1bccdad3a9e94ef09269afa1063b8cd9194d3692`
- **Git Baseline After:** `main == origin/main @ 2bcd9c5ae686e18cfbee4de66f567e5605fe57a3` (fast-forward merge of `feat/phase-a1-ui-hotfix`)
- **Reference:** [ACYA_PHASE_A1_UI_HOTFIX_IMPLEMENTATION_REPORT.md](file:///home/ubuntu/acya-app/docs/architecture/ACYA_PHASE_A1_UI_HOTFIX_IMPLEMENTATION_REPORT.md)
- **Status:** **`DEPLOYED & INFRASTRUCTURE/HTTP/BUNDLE VERIFIED — INTERACTIVE AUTHENTICATED BROWSER UAT PENDING OPERATOR SIGN-IN`**

---

## 1. Preflight Evidence (`2026-12-08T15:06:13Z` → `15:06:15Z`)

| Preflight Check | Observed Production State | Status |
| :--- | :--- | :---: |
| Host / Project Path | `vps-1d2bffb5` / `/home/ubuntu/acya-app` | **PASS** |
| Git Baseline (`main` vs `origin/main`) | `1bccdad3a9e94ef09269afa1063b8cd9194d3692` (`== origin/main`, `0` tracked/staged diffs) | **PASS** |
| Source Branch (`feat/phase-a1-ui-hotfix`) | `2bcd9c5ae686e18cfbee4de66f567e5605fe57a3`, `FF_MERGE_POSSIBLE=YES` | **PASS** |
| Exact Diff (`main..feat/phase-a1-ui-hotfix`) | Exactly **1 commit** (`2bcd9c5a`) and **5 approved Phase A.1 files** (`settings/page.tsx`, `stock-tab.tsx`, `settings-page.test.tsx`, `stock-tab.test.tsx`, `ACYA_PHASE_A1_UI_HOTFIX_IMPLEMENTATION_REPORT.md`); zero Phase C files; `package-lock.json` untouched | **PASS** |
| Existing `elance-app-ui` Service | `running` (`Up 46 minutes`), `ImageID=sha256:e7a205498ce9c1e0148a80190c342681e1179d2c3966021a8eba00ec53aeb5f0`, `http://127.0.0.1:5000/login -> HTTP 200`, localhost-only `127.0.0.1:5000->3000/tcp`, aliases `[elance-app-ui, migration-ui]` | **PASS** |
| Existing `elance-app-api` & PostgreSQL | `elance-app-api`: `Up 50 minutes (healthy)` (`HTTP 200 {"status":"Healthy","database":"Connected"}`); `8cdff3364501_wood-app-postgres`: `Up 2 months (healthy)` | **PASS** |
| Pre-Deployment Disk & Memory | `/dev/sda1`: `60G` free (`39%` used of `96G`); RAM: `7.8Gi` available (`11Gi` total); Swap: `3.5Gi` free | **PASS** |
| Rollback Image Preserved | Tagged `acya-elance-app-ui:pre-phase-a1-20261208` → `e7a205498ce9` (`262MB`) alongside existing `pre-phase-a-20261208` (`65ec2b74c00b`) | **PASS** |

---

## 2. Git Consolidation Evidence (`2026-12-08T15:06:32Z` → `15:06:34Z`)

- Executed strict fast-forward merge and normal push:
  1. `git checkout main`
  2. `git merge --ff-only feat/phase-a1-ui-hotfix` → `Updating 1bccdad3..2bcd9c5a (Fast-forward)`
  3. `git push origin main` → `1bccdad3..2bcd9c5a  main -> main`
- **Verification:**
  - `LOCAL_MAIN == ORIGIN_MAIN == 2bcd9c5ae686e18cfbee4de66f567e5605fe57a3`.
  - Zero force-push, zero history rewrite, zero tracked/staged working-tree diffs (`TRACKED_DIFF=0`, `STAGED_DIFF=0`).
  - `feat/phase-c-invoicing-kickoff` (`e755da11`) was **NOT** merged into `main`.

---

## 3. Targeted Frontend Deployment Evidence (`2026-12-08T15:06:50Z` → `15:09:28Z`)

- **Commands Executed (Targeted `elance-app-ui` ONLY):**
  1. `sudo -n docker compose build --no-cache elance-app-ui` (`154.7s`: `npm ci` `82.0s`, `npm run build` `67.4s`, `0` errors)
  2. `sudo -n docker compose up -d --no-deps elance-app-ui`
- **Strict Scope Compliance:** Zero API rebuild/restart, zero PostgreSQL restart, zero DB migrations or writes, zero global `docker compose up`, zero forbidden Docker commands.

| Property | Value |
| :--- | :--- |
| Compose Service / Container | `elance-app-ui` / `/elance-app-ui` |
| Previous Production Image ID | `sha256:e7a205498ce9c1e0148a80190c342681e1179d2c3966021a8eba00ec53aeb5f0` *(preserved as `acya-elance-app-ui:pre-phase-a1-20261208`)* |
| New Production Image ID | `sha256:74fcc44bf5ebe2867dd8504b13bf6a988bf37d1b84d90adab67ad9934d5142a1` (`262MB`) |
| Container Started At (UTC) | `2026-12-08T15:09:26.096198293Z` |
| Runtime | `Next.js 16.4.6` — `✓ Ready in 0ms`, `✓ Running next.config took 1.5ms`, zero startup/runtime errors |
| Port Bindings | `3000/tcp -> 127.0.0.1:5000` (localhost-only preserved) |
| Network & Aliases | `acya-app_wood-app-network` (`[elance-app-ui, elance-app-ui, migration-ui]`) |

---

## 4. Container Health & Infrastructure Verification (`2026-12-08T15:09:47Z`)

| Container | Status | Ports | Impacted? |
| :--- | :--- | :--- | :---: |
| `elance-app-ui` | `Up 21 seconds` (`Next.js 16.4.6 Ready`) | `127.0.0.1:5000->3000/tcp` | **Replaced (Phase A.1)** |
| `elance-app-api` | `Up 53 minutes (healthy)` | `443/tcp`, `127.0.0.1:8080->80/tcp` | Untouched |
| `8cdff3364501_wood-app-postgres` | `Up 2 months (healthy)` | `5432/tcp` (internal only) | Untouched |
| `postgres-n8n` | `Up 2 months (healthy)` | `5432/tcp` (internal only) | Untouched |
| `n8n` | `Up 11 days` | `127.0.0.1:5678->5678/tcp` | Untouched |
| `admin-elance-front` | `Up 8 days` | `127.0.0.1:5002->3000/tcp` | Untouched |
| `admin-elance-back` | `Up 8 days` | `127.0.0.1:8082->80/tcp` | Untouched |
| `acya-restore-test-pg` | `Up 7 weeks` | *(internal only)* | Untouched |
| `acya-restore-n8n-pg` | `Up 7 weeks` | *(internal only)* | Untouched |

- **Listening TCP Ports (`ss -tln`):** Strictly `0.0.0.0:80`, `0.0.0.0:443` (Nginx), and localhost-only `127.0.0.1:5000`, `127.0.0.1:8080`, `127.0.0.1:5678`. **Zero new public ports.**
- **Post-Deployment Disk & Memory:** `/dev/sda1`: `58G` free (`40%` used of `96G`); RAM: `7.6Gi` available (`11Gi` total); Swap: `3.5Gi` free. Healthy headroom, no degradation.

---

## 5. HTTP, SSR, Static Chunk & Live Bundle Verification

| Check | Target | Result |
| :--- | :--- | :---: |
| **Localhost UI Routes (`9/9`)** | `/`, `/login`, `/settings`, `/settings?tab=stock`, `/dashboard`, `/articles`, `/stock`, `/sales`, `/purchases` | **ALL `HTTP 200`** |
| **Public HTTPS Tenant Routes (`6/6`)** | `https://socofeb.acya.site` & `https://socobois.acya.site` (`/login`, `/settings`, `/settings?tab=stock`) | **ALL `HTTP 200`** |
| **Public HTTPS API Health (`2/2`)** | `https://socofeb.acya.site/api/ApiHealth/HealthCheck` & `https://socobois.acya.site/api/ApiHealth/HealthCheck` | **ALL `HTTP 200`** |
| **SSR Integrity (`/settings`)** | Inspected live SSR HTML for `__next_error__` | **`SSR_ERROR_DETECTED=NO`** |
| **Static Chunk Completeness** | Fetched all `27` referenced `/_next/static/*.(js\|css)` assets from `/settings` HTML | **`27 / 27` `HTTP 200` (`0` missing chunks)** |
| **Live Deployed Phase A.1 Bundle Markers** | Read-only grep inside live `/app/.next/static/chunks/` | Verified present in `/app/.next/static/chunks/27b3v0h92yuqc.js`: `settings-tabs-list`, `data-active:bg-corp-blue-600`, `Facturation : Tous`, `Toutes catégories` |

---

## 6. Functional UAT Status (Explicitly Disclosed)

No live production Admin or non-Admin tenant user credentials were provided in this session. Per strict security boundaries, no passwords were extracted or modified and no JWTs were forged. Therefore, **interactive authenticated browser UAT is explicitly reported as PENDING OPERATOR SIGN-IN** (zero fabricated results):

### Operator Browser UAT Checklist (Read-Only — Do Not Modify Flags)
- **As Admin / SuperAdmin (`https://socobois.acya.site/settings` or `https://socofeb.acya.site/settings`):**
  1. Confirm all **8 tabs** (`Entreprise`, `Paramètres`, `Numérotation`, `Audit`, `Impression`, `Fonctions / Postes`, `Plafond Journalier`, `Stock`) render on **one single desktop horizontal row**.
  2. Confirm `Stock` remains a first-level tab and displays active styling (`bg-corp-blue-600 text-white`) when selected.
  3. Open `Stock` (`/settings?tab=stock`) and verify the 4 default French filter labels: `Toutes catégories`, `Tous types`, `Facturation : Tous`, `Stock négatif : Tous` (zero raw `all`).
  4. Select values in each filter dropdown and confirm French labels (`Articles bois`, `Hors bois`, `Facturable`, `Non facturable`, `Autorisé`, `Bloqué`, actual category name) and live filtering results.
- **As Non-Admin User:**
  1. Confirm `Stock` and `Plafond Journalier` tabs are hidden (only 6 tabs shown).
  2. Confirm direct navigation to `/settings?tab=stock` falls back safely to `Entreprise`.

*(All 10 behaviors above were verified automatically in Vitest (`17 / 17` passing) prior to deployment.)*

---

## 7. Rollback Readiness

Preserved local Docker rollback images (untouched, not pruned):
- **Immediate Pre-Phase A.1 UI Image:** `acya-elance-app-ui:pre-phase-a1-20261208` (`sha256:e7a205498ce9c1e0148a80190c342681e1179d2c3966021a8eba00ec53aeb5f0`)
- **Pre-Phase A UI Image:** `acya-elance-app-ui:pre-phase-a-20261208` (`sha256:65ec2b74c00b0c4a4629d4ce34ed1613ad179d5a286aa3830bbde19618544783`)

If UI rollback is ever needed (zero API or database impact):

```bash
cd /home/ubuntu/acya-app
sudo docker tag acya-elance-app-ui:pre-phase-a1-20261208 acya-elance-app-ui:latest
sudo docker compose up -d --no-deps --no-build elance-app-ui
curl -fsS -o /dev/null -w "%{http_code}\n" http://127.0.0.1:5000/settings
```

---

## 8. Limitations, Deviations & Final Status

- **Zero Deployment Errors or Deviations:** Only `elance-app-ui` was built and replaced; `api`, `postgres`, `n8n`, `admin-*`, and `feat/phase-c-invoicing-kickoff` were untouched.
- **Limitation:** Interactive authenticated Admin / non-Admin browser UAT remains pending operator sign-in (Section 6).
- **Final Status:** **Phase A.1 (`2bcd9c5a`) is LIVE in production on `elance-app-ui` (`74fcc44bf5eb`). STOPPED — awaiting stakeholder browser UAT confirmation and separate authorization before proceeding with Phase C decisions/cutover.**
