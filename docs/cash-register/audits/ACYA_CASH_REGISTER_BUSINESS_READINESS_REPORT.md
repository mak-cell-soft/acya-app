# Élancé ERP – Cash Register Waves 1–4: Business Readiness, Accounting & Permission Report

**Document:** `ACYA_CASH_REGISTER_BUSINESS_READINESS_REPORT.md`  
**Audit Timestamp (UTC):** `2026-12-17T14:36:28Z`  
**Release:** Branch `release/security-stock-timeline-2026-12` | Commit `89d253a9653ab4ebf3b5c036a12e8409e7c80935` (`89d253a9`)  
**Production Status:** **STRICTLY UNTOUCHED** (Read-Only Audit Only)

---

## 1. Executive Summary

Technical engineering, automated testing (664/664 backend + 7/7 PostgreSQL 15 + 3/3 Vitest + 0 TS errors), dedicated staging validation (**GO — 11/11 live checks passed**), and production database preflight are **100% READY**.

Before production deployment is authorized, two **business governance decisions** must be completed:
1. **Accounting Sign-Off (`QwertyCaisseAccount`):** All 17 schemas currently have `0` configured `QwertyCaisseAccount` mappings. Priority tenants with existing manual cash movements (**SOCOBOIS**, **SOCOFEB**, and `public`) require accountant-approved account codes if they use Qwerty `caisse` exports.
2. **POS Cashier Permission Approvals:** 14 active non-Admin users across 5 schemas currently have `HasCaisseKey = false`. Business/Admin approval is required to determine which POS cashiers should receive standard `Caisse` permissions (`canRead`, `canRemiseCentrale`, `canDepenseDivers`, `canViewExpenseHistory`) immediately after cutover. Sensitive permissions remain `false` by default for all non-Admin users.

**Final Verdict:** **`BLOCKED — ACCOUNTING VALIDATION REQUIRED` & `BLOCKED — PERMISSION DECISIONS REQUIRED`** *(Technical Readiness: READY; awaiting business sign-off on accounting codes, cashier permissions, and explicit production deployment authorization).*

---

## 2. Qwerty Accounting Worksheet (All 17 Production Schemas)

### Exact Backend Lookup Logic (Verified)
- Table: `{schema}.tbl_appvariable`
- Filter: `nature = 'QwertyCaisseAccount' AND isactive = true AND COALESCE(isdeleted, false) = false`
- Key/Value: `name` = movement `Reason` (`DEPENSE_DIVERS`, `REMISE_CENTRALE`, `APPROVISIONNEMENT`, `SOLDE_INITIAL`, `AUTRE`), `valuetext` = accountant-validated account code.
- Reversal entries (`ANNULATION`, `REMISE_CENTRALE_ANNULATION`, `APPROVISIONNEMENT_CENTRALE_ANNULATION`) automatically reuse the original movement's account code and invert debit/credit.

### Tenant-by-Tenant Accounting Configuration Matrix

| # | Schema | Enterprise | Total / Manual Caisse Mvts | Active Qwerty Usage Confirmed? | Current Mapping Count | Missing Movement Types (5) | Accountant Validation Status | Configuration Readiness |
| :---: | :--- | :--- | :---: | :--- | :---: | :--- | :--- | :--- |
| 1 | **`tenant_socobois`** | **SOCOBOIS** | **26 / 3** | *Not established in DB* (has manual `REMISE_CENTRALE`) | **0** | `DEPENSE_DIVERS`, `REMISE_CENTRALE`, `APPROVISIONNEMENT`, `SOLDE_INITIAL`, `AUTRE` | Pending Accountant | **Required if Qwerty used** |
| 2 | **`tenant_socofeb`** | **SOCOFEB** | **5 / 1** | *Not established in DB* (has manual `REMISE_CENTRALE`) | **0** | All 5 | Pending Accountant | **Required if Qwerty used** |
| 3 | **`public`** | `public` | **6 / 3** | *Not established in DB* (has `REMISE_CENTRALE` & `DEPENSE_DIVERS`) | **0** | All 5 | Pending Accountant | **Required if Qwerty used** |
| 4 | `tenant_tucobois` | TUCOBOIS | 2 / 0 | *Not established in DB* (payment-linked cash only so far) | **0** | All 5 | Pending Confirmation | Needed before manual exports |
| 5 | `tenant_echo_sound` | Echo Sound | 0 / 0 | *Not established in DB* | **0** | All 5 | Pending Confirmation | On-demand before Qwerty use |
| 6 | `tenant_fleur_de_printemps` | Fleur de Printemps | 0 / 0 | *Not established in DB* | **0** | All 5 | Pending Confirmation | On-demand before Qwerty use |
| 7 | `tenant_inky_pinky` | INKY PINKY | 0 / 0 | *Not established in DB* | **0** | All 5 | Pending Confirmation | On-demand before Qwerty use |
| 8 | `tenant_mansour_construction` | Mansour Construction | 0 / 0 | *Not established in DB* | **0** | All 5 | Pending Confirmation | On-demand before Qwerty use |
| 9 | `tenant_oise_btp` | OISE BTP | 0 / 0 | *Not established in DB* | **0** | All 5 | Pending Confirmation | On-demand before Qwerty use |
| 10 | `tenant_oxylab` | OXYLAB | 0 / 0 | *Not established in DB* | **0** | All 5 | Pending Confirmation | On-demand before Qwerty use |
| 11 | `tenant_piqbit` | piqbit | 0 / 0 | *Not established in DB* | **0** | All 5 | Pending Confirmation | On-demand before Qwerty use |
| 12 | `tenant_rs_auto_service` | RS Auto Service | 0 / 0 | *Not established in DB* | **0** | All 5 | Pending Confirmation | On-demand before Qwerty use |
| 13 | `tenant_sheg` | SHEG | 0 / 0 | *Not established in DB* | **0** | All 5 | Pending Confirmation | On-demand before Qwerty use |
| 14 | `tenant_sotubois` | sotubois | 0 / 0 | *Not established in DB* | **0** | All 5 | Pending Confirmation | On-demand before Qwerty use |
| 15 | `tenant_ttv` | TTV | 0 / 0 | *Not established in DB* | **0** | All 5 | Pending Confirmation | On-demand before Qwerty use |
| 16 | `tenant_wellness_medical` | Wellness Medical | 0 / 0 | *Not established in DB* | **0** | All 5 | Pending Confirmation | On-demand before Qwerty use |
| 17 | `tenant_zaiemtex` | zaiemtex | 0 / 0 | *Not established in DB* | **0** | All 5 | Pending Confirmation | On-demand before Qwerty use |

*Forwardable blank accountant worksheet created at [`ACYA_CASH_REGISTER_ACCOUNTANT_APPROVAL_TEMPLATE.md`](file:///home/ubuntu/acya-app/docs/cash-register/audits/ACYA_CASH_REGISTER_ACCOUNTANT_APPROVAL_TEMPLATE.md).*

---

## 3. POS Cashier Permission Approval Matrix (All 14 Active Non-Admin Users)

**Policy:**
- **Standard permissions** (`canRead`, `canRemiseCentrale`, `canDepenseDivers`, `canViewExpenseHistory`): Proposed **only** for active POS (`isForSale = true`) billing/cashier users (`InvoiceAgent` with `SalesCanAdd = true`); all other users remain read-only or `false` unless explicitly approved.
- **Sensitive permissions** (`canApprovisionner`, `canInitSolde`, `canAutreEntree`, `canReverse`): Strictly **`false` for all 14 non-Admin users** unless a separate documented business justification and explicit Admin approval are provided.

| Tenant | User | POS Site | Permission | Current Value | Proposed Value | Business Approval |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: |
| **`tenant_socobois`** | `#3` Mouna NASRI (`InvoiceAgent`, 60) | **Charguia I** (POS) | `canRead`, `canRemiseCentrale`, `canDepenseDivers`, `canViewExpenseHistory` | `false` *(no key)* | **`true`** *(standard POS cashier)* | `[ ] Approved / [ ] Denied` |
| `tenant_socobois` | `#3` Mouna NASRI (`InvoiceAgent`, 60) | Charguia I (POS) | `canApprovisionner`, `canInitSolde`, `canAutreEntree`, `canReverse` | `false` | **`false`** *(Admin only)* | `[ ] Confirmed false` |
| `tenant_socobois` | `#2` Leila OUELI (`StoreManager`, 70) | El Omrane III *(Depot)* | All Standard & Sensitive Caisse Permissions | `false` | **`false`** *(non-POS depot)* | `[ ] Confirmed false` |
| **`tenant_socofeb`** | `#2` Boutheina NASRI (`InvoiceAgent`, 60) | **Cité El Ghazela** (POS) | `canRead`, `canRemiseCentrale`, `canDepenseDivers`, `canViewExpenseHistory` | `false` *(no key)* | **`true`** *(standard POS cashier)* | `[ ] Approved / [ ] Denied` |
| `tenant_socofeb` | `#2` Boutheina NASRI (`InvoiceAgent`, 60) | Cité El Ghazela (POS) | `canApprovisionner`, `canInitSolde`, `canAutreEntree`, `canReverse` | `false` | **`false`** *(Admin only)* | `[ ] Confirmed false` |
| **`tenant_socofeb`** | `#7` Jouda KHELIFA (`InvoiceAgent`, 60) | **Sidi Amor** (POS) | `canRead`, `canRemiseCentrale`, `canDepenseDivers`, `canViewExpenseHistory` | `false` *(no key)* | **`true`** *(standard POS cashier)* | `[ ] Approved / [ ] Denied` |
| `tenant_socofeb` | `#7` Jouda KHELIFA (`InvoiceAgent`, 60) | Sidi Amor (POS) | `canApprovisionner`, `canInitSolde`, `canAutreEntree`, `canReverse` | `false` | **`false`** *(Admin only)* | `[ ] Confirmed false` |
| `tenant_socofeb` | `#5` Hassen FEIDI (`User`, 30) | Cité El Ghazela (POS) | Standard (`canRead` only) / Sensitive (`false`) | `false` | `canRead: true`, others `false` | `[ ] Approved / [ ] Adjust` |
| `tenant_socofeb` | `#6` Nadra COMPTABLE (`User`, 30) | Cité El Ghazela (POS) | `canRead`, `canViewExpenseHistory` / Sensitive (`false`) | `false` *(legacy read)* | `canRead: true`, `canViewExpenseHistory: true`, writes `false` | `[ ] Approved / [ ] Adjust` |
| `tenant_socofeb` | `#8` Lamine LOUATI (`Seller`, 50) | Sidi Amor (POS) | Standard (`canRead` only) / Sensitive (`false`) | `false` *(legacy read)* | `canRead: true`, writes `false` | `[ ] Approved / [ ] Adjust` |
| `tenant_socofeb` | `#9` Monôom SOLTANI (`Seller`, 50) | Sidi Amor (POS) | Standard (`canRead` only) / Sensitive (`false`) | `false` *(legacy read)* | `canRead: true`, writes `false` | `[ ] Approved / [ ] Adjust` |
| `tenant_socofeb` | `#3` Afef DELLA (`StoreManager`, 70) | Raoued Plage *(Depot)* | All Standard & Sensitive Caisse Permissions | `false` | **`false`** *(non-POS depot)* | `[ ] Confirmed false` |
| **`tenant_tucobois`** | `#2` Abdou OUERGHI (`InvoiceAgent`, 60) | **Borj Louzir** (POS) | `canRead`, `canRemiseCentrale`, `canDepenseDivers`, `canViewExpenseHistory` | `false` *(no key)* | **`true`** *(standard POS cashier)* | `[ ] Approved / [ ] Denied` |
| `tenant_tucobois` | `#2` Abdou OUERGHI (`InvoiceAgent`, 60) | Borj Louzir (POS) | `canApprovisionner`, `canInitSolde`, `canAutreEntree`, `canReverse` | `false` | **`false`** *(Admin only)* | `[ ] Confirmed false` |
| **`public`** | `#5` Jouda KHELIFA (`InvoiceAgent`, 60) | **Sidi Amor** (POS) | `canRead`, `canRemiseCentrale`, `canDepenseDivers`, `canViewExpenseHistory` | `false` *(no key)* | **`true`** *(if `public` active)* | `[ ] Approved / [ ] Denied` |
| **`public`** | `#7` Boutheina NASRI (`InvoiceAgent`, 60) | **Cité El Ghazela** (POS) | `canRead`, `canRemiseCentrale`, `canDepenseDivers`, `canViewExpenseHistory` | `false` *(no key)* | **`true`** *(if `public` active)* | `[ ] Approved / [ ] Denied` |
| `public` | `#6` Afef DELLA (`StoreManager`, 70) | Raoued Plage *(Depot)* | All Standard & Sensitive Caisse Permissions | `false` | **`false`** *(non-POS depot)* | `[ ] Confirmed false` |
| `tenant_mansour_construction` | `#2` Ala TOUBENE (`Conductor`, 40) | Bureau Ariana Soghra (POS) | All Standard & Sensitive Caisse Permissions | `false` | **`false`** *(no caisse usage)* | `[ ] Confirmed false` |

---

## 4. Operational Impact Assessment (Deploying Before Qwerty Codes Are Configured)

| Area | Impact if Deployed While `QwertyCaisseAccount` = 0 | Behavior |
| :--- | :--- | :--- |
| **Core Cash Register Operations** (`APPROVISIONNEMENT`, `REMISE_CENTRALE`, `DEPENSE_DIVERS`, `SOLDE_INITIAL`, `AUTRE`, Reversals, Balances, Expense History, *Bordereau d'envoi*) | **ZERO IMPACT — 100% OPERATIONAL** | Works immediately for Admin/SuperAdmin and permitted cashiers. |
| **Customer Cash Payments & Recoveries / Supplier Cash Payments / Bank Deposits** | **ZERO IMPACT — 100% OPERATIONAL** | Unchanged automatic integration. |
| **Qwerty Export — Sales (`vente`), Purchases (`achat`), Bank (`banque`), Withholding Tax (`rs`)** | **ZERO IMPACT — 100% OPERATIONAL** | Completely unaffected by `QwertyCaisseAccount`. |
| **Qwerty Export — Payment-Linked Cash Movements (`ENCAISSEMENT`, `RECOUVREMENT`, `REGLEMENT_FOURNISSEUR`)** | **ZERO IMPACT — 100% OPERATIONAL** | Exported directly via Customer/Supplier tier codes (`CLxxx`/`FRxxx`). |
| **Qwerty Export — Manual Cash Movements (`REMISE_CENTRALE`, `DEPENSE_DIVERS`, `APPROVISIONNEMENT`, `SOLDE_INITIAL`, `AUTRE`, Reversals)** | **INTENTIONALLY FAILS CLOSED (`HTTP 400`)** | Returns clear validation error naming the missing `QwertyCaisseAccount` key; never invents or silently assigns `532000`. |
| **Non-Admin POS Cashiers with `ExplicitPerms = true` (`HasCaisseKey = false`)** | **BLOCKED ON MANUAL CAISSE ACTIONS (`403`) UNTIL GRANTED** | Admins retain full access immediately; non-Admin POS cashiers (e.g., `tenant_socobois` `#3` Mouna NASRI) need their approved `caisse` flags enabled right after cutover. |

---

## 5. Technical Readiness Checklist (All Verified)

- [x] Immutable release commit `89d253a9653ab4ebf3b5c036a12e8409e7c80935` verified on `release/security-stock-timeline-2026-12` and pushed to `origin`.
- [x] Dedicated isolated staging environment provisioned and validated (**GO — 11/11 live checks passed**).
- [x] Backend test suite **664/664 passed** (including **7/7 real PostgreSQL 15 integration tests**).
- [x] Frontend TypeScript **0 errors** and *Bordereau d'envoi* Vitest regression **3/3 passed**.
- [x] Migrations `v0.49`, `v0.50`, `v0.51` verified idempotent across all 17 production schemas (cloned into staging) with `0.000 TND` balance delta and synced to `full_migration.sql`.
- [x] Pre-deployment backup procedure, disk space (65 GiB free vs 101 MB DB), targeted `--no-deps` deploy commands, and backup/restore rollback criteria documented in [`ACYA_CASH_REGISTER_PRODUCTION_PREFLIGHT_REPORT.md`](file:///home/ubuntu/acya-app/docs/cash-register/deployment/ACYA_CASH_REGISTER_PRODUCTION_PREFLIGHT_REPORT.md).

---

## 6. Business Approval Checklist (Pending)

- [ ] **Business Approver:** Sign off on the POS Cashier Permission Matrix (Section 3) for non-Admin users.
- [ ] **Accountant:** Complete and sign [`ACYA_CASH_REGISTER_ACCOUNTANT_APPROVAL_TEMPLATE.md`](file:///home/ubuntu/acya-app/docs/cash-register/audits/ACYA_CASH_REGISTER_ACCOUNTANT_APPROVAL_TEMPLATE.md) for tenants using Qwerty `caisse` exports (or explicitly acknowledge that Qwerty manual cash exports remain fail-closed until codes are delivered).
- [ ] **Business Approver:** Issue explicit production deployment authorization for commit `89d253a9` (scheduling a low-traffic window, pre-deploy backup, `v0.49` → `v0.50` → `v0.51`, targeted `api` + `elance-app-ui` rebuild/restart, and post-deploy balance + permission verification).

---

## 7. Outstanding Blockers

1. **Accounting Validation Blocker:** `0` `QwertyCaisseAccount` mappings configured across all 17 schemas (priority: `tenant_socobois`, `tenant_socofeb`, `public`).
2. **Permission Decision Blocker:** Business approval needed for the 14 non-Admin users (priority POS cashiers: `tenant_socobois` `#3` Mouna NASRI, `tenant_socofeb` `#2` Boutheina NASRI & `#7` Jouda KHELIFA, `tenant_tucobois` `#2` Abdou OUERGHI).
3. **Final Authorization Blocker:** Explicit business approval to execute production cutover.

---

## 8. Final Recommendation

- **Verdict:** **`BLOCKED — ACCOUNTING VALIDATION REQUIRED`** and **`BLOCKED — PERMISSION DECISIONS REQUIRED`** (zero technical blockers).
- **Recommended Path:**
  1. Forward [`ACYA_CASH_REGISTER_ACCOUNTANT_APPROVAL_TEMPLATE.md`](file:///home/ubuntu/acya-app/docs/cash-register/audits/ACYA_CASH_REGISTER_ACCOUNTANT_APPROVAL_TEMPLATE.md) to the accountant to confirm `QwertyCaisseAccount` codes (at minimum for `SOCOBOIS` and `SOCOFEB`).
  2. Approve the POS cashier permission matrix in Section 3 (keeping all 4 sensitive permissions `false`).
  3. Issue explicit production deployment authorization once items 1–2 are decided (note: deployment *can* safely proceed even before Qwerty codes are finalized if the business explicitly accepts that manual Qwerty `caisse` exports remain fail-closed until the accountant delivers the codes).
