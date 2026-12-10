# ACYA / Élancé — Phase C : Fiche de décision métier (Business Decision Sign-off)

**Préparé le :** 2026-12-08 (GATE 6.1) · **Mis à jour le :** 2026-12-08 (GATE 6.2 — Approbations métier formalisées)  
**Release candidate :** `feat/phase-c-invoicing-kickoff @ 378cdfb784f029fee2e969eb792cf77b15515f54`  
**Baseline production :** `main == origin/main == 2bcd9c5ae686e18cfbee4de66f567e5605fe57a3`  
**Références :** [GATE 6](ACYA_GATE_6_PRE_DEPLOYMENT_ACCEPTANCE_REPORT.md) · [GATE 5 – Validation PostgreSQL](ACYA_GATE_5_POSTGRESQL_CONCURRENCY_AND_FINANCIAL_VALIDATION.md) · [GATE 5 – Re-vérification](ACYA_GATE_5_REVERIFICATION_REPORT.md) · [Plan Rev 1.5](ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md) · [Architecture Phase C](ACYA_PHASE_C_HIERARCHICAL_INVOICING_ARCHITECTURE.md)

> [!NOTE]
> Les trois décisions métier Phase C ci-dessous (**Q1**, **Q2**, **C-03b**) ont été **formellement approuvées** le **2026-12-08** par **ACYA Project Owner** (*Explicit written approval in ChatGPT conversation*).
> Cette approbation formalise les règles métier et le comportement API/calcul implémenté ; elle **ne vaut pas autorisation de mise en production** (GATE 7 et les prérequis opérationnels identifiés ci-dessous restent obligatoires).

## Récapitulatif

| Décision | Sujet | Statut | Prérequis opérationnel associé |
| :--- | :--- | :---: | :--- |
| **Q1** | Arrondi TTC – retrait de l'arrondi silencieux côté client | **`APPROVED`** | Aucun prérequis bloquant le code (tout futur ajustement commercial nécessitera une évolution dédiée explicite et persistée) |
| **Q2** | Suppression d'une facture ayant des règlements actifs (`HTTP 409`) | **`APPROVED`** | **À définir avant Go-Live :** workflow métier approuvé d'annulation / dissociation des règlements avant suppression |
| **C-03b** | Plafond du règlement synthétique inter-clients | **`APPROVED`** | **À confirmer avant Go-Live :** traitement opérationnel des reliquats de règlement restant attachés au BL d'origine |

> [!NOTE]
> **Collision de nomenclature :** le Plan Rev 1.5 (§ questions ouvertes) utilise déjà « Q1 » pour *« préserver la facturation groupée journalière inter-clients et confirmer la dépendance à `isRounded` avec les opérations `socobois` »* et « Q2 » avec une recommandation d'**HTTP 400** (Option A). Les décisions Q1/Q2 de ce document sont les **formulations Phase C** ; l'écart HTTP 400 → **409** (Q2) est explicitement soumis à approbation ci-dessous.

---

## Q1 — Arrondi TTC

### 1. Règle métier (approuvée)
- **Retirer définitivement l'arrondi TTC silencieux effectué côté client** (ex. arrondi au dinar de `total_net_payable` dans l'ancienne modale de facturation journalière groupée).
- **Garantir l'invariant :** **`Invoice Header TTC = Sum(Invoice Lines TTC) + Stamp Duty`**.
- **Conserver une précision de trois décimales** (millimes tunisiens).
- **Tout futur ajustement commercial devra être explicite, persisté et visible** (ligne HT / remise dédiée visible sur la facture, en base et dans le XML TEJ). Aucun ajustement financier invisible ou calculé uniquement côté client n'est autorisé.
- **Ne pas modifier les factures historiques.**

### 2. Implémentation technique (état au commit `378cdfb`)
- Backend : [`InvoiceCalculationEngine`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoiceCalculationEngine.cs) calcule en `decimal` (`MidpointRounding.AwayFromZero`, 3 décimales) : `headerNetTtc = Round3(netHT + TVA + timbre)`. Les montants soumis par le client sont traités comme estimations non fiables et recalculés par [`InvoicingService`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs).
- Frontend : l'option `isRounded` a été retirée de [`customer-batch-conversion-modal.tsx`](file:///home/ubuntu/acya-app/elance-app.ui/src/components/sales/customer-batch-conversion-modal.tsx) (commentaire « Q1 note » dans le code).
- Test : `MultiRateVatAndGroupedDiscount_HeaderEqualsSumOfLinesPlusStamp` (xUnit) et `invoice-math.vitest.ts` (parité centime/millime FE/BE).
- **Non implémenté :** la ligne d'ajustement HT persistée. Elle relèverait d'une future migration/évolution et nécessiterait une décision séparée.

### 3. Conséquences financières
- Les nouvelles factures groupées journalières ne seront plus arrondies au dinar : le net à payer affiche des millimes (ex. `1 191,000 DT`, pas `1 191 DT` arrondi par le client).
- Les écarts de quelques millimes qui étaient absorbés par l'arrondi client **ne sont plus masqués** ; les règlements doivent couvrir le montant exact pour qu'une facture passe à *Billed*.
- Les factures historiques déjà arrondies (GATE 1 : `WholeDinarProxy = 1` dans `tenant_socobois`) **ne sont pas modifiées**.
- Bénéfice : cohérence fiscale/TEJ (`En-tête = Σ lignes + timbre`) et réconciliation grand livre exacte.

### 4. Point d'attention opérationnel
- Confirmer auprès des opérations `socobois` qu'elles sont informées de la disparition de l'arrondi silencieux au dinar (1 facture historique `WholeDinarProxy` relevée au GATE 1, non modifiée).

### 5. Statut d'approbation
| Champ | Valeur |
| :--- | :--- |
| Statut | **`APPROVED`** |
| Business Owner | ACYA Project Owner |
| Approval date | `2026-12-08` |
| Approval source | Explicit written approval in ChatGPT conversation. |

---

## Q2 — Suppression d'une facture ayant des règlements actifs

### 1. Règle métier (approuvée)
- **Interdire la suppression logique d'une facture client ayant des règlements valides et actifs.**
- **Retourner HTTP `409`** avec le code d'erreur **`INVOICE_HAS_ACTIVE_PAYMENTS`**.
- **Les règlements supprimés (`isdeleted = true`) ou uniquement `BOUNCED` ne bloquent pas la suppression** ; le comportement de reversement déjà testé s'applique (allocations restaurées, statut du BL et débit du BL au grand livre).
- **Le traitement préalable des règlements doit suivre un workflow métier approuvé** avant toute suppression.

### 2. Implémentation technique
- [`InvoicingService.ReverseInvoiceAllocationsAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs) (~L1165-1182) : charge les `Payments` non supprimés de la facture ; bloque si l'un d'eux est valide (`!IsBouncedPayment` — `PaymentInstrument.BankSettlementStatus != "BOUNCED"` — et `Amount > 0.001`).
- [`DocumentController.DeleteSoft`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/DocumentController.cs) propage le `409` ; l'opération s'exécute dans une transaction avec verrouillage déterministe `ORDER BY id FOR UPDATE` des BL concernés (F5-05).
- Preuves : GATE 5 §4.4 (PostgreSQL 15) — règlement valide de `200 DT` ⇒ `409` ; règlement supprimé + chèque `BOUNCED` ⇒ `200 OK`, BL restauré (ledger `714,000 → 1 190,000 DT`). xUnit : `DeleteSoft_PaidInvoiceReturns409_UnpaidPartialInvoiceRestoresBlStatusAndLedger`.

### 3. Conséquences financières
- Aucune suppression ne peut orpheliner un règlement ni créer un écart caisse/chèque/grand livre.
- Pour corriger une facture réglée, l'utilisateur devra d'abord traiter le règlement (workflow à définir côté exploitation) ou émettre un avoir.
- Charge de support attendue : les utilisateurs habitués à supprimer une facture réglée recevront un message de refus (en français : « Suppression impossible : cette facture possède un ou plusieurs règlements actifs… »).

### 4. Écart par rapport au Plan Rev 1.5 & Prérequis opérationnel ouvert
- **Écart HTTP approuvé :** le Plan Rev 1.5 (question Q2) recommandait l'Option A avec **HTTP 400** ; l'implémentation Phase C retourne **HTTP `409`** (`INVOICE_HAS_ACTIVE_PAYMENTS`), formellement approuvé par cette décision.
- **Prérequis opérationnel restant à définir (NON couvert par cette approbation) :** l'approbation porte strictement sur la règle de blocage et le retour HTTP `409`. Aucun workflow dédié d'annulation ou de dissociation de règlement n'est actuellement implémenté ni validé spécifiquement pour ce cas ; la procédure métier/opérationnelle préalable à appliquer par les utilisateurs avant suppression d'une facture réglée **reste à définir avant le Go-Live** (voir Runbook Phase 0.9).

### 5. Statut d'approbation
| Champ | Valeur |
| :--- | :--- |
| Statut | **`APPROVED`** |
| Portée approuvée | Règle de blocage + HTTP `409` (`INVOICE_HAS_ACTIVE_PAYMENTS`) + comportement supprimé/`BOUNCED` (workflow préalable de traitement des règlements = **prérequis opérationnel ouvert**) |
| Business Owner | ACYA Project Owner |
| Approval date | `2026-12-08` |
| Approval source | Explicit written approval in ChatGPT conversation. |

---

## C-03b — Plafond du règlement synthétique inter-clients

### 1. Règle métier (approuvée)
- Lors d'une facture groupée **inter-clients** (`allowCrossCustomer = true`), pour chaque BL :
  **`Synthetic Payment = min(Valid BL Payments, TTC Allocated to Invoice)`**.
- **Préserver les règlements du client propriétaire du BL.**
- **Préserver ses écritures de grand livre.**
- **Ne jamais transférer un montant supérieur à la part réellement facturée.**
- **Respecter également le plafond global de la facture groupée** (`net à payer de la facture − montants déjà transférés (même client)`).
- **Le reliquat non alloué reste attaché au BL d'origine.**

### 2. Implémentation technique
- [`InvoicingService.CreateCustomerInvoiceFromBlsAsync`](file:///home/ubuntu/acya-app/wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/InvoicingService.cs) (~L1050-1115) : `cappedContribution = Math.Min(validPaidOnBl, allocatedTtcOnBl)` pour chaque BL d'un autre client ; `crossCustomerSynthetic = Min(Σ, max(0, netPayable − sameCustomerTransferred))` ; création d'un `Payment` (`PaymentMethod = "Règlement Facture Groupée"`) rattaché à la facture et au client facturé.
- Même client : décision **D7** — transfert des règlements du BL uniquement pour une conversion **single-BL à 100 %** sans exclusion ni allocation antérieure.
- Grand livre : `AccountService.SyncBlLedgerRemainderAsync` / `ResyncAllLedgerAsync` conservent le débit du BL d'origine.
- Preuves : GATE 5 (PG15) `synthAmt = 1190` sur un BL réglé à `2 380 DT`, variance live vs resync `0,000 DT` ; xUnit `CrossCustomerDailyGroupedInvoice_DecisionC03b_CapsSyntheticPaymentAndPreservesOriginalBlLedger`.

### 3. Conséquences financières
- Le client d'origine conserve son règlement et son débit BL ; le client facturé reçoit uniquement un crédit synthétique égal à la part réellement facturée.
- Un BL partiellement facturé ou mixte (lignes non facturables exclues) ne peut plus sur-créditer le client de la facture groupée.
- Écart potentiel d'exploitation : le solde de règlement non alloué reste attaché au BL d'origine (à solder lors de la facturation du reliquat).

### 4. Impact spécifique sur la facturation groupée journalière & Prérequis opérationnel ouvert
- Fonctionnalité **active en production** : GATE 1 a relevé dans `tenant_socobois` `6/7` factures issues de BL inter-clients et `3` règlements synthétiques « Règlement Facture Groupée » (plus `public` : `2/2`).
- Comportement historique (sans plafond) potentiellement différent : les nouvelles factures peuvent avoir un règlement synthétique **inférieur** à l'ancien comportement lorsque des lignes non facturables sont exclues ou que le BL est partiellement facturé.
- Les 3 règlements synthétiques et factures historiques **ne sont pas modifiés** par la migration.
- **Point opérationnel à confirmer avant Go-Live (NON couvert par une procédure automatisée) :** le traitement opérationnel des reliquats de règlement restant attachés au BL d'origine après facturation groupée inter-clients (en particulier avec les opérations `socobois`) **reste à confirmer avant le Go-Live**.

### 5. Statut d'approbation
| Champ | Valeur |
| :--- | :--- |
| Statut | **`APPROVED`** |
| Portée approuvée | Formule de plafonnement `min(Valid BL Payments, TTC Allocated to Invoice)` + plafond global + préservation des règlements/grand livre du client d'origine (traitement opérationnel des reliquats = **point à confirmer avant Go-Live**) |
| Business Owner | ACYA Project Owner |
| Approval date | `2026-12-08` |
| Approval source | Explicit written approval in ChatGPT conversation. |

---

## Décisions déjà approuvées dans le Plan Rev 1.5 (pour mémoire, non modifiées ici)

| Décision | Contenu | Source |
| :--- | :--- | :--- |
| D4 | Flux facture fournisseur isolé (non affecté par `IsInvoicible` ni le plafond journalier client) | Plan Rev 1.5 |
| D6 | Lignes `TransportFee` sélectionnables et facturables | Plan Rev 1.5 |
| D7 | Transfert des règlements BL uniquement pour une facturation complète à 100 % en une fois (même client) | Plan Rev 1.5 |

## Anomalies documentaires relevées (non bloquantes, sans modification dans ce gate)
- [`ACYA_PHASE_C_HIERARCHICAL_INVOICING_ARCHITECTURE.md`](ACYA_PHASE_C_HIERARCHICAL_INVOICING_ARCHITECTURE.md) §2.2 : l'exemple JSON indique `"type": 2` pour `invoiceDoc` ; dans le code, `DocumentTypes.customerInvoice = 6` (`2 = supplierReceipt`).
- Les rapports GATE 5 citent des noms de tests inexistants (voir GATE 6 §3.3, E-1).
