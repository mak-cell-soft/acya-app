# ACYA / Élancé – Production Deployment Report
## Cash Register Improvements (Waves 1–4)

**Status:** **`DEPLOYED SUCCESSFULLY`**
**Deployment Timestamp (UTC):** `2026-12-17T14:45:01Z` (Verification completed `2026-12-17T14:47:36Z`)
**Release Branch:** `release/security-stock-timeline-2026-12`
**Release Commit:** `89d253a9653ab4ebf3b5c036a12e8409e7c80935` (`89d253a9`)

---

## 1. Executive Summary

Cash Register Improvements (Waves 1–4) have been deployed to production under explicit business approval, following the zero-downtime targeted rebuild workflow (`--no-cache` build + `up -d --no-deps`) without touching PostgreSQL availability, Nginx routing, production secrets, or unrelated services (`n8n`, `postgres-n8n`, `admin-elance-back`, `admin-elance-front`).

All five completion criteria passed:

| Completion Criterion | Status | Evidence |
| :--- | :---: | :--- |
| 1. Pre-deployment backup verified | **PASS** | `/home/ubuntu/backups/pre-deploy-89d253a9/wood-app-db_20261217_144046Z.sql.gz` (`1.8M`, `gzip -t` exit `0`) |
| 2. Migrations `v0.49`, `v0.50`, `v0.51` applied to all 17 schemas | **PASS** | `17/17` schemas verified `V49=t`, `V50=t`, `V51=t` |
| 3. Production API & UI healthy | **PASS** | `elance-app-api` `(healthy)` (`HTTP 200`), `elance-app-ui` (`HTTP 200`), `https://socobois.acya.site/login` (`HTTP/2 200`) |
| 4. Financial balances preserved (`0.000 TND` delta) | **PASS** | Exact `0.000 TND` variance across all 17 schemas (POS & Caisse Principale) |
| 5. No security or tenant-isolation regression | **PASS** | All Caisse routes return `401` unauthenticated; unknown tenant returns `404`; `0` permissions modified; `0` Qwerty codes invented |

---

## 2. Release & Pre-Deployment Verification

- **Git Branch:** `release/security-stock-timeline-2026-12`
- **Git HEAD:** `89d253a9653ab4ebf3b5c036a12e8409e7c80935` (`feat(caisse): implement secure cash register improvements`)
- **Working Tree:** Tracked files clean (`git diff --exit-code` = `0`); no unrelated changes included in the build.
- **Disk Space:** `65 GiB` available on `/` prior to backup and container rebuilds.
- **Pre-Release Quality Gate (Verified Prior to Deployment):**
  - Backend automated test suite: **664/664 passed**
  - Real PostgreSQL 15 concurrency & integration tests: **7/7 passed**
  - Frontend TypeScript validation: **0 errors**
  - Frontend Vitest *Bordereau d'envoi* regression tests: **3/3 passed**
  - Isolated staging live validation (`acya-staging`): **11/11 passed (GO)**

---

## 3. Pre-Deployment Backup Evidence

| Property | Value |
| :--- | :--- |
| **Database Container** | `8cdff3364501_wood-app-postgres` (`postgres:15-alpine`, `Up 3 months (healthy)`) |
| **Database Name** | `wood-app-db` (all 17 schemas: `public` + 16 `tenant_*` schemas) |
| **Backup File Path** | `/home/ubuntu/backups/pre-deploy-89d253a9/wood-app-db_20261217_144046Z.sql.gz` |
| **Backup Timestamp (UTC)** | `2026-12-17T14:40:46Z` |
| **Backup Size** | `1.8M` (compressed `pg_dump` full dump) |
| **Integrity Check** | `gzip -t` exited `0` (archive intact and readable) |

---

## 4. Database Migration Execution (`v0.49`, `v0.50`, `v0.51`)

All three incremental, idempotent migrations were executed sequentially against `8cdff3364501_wood-app-postgres` (`wood-app-db`) at `2026-12-17T14:41:05Z`:

1. **`wood-app.api/db/wood/v0.49/01_caisse_wave1_integrity.sql`** — Positive amount constraint, `IdempotencyKey` column & partial unique index, lifetime `SOLDE_INITIAL` uniqueness index. (**Exit `0`**, 17/17 schemas)
2. **`wood-app.api/db/wood/v0.50/01_caisse_wave2_transfers.sql`** — Nullable `SalesSiteId` for central-vault legs, `TransferGroupId` column & index for atomic `Caisse Principale → POS` transfers. (**Exit `0`**, 17/17 schemas)
3. **`wood-app.api/db/wood/v0.51/01_caisse_wave3_reversals.sql`** — `Status`, `ReversalOfMovementId`, `ReversedAt`, `ReversedByUserId`, `ReversalReason` columns, self-referential FK, and partial unique index preventing duplicate reversals. (**Exit `0`**, 17/17 schemas)

### Schema-by-Schema Migration Verification (All 17 Schemas)

| # | Schema | `v0.49` (`IdempotencyKey`) | `v0.50` (`TransferGroupId`) | `v0.51` (`ReversalOfMovementId`) |
| :---: | :--- | :---: | :---: | :---: |
| 1 | `public` | Applied (`t`) | Applied (`t`) | Applied (`t`) |
| 2 | `tenant_echo_sound` | Applied (`t`) | Applied (`t`) | Applied (`t`) |
| 3 | `tenant_fleur_de_printemps` | Applied (`t`) | Applied (`t`) | Applied (`t`) |
| 4 | `tenant_inky_pinky` | Applied (`t`) | Applied (`t`) | Applied (`t`) |
| 5 | `tenant_mansour_construction` | Applied (`t`) | Applied (`t`) | Applied (`t`) |
| 6 | `tenant_oise_btp` | Applied (`t`) | Applied (`t`) | Applied (`t`) |
| 7 | `tenant_oxylab` | Applied (`t`) | Applied (`t`) | Applied (`t`) |
| 8 | `tenant_piqbit` | Applied (`t`) | Applied (`t`) | Applied (`t`) |
| 9 | `tenant_rs_auto_service` | Applied (`t`) | Applied (`t`) | Applied (`t`) |
| 10 | `tenant_sheg` | Applied (`t`) | Applied (`t`) | Applied (`t`) |
| 11 | `tenant_socobois` | Applied (`t`) | Applied (`t`) | Applied (`t`) |
| 12 | `tenant_socofeb` | Applied (`t`) | Applied (`t`) | Applied (`t`) |
| 13 | `tenant_sotubois` | Applied (`t`) | Applied (`t`) | Applied (`t`) |
| 14 | `tenant_ttv` | Applied (`t`) | Applied (`t`) | Applied (`t`) |
| 15 | `tenant_tucobois` | Applied (`t`) | Applied (`t`) | Applied (`t`) |
| 16 | `tenant_wellness_medical` | Applied (`t`) | Applied (`t`) | Applied (`t`) |
| 17 | `tenant_zaiemtex` | Applied (`t`) | Applied (`t`) | Applied (`t`) |

Zero historical financial records were modified or deleted during migration execution.

---

## 5. Application Deployment & Container Health

Targeted rebuilds and single-container restarts were performed in strict compliance with production `AGENTS.md` safety rules:

- `sudo docker compose build --no-cache api elance-app-ui` — **Exit `0`**
  - `acya-app-api`: `sha256:9d541d3046968d48...`
  - `acya-elance-app-ui`: `sha256:3622c5ae6355d2a1...`
- `sudo docker compose up -d --no-deps api` — **Exit `0`**
- `sudo docker compose up -d --no-deps elance-app-ui` — **Exit `0`**

### Post-Deployment Container Inventory

| Container | Image | Status | Bound Port |
| :--- | :--- | :--- | :--- |
| `elance-app-api` | `acya-app-api` | `Up (healthy)` | `127.0.0.1:8080->80/tcp` |
| `elance-app-ui` | `acya-elance-app-ui` | `Up` | `127.0.0.1:5000->3000/tcp` |
| `8cdff3364501_wood-app-postgres` | `postgres:15-alpine` | `Up 3 months (healthy)` (untouched) | `5432/tcp` |
| `admin-elance-back` | `acya-app-admin-api` | `Up 3 days` (untouched) | `127.0.0.1:8082->80/tcp` |
| `admin-elance-front` | `acya-app-admin-ui` | `Up 3 days` (untouched) | `127.0.0.1:5002->3000/tcp` |
| `n8n` | `docker.n8n.io/n8nio/n8n:latest` | `Up 2 weeks` (untouched) | `127.0.0.1:5678->5678/tcp` |
| `postgres-n8n` | `postgres:15-alpine` | `Up 3 months (healthy)` (untouched) | `5432/tcp` |

### Service Health Endpoints

- `GET http://127.0.0.1:8080/api/ApiHealth/HealthCheck` → **`HTTP 200`** (`{"status":"Healthy","database":"Connected"}`)
- `HEAD http://127.0.0.1:5000/login` → **`HTTP/1.1 200 OK`**
- `HEAD https://socobois.acya.site/login` → **`HTTP/2 200`** (via untouched production Nginx)

---

## 6. Post-Deployment Financial Balance Reconciliation

Executed in strictly read-only mode (`PGOPTIONS="-c default_transaction_read_only=on"`) using the exact authoritative formulas from `CaisseMovementRepository.GetSiteBalanceAsync` and `CaisseMovementRepository.GetCaissePrincipaleBalanceAsync`:

| Schema / Tenant | Movements (Pre / Post) | POS Balance Pre (TND) | POS Balance Post (TND) | POS Delta | Central Pre (TND) | Central Post (TND) | Central Delta |
| :--- | :---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **`tenant_socobois`** (*Charguia I*) | 26 / 26 | `1,140.800` | `1,140.800` | **`0.000`** | `12,500.000` | `12,500.000` | **`0.000`** |
| **`tenant_socofeb`** (*Ghazela + Sidi Amor*) | 5 / 5 | `2,740.000` | `2,740.000` | **`0.000`** | `1,500.000` | `1,500.000` | **`0.000`** |
| **`tenant_tucobois`** (*Borj Louzir*) | 2 / 2 | `720.000` | `720.000` | **`0.000`** | `0.000` | `0.000` | **`0.000`** |
| **`public`** (*Ghazela + Sidi Amor*) | 6 / 6 | `310.000` | `310.000` | **`0.000`** | `4,650.000` | `4,650.000` | **`0.000`** |
| **Other 13 `tenant_*` schemas** | 0 / 0 | `0.000` | `0.000` | **`0.000`** | `0.000` | `0.000` | **`0.000`** |

- **Total Financial Variance:** **`0.000 TND`** across all 17 schemas.
- **Unexpected Movements Created:** **`0`**.

---

## 7. Safe Read-Only Smoke Tests & Log Verification

No synthetic or test financial movements were created in production. Read-only verification confirmed:

| Check | Endpoint / Target | Observed Result | Verdict |
| :--- | :--- | :--- | :---: |
| Auth enforcement (POS balance) | `GET /api/Caisse/site/1` (`X-Tenant-Slug: socobois`, no JWT) | `HTTP 401` | **PASS** |
| Auth enforcement (Expense history) | `GET /api/Caisse/expenses/1` (no JWT) | `HTTP 401` | **PASS** |
| Auth enforcement (Central balance) | `GET /api/Caisse/principale/balance` (no JWT) | `HTTP 401` | **PASS** |
| Auth enforcement (Movements timeline) | `GET /api/Caisse/movements/1` (no JWT) | `HTTP 401` | **PASS** |
| Auth enforcement (Create movement) | `POST /api/Caisse/movement` (no JWT) | `HTTP 401` | **PASS** |
| Auth enforcement (Reversal) | `POST /api/Caisse/movement/1/reverse` (no JWT) | `HTTP 401` | **PASS** |
| Auth enforcement (Hard delete blocked) | `DELETE /api/Caisse/movement/1` (no JWT) | `HTTP 401` | **PASS** |
| Tenant isolation | `GET /api/Caisse/site/1` (`X-Tenant-Slug: nonexistent_tenant_smoke_test`) | `HTTP 404` (`Tenant '...' is not registered.`) | **PASS** |
| Live production SQL verification | `elance-app-api` live traffic on `tenant_socobois` | Wave 4 SQL-filtered `DEPENSE_DIVERS` query (`MovementDate >= @start AND MovementDate < @end LIMIT/OFFSET`) executed cleanly in `5ms` | **PASS** |
| UI availability (internal & HTTPS) | `http://127.0.0.1:5000/login` & `https://socobois.acya.site/login` | `HTTP 200` / `HTTP/2 200` | **PASS** |

### Error Log Review

- **`elance-app-ui`:** Clean startup (`Next.js 16.4.6`, `Ready in 0ms`), zero errors.
- **`elance-app-api`:** Zero Caisse-related errors or exceptions. The only `fail:` log entries observed at startup were:
  1. Pre-existing EF Core startup auto-migration warning (`relation "tbl_vehicle_expense" already exists` on `oxylab`, `sotubois`, `echo-sound` — unrelated to Caisse and gracefully caught by `Program.cs`).
  2. One `BadHttpRequestException: Unexpected end of request content` from an in-flight client connection dropped during the container swap.

---

## 8. Permission Status & Affected Non-Admin Users

Per explicit business decision, **zero user permission records were modified** during deployment:
- Verified via read-only SQL: **`0` active non-Admin users** across all 17 schemas have a `caisse` key in `tbl_user_permissions."Permissions"`.
- All four sensitive permissions (`caisse.canApprovisionner`, `caisse.canInitSolde`, `caisse.canAutreEntree`, `caisse.canReverse`) remain **`false`** for all non-Admin users.
- `Admin` and `SuperAdmin` accounts retain full Caisse capabilities automatically.

### Affected Non-Admin Users (14 Active Users)

Because `tbl_user_permissions` has no `caisse` key for these 14 users, **every operation gated by a `Caisse.*` permission currently returns `HTTP 403 Forbidden`** until an Admin explicitly grants the approved standard permissions via the Élancé User Permissions UI:

- **Operations currently blocked for these 14 users:**
  - Viewing POS cash balance and movement timeline (`caisse.canRead`)
  - Performing POS-to-central cash remittances (`caisse.canRemiseCentrale`)
  - Recording miscellaneous cash expenses (`caisse.canDepenseDivers`)
  - Consulting historical daily expense totals (`caisse.canViewExpenseHistory`)
  - *(Intentionally blocked — sensitive, Admin-only)*: `caisse.canApprovisionner`, `caisse.canInitSolde`, `caisse.canAutreEntree`, `caisse.canReverse`
- **Operations NOT affected:** Standard customer cash payments and recoveries on sales documents continue to work automatically via `PaymentService`.

#### Priority POS Cashiers Requiring Standard Permission Grants (7 Users)

| Tenant | User ID | Full Name | Role | Assigned POS Site | Recommended Standard Permissions (Pending Admin Grant) |
| :--- | :---: | :--- | :--- | :--- | :--- |
| `tenant_socobois` | `#3` | Mouna NASRI | `InvoiceAgent` | Charguia I | `canRead`, `canRemiseCentrale`, `canDepenseDivers`, `canViewExpenseHistory` |
| `tenant_socofeb` | `#2` | Boutheina NASRI | `InvoiceAgent` | Cité El Ghazela | `canRead`, `canRemiseCentrale`, `canDepenseDivers`, `canViewExpenseHistory` |
| `tenant_socofeb` | `#5` | Hassen FEIDI | `User` | Cité El Ghazela | `canRead`, `canRemiseCentrale`, `canDepenseDivers`, `canViewExpenseHistory` |
| `tenant_socofeb` | `#7` | Jouda KHELIFA | `InvoiceAgent` | Sidi Amor | `canRead`, `canRemiseCentrale`, `canDepenseDivers`, `canViewExpenseHistory` |
| `tenant_tucobois` | `#2` | Abdou OUERGHI | `InvoiceAgent` | Borj Louzir | `canRead`, `canRemiseCentrale`, `canDepenseDivers`, `canViewExpenseHistory` |
| `public` | `#5` | Jouda KHELIFA | `InvoiceAgent` | Sidi Amor | `canRead`, `canRemiseCentrale`, `canDepenseDivers`, `canViewExpenseHistory` |
| `public` | `#7` | Boutheina NASRI | `InvoiceAgent` | Cité El Ghazela | `canRead`, `canRemiseCentrale`, `canDepenseDivers`, `canViewExpenseHistory` |

#### Other Non-Admin Users (7 Users — Depot / Accounting / Non-POS Roles)

| Tenant | User ID | Full Name | Role / Site Context | Action |
| :--- | :---: | :--- | :--- | :--- |
| `tenant_socobois` | `#2` | Leila OUELI | Depot site (`isforsale=false`) | Keep `false` unless explicitly requested by Admin |
| `tenant_socofeb` | `#3` | Afef DELLA | Depot site (`isforsale=false`) | Keep `false` unless explicitly requested by Admin |
| `tenant_socofeb` | `#6` | Nadra COMPTABLE | Accounting role | Optional `canRead` / `canViewExpenseHistory` if Admin approves |
| `tenant_socofeb` | `#8` | Lamine LOUATI | Non-POS / no explicit overrides | Keep `false` unless explicitly requested by Admin |
| `tenant_socofeb` | `#9` | Monôom SOLTANI | Non-POS / no explicit overrides | Keep `false` unless explicitly requested by Admin |
| `public` | `#6` | Afef DELLA | Depot site (`isforsale=false`) | Keep `false` unless explicitly requested by Admin |
| `tenant_mansour_construction` | `#2` | Ala TOUBENE | Non-POS / no explicit overrides | Keep `false` unless explicitly requested by Admin |

---

## 9. Qwerty Accounting Status

- **Verified State:** `0` `QwertyCaisseAccount` rows in `tbl_appvariable` across all 17 schemas (unchanged; zero codes invented).
- **Behavior:**
  - All core cash-register operations (`APPROVISIONNEMENT`, `REMISE_CENTRALE`, `DEPENSE_DIVERS`, `SOLDE_INITIAL`, `AUTRE`, reversals, payments, bank deposits) operate normally.
  - Non-caisse Qwerty exports and payment-linked cash exports remain operational.
  - Manual cash movement Qwerty exports intentionally **fail closed (`HTTP 400`)** with an explicit configuration message until accountant-validated account codes are entered in `tbl_appvariable` (`nature = 'QwertyCaisseAccount'`), using `ACYA_CASH_REGISTER_ACCOUNTANT_APPROVAL_TEMPLATE.md`.

---

## 10. Outstanding Post-Deployment Follow-Ups (Non-Blocking)

1. **Admin Permission Grants:** Tenant Admins should grant standard POS cashier permissions (`canRead`, `canRemiseCentrale`, `canDepenseDivers`, `canViewExpenseHistory`) to the 7 active POS cashiers listed in Section 8 via the Élancé User Permissions UI. Keep all 4 sensitive permissions disabled for non-Admin users.
2. **Optional Qwerty Configuration:** When/if a tenant wishes to export manual cash movements to Qwerty for preliminary accounting analysis, have the accountant complete `ACYA_CASH_REGISTER_ACCOUNTANT_APPROVAL_TEMPLATE.md` and configure the approved `QwertyCaisseAccount` entries.
3. **Staging Stack Retention:** The isolated staging stack (`acya-staging`: `elance-staging-postgres`, `elance-staging-api`, `elance-staging-ui`) remains running independently on `127.0.0.1:18080` / `127.0.0.1:15000` and can be kept for future releases or stopped on request.

---

## 11. Final Verdict

**`DEPLOYED SUCCESSFULLY`**
