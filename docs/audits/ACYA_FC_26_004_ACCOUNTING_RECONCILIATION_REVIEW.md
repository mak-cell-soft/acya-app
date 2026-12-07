# ACYA Élancé ERP — Accounting Reconciliation Review: `FC-26-004` & Payments `#21–#27`

**Review Date:** 2026-12-02  
**Tenant Audited:** `tenant_socobois` (PostgreSQL `8cdff3364501_wood-app-postgres` / `wood-app-db`)  
**Scope:** Forensic READ-ONLY accounting & treasury review of `BL-26-008`, `BL-26-009`, `BL-26-010`, grouped invoice `FC-26-004`, and payment IDs `21–27`.  
**Final Decision:** **`SAFE TO DEPLOY WITH ACCOUNTING WARNING`**

> [!IMPORTANT]
> **Strict Safety Constraints Enforced:**  
> All SQL queries ran inside `BEGIN TRANSACTION READ ONLY; ... COMMIT;` (`SELECT` only). Zero database mutations, zero payment reassignments, zero ledger edits, zero migrations, zero source-code edits, zero Docker rebuilds/restarts, and zero Git operations were performed.

---

## 1. Executive Summary

On `2026-11-16`, within a 23-minute window (`08:50:13`–`09:13:29 UTC`), user `aymen.nefzi` (`Id = 1`) created three Delivery Notes (`BL-26-008`, `BL-26-009`, `BL-26-010`) across **two customers** (`#22` Ahmed MANSOURI and `#24` Operation SARL) totaling **`8,840.000 DT`**, recorded **`5,000.000 DT`** of pre-invoicing cash payments (`#21, #22, #23`), consolidated all three BLs into a grouped invoice **`FC-26-004`** under a **third customer** (`#23` Rami TASTOURI) with an 8% discount (`8,133.800 DT` TTC) and synthetic payment `#24` (`5,000.000 DT`), and then — **1 to 6 minutes after invoicing** — recorded **`3,840.000 DT`** of additional payments (`#25, #26, #27`) directly against the already-invoiced BLs to settle each BL's undiscounted remaining balance (`540 + 750 + 2,550 = 3,840 DT`).

**Key Conclusions:**
1. Synthetic payment **`#24` (`5,000.000 DT`)** represents **strictly and exclusively** the three pre-invoicing cash payments (`#21 + #22 + #23`). It has **no** caisse movement, **no** bank deposit, and **no** ledger credit on Customer `#23`.
2. Payments **`#25, #26, #27` (`3,840.000 DT`)** are **fully traced** into Caisse (`#11`: `540 DT`), Bank Deposit Bordereau (`BORD-261116-867`: Traites `#15` `750 DT` and `#16` `2,550 DT`), and the original BL customers' account ledgers (`#22` and `#24`, zeroing out their BL debits).
3. **Database evidence alone CANNOT establish whether `#25, #26, #27` were commercially intended to settle `FC-26-004` (`8,133.800 DT`, Customer `#23`) or to settle the underlying undiscounted BLs (`8,840.000 DT`, Customers `#22/#24`).** Summing `#21–#23` + `#25–#27` yields **`8,840.000 DT`**, which **exceeds `FC-26-004` by `706.200 DT`**. All three payments are therefore explicitly marked as **REQUIRING ACCOUNTING APPROVAL**.
4. **Two overdue `PENDING` Traites (`#15` & `#16`, `3,300.000 DT`, due `2026-11-20` — 12 days past due)** were deposited in `BORD-261116-867` on `2026-11-16` but have **no** bank clearance (`tbl_bank_transaction`) or bounce confirmation yet.
5. `DocumentPaymentSummaryService` **intentionally excludes `#25, #26, #27` from `FC-26-004`'s paid total** (displaying `5,000 / 8,133.800 DT` — `Partiellement Payé`) while exposing each BL's `direct_paid` separately. This is **100% consistent with conservative accounting principles** (zero double-counting, zero fabricated cross-customer allocations) and is **safe to deploy with an accounting warning**.

---

## 2. Production Evidence & Read-Only SQL Results

### 2.1 Documents & Relationships (`tbl_document`, `tbl_document_document_relationship`, `tbl_document_merchandise`)

| Doc ID | Type | Doc Number | Counterpart | Updated / Created (UTC) | Net HT (DT) | Discount (DT) | TVA (DT) | Timbre | Total TTC (DT) | `isinvoiced` | `billingstatus` | `docstatus` |
| :---: | :---: | :--- | :--- | :--- | ---: | ---: | ---: | :---: | ---: | :---: | :---: | :---: |
| **21** | `5` (BL) | `BL-26-008` | `#22` Ahmed MANSOURI | `2026-11-16 08:50:13` | 3,823.530 | 0.000 | 726.470 | — | **4,550.000** | `true` | `2` (Billed) | `3` (Created) |
| **22** | `5` (BL) | `BL-26-009` | `#24` Operation SARL | `2026-11-16 08:51:09` | 2,731.093 | 0.000 | 518.907 | — | **3,250.000** | `true` | `2` (Billed) | `3` (Created) |
| **23** | `5` (BL) | `BL-26-010` | `#24` Operation SARL | `2026-11-16 08:53:06` | 873.950 | 0.001 | 166.050 | — | **1,040.000** | `true` | `2` (Billed) | `3` (Created) |
| **24** | `6` (INV) | `FC-26-004` | `#23` Rami TASTOURI | `2026-11-16 09:06:26` | 6,834.287 | **594.287** | 1,298.513 | `1.000` (`taxeid=6`) | **8,133.800** | `false` | `3` (Partial) | `12` (Validated) |

- **Relationships (`tbl_document_document_relationship`):** `(24 → 21)`, `(24 → 22)`, `(24 → 23)` — Batch invoice direction (`Parent = FC-26-004`, `Children = BL-26-008, BL-26-009, BL-26-010`).
- **Merchandise Reconciliation (`tbl_document_merchandise`):**
  - Sum of 5 lines across BLs `21 + 22 + 23` = `7,428.573 HT + 1,411.427 TVA = 8,840.000 DT TTC`.
  - Cloned 5 lines on `FC-26-004` (`id=24`) have `sum_ht = 7,428.573` (`sum_ttc = 8,840.001`), while the invoice header applied a **`594.287 DT` (8%) global discount** (`7,428.573 - 594.287 = 6,834.286 HT`, `+ 19% TVA 1,298.513`, `+ 1.000 Timbre` = **`8,133.800 DT`**).
  - **Net Variance between BL Sum and Invoice Total:** `8,840.000 - 8,133.800 = +706.200 DT`.

### 2.2 Complete Payment History (`tbl_payments`, IDs `21–27`)

| Pay ID | Doc ID | Doc Number | Customer ID & Name | Payment Date | Created At (UTC) | Amount (DT) | Method | Created By | Notes | `isdeleted` |
| :---: | :---: | :--- | :--- | :--- | :--- | ---: | :--- | :--- | :--- | :---: |
| **21** | 23 | `BL-26-010` | `#24` Operation SARL | `2026-11-16` | `08:53:22.514` | **500.000** | `ESPECE` | `aymen.nefzi` | *(empty)* | `false` |
| **22** | 22 | `BL-26-009` | `#24` Operation SARL | `2026-11-16` | `08:53:48.149` | **2,500.000** | `ESPECE` | `aymen.nefzi` | *(empty)* | `false` |
| **23** | 21 | `BL-26-008` | `#22` Ahmed MANSOURI | `2026-11-16` | `08:53:58.167` | **2,000.000** | `ESPECE` | `aymen.nefzi` | *(empty)* | `false` |
| **24** | 24 | `FC-26-004` | `#23` Rami TASTOURI | `2026-11-16 09:06:28` | `09:06:26.037` | **5,000.000** | `Règlement Facture Groupée` | *(NULL — auto)* | `Règlement automatique facture groupée FC-26-004` | `false` |
| **25** | 23 | `BL-26-010` | `#24` Operation SARL | `2026-11-16` | `09:07:23.908` | **540.000** | `ESPECE` | `aymen.nefzi` | *(empty)* | `false` |
| **26** | 22 | `BL-26-009` | `#24` Operation SARL | `2026-11-16` | `09:12:04.615` | **750.000** | `TRAITE` | `aymen.nefzi` | *(empty)* | `false` |
| **27** | 21 | `BL-26-008` | `#22` Ahmed MANSOURI | `2026-11-16` | `09:12:34.871` | **2,550.000** | `TRAITE` | `aymen.nefzi` | *(empty)* | `false` |

### 2.3 Payment Instruments (`tbl_payment_instrument`)

| Inst ID | Pay ID | Type | Number | Bank | Owner | Issue Date | Due Date | Status | `ispaidatbank` | `paidatbankdate` |
| :---: | :---: | :---: | :--- | :--- | :--- | :--- | :--- | :---: | :---: | :---: |
| **15** | **26** | `TRAITE` | `56998` | `Amen Bank` | `Operation SARL` | `2026-11-16` | **`2026-11-20`** *(12d overdue)* | **`PENDING`** | `false` | `NULL` |
| **16** | **27** | `TRAITE` | `44875` | `ATB` | `Ahmed MANSOURI` | `2026-11-16` | **`2026-11-20`** *(12d overdue)* | **`PENDING`** | `false` | `NULL` |

---

## 3. Complete Millisecond Payment & Treasury Timeline (`2026-11-16`)

Reconstructed directly from `AuditLogs` (`Id 361–434`), `tbl_payments`, `tbl_caisse_movements`, `tbl_bank_deposits`, and `tbl_account_ledger`:

| Time (UTC) | Actor | Event | DB Artifacts Created / Updated |
| :--- | :--- | :--- | :--- |
| `08:50:13` | `Aymen NEFZI` | Created `BL-26-008` (`#21`, Customer `#22`, `4,550 DT`) | `tbl_document #21`, `tbl_account_ledger #57` (later replaced by `#65` → `#72`) |
| `08:51:09` | `Aymen NEFZI` | Created `BL-26-009` (`#22`, Customer `#24`, `3,250 DT`) | `tbl_document #22`, `tbl_account_ledger #58` (later replaced by `#63` → `#70`) |
| `08:53:06` | `Aymen NEFZI` | Created `BL-26-010` (`#23`, Customer `#24`, `1,040 DT`) | `tbl_document #23`, `tbl_account_ledger #59` (later replaced by `#61` → `#68`) |
| `08:53:22` | `Aymen NEFZI` | Recorded **Payment `#21`** (`500 DT` ESPECE on `BL-26-010`) | `tbl_payments #21`, `tbl_caisse_movements #7` (`+500`), `tbl_account_ledger #60` (`#24` Cr `500`) |
| `08:53:48` | `Aymen NEFZI` | Recorded **Payment `#22`** (`2,500 DT` ESPECE on `BL-26-009`) | `tbl_payments #22`, `tbl_caisse_movements #8` (`+2,500`), `tbl_account_ledger #62` (`#24` Cr `2,500`) |
| `08:53:58` | `Aymen NEFZI` | Recorded **Payment `#23`** (`2,000 DT` ESPECE on `BL-26-008`) | `tbl_payments #23`, `tbl_caisse_movements #9` (`+2,000`), `tbl_account_ledger #64` (`#22` Cr `2,000`) |
| `08:54:56` | `Aymen NEFZI` | Cash bank deposit (`BORD-261116-866`, `9,000 DT` ESPECE) | `tbl_caisse_movements #10`, `tbl_bank_deposits #13` *(general cash deposit)* |
| `09:06:26` | `Aymen NEFZI` | Created grouped invoice **`FC-26-004`** (`#24`, Customer `#23`, `8,133.800 DT`) from BLs `21, 22, 23` | `tbl_document #24`, relationships `24→{21,22,23}`, **`tbl_payments #24`** (`5,000 DT` synthetic), `tbl_account_ledger #66` (`#23` Dr `8,133.800`). BLs `21, 22, 23` set to `isinvoiced=t, billingstatus=2`. |
| **`09:07:23`** | `Aymen NEFZI` | Recorded **Payment `#25`** (`540 DT` ESPECE on `BL-26-010`) *(57s after `FC-26-004`)* | `tbl_payments #25`, **`tbl_caisse_movements #11` (`+540`)**, `tbl_account_ledger #67` (`#24` Cr `540`) + `#68` (`#24` Dr `1,040`) |
| **`09:12:04`** | `Aymen NEFZI` | Recorded **Payment `#26`** (`750 DT` TRAITE on `BL-26-009`) *(5m38s after `FC-26-004`)* | `tbl_payments #26`, **`tbl_payment_instrument #15` (`56998`, Amen Bank)**, `tbl_account_ledger #69` (`#24` Cr `750`) + `#70` (`#24` Dr `3,250`) |
| **`09:12:34`** | `Aymen NEFZI` | Recorded **Payment `#27`** (`2,550 DT` TRAITE on `BL-26-008`) *(6m08s after `FC-26-004`)* | `tbl_payments #27`, **`tbl_payment_instrument #16` (`44875`, ATB)**, `tbl_account_ledger #71` (`#22` Cr `2,550`) + `#72` (`#22` Dr `4,550`) |
| **`09:13:29`** | `Aymen NEFZI` | Deposited Traites `#15` & `#16` in bordereau **`BORD-261116-867`** | **`tbl_bank_deposits #14`** (`750 DT`, Net `744.050`, Fee `5.950`) & **`#15`** (`2,550 DT`, Net `2,544.050`, Fee `5.950`), `BankId = 1`. No `tbl_bank_transaction` yet. |

---

## 4. Treasury & Account Ledger Traceability

### 4.1 Per-Payment Traceability Matrix

| Pay ID | Amount (DT) | Caisse Movement (`tbl_caisse_movements`) | Bank Deposit (`tbl_bank_deposits`) | Bank Transaction (`tbl_bank_transaction`) | Account Ledger (`tbl_account_ledger`) |
| :---: | ---: | :--- | :--- | :--- | :--- |
| **21** | 500.000 | `#7` (`ENTREE`, `ENCAISSEMENT`, `BL-26-010`) | None (indirectly in cashbox) | None | `#60`: Cust `#24` Cr `500.000` |
| **22** | 2,500.000 | `#8` (`ENTREE`, `ENCAISSEMENT`, `BL-26-009`) | None (indirectly in cashbox) | None | `#62`: Cust `#24` Cr `2,500.000` |
| **23** | 2,000.000 | `#9` (`ENTREE`, `ENCAISSEMENT`, `BL-26-008`) | None (indirectly in cashbox) | None | `#64`: Cust `#22` Cr `2,000.000` |
| **24** | 5,000.000 | **None** *(synthetic)* | **None** *(synthetic)* | **None** | **None** *(synthetic — Cust `#23` has `0` credit!)* |
| **25** | 540.000 | **`#11` (`ENTREE`, `ENCAISSEMENT`, `BL-26-010`)** | None (in cashbox) | None | **`#67`: Cust `#24` Cr `540.000`** |
| **26** | 750.000 | None (`TRAITE`) | **`#14` (`BORD-261116-867`, Inst `#15`, Net `744.050`)** | **None** *(not cleared)* | **`#69`: Cust `#24` Cr `750.000`** |
| **27** | 2,550.000 | None (`TRAITE`) | **`#15` (`BORD-261116-867`, Inst `#16`, Net `2,544.050`)** | **None** *(not cleared)* | **`#71`: Cust `#22` Cr `2,550.000`** |

### 4.2 Customer Account Ledger Impact (`tbl_account_ledger`)

| Customer | Related 2026-11-16 Debits | Related 2026-11-16 Credits | Net 2026-11-16 Ledger Effect | Total Running Ledger Balance (All Time) |
| :--- | :--- | :--- | ---: | ---: |
| **`#22` Ahmed MANSOURI** | `BL-26-008` (`#72`): `4,550.000` | `#23` (`2,000`) + `#27` (`2,550`) = `4,550.000` | **`0.000 DT` (Settled)** | `1,890.000 DT` *(other docs: `BL-26-003/004/012` - `320`)* |
| **`#24` Operation SARL** | `BL-26-009` (`#70`): `3,250.000` + `BL-26-010` (`#68`): `1,040.000` = `4,290.000` | `#21` (`500`) + `#22` (`2,500`) + `#25` (`540`) + `#26` (`750`) = `4,290.000` | **`0.000 DT` (Settled)** | `434.200 DT` *(remaining on `FC-26-001`)* |
| **`#23` Rami TASTOURI** | `FC-26-004` (`#66`): **`8,133.800`** | **`0.000 DT`** *(synthetic `#24` did not post a ledger credit!)* | **`+8,133.800 DT` (Unpaid on Ledger!)** | `8,712.800 DT` *(`FC-26-004` `8,133.800` + `FC-26-005` `579.000`)* |

> [!WARNING]
> **Structural Multi-Customer Ledger Duplication Confirmed:**  
> Because `FC-26-004` was billed to Customer `#23` while the source BLs belonged to Customers `#22` and `#24`, `AccountService.SyncLedgerForInvoiceAsync` preserved the `8,840.000 DT` of BL debits on `#22` and `#24` **and** posted a fresh `8,133.800 DT` invoice debit on `#23` (total debits across the 3 accounts = `16,973.800 DT` for a single `8,840 / 8,133.800 DT` shipment of goods!). Meanwhile, payments `#21–#23` + `#25–#27` (`8,840.000 DT`) cleared `#22` and `#24` to `0.000 DT`, leaving Customer `#23` carrying an `8,133.800 DT` ledger receivable while `FC-26-004` shows `5,000.000 DT` synthetic paid (`3,133.800 DT` remaining).

---

## 5. Confirmed Facts vs. Unverified Assumptions

| Category | Statement | Classification |
| :--- | :--- | :--- |
| **Synthetic Payment `#24`** | `#24` (`5,000 DT`) equals the exact sum of pre-invoicing payments `#21 (500) + #22 (2,500) + #23 (2,000)` created 12 minutes earlier, and has zero caisse/bank/ledger entries. | **CONFIRMED FACT** |
| **Exact Remaining BL Amounts** | `#25 (540)`, `#26 (750)`, and `#27 (2,550)` equal the exact remaining undiscounted balances of `BL-26-010`, `BL-26-009`, and `BL-26-008` respectively (`540 + 750 + 2,550 = 3,840 DT`). | **CONFIRMED FACT** |
| **Full Treasury & Ledger Trace** | `#25` posted to Caisse `#11` and Ledger `#67`; `#26` and `#27` posted to Instruments `#15/#16`, Bank Bordereau `BORD-261116-867` (`#14/#15`), and Ledgers `#69/#71`. | **CONFIRMED FACT** |
| **Overpayment Against `FC-26-004`** | `5,000 + 3,840 = 8,840.000 DT` exceeds `FC-26-004`'s discounted TTC (`8,133.800 DT`) by `706.200 DT`. | **CONFIRMED FACT** |
| **Commercial Intent of `#25, #26, #27`** | Whether `aymen.nefzi` intended `#25, #26, #27` to settle `FC-26-004` (and forgot the 8% discount / wrong customer), OR intended `#22` and `#24` to pay their own BLs independently while `FC-26-004` was an administrative/fiscal grouping for `#23`, OR was testing multi-customer batch invoicing on Socobois. | **UNVERIFIED — REQUIRES ACCOUNTING APPROVAL** |
| **Bank Clearance of Traites `#15/#16`** | Whether `Amen Bank` Traite `#56998` (`750 DT`) and `ATB` Traite `#44875` (`2,550 DT`) deposited in `BORD-261116-867` (due `2026-11-20`) were actually honored or rejected at Bank `#1`. | **UNVERIFIED — REQUIRES TREASURY CONFIRMATION** |

---

## 6. Implications of the Two `PENDING` TRAITE Instruments (`#15` & `#16`)

1. **Overdue Unsettled Exposure (`3,300.000 DT`):** Both Traites matured on **`2026-11-20`** (12 days ago as of `2026-12-02`) yet remain `BankSettlementStatus = 'PENDING'`, `IsPaidAtBank = false`, with **zero** matching rows in `tbl_bank_transaction`.
2. **Active Bordereau Coupling (`BORD-261116-867`):** Both instruments are already linked to active `tbl_bank_deposits` rows (`#14` and `#15`, `BankId = 1`, `FeeWithTax = 5.950 DT` each, `NetAmount = 744.050 + 2,544.050 = 3,288.100 DT`). Notice also a pre-existing Treasury quirk observed in `AuditLogs #431/#432`: creating `BORD-261116-867` updated instruments `#15/#16` without changing `BankSettlementStatus` from `'PENDING'` to `'VERSED'`.
3. **Why Automatic Reassignment Would Be Dangerous:**
   - Reassigning `#26` or `#27` from `BL-26-009`/`BL-26-008` (Customers `#24`/`#22`) to `FC-26-004` (Customer `#23`) would detach the instruments from their legal drawers/owners (`Operation SARL` and `Ahmed MANSOURI`), break Customers `#22/#24`'s settled ledgers, and cause any future `RejectPaymentAsync` bounce reversal to debit the wrong customer or distort `FC-26-004` (especially since `5,000 + 3,840` exceeds `FC-26-004`'s total by `706.200 DT`).
4. **Required Treasury Action (Operational, Outside Code Deploy):** Treasury must verify bank statement status for `BORD-261116-867` and mark Traites `#56998` and `#44875` as cleared (`PAID_AT_BANK` + encaissement bank transaction) or rejected (`BOUNCED`).

---

## 7. Validation of `DocumentPaymentSummaryService` Behavior

| Aspect | Current Phase 1 Behavior | Consistent With Accounting Model? |
| :--- | :--- | :---: |
| **Handling of `#25, #26, #27` on `FC-26-004`** | **Intentionally excluded** from `FC-26-004`'s `effective_paid` (`5,000.000 DT`) and `effective_remaining` (`3,133.800 DT`). Each BL's `payment_summary.direct_paid` still reports its own direct sum (`4,550`, `3,250`, `1,040`) transparently without summing it into `FC-26-004`. | **YES — Strictly Correct** |
| **Double-Counting Prevention** | Prevents summing `8,840 (BL direct) + 5,000 (synthetic #24) = 13,840 DT` against an `8,133.800 DT` invoice. | **YES — Essential** |
| **Cross-Customer Attribution Prevention** | Prevents inventing cross-customer settlements from `#22/#24` onto `#23`'s invoice, and ensures any future `"Régler via FC-26-004"` payment targets Customer `#23` (`linked_invoice.counterpart_id = 23`), not `#22` or `#24`. | **YES — Essential** |
| **Future Prevention** | `EnsureNotInvoicedDeliveryNote` blocks any new direct payments against already-invoiced BLs across `CreateAsync`, `UpdateAsync`, and `CreateRecouvrementPaymentAsync`. | **YES — Permanently Closes Root Cause** |

---

## 8. Recommended Treatment Per Payment (Subject to Accounting Approval)

| Payment ID | Doc / Customer | Amount / Method | Classification | Recommended Accounting Treatment |
| :---: | :--- | ---: | :--- | :--- |
| **`#21, #22, #23`** | `BL-26-010/009/008` (`#24, #22`) | `5,000.000 DT` ESPECE | Pre-invoicing BL payments mirrored in `#24` | **Keep untouched.** Already mirrored in synthetic `#24` (`5,000 DT`) and posted to Caisse `#7/#8/#9` and Ledgers `#60/#62/#64`. |
| **`#24`** | `FC-26-004` (`#23`) | `5,000.000 DT` Synthetic | Auto-generated mirror of `#21+#22+#23` | **REQUIRES ACCOUNTING APPROVAL.** Clarify whether Customer `#23` (`Rami TASTOURI`) owes the remaining `3,133.800 DT`, owes `8,133.800 DT` (ledger balance), or whether `FC-26-004` is an internal/fiscal grouping requiring a ledger adjustment entry on `#23`. |
| **`#25`** | `BL-26-010` (`#24`) | `540.000 DT` ESPECE | Post-invoicing BL cash payment (Caisse `#11`) | **REQUIRES ACCOUNTING APPROVAL.** Do NOT reassign automatically (would exceed `FC-26-004` and unbalance Customer `#24`'s settled ledger). Confirm with `aymen.nefzi` / accounting whether this stays on Customer `#24` or requires a formal accounting adjustment. |
| **`#26`** | `BL-26-009` (`#24`) | `750.000 DT` TRAITE (`#56998`) | Post-invoicing BL traite in `BORD-261116-867` (**`PENDING`, 12d overdue**) | **REQUIRES TREASURY CONFIRMATION + ACCOUNTING APPROVAL.** First confirm bank settlement (`PAID_AT_BANK` vs `BOUNCED`) on `BORD-261116-867`; keep attached to `BL-26-009` / Customer `#24` until settled and accounting decides reconciliation policy. |
| **`#27`** | `BL-26-008` (`#22`) | `2,550.000 DT` TRAITE (`#44875`) | Post-invoicing BL traite in `BORD-261116-867` (**`PENDING`, 12d overdue**) | **REQUIRES TREASURY CONFIRMATION + ACCOUNTING APPROVAL.** First confirm bank settlement (`PAID_AT_BANK` vs `BOUNCED`) on `BORD-261116-867`; keep attached to `BL-26-008` / Customer `#22` until settled and accounting decides reconciliation policy. |

---

## 9. Accounting Risks Summary

1. **Double Ledger Debit Risk (Pre-existing multi-customer invoicing design):** Total debits across `#22`, `#24`, and `#23` (`16,973.800 DT`) duplicate the same underlying `8,840 / 8,133.800 DT` wood shipment because `FC-26-004` was issued to a third customer (`#23`) without clearing `#22/#24`'s BL debits and without posting a ledger credit for `#24`.
2. **Overpayment / Discount Variance (`706.200 DT`):** If `#25, #26, #27` were mechanically moved onto `FC-26-004` alongside `#24`, paid totals (`8,840 DT`) would exceed the discounted invoice (`8,133.800 DT`) by `706.200 DT`.
3. **Unreconciled Overdue Traites (`3,300.000 DT`):** `BORD-261116-867` instruments `#15` and `#16` are 12 days past due without bank clearance confirmation.

---

## 10. Final Decision

### **`SAFE TO DEPLOY WITH ACCOUNTING WARNING`**

**Rationale:**
1. Phase 1 code **does not mutate** any historical payment, ledger entry, caisse movement, bank deposit, or instrument on `tenant_socobois`.
2. `DocumentPaymentSummaryService`'s display on `BL-26-008/009/010` and `FC-26-004` (`Partiellement Payé`, `FC-26-004 (3 BL)`, `5 000,000 DT / 8 133,800 DT`) is **conservative, transparent, and strictly free of double-counting or invented allocations**.
3. Deploying Phase 1 **immediately prevents this exact anomaly from recurring** in the future (`EnsureNotInvoicedDeliveryNote` + Finding #1 invoice `counterpart_id` validation).
4. **Required Accounting Warnings to Communicate Alongside Go-Live:**
   - **Warning 1 (`FC-26-004` & `#25/#26/#27`):** Accounting must formally review the `3,840.000 DT` of historical post-invoicing BL payments (`#25, #26, #27`) and Customer `#23`'s `8,133.800 DT` ledger balance for `FC-26-004`.
   - **Warning 2 (`BORD-261116-867` Overdue Traites):** Treasury must confirm bank clearance or bounce status for Traites `#56998` (`750 DT`) and `#44875` (`2,550 DT`) (due `2026-11-20`).
   - **Warning 3 (`FC-26-003`):** Inform accounting that `FC-26-003` (`1,149.550 DT`, `0 DT` linked payments, previously marked `billingstatus = 2`) will now accurately display as `Non Payé` until linked to a payment.
   - *(Technical Reminder)*: Complete connected frontend build validation (`npm ci && npm run build` / `docker compose build --no-cache elance-app-ui`) before container cutover.

**Stopping here and waiting for your explicit approval before deployment.**
