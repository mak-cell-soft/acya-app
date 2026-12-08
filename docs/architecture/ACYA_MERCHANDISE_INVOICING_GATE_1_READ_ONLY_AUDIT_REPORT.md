# ACYA / Élancé — GATE 1 Read-Only Historical Data Audit Report

> **Audit Execution Date (UTC):** `2026-12-08` (`09:46:21Z` – `09:47:40Z`)  
> **Governing Plan:** [ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md](ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md) (**Revision 1.4 → Revision 1.5**)  
> **GATE 0 Closure Reference:** [ACYA_GATE_0_FORMAL_CLOSURE_REPORT.md](ACYA_GATE_0_FORMAL_CLOSURE_REPORT.md) (`CLOSED` at `2026-12-08T09:45:48Z` prior to GATE 1)  
> **Execution Readiness Plan Reference:** [ACYA_GATE_1_EXECUTION_READINESS_REPORT.md](ACYA_GATE_1_EXECUTION_READINESS_REPORT.md)  
> **Execution Mode:** **STRICTLY READ-ONLY PRODUCTION AUDIT** (`SET default_transaction_read_only = on; BEGIN TRANSACTION READ ONLY; ... ROLLBACK;`)  
> **Final GATE 1 Verdict:** **`GATE 1 = PASS`**

---

## 1. Executive Summary

Following formal stakeholder closure of **GATE 0** and explicit authorization for **GATE 1**, all four independent read-only audit transactions executed cleanly (`EXIT_CODE=0`, `transaction_read_only = on`, `current_database() = wood-app-db`, ended with `ROLLBACK`) against the verified production PostgreSQL container **`8cdff3364501_wood-app-postgres`**.

| Audit Component | Result | Coverage | Key Verified Findings |
| :--- | :---: | :---: | :--- |
| **Target & Schema Inventory (Tx1)** | **PASS** | `17 / 17` schemas (`public` + `16` `tenant_%`) | Exact 1:1 registry match (`16` registered in `public.bo_tbl_enterprise`: `7` active, `9` inactive; `0` missing, `0` unregistered). |
| **D1 — Merchandise Flags Audit (Tx2)** | **PASS** | **`17 / 17` schemas (`0` incomplete, `0` skipped)** | **`513` active merchandises (`0` deleted, `0` `NULL` values anywhere; both flag columns `NOT NULL` across all 17 schemas).** **CRITICAL FINDING:** **`tenant_socofeb`** (Active/Pro) has **`184 / 278` (`66.2%`)** active merchandises set to `isinvoicible = FALSE` (`94` `TRUE`), plus `9 / 181` in `public` and `1 / 2` in `tenant_tucobois`. Only `2` rows database-wide have `allownegativstock = TRUE` (`1` in `tenant_mansour_construction`, `1` in inactive `tenant_zaiemtex`). |
| **D8 — Grouped Invoicing Audit (Tx3)** | **PASS** | **`8 / 8` eligible schemas (`public` + all `7` active tenants; `0` incomplete, `0` skipped)** | **`tenant_socobois`** actively uses cross-customer daily grouped invoicing (`7` BL-derived invoices, `4` multi-BL, **`6` cross-customer invoices / `10` cross-customer links**, `7` `DailyBatchSig`, **`7` `DiscountDivergent`**, `1` `WholeDinarProxy`, **`3` synthetic `'Règlement Facture Groupée'` payments**). **`public`** also has `2` cross-customer multi-BL invoices (`4` links). **`tenant_socofeb`** has `1` BL-derived invoice (`DiscountDivergent = 1`). **`0` legacy inverted links across all schemas.** |
| **Companion Metrics (Tx4)** | **PASS** | **`17 / 17` schemas (`0` skipped)** | `0` soft-deleted merchandises anywhere (`total == active == 513`); **`0` BLs linked to >1 invoice** across all 17 schemas; all `9` inactive tenants (`IsActive = FALSE`) independently confirmed to have `0` BLs, `0` customer invoices, and `0` BL↔Invoice links; `active_isinvoiced` BL counts match canonical links 1:1 (`4` in `public`, `12` in `tenant_socobois`, `1` in `tenant_socofeb`). |

---

## 2. GATE 0 Closure Reference

- **Formal Closure Document:** [ACYA_GATE_0_FORMAL_CLOSURE_REPORT.md](ACYA_GATE_0_FORMAL_CLOSURE_REPORT.md)
- **Closure Timestamp (UTC):** `2026-12-08T09:45:48Z` *(strictly prior to GATE 1 target check at `09:46:21Z` and first DB transaction at `09:46:33Z`)*.
- **GATE 0 Verdict:** **`CLOSED — PASS WITH DOCUMENTED EXCEPTION (TEMPORARY B6 VITEST WAIVER)`**.
  - Verified PASS: `B1` (`.NET` env & ownership), `B2` (`469/469` backend tests), `TypeScript` (`tsc --noEmit`), `B3` (Two-Tier ESLint reproducibility dry-run), `B4` (live Docker builder-stage build `EXIT_CODE=0` on HEAD `b7e780fa`, `54/54` pages).
  - Documented Exception: `B6` (Vitest) recorded strictly as a **TEMPORARY WAIVER** (not a `PASS`), expiring before Phase A frontend testing / **GATE 3**.
  - GATE 6 Staging Decision Recorded: **Option B** (isolated Docker staging environment on production VPS), with provisioning deferred until GATE 6.

---

## 3. Stakeholder Authorization Reference

Explicit stakeholder mandate received on `2026-12-08` authorizing:
1. Formal closure of **GATE 0** with temporary documented **B6** waiver.
2. Strictly **READ-ONLY** execution of **GATE 1** against production database `wood-app-db` (exact Revision 1.4 **D1** and **D8** SQL audits plus approved **companion metrics**).
3. Recording **Option B** for future GATE 6 staging without provisioning any staging resources at this stage.

---

## 4. Production Target Verification

Independently verified at `2026-12-08T09:46:21Z` via `sudo -n docker ps` and safe metadata `sudo -n docker inspect` (zero environment secrets or connection strings inspected):

| Container ID | Container Name | Image | Status / Health | Compose Project / Service | GATE 1 Target? |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **`8cdff3364501`** *(full: `8cdff3364501fbba78f0df844e496d6a88fd1d0d914d5f97f180624ae7aac3bc`)* | **`8cdff3364501_wood-app-postgres`** | `postgres:15-alpine` | `running` / **`healthy`** (`Up 2 months`) | `acya-app` / `postgres` | **YES (`-d wood-app-db`)** |
| `4961379b4090` | `postgres-n8n` | `postgres:15-alpine` | `Up 2 months (healthy)` | `acya-app` / `postgres-n8n` | **NO — Excluded** |
| `49175c52551f` | `acya-restore-test-pg` | `postgres:15-alpine` | `Up 7 weeks` | *(standalone)* | **NO — Excluded** |
| `b1b71d371f89` | `acya-restore-n8n-pg` | `postgres:15-alpine` | `Up 7 weeks` | *(standalone)* | **NO — Excluded** |

- **Database Identity Verified Inside All 4 Transactions:** `SELECT current_database()` returned **`wood-app-db`** (confirmed distinct from `postgres-n8n`, `app-db-bo`, `acya-restore-test-pg`, and `acya-restore-n8n-pg`).
- **Database Account Used:** `postgres` via container-local Unix socket inside `sudo -n docker exec -i 8cdff3364501_wood-app-postgres psql -U postgres -d wood-app-db -v ON_ERROR_STOP=1` (zero passwords passed on CLI, in shell history, or in logs).

---

## 5. Read-Only Transaction Safeguards and Verification Evidence

Every single audit transaction enforced all mandatory PostgreSQL engine-level read-only protections AND an inline `DO $$` abort assertion:

```sql
SET default_transaction_read_only = on;
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '120s';
SET LOCAL lock_timeout = '5s';

SHOW transaction_read_only;
SELECT current_database() AS target_db;
-- Inline DO $$ assertion raising EXCEPTION if transaction_read_only <> 'on' OR current_database() <> 'wood-app-db'
-- ... approved SELECT / DO-block audit ...
ROLLBACK;
```

| Transaction | Scope | `ON_ERROR_STOP=1` | `SHOW transaction_read_only` | `current_database()` | Terminated With | Exit Code |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **Tx1** | Schema & Target Inventory | Enabled | **`on`** | **`wood-app-db`** | **`ROLLBACK`** | **`0`** |
| **Tx2** | Exact Revision 1.4 **D1** Audit | Enabled | **`on`** | **`wood-app-db`** | **`ROLLBACK`** | **`0`** |
| **Tx3** | Exact Revision 1.4 **D8** Audit | Enabled | **`on`** | **`wood-app-db`** | **`ROLLBACK`** | **`0`** |
| **Tx4** | Approved Companion Metrics & Registry Coverage | Enabled | **`on`** | **`wood-app-db`** | **`ROLLBACK`** | **`0`** |

---

## 6. D1 Results — Historical Merchandise Flags Audit (Tenant-Level Breakdown)

Executed exact verbatim Revision 1.4 Section 6.2 Audit 1 (`L710–800`) across all **17** schemas (`public` + all `16` `tenant_%` schemas).

- **Schema Completeness:** **`17 / 17` schemas complete** (`0` missing `tbl_merchandise`, `0` missing columns).
- **Column Nullability & Deletion Column:** Every single one of the 17 schemas has `tbl_merchandise.isdeleted` present, `isinvoicible` (`is_nullable = NO`), and `allownegativstock` (`is_nullable = NO`).
- **NULL Values Database-Wide:** **`0` `NULL` values** for `isinvoicible` and **`0` `NULL` values** for `allownegativstock`.

| Schema | Registry Status (`IsActive`) | `ActiveTotal` (`isdeleted` filtered) | `isinvoicible` Nullable | `isinvoicible` `T` | `isinvoicible` `F` | `isinvoicible` `NULL` | `allownegativstock` Nullable | `allownegativstock` `T` | `allownegativstock` `F` | `allownegativstock` `NULL` |
| :--- | :---: | ---: | :---: | ---: | ---: | ---: | :---: | ---: | ---: | ---: |
| `public` | *(System / Master)* | **181** | `NO` | 172 | **9** | 0 | `NO` | 0 | 181 | 0 |
| `tenant_fleur_de_printemps` | Expired (`f`) | 0 | `NO` | 0 | 0 | 0 | `NO` | 0 | 0 | 0 |
| `tenant_inky_pinky` | Expired (`f`) | 0 | `NO` | 0 | 0 | 0 | `NO` | 0 | 0 | 0 |
| **`tenant_mansour_construction`** | **Active (`t`)** | **43** | `NO` | 43 | 0 | 0 | `NO` | **1** | 42 | 0 |
| `tenant_oise_btp` | Expired (`f`) | 0 | `NO` | 0 | 0 | 0 | `NO` | 0 | 0 | 0 |
| **`tenant_oxylab`** | **Active (`t`)** | 0 | `NO` | 0 | 0 | 0 | `NO` | 0 | 0 | 0 |
| **`tenant_piqbit`** | **Active (`t`)** | 0 | `NO` | 0 | 0 | 0 | `NO` | 0 | 0 | 0 |
| `tenant_rs_auto_service` | Expired (`f`) | 0 | `NO` | 0 | 0 | 0 | `NO` | 0 | 0 | 0 |
| `tenant_sheg` | Expired (`f`) | 0 | `NO` | 0 | 0 | 0 | `NO` | 0 | 0 | 0 |
| **`tenant_socobois`** | **Trial (`t`)** | **8** | `NO` | 8 | 0 | 0 | `NO` | 0 | 8 | 0 |
| **`tenant_socofeb`** | **Active (`t`)** | **278** | `NO` | 94 | **184** | 0 | `NO` | 0 | 278 | 0 |
| **`tenant_sotubois`** | **Trial (`t`)** | 0 | `NO` | 0 | 0 | 0 | `NO` | 0 | 0 | 0 |
| `tenant_stramica` | Suspended (`f`) | 0 | `NO` | 0 | 0 | 0 | `NO` | 0 | 0 | 0 |
| `tenant_ttv` | Expired (`f`) | 0 | `NO` | 0 | 0 | 0 | `NO` | 0 | 0 | 0 |
| **`tenant_tucobois`** | **Trial (`t`)** | **2** | `NO` | 1 | **1** | 0 | `NO` | 0 | 2 | 0 |
| `tenant_wellness_medical` | Suspended (`f`) | 0 | `NO` | 0 | 0 | 0 | `NO` | 0 | 0 | 0 |
| `tenant_zaiemtex` | Expired (`f`) | **1** | `NO` | 1 | 0 | 0 | `NO` | **1** | 0 | 0 |
| **TOTAL (All 17 Schemas)** | **7 Active / 9 Inactive + `public`** | **513** | **All `NO`** | **319** | **194** | **0** | **All `NO`** | **2** | **511** | **0** |

*Zero values were updated or normalized during this audit.*

---

## 7. D8 Results — Grouped Invoicing Usage Audit (Tenant-Level Breakdown)

Executed exact verbatim Revision 1.4 Section 6.2 Audit 2 (`L818–1033`), preserving independent `link_agg` + `line_agg` pre-aggregation (strict 1:1 join, zero Cartesian fan-out) and all 4-table / 16-column schema guards across `public` and all **7** active registered tenants (`public.bo_tbl_enterprise."IsActive" = TRUE`).

- **Eligible Schema Completeness:** **`8 / 8` eligible schemas complete** (`0` missing tables, `0` missing columns, `0` skipped eligible schemas).
- **Relationship Directionality:** **`17` canonical links (`Parent = Invoice 6, Child = BL 5`), `0` legacy inverted links (`Parent = BL 5, Child = Invoice 6`).**

| Schema | Registry Status (`IsActive`) | Canonical Links | Inverted Links | `InvoicesFromBL` | `MultiBL` Invoices | Cross-Customer Links | Cross-Customer Invoices | `DailyBatchSig` (`isservice=t`) | `DiscountDivergent` | `WholeDinarProxy` | `SyntheticPayments` (`Règlement Facture Groupée`) |
| :--- | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `public` | *(System / Master)* | 4 | 0 | 2 | 2 | **4** | **2** | 2 | 0 | 0 | 0 |
| `tenant_mansour_construction` | Active (`t`) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `tenant_oxylab` | Active (`t`) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `tenant_piqbit` | Active (`t`) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| **`tenant_socobois`** | **Trial (`t`)** | **12** | **0** | **7** | **4** | **10** | **6** | **7** | **7** | **1** | **3** |
| **`tenant_socofeb`** | **Active (`t`)** | **1** | **0** | **1** | **0** | **0** | **0** | **0** | **1** | **0** | **0** |
| `tenant_sotubois` | Trial (`t`) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `tenant_tucobois` | Trial (`t`) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| **TOTAL (8 Eligible Schemas)** | **7 Active + `public`** | **17** | **0** | **10** | **6** | **14** | **8** | **9** | **8** | **1** | **3** |

---

## 8. Companion Metrics (All 17 Schemas + Enterprise Registry Coverage)

### 8.1 Per-Schema Companion Indicators (`17 / 17` Schemas Complete, `0` Skipped)

| Schema | Merch Total | Merch Active | Merch Deleted | BL Total (`type=5`) | BL Active | BL Active `isinvoiced=t` | CustInv Total (`type=6`) | CustInv Active | BLs Linked to `> 1` Inv | Links (`can` / `inv`) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| `public` | 181 | 181 | 0 | 8 | 8 | 4 | 2 | 2 | **0** | `4 / 0` |
| `tenant_fleur_de_printemps` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | `0 / 0` |
| `tenant_inky_pinky` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | `0 / 0` |
| `tenant_mansour_construction` | 43 | 43 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | `0 / 0` |
| `tenant_oise_btp` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | `0 / 0` |
| `tenant_oxylab` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | `0 / 0` |
| `tenant_piqbit` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | `0 / 0` |
| `tenant_rs_auto_service` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | `0 / 0` |
| `tenant_sheg` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | `0 / 0` |
| **`tenant_socobois`** | 8 | 8 | 0 | **18** | **18** | **12** | **9** | **9** | **0** | **`12 / 0`** |
| **`tenant_socofeb`** | 278 | 278 | 0 | **6** | **5** | **1** | **2** | **2** | **0** | **`1 / 0`** |
| `tenant_sotubois` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | `0 / 0` |
| `tenant_stramica` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | `0 / 0` |
| `tenant_ttv` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | `0 / 0` |
| **`tenant_tucobois`** | 2 | 2 | 0 | 0 | 0 | 0 | **3** | **3** | **0** | `0 / 0` |
| `tenant_wellness_medical` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | `0 / 0` |
| `tenant_zaiemtex` | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | `0 / 0` |
| **TOTAL (All 17 Schemas)** | **513** | **513** | **0** | **32** | **31** | **17** | **16** | **16** | **0** | **`17 / 0`** |

### 8.2 Enterprise Registry Coverage (`public.bo_tbl_enterprise`, Column-Guarded, Non-PII)
Verified required columns present before querying: `"SchemaName"` (`varchar`, `NOT NULL`), `"IsActive"` (`boolean`, `YES`), `"Status"` (`varchar`, `YES`), `"Plan"` (`varchar`, `YES`). Excluded `"Name"`, `"Email"`, `"Phone"`, and `"ConnectionString"` strictly to prevent PII/secret exposure.

- **Total Registered Tenants:** **`16`**
- **Active (`IsActive = TRUE`):** **`7`** (`4` `Status = Active`, `3` `Status = Trial`)
- **Inactive (`IsActive = FALSE`):** **`9`** (`7` `Status = Expired`, `2` `Status = Suspended`)
- **Registered Schemas Missing in PostgreSQL:** **`0`**
- **PostgreSQL `tenant_%` Schemas Unregistered in `bo_tbl_enterprise`:** **`0`**

---

## 9. Schema Exclusions and Skipped Queries

- **D1 Audit (Tx2):** **`0` schemas excluded or skipped** — 100% (`17 / 17`) of non-system schemas (`public` + all `16` `tenant_%`) executed completely.
- **D8 Audit (Tx3):** **`0` eligible schemas skipped** — 100% (`8 / 8`: `public` + all `7` active tenants with `IsActive = TRUE`) passed all 4 table and 16 column guards and executed completely.
  - **Explicitly Filtered Inactive Schemas (By Revision 1.4 Design):** The `9` inactive tenant schemas (`tenant_fleur_de_printemps`, `tenant_inky_pinky`, `tenant_oise_btp`, `tenant_rs_auto_service`, `tenant_sheg`, `tenant_stramica`, `tenant_ttv`, `tenant_wellness_medical`, `tenant_zaiemtex`) were excluded from D8's `IsActive = TRUE` filter. **However**, Tx4 Companion Metrics audited all `9` inactive schemas and independently proved all `9` contain **`0` BL documents, `0` customer invoices, and `0` BL↔Invoice relationships** (`0` uninspected historical invoicing activity exists in any inactive schema).
- **Companion Metrics (Tx4):** **`0` schemas excluded or skipped** — 100% (`17 / 17`) executed completely.
- **System Schemas Excluded:** Standard PostgreSQL internal schemas (`pg_*`, `information_schema`).

---

## 10. Findings, Anomalies and Recommendations

### Verified Database Facts vs Technical Interpretations vs Stakeholder Decisions

1. **HIGH-IMPACT D1 FINDING — `tenant_socofeb` (`184 / 278` = `66.2%` `isinvoicible = FALSE`):**
   - **Verified Fact:** `tenant_socofeb` (Active/Pro) currently has `94` active merchandises with `isinvoicible = TRUE` and **`184` active merchandises with `isinvoicible = FALSE`** (`public` has `9 / 181` `FALSE`; `tenant_tucobois` has `1 / 2` `FALSE`).
   - **Technical Interpretation:** Corroborates the Phase 1 investigation finding that legacy `InventoryController` creation left `IsInvoicible = false` (C# `bool` default) and `DocumentController` overwrote flags during sales edits.
   - **Action / Recommendation (Strict D1 Compliance):** **Do NOT auto-flip any `FALSE` rows in SQL (`v0.47`).** Deploy **Phase A (Settings → Stock tab + stop sales-flow clobbering)** first, then coordinate with `tenant_socofeb` (and `tenant_tucobois`) Admins to audit and explicitly toggle genuine invoiceable merchandise to `TRUE` **prior to GATE 4 / Phase C enforcement**. Otherwise, Phase C would immediately block/exclude `66.2%` of `tenant_socofeb`'s catalog from customer invoicing.

2. **ZERO `NULL` VALUES & ZERO SCHEMA DRIFT ACROSS ALL 17 SCHEMAS:**
   - **Verified Fact:** `0` `NULL` values exist for `isinvoicible` or `allownegativstock`; both columns are already `NOT NULL` across all 17 schemas; `isdeleted` exists on all 17 schemas (`0` soft-deleted merchandises).
   - **Technical Interpretation:** Simplifies `v0.47` significantly — **no historical `NULL` backfill decision is needed**! `v0.47` only needs idempotent column defaults (`DEFAULT TRUE` for `isinvoicible`, `DEFAULT FALSE` for `allownegativstock`) and the composite settings index (`idx_tbl_merchandise_settings_flags`).

3. **EXISTING `allownegativstock = TRUE` FLAG IN `tenant_mansour_construction`:**
   - **Verified Fact:** `tenant_mansour_construction` has `1` active merchandise with `allownegativstock = TRUE` (`42` `FALSE`). All other active tenants (`tenant_socofeb`, `tenant_socobois`, `tenant_tucobois`, etc.) have `0`.
   - **Recommendation:** Prior to Phase B activation (GATE 3), confirm with `tenant_mansour_construction` ops whether that single item is intentionally permitted to go negative.

4. **HIGH-IMPACT D8 FINDING — Cross-Customer Daily Grouped Invoicing Actively Used in `tenant_socobois`:**
   - **Verified Fact:** In `tenant_socobois`, `6` of `7` BL-derived invoices (`10` of `12` links) are cross-customer, `7 / 7` carry `DailyBatchSig` (`isservice = TRUE`), `4 / 7` are multi-BL, and `3` active synthetic `'Règlement Facture Groupée'` payments exist (`public` also has `2` cross-customer multi-BL invoices / `4` links).
   - **Technical Interpretation & Recommendation (D8 & Q1):** **Cross-customer daily grouped invoicing MUST be preserved** (never removed without explicit retirement approval), and the synthetic grouped payment ledger/summary path MUST be properly reconciled in Phases C–E.

5. **HEADER-VS-LINE `DiscountDivergent` CONFIRMED IN LIVE DATA (`7/7` in `tenant_socobois`, `1/1` in `tenant_socofeb`):**
   - **Verified Fact:** `8` of `10` BL-derived invoices across active tenants (`7/7` in `tenant_socobois`, `1/1` in `tenant_socofeb`) trigger `inv_disc > lines_disc + 0.01 OR inv_ht < lines_net_ht - 0.05`.
   - **Technical Interpretation:** Directly confirms live use of grouped-invoice header discounts diverging from line sums — validating the Phase C/D server-side line-proportional `decimal` discount calculation fix in `InvoicingService`.
   - **Recommendation (`WholeDinarProxy = 1` in `tenant_socobois`):** Confirm directly with `socobois` ops prior to GATE 4 (Decision **Q1**) whether they rely on the `isRounded` checkbox.

6. **CLEAN HISTORICAL LINK BASELINE FOR `v0.48`:**
   - **Verified Fact:** `0` legacy inverted relationships (`Parent = BL, Child = Invoice`) exist in any of the 17 schemas; `0` BLs are linked to more than one invoice; every active `isinvoiced = TRUE` BL (`17` total: `12` `socobois`, `4` `public`, `1` `socofeb`) matches canonical link counts 1:1.
   - **Technical Interpretation:** Phase C's `v0.48` backfill (`isinvoiced = TRUE → invoicing_status = 2, quantity_invoiced = quantity`) will execute cleanly with zero ambiguous multi-invoice historical BLs. (Retaining defensive read support for inverted rows in `AccountService` / `DeleteSoft` remains good practice with zero extra risk.)

7. **DIRECT CUSTOMER INVOICES CONFIRMED ACTIVE (`tenant_socobois`, `tenant_socofeb`, `tenant_tucobois`):**
   - **Verified Fact:** `tenant_tucobois` has `3` direct customer invoices (`0` BLs); `tenant_socobois` has `2` direct customer invoices (`9` total − `7` BL-derived); `tenant_socofeb` has `1` direct customer invoice (`2` total − `1` BL-derived).
   - **Technical Interpretation:** Confirms Phase C's **D4** enforcement (rejecting `IsInvoicible = false` on Direct Customer Invoices) touches live production workflows — reinforcing the mandatory pre-Phase C cleanup of `tenant_socofeb` and `tenant_tucobois` `isinvoicible = FALSE` items via Phase A.

---

## 11. Confirmation of Zero Production Modifications

Explicitly verified and confirmed:
- [x] **Zero** `INSERT`, `UPDATE`, `DELETE`, `UPSERT`, `TRUNCATE`, `ALTER`, `CREATE`, `DROP`, `GRANT`, `REVOKE`, or migration statements were executed.
- [x] Every PostgreSQL transaction enforced `SET default_transaction_read_only = on` + `BEGIN TRANSACTION READ ONLY` + verified `SHOW transaction_read_only = on` + `ROLLBACK`.
- [x] **Zero** merchandise flags (`isinvoicible`, `allownegativstock`) or document relationships were modified or normalized.
- [x] **Zero** production containers were restarted, rebuilt, recreated, or reconfigured; zero Docker Compose, network, firewall, or Restic backup changes occurred.
- [x] **Zero** staging containers, volumes, networks, or databases were provisioned (Option B deferred until GATE 6).
- [x] **Zero** application source files, migrations, dependencies, or Git history were modified.
- [x] **Zero** credentials, connection strings, customer names, emails, phones, or PII appear in this report.

---

## 12. Execution Timestamps and Command Exit Statuses

| Step | Command / Scope | Start UTC | End UTC | Exit Code |
| :---: | :--- | :---: | :---: | :---: |
| **0** | Independent Target Verification (`sudo -n docker ps` + safe `docker inspect` on `8cdff3364501_wood-app-postgres`) | `2026-12-08T09:46:16Z` | `2026-12-08T09:46:21Z` | **`0`** |
| **Tx1** | Read-Only Initial Schema & Target Inventory (`wood-app-db`, `ROLLBACK`) | `2026-12-08T09:46:33Z` | `2026-12-08T09:46:33Z` | **`0`** |
| **Tx2** | Read-Only **D1** Historical Merchandise Audit (Revision 1.4 L710–800, `ROLLBACK`) | `2026-12-08T09:46:48Z` | `2026-12-08T09:46:48Z` | **`0`** |
| **Tx3** | Read-Only **D8** Grouped Invoicing Usage Audit (Revision 1.4 L818–1033, `ROLLBACK`) | `2026-12-08T09:47:12Z` | `2026-12-08T09:47:13Z` | **`0`** |
| **Tx4** | Read-Only Approved Companion Metrics & Registry Coverage (`ROLLBACK`) | `2026-12-08T09:47:39Z` | `2026-12-08T09:47:40Z` | **`0`** |

---

## 13. Final GATE 1 Verdict

**`GATE 1 = PASS`**

- **D1:** **PASS** (`17 / 17` schemas complete, `0` skipped, `0` `NULL` values, critical `tenant_socofeb` `184/278` `isinvoicible = FALSE` distribution identified without mutation).
- **D8:** **PASS** (`8 / 8` eligible schemas complete, `0` skipped, `0` inverted links, active cross-customer daily grouped invoicing & synthetic payments verified in `tenant_socobois`).
- **Companion Metrics:** **PASS** (`17 / 17` schemas complete, `0` BLs linked to >1 invoice, `0` activity across all `9` inactive tenants, 1:1 registry-to-PostgreSQL match).
- **Next Safe Gate:** Proceed to **GATE 2 — Phase A Implementation Approval** (review Settings → Stock tab spec, Admin-only D9 enforcement, `DocumentController.Update` non-clobber rule, and simplified `v0.47` DDL with zero `NULL` backfill required; remember **B6 Vitest** must be operational before Phase A frontend testing / GATE 3).

---

*End of GATE 1 Read-Only Audit Report — Phase A has NOT been started. Awaiting explicit GATE 2 / Phase A authorization.*
