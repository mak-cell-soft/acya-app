# ACYA — Dedicated Staging Environment (Socobois)
## Phase 0 Infrastructure Assessment & Staging Preparation Plan

- **Assessment Date (UTC):** `2026-12-10`
- **Assessment Mode:** **STRICTLY READ-ONLY** (Zero provisioning, zero container changes, zero DNS/firewall edits, zero DB operations, zero source modifications)
- **Initial Tenant Scope:** `socobois` (`tenant_socobois`) — Reference Invoice `FF-26-003`
- **Production Protection Status:** **100% UNTOUCHED & OPERATIONAL**

---

## 1. Phase 0 — Current Infrastructure Inventory (Read-Only Discovery)

### 1.1 Production VPS (`vps-1d2bffb5`)
| Attribute | Observed Value |
| :--- | :--- |
| **Hostname** | `vps-1d2bffb5` |
| **OS / Kernel** | Ubuntu Linux `6.14.0-37-generic` (x86_64) |
| **CPU** | `6 vCPUs` |
| **RAM** | `11 GiB` total (`3.7 GiB` used, `7.7 GiB` available, `4.0 GiB` swap) |
| **Disk (`/`)** | `96 GB` total (`44 GB` used / `45%`, `53 GB` free) |
| **Docker Engine** | `Docker 28.2.2` |
| **Docker Compose** | `v2.37.1` |
| **Docker Socket Access** | Restricted to `root`/`docker` group (`ubuntu` user receives `permission denied` — production hardening confirmed) |

### 1.2 Existing Production Docker Services ([`docker-compose.yml`](file:///home/ubuntu/acya-app/docker-compose.yml) & [`docker-compose.n8n.yml`](file:///home/ubuntu/acya-app/docker-compose.n8n.yml))
| Container | Image / Stack | Internal Binding | Resource Limits | Networks / Volumes |
| :--- | :--- | :--- | :--- | :--- |
| `wood-app-postgres` | `postgres:15-alpine` | Internal `5432` (not published) | Unbounded | `wood-app-network`, `./wood-app.api/postgres-data-new_2026_04_22` |
| `elance-app-api` | ASP.NET Core `.NET 7` | `127.0.0.1:8080:80` | `2.0 CPU / 2048m RAM` | `wood-app-network`, `read_only: true`, `cap_drop: ALL`, `wood_app_api_dpkeys` |
| `elance-app-ui` | Next.js `16.4.6` (`node:20-alpine`) | `127.0.0.1:5000:3000` | `1.5 CPU / 1024m RAM` | `wood-app-network`, `read_only: true`, `cap_drop: ALL` |
| `admin-elance-back` | ASP.NET Core `.NET 8` | `127.0.0.1:8082:80` | `1.5 CPU / 1024m RAM` | `wood-app-network`, `/opt/acya-backup/state:ro`, `admin_api_*` |
| `admin-elance-front` | Next.js `16` | `127.0.0.1:5002:3000` | `1.0 CPU / 512m RAM` | `wood-app-network` |
| `postgres-n8n` | `postgres:15-alpine` | Internal `5432` | — | `acya_n8n_network`, `postgres_n8n` |
| `n8n` | `n8nio/n8n:latest` | `127.0.0.1:5678:5678` | — | `acya_n8n_network`, `wood-app-network`, `n8n_data` |

### 1.3 Existing Staging Infrastructure
- **None active.** [`docs/deployment/DEPLOYMENT.md`](file:///home/ubuntu/acya-app/docs/deployment/DEPLOYMENT.md#L35) references a historical `preprod.acya.site` pattern, but **no staging VPS, staging compose project, or staging PostgreSQL instance** currently exists or is reachable from this repository.

### 1.4 DNS, SSL/TLS & Backup Mechanisms
- **DNS & Subdomains:** `acya.site` + wildcard `*.acya.site` (`socobois.acya.site`, `admin.acya.site`, etc.) pointing to production VPS.
- **SSL/TLS:** Let's Encrypt wildcard/domain certificates at `/etc/letsencrypt/live/acya.site/` fronted by host Nginx.
- **Backups:** Automated backup runner (`scripts/backup-runner/`, host daemon on `127.0.0.1:9095`, state in `/opt/acya-backup/state`) plus pre-migration `pg_dump` custom archives in `./backups/` (most recent: `wood-app-db_pre_v048_phase_c_20261208_200631Z.dump`, ~`6.25 MB`).

### 1.5 Git Repository & Wave 1 / Wave 2 Commit Status
- **Remote:** `git@github.com:mak-cell-soft/acya-app.git`
- **Current HEAD (`main`):** `12840b00` (`feat(ui): polish grouped invoice generation modal`)
- **CRITICAL FINDING:** Approved Wave 1 (Backend Hardening) and Wave 2 (Frontend Edit UI) files are currently **uncommitted in the working tree** on `vps-1d2bffb5`. They **must** be committed to a dedicated branch (e.g., `feat/supplier-invoice-update-uat`) and pushed to `origin` before staging deployment so staging builds from an immutable, traceable Git commit SHA.

---

## 2. Production / Staging Separation Analysis & Recommendation

### Why Production VPS (`vps-1d2bffb5`) Is NOT Suitable for Staging
Although `vps-1d2bffb5` has `7.7 GiB` available RAM and `53 GB` free disk, co-locating staging on the production VPS is **rejected** for the following reasons:
1. **Hard Blast-Radius Risk:** Shared Docker daemon, kernel, disk I/O, and host Nginx mean a Docker build (`next build` / `dotnet publish`), log spike, or misconfigured Compose command could degrade or disrupt live tenants.
2. **Policy Conflict:** Adding staging vhosts, TLS certs, or firewall rules on `vps-1d2bffb5` would violate the strict rule forbidding modifications to production Nginx, firewall, and host configuration.
3. **Credential & Data Separation:** A dedicated VPS guarantees physical/OS-level separation of `.env.staging`, PostgreSQL volumes, backups, and SSH access.

### Recommended Staging VPS Specification & Estimated Cost
| Specification | Recommendation | Rationale |
| :--- | :--- | :--- |
| **Provider / Tier** | Dedicated Linux VPS (Ubuntu 24.04 LTS) — e.g., **Hetzner CPX31** or **OVHcloud VPS Comfort** | Matches production OS family and Docker Engine 28+ |
| **vCPU / RAM** | **4 vCPU / 8 GB RAM** | Comfortably runs `staging-postgres` (PG 15), `staging-api` (.NET 7), `staging-ui` (Next.js 16), Nginx, plus headroom for Docker builds and concurrency tests |
| **Storage** | **80 GB NVMe SSD** | Holds OS, Docker build cache, staging PostgreSQL (`tenant_socobois` is lightweight, ~tens of MB), logs, and independent staging backups |
| **Estimated Cost** | **~€12 – €18 / month** (approx. €0.40–€0.60/day; can be kept running for ongoing Socobois UAT or snapshots paused when idle) | Minimal cost for complete production isolation |

---

## 3. Proposed Staging Architecture (Phase 1 Plan)

```text
Internet (Restricted IP Allowlist / Basic Auth + HTTPS)
   │
   ▼
[Staging Host Nginx + Let's Encrypt TLS]
   ├── https://socobois.staging.acya.site  ──► 127.0.0.1:5000 (staging-elance-ui)
   └── https://staging-api.acya.site       ──► 127.0.0.1:8080 (staging-elance-api)
                                                   │
                                                   ▼ (Private Docker Network: acya-staging-network)
                                           [staging-postgres:5432] (postgres:15-alpine, NO host port)
                                                   │
                                                   ▼
                                           Volume: acya_staging_pgdata (Isolated)
```

### Multi-Tenant Subdomain Routing Note (Important!)
[`elance-app.ui/src/lib/axios.ts`](file:///home/ubuntu/acya-app/elance-app.ui/src/lib/axios.ts) and [`SubdomainTenantResolver.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/SubdomainTenantResolver.cs) resolve the tenant slug from the first hostname label (`{slug}.acya.site`) or `X-Tenant-Slug` header:
- **Recommended Hostnames:**
  - Frontend: `socobois.staging.acya.site` (or `staging.acya.site` with Nginx injecting `proxy_set_header X-Tenant-Slug "socobois";` + `?tenant=socobois`)
  - API: `staging-api.acya.site`
- **Dedicated Docker Compose Project:** `docker-compose.staging.yml` with `-p acya-staging`, dedicated network `acya-staging-network`, dedicated volumes (`acya_staging_pgdata`, `acya_staging_dpkeys`, `acya_staging_storage`), and independent image tags (`acya-staging-api:<commit-sha>`, `acya-staging-ui:<commit-sha>`).
- **Excluded from Staging:** `admin-api`, `admin-ui`, `n8n`, `postgres-n8n` (not needed for Socobois ERP UAT; prevents any accidental webhook/email automation).

---

## 4. Database Isolation Plan — `tenant_socobois` Only (Phase 2 Plan)

### 4.1 Exact Schema & `public` Registry Dependencies
From [`MasterDbContext.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya.infrastructure/MasterDbContext.cs#L16-L110), `MultiTenancy__Enabled=true` requires:
1. **Tenant Schema:** `tenant_socobois` (all tables, sequences, indexes, foreign keys, and constraints — complete isolated dump).
2. **Minimal `public` Schema Tables (Socobois ONLY — zero other tenants):**
   - `public.bo_tbl_enterprise`: **ONLY the single row where `"Slug" = 'socobois'`** (never copy other tenant rows).
   - `public.bo_tbl_platform_settings`: global platform flags (non-secret rows only).
   - `public.bo_tbl_tenant_active_sessions`: **schema only (empty)** — do NOT copy live production user sessions.
   - `public.bo_tbl_tenant_subscriptions`, `bo_tbl_tenant_invoices`, `bo_tbl_tenant_payments`: **schema only** (or `socobois` row only if billing gate checks active subscription).
   - `public.bo_tbl_mobile_builds`, `bo_tbl_mobile_releases`, `bo_tbl_tenant_firebase_apps`: **schema only (empty)** — do NOT copy production Firebase/FCM keys.
3. **PostgreSQL Extensions:** Check `pg_extension` on source (standard `plpgsql` / `uuid-ossp` if used) and enable identically on staging PG 15.

### 4.2 Controlled Copy & Anonymization Procedure (Executed Only After Approval)
1. Take a **read-only** schema-scoped export from a recent production backup dump (or read-only `pg_dump --schema=tenant_socobois` + filtered `bo_tbl_enterprise` row for `socobois`) — **zero write access to production, no permanent DB link**.
2. Transfer encrypted archive (`scp` / `age` or `gpg`) to the staging VPS and restore into `staging-postgres` (`wood-app-db-staging`) using dedicated staging DB credentials.
3. **Post-Restore Data Hygiene & Anonymization (on Staging ONLY):**
   - Reset/scrub `tbl_app_user.email` and `tbl_counter_part.email` / phone numbers (or redirect to `@staging.invalid`) to prevent any accidental customer/supplier communication.
   - Verify `SELECT schema_name FROM information_schema.schemata WHERE schema_name LIKE 'tenant_%'` returns **only** `tenant_socobois`.
   - Verify `SELECT "Slug" FROM public.bo_tbl_enterprise` returns **only** `socobois`.
   - Verify `FF-26-003` header (`120,463.208 DT`), lines, payment (`12,500.000 DT`), ledger, stock, and sequences (`setval` check) are intact.

---

## 5. Application Deployment, Configuration & Security Plan (Phases 3–5)

### 5.1 Git & Image Tagging
1. Commit Wave 1 + Wave 2 (plus Phase 8 `FOR UPDATE` concurrency fix — see Section 6) to a dedicated branch `feat/supplier-invoice-update-uat` and push to `origin`.
2. On the staging VPS, clone that exact commit SHA and build images tagged `:staging-<short-sha>` (never overwriting production image tags).

### 5.2 Dedicated Staging Environment Variables (`.env.staging`, `chmod 600`, Never Committed)
- `ASPNETCORE_ENVIRONMENT=Staging`
- `MultiTenancy__Enabled=true`
- Freshly generated `POSTGRES_PASSWORD_STAGING` and `JWT_SECRET_MAIN_STAGING` (`openssl rand -base64 64`) — **zero production secrets reused**.
- `JWTSettings__ValidAudience=https://socobois.staging.acya.site`, `JWTSettings__ValidIssuer=https://staging-api.acya.site/api/`
- `AllowedOrigins=https://socobois.staging.acya.site;https://staging.acya.site`
- `NEXT_PUBLIC_API_URL=https://staging-api.acya.site/api/`
- **External Integrations Disabled / Sandboxed:**
  - `SMTP_*`: disabled or pointed to a local Mailpit/sink container (zero real emails sent).
  - `TEJ_USERNAME` / `TEJ_PASSWORD`: blank/disabled (zero real Tunisian e-invoicing calls).
  - `FIREBASE_*`: disabled (zero real push notifications).
  - `N8N_EMAIL_SERVICE_*`: dummy/disabled (no n8n container in staging).
  - Background billing reminder / email recovery jobs: disabled or pointed to no-op sink.

### 5.3 Staging Security Controls
- HTTPS enforced via Let's Encrypt on staging Nginx.
- Staging access restricted by **IP allowlist and/or HTTP Basic Auth** at staging Nginx (so staging is never publicly indexed or accessible to unauthorized users).
- PostgreSQL (`staging-postgres`) bound strictly to `acya-staging-network` (no public `5432` port).
- Containers hardened with `read_only: true`, `cap_drop: ALL`, `no-new-privileges:true`, and explicit CPU/RAM limits (matching production hardening).
- Independent UFW firewall on staging VPS (`22`, `80`, `443` only).
- Independent staging backup script (`pg_dump` to `/opt/acya-staging-backups/`, 7-day retention).

---

## 6. Phase 8 — Payment Concurrency Race Condition (Mandatory Pre-UAT Technical Gate)

Read-only inspection of [`DocumentController.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs) and [`PaymentService.cs`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PaymentService.cs) confirmed:

- **`SELECT ... FOR UPDATE` is NOT YET IMPLEMENTED** in:
  1. `DocumentController.Update`
  2. `PaymentService.CreateAsync`
  3. `PaymentService.UpdateAsync`
- **Status:** **BLOCKER FOR UAT APPROVAL / PRODUCTION RELEASE.**
- **Required Fix (before running staging concurrency tests):**
  - Inside `BeginTransactionAsync()` in all three methods (guarded by `if (_context.Database.IsRelational())`), acquire a pessimistic row lock on `tbl_document` (`SELECT id FROM "{validatedSchema}".tbl_document WHERE id = @docId FOR UPDATE`), and re-read/revalidate `validPaid` and `TotalCostNetTTCDoc` **after** acquiring the lock.
  - Lock ordering is single-row (`tbl_document.id`) across all three paths, preventing deadlocks.
  - Validate on staging PostgreSQL 15 by launching parallel `PUT /api/Document/{id}` + `POST /api/Payments` requests against an isolated staging test invoice and asserting that one succeeds and the other sees the committed state (zero silent overpayments).

---

## 7. Identified Blockers & Decisions Needed Before Provisioning

| # | Blocker / Decision | Action Required from Stakeholder |
| :-: | :--- | :--- |
| **B-1** | **Staging VPS Provisioning** | Approve provisioning a dedicated staging VPS (recommended: 4 vCPU / 8 GB RAM / 80 GB NVMe, ~€12–€18/mo) and provide SSH access. |
| **B-2** | **Staging DNS Records** | Confirm exact staging hostnames (`socobois.staging.acya.site` + `staging-api.acya.site`, or `staging.acya.site` + `staging-api.acya.site`) and add `A` records pointing to the new staging VPS IP. |
| **B-3** | **Git Commit of Wave 1 + Wave 2** | Approve committing Wave 1 & Wave 2 changes (plus Phase 8 `SELECT ... FOR UPDATE` hardening) onto a dedicated branch `feat/supplier-invoice-update-uat` and pushing to `origin`. |
| **B-4** | **Phase 8 Concurrency Lock Implementation** | Approve implementing `SELECT ... FOR UPDATE` in `DocumentController.Update`, `PaymentService.CreateAsync`, and `PaymentService.UpdateAsync` before staging deployment so Phase 8 can be validated during staging UAT. |
| **B-5** | **Staging Database Export Source** | Confirm whether to extract `tenant_socobois` + filtered `bo_tbl_enterprise` row from the latest verified backup archive (`backups/wood-app-db_pre_v048_phase_c_20261208_200631Z.dump`) or take a fresh read-only dump containing `FF-26-003` (dated `09/12/2026`). *(Note: since `FF-26-003` is dated `09/12/2026`, a fresh read-only `pg_dump` after `09/12/2026` is required.)* |

---

## 8. Stop Point — Awaiting Approval

Per Section 13 (Execution Rules), **all work is paused here after Phase 0**. No VPS was provisioned, no containers or files were modified, and production remains 100% untouched.

Please confirm decisions **B-1 through B-5** above to authorize proceeding to Phase 8 concurrency hardening and Staging Environment provisioning.
