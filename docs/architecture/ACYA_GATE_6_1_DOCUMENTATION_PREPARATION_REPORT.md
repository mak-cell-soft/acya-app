# ACYA / Élancé — GATE 6.1 : Rapport de préparation documentaire
## Validation métier & Runbook de déploiement production (Phase C)

**Date :** 2026-12-08  
**Nature du gate :** Préparation documentaire et opérationnelle uniquement (strictement lecture seule sur le code et la production)  
**Verdict final :** **`DOCUMENTATION COMPLETE — READY FOR BUSINESS SIGN-OFF`**

---

## 1. Exact Git Baseline

| Élément | Valeur vérifiée |
| :--- | :--- |
| Branche courante | `feat/phase-c-invoicing-kickoff` |
| `HEAD` (release candidate code) | `378cdfb784f029fee2e969eb792cf77b15515f54` |
| `main` | `2bcd9c5ae686e18cfbee4de66f567e5605fe57a3` |
| `origin/main` | `2bcd9c5ae686e18cfbee4de66f567e5605fe57a3` |
| Fichiers applicatifs modifiés | **0** (aucune modification de code, SQL, migration ou `package-lock.json`) |
| Opérations Git (commit / merge / push) | **0** (strictement interdites dans ce gate) |
| Accès / modification production | **0** (aucune commande exécutée contre la production) |

---

## 2. Documents créés

1. **[`docs/architecture/ACYA_PHASE_C_BUSINESS_DECISION_SIGNOFF.md`](ACYA_PHASE_C_BUSINESS_DECISION_SIGNOFF.md)**  
   Fiche formelle de décision métier pour **Q1** (retrait définitif de l'arrondi TTC silencieux côté client), **Q2** (blocage HTTP `409 INVOICE_HAS_ACTIVE_PAYMENTS` à la suppression d'une facture réglée + comportement BOUNCED/supprimé) et **C-03b** (plafonnement du règlement synthétique inter-clients à `min(BL_valid_paid, BL_allocated_invoiced_TTC)`). Chaque décision détaille la règle métier, l'implémentation technique exacte, les conséquences financières et l'impact opérationnel, et porte explicitement le statut **`PENDING BUSINESS OWNER APPROVAL`** sans nom, signature ni date inventés.
2. **[`docs/infrastructure/ACYA_PHASE_C_PRODUCTION_DEPLOYMENT_RUNBOOK.md`](../infrastructure/ACYA_PHASE_C_PRODUCTION_DEPLOYMENT_RUNBOOK.md)**  
   Runbook opérationnel complet couvrant les **Phases 0 à 9** (Autorisation, Préflight lecture seule 17 schémas, Sauvegarde Restic + `pg_dump` + répétition isolée Phase 2B, Migration autoritaire SQL `v0.48` avant API avec contrainte `tenant_oxylab`/`tenant_sotubois`, Déploiement ciblé API puis UI, Matrice UAT authentifiée T01–T13, Réconciliation financière en lecture seule `0,000 DT`, Surveillance & escalade SEV-1/2/3, Arbre de décision Rollback vs. Forward-fix avant/après la 1re facture Phase C, et Clôture). Toutes les commandes sont classées par niveau de risque (🟢 lecture seule, 🟠 écriture locale, 🔴 production, ⛔ interdit) et paramétrées par placeholders.
3. **[`docs/architecture/ACYA_PHASE_C_RELEASE_READINESS_CHECKLIST.md`](ACYA_PHASE_C_RELEASE_READINESS_CHECKLIST.md)**  
   Checklist complète couvrant les 10 domaines requis (Validation métier, Git, Migration `v0.48`, Préflight, Sauvegardes, Fenêtre de maintenance, UAT, Autorisation de déploiement, Rollback, Surveillance) avec statuts explicites (`APPROVED`, `VERIFIED`, `PENDING`, `BLOCKED`, `NOT APPLICABLE`) — aucun item marqué `VERIFIED` sans preuve d'exécution réelle.
4. **[`docs/architecture/ACYA_GATE_6_1_DOCUMENTATION_PREPARATION_REPORT.md`](ACYA_GATE_6_1_DOCUMENTATION_PREPARATION_REPORT.md)** *(ce rapport)*.

---

## 3. Décisions métier en attente d'approbation

Toutes les décisions ci-dessous restent au statut **`PENDING BUSINESS OWNER APPROVAL`** :

| Décision | Résumé de la proposition | Points d'attention pour le Business Owner |
| :---: | :--- | :--- |
| **Q1** | Retrait définitif de l'arrondi TTC silencieux côté client (`Header = Sum(Lines) + Stamp`) ; tout arrondi futur devra être une ligne HT/remise explicite et persistée. | Confirmer avec les opérations `socobois` l'absence de dépendance à la case `isRounded` (1 facture historique `WholeDinarProxy` en GATE 1). |
| **Q2** | Refus de suppression logique d'une facture ayant un règlement actif valide (`HTTP 409 INVOICE_HAS_ACTIVE_PAYMENTS`) ; les règlements supprimés ou uniquement `BOUNCED` permettent la suppression/réversion testée. | Confirmer l'acceptation du code **HTTP 409** (vs `400` dans le Plan Rev 1.5) et définir le workflow métier d'annulation/dissociation d'un règlement avant suppression. |
| **C-03b** | Plafonnement du règlement synthétique « Règlement Facture Groupée » inter-clients à `min(BL_valid_paid, BL_allocated_invoiced_TTC)` tout en préservant intacts les paiements et le grand livre du client d'origine. | Confirmer avec `socobois` (seul tenant actif utilisant la facturation groupée inter-clients) la gestion du reliquat de paiement restant sur le BL d'origine. |

*(Les décisions **D4**, **D6** et **D7** sont déjà approuvées dans le Plan Rev 1.5 et vérifiées.)*

---

## 4. Procédures opérationnelles préparées & vérifications effectuées

- **Validation SQL réelle (sur conteneur PostgreSQL 15 jetable isolé, détruit immédiatement après test) :** les **20 blocs SQL** du runbook ont été extraits et exécutés avec `default_transaction_read_only=on` et `ON_ERROR_STOP=1` sur des schémas multi-tenants pré- et post-`v0.48`. Un défaut réel sur la requête de liens canoniques (`r.id` inexistant sur `tbl_document_document_relationship`) a été détecté et corrigé avant finalisation.
- **Validation syntaxique Shell :** les **45 blocs bash** du runbook ont été vérifiés par `bash -n` (`0` erreur).
- **Hygiène & liens :** `git diff --check` validé, liens relatifs entre les quatre documents et les rapports sources vérifiés, aucun secret ni identifiant inventé, aucun fichier suivi modifié.

---

## 5. Bloqueurs restants avant mise en production

1. **Signature écrite du Business Owner** sur **Q1**, **Q2** (incluant HTTP 409 et workflow de traitement de règlement) et **C-03b** (+ confirmation opérationnelle `socobois`).
2. **Désignation du Release Owner** (`<RELEASE_OWNER>`), approbation de la stratégie de rollback/forward-fix (Phase 8) et **autorisation formelle de mise en production (GATE 7)**.
3. **Planification de la fenêtre de maintenance** et communication du **gel procédural** de la facturation client.
4. **Fourniture d'un tenant et de comptes UAT autorisés** (`<UAT_TENANT_SLUG>`, Admin + utilisateur standard) et accord sur la permanence des données `UAT-PHASEC-*`.
5. **Exécution (lors de la fenêtre autorisée)** du préflight production (Phase 1), des sauvegardes fraîches Restic + `pg_dump` (Phase 2) et, recommandé, de la répétition `v0.48` sur copie isolée (Phase 2B).

---

## 6. Statut final de préparation

### **`DOCUMENTATION COMPLETE — READY FOR BUSINESS SIGN-OFF`**

L'ensemble de la documentation de décision métier, du runbook de déploiement/rollback et de la checklist de release est complet, vérifié et prêt pour présentation au Business Owner et au Release Owner. **Aucun code modifié, aucun accès production, aucun commit/merge/push effectué.**
