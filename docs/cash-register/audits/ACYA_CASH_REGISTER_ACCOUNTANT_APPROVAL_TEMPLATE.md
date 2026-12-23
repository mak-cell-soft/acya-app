# Élancé ERP – Qwerty Cash Register Accounting Mapping Approval Worksheet

**Document:** `ACYA_CASH_REGISTER_ACCOUNTANT_APPROVAL_TEMPLATE.md`  
**Purpose:** Accountant validation of counterpart accounting codes (`ContrePartie`) for manual cash register movements exported to Qwerty (`Nature = 'QwertyCaisseAccount'` in `tbl_appvariable`).  
**Important:** Account code fields are intentionally left blank. **No default or assumed Tunisian SCE codes have been pre-filled.** Each tenant's accountant must specify and approve the exact codes matching that company's chart of accounts.

---

## 1. Tenant Identification

- **Company / Enterprise Name:** `____________________________________________`
- **Tenant Schema / Slug:** `____________________________________________` *(e.g., `socobois` / `tenant_socobois`)*
- **Does this tenant use Qwerty `caisse` accounting exports?** `[ ] Yes` / `[ ] No`
- **Fiscal Year / Exercice:** `________`

---

## 2. Movement Types & Required Accounting Counterpart Codes

> **Notes for Accountant:**
> - Customer cash payments (`ENCAISSEMENT`, `RECOUVREMENT`) and supplier cash payments (`REGLEMENT_FOURNISSEUR`) are automatically mapped to Customer (`CLxxx`) / Supplier (`FRxxx`) counterpart tiers and do **not** require configuration here.
> - **Internal transfers** (`REMISE_CENTRALE`, `APPROVISIONNEMENT`) move cash between a Point of Sale register and Caisse Principale; they must map to an internal transit/transfer account so they do **not** create artificial revenue or expenses.
> - **Reversal entries** (`ANNULATION`, `REMISE_CENTRALE_ANNULATION`, `APPROVISIONNEMENT_CENTRALE_ANNULATION`) automatically reuse the **exact same counterpart account** as the original movement with inverted debit/credit.

| Movement Type (`name`) | Direction | Business Description | Expected Accounting Role | Approved Account Code (`valuetext`) | Accountant Notes |
| :--- | :---: | :--- | :--- | :---: | :--- |
| **`DEPENSE_DIVERS`** | `SORTIE` | Miscellaneous petty-cash expense paid directly from a POS cash register (mandatory expense description recorded). | Operating expense account (Class 6) | `________________` | |
| **`REMISE_CENTRALE`** | `SORTIE` (POS) / Inflow (Central) | Physical cash remittance swept from a Point of Sale register to the company's central vault (Caisse Principale). | Internal cash transfer / transit account | `________________` | |
| **`APPROVISIONNEMENT`** | `SORTIE` (Central) / `ENTREE` (POS) | Physical cash replenishment transferred from Caisse Principale to a Point of Sale cash register (two-legged atomic transfer; central leg `APPROVISIONNEMENT_CENTRALE` inherits this code unless overridden below). | Internal cash transfer / transit account | `________________` | |
| **`APPROVISIONNEMENT_CENTRALE`** *(Optional override)* | `SORTIE` (Central) | Central-vault outflow leg of `APPROVISIONNEMENT` (leave blank to inherit the `APPROVISIONNEMENT` code above). | Internal cash transfer / transit account | `________________` | |
| **`SOLDE_INITIAL`** | `ENTREE` | One-time opening cash float recorded when initializing a new POS cash register. | Opening balance / cash initialization transit account | `________________` | |
| **`AUTRE`** | `ENTREE` | Exceptional, authorized manual cash inflow into a POS register (mandatory justification recorded). | Exceptional inflow / suspense account | `________________` | |

---

## 3. Optional Closed Accounting Period Cutoff (Reversal Protection)

By default, Élancé blocks cash movement reversals for any prior calendar/fiscal year. If you also wish to block reversals on or before a closed monthly period:

- **Closed Accounting Period Cutoff Date (`CaisseClosedBeforeDate`, format `YYYY-MM-DD`):** `____________________` *(Leave blank to use default fiscal-year protection only)*

---

## 4. Accountant Validation & Approval

- **Accountant / Cabinet Name:** `____________________________________________`
- **Validation Date:** `____ / ____ / ________`
- **Approval Status:** `[ ] APPROVED FOR PRODUCTION CONFIGURATION` / `[ ] REVISIONS REQUIRED` / `[ ] QWERTY CAISSE EXPORT NOT USED BY THIS TENANT`
- **Signature / Stamp:**

```text
______________________________________________________
Signature & Cachet du Comptable / Expert-Comptable
```
