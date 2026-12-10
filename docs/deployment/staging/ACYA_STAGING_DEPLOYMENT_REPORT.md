# ACYA — Staging Deployment & Validation Report (Steps 6 & 7)

- **Date (UTC):** `2026-12-10`
- **Status:** **PENDING — BLOCKED ON STEPS 3, 4 & 5 (STAGING VPS, DNS & DB RESTORATION)**
- **Approved Git Branch / Commit SHA:** `feat/supplier-invoice-update-uat` @ `9d55c0e726c78c07692974fd46ab7979c8bc4537`
- **Immutable Staging Image Tags:** `acya-staging-api:9d55c0e7`, `acya-staging-ui:9d55c0e7`
- **UAT Readiness:** **NOT YET READY** (Do NOT claim UAT readiness until Steps 3–7 and the live PostgreSQL 15 concurrency test pass)

---

## 1. Execution Tracker

| Step | Description | Status | Report |
| :-: | :--- | :---: | :--- |
| **Step 1** | PostgreSQL `SELECT ... FOR UPDATE` Concurrency Hardening | **COMPLETED (Code & Unit Tests)**; Live PG15 test **PENDING** | [ACYA_SUPPLIER_INVOICE_UPDATE_CONCURRENCY_HARDENING_REPORT.md](../../features/supplier-invoice-update/ACYA_SUPPLIER_INVOICE_UPDATE_CONCURRENCY_HARDENING_REPORT.md) |
| **Step 2** | Git Consolidation (`feat/supplier-invoice-update-uat` @ `9d55c0e7`) | **COMPLETED & PUSHED** | [ACYA_STAGING_GIT_CONSOLIDATION_REPORT.md](./ACYA_STAGING_GIT_CONSOLIDATION_REPORT.md) |
| **Step 3** | Dedicated Staging VPS Provisioning (B-1) | **BLOCKED (Awaiting Cloud VPS & SSH)** | [ACYA_STAGING_VPS_PROVISIONING_REPORT.md](./ACYA_STAGING_VPS_PROVISIONING_REPORT.md) |
| **Step 4** | Staging DNS & HTTPS (`socobois.staging.acya.site`, `staging-api.acya.site`) | **BLOCKED (Awaiting DNS & Staging VPS IP)** | [ACYA_STAGING_VPS_PROVISIONING_REPORT.md](./ACYA_STAGING_VPS_PROVISIONING_REPORT.md) |
| **Step 5** | `tenant_socobois` Read-Only Export, Restoration & Anonymization | **BLOCKED (Awaiting Staging VPS & Operator Export)** | [ACYA_STAGING_DATABASE_RESTORATION_REPORT.md](./ACYA_STAGING_DATABASE_RESTORATION_REPORT.md) |
| **Step 6** | Staging Deployment (`staging-postgres`, `staging-api`, `staging-ui`) | **PENDING (Depends on Steps 3–5)** | This report |
| **Step 7** | Infrastructure, Isolation, Health, Concurrency Gate & Socobois UAT | **PENDING (Depends on Step 6)** | This report |

---

## 2. Step 6 Deployment Procedure (Run on Staging VPS After Steps 3–5)

```bash
cd /opt/acya-staging
git clone git@github.com:mak-cell-soft/acya-app.git repo
cd repo
git checkout 9d55c0e726c78c07692974fd46ab7979c8bc4537

# Build immutable SHA-tagged staging images (never reusing production tags)
docker build -t acya-staging-api:9d55c0e7 ./wood-app.api
docker build -t acya-staging-ui:9d55c0e7 \
  --build-arg NEXT_PUBLIC_API_URL=https://staging-api.acya.site/api/ \
  ./elance-app.ui

# Launch isolated staging project (Postgres + API + UI only — no admin, no n8n)
docker compose -p acya-staging -f docker-compose.staging.yml --env-file /opt/acya-staging/.env.staging up -d
```

---

## 3. Step 7 Mandatory Validation Gates (Must All Pass Before Touching `FF-26-003`)

1. **Infrastructure & HTTPS:**
   - `docker compose -p acya-staging ps` shows `staging-postgres`, `staging-api`, `staging-ui` healthy.
   - `curl -I https://staging-api.acya.site/api/health` returns `200 OK` over TLS.
   - `curl -I https://socobois.staging.acya.site` prompts for staging Basic Auth / IP check over TLS.
2. **Isolation Verification:**
   - `staging-api` connects strictly to `staging-postgres:5432` (verify via `docker inspect`).
   - Only `tenant_socobois` exists in `staging-postgres` and only `socobois` exists in `public.bo_tbl_enterprise`.
   - Zero production secrets or external integrations (SMTP/TEJ/Firebase/n8n) active.
3. **Frontend CI Component Suite (Docker Node 20.x >= 20.19):**
   - Run `npm test` inside the staging `node:20-alpine` build container and confirm all 10 `supplier-invoice-edit.test.tsx` tests pass.
4. **Mandatory Live PostgreSQL 15 Concurrency Gate (Phase 8):**
   - Run `PostgreSql_ConcurrentInvoiceUpdateAndPaymentCreate_NeverProducesOverpayment` against an isolated test invoice in `staging-postgres` (never `FF-26-003`), verifying `SELECT ... FOR UPDATE` blocks concurrent transactions and prevents overpayment.
5. **Application Readiness Check (Read-Only):**
   - Log into `https://socobois.staging.acya.site`, open **Achats → Factures**, confirm `FF-26-003` (`120,463.208 DT`, Paid `12,500.000 DT`, Remaining `107,963.208 DT`) is present and consistent.
6. **Execute 16-Step Socobois UAT on `FF-26-003`:**
   - Only after Gates 1–5 pass, execute the full UAT and negative test matrix (below-paid TTC, supplier change, fully paid, linked receipt, credit note, RS, unauthorized user, cross-tenant JWT) and record before/after snapshots and screenshots.

---

## 4. Production Safety Confirmation

- Production VPS `vps-1d2bffb5`: **100% untouched** (branch back on `main` @ `12840b00`, zero container restarts, zero image rebuilds, zero DB writes, zero DNS/firewall changes).
- **UAT Readiness Status:** **PENDING / BLOCKED ON INFRASTRUCTURE PROVISIONING (Steps 3–5).**
