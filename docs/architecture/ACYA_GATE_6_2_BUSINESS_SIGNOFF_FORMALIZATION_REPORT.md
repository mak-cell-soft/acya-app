# ACYA / Élancé — GATE 6.2 : Rapport de formalisation des décisions métier
## Phase C — Approbation formelle Q1, Q2 et C-03b

**Date :** 2026-12-08  
**Nature du gate :** Documentation uniquement (aucune modification applicative, aucune opération de production, aucun commit/merge/push)  
**Verdict final :** **`BUSINESS DECISIONS FORMALLY RECORDED — READY FOR GATE 7 PREPARATION`**

---

## 1. Baseline Git vérifiée

| Élément | Valeur vérifiée |
| :--- | :--- |
| Branche courante | `feat/phase-c-invoicing-kickoff` |
| `HEAD` (Release Candidate) | `378cdfb784f029fee2e969eb792cf77b15515f54` |
| `main` | `2bcd9c5ae686e18cfbee4de66f567e5605fe57a3` |
| `origin/main` | `2bcd9c5ae686e18cfbee4de66f567e5605fe57a3` |
| Fichiers suivis modifiés (`git diff`) | **0** |

---

## 2. Fichier modifié & rapport créé

- **Unique fichier existant modifié :** [`docs/architecture/ACYA_PHASE_C_BUSINESS_DECISION_SIGNOFF.md`](ACYA_PHASE_C_BUSINESS_DECISION_SIGNOFF.md)
- **Rapport créé :** [`docs/architecture/ACYA_GATE_6_2_BUSINESS_SIGNOFF_FORMALIZATION_REPORT.md`](ACYA_GATE_6_2_BUSINESS_SIGNOFF_FORMALIZATION_REPORT.md) *(ce document)*
- **Runbook, checklist, code backend/frontend, SQL/EF migrations, `package-lock.json` :** **100 % intacts**

---

## 3. Décisions formellement approuvées

| Décision | Sujet | Statut | Business Owner | Date | Source d'approbation |
| :---: | :--- | :---: | :--- | :---: | :--- |
| **Q1** | Retrait définitif de l'arrondi TTC silencieux côté client (`Invoice Header TTC = Sum(Invoice Lines TTC) + Stamp Duty`, précision 3 décimales, futurs ajustements explicites/persistés/visibles, factures historiques non modifiées) | **`APPROVED`** | ACYA Project Owner | `2026-12-08` | Explicit written approval in ChatGPT conversation. |
| **Q2** | Interdiction de la suppression logique d'une facture client ayant des règlements valides et actifs (`HTTP 409`, `INVOICE_HAS_ACTIVE_PAYMENTS`) ; règlements supprimés ou uniquement `BOUNCED` non bloquants | **`APPROVED`** | ACYA Project Owner | `2026-12-08` | Explicit written approval in ChatGPT conversation. |
| **C-03b** | Plafonnement par BL du règlement synthétique inter-clients (`Synthetic Payment = min(Valid BL Payments, TTC Allocated to Invoice)`), plafond global respecté, règlements/grand livre du client propriétaire du BL préservés, reliquat attaché au BL d'origine | **`APPROVED`** | ACYA Project Owner | `2026-12-08` | Explicit written approval in ChatGPT conversation. |

*(La distinction de nomenclature avec les questions Q1/Q2 du Plan Rev 1.5, ainsi que les références techniques et preuves de tests existantes, ont été préservées intactes.)*

---

## 4. Prérequis opérationnels encore ouverts (NON approuvés / NON résolus par ce gate)

L'approbation des trois règles métier ci-dessus **ne vaut pas** autorisation de mise en production (**GATE 7** reste obligatoire) et laisse explicitement ouverts les prérequis opérationnels suivants :

1. **Q2 — Workflow préalable de traitement des règlements (prérequis opérationnel à définir) :**  
   L'approbation porte uniquement sur la règle de blocage et le retour HTTP `409 INVOICE_HAS_ACTIVE_PAYMENTS`. Aucun workflow spécifique d'annulation ou de dissociation de règlement préalable à la suppression d'une facture réglée n'est prétendu implémenté ni validé ; cette procédure métier/opérationnelle reste à définir avant le Go-Live.
2. **C-03b — Traitement opérationnel des reliquats sur BL d'origine (point opérationnel à confirmer) :**  
   Le traitement opérationnel des reliquats de règlement restant attachés au BL d'origine après facturation groupée inter-clients (en particulier avec les opérations `socobois`) reste à confirmer avant le Go-Live, sans procédure inventée.
3. **Q1 — Information des opérations `socobois` :**  
   Confirmer auprès des opérations `socobois` qu'elles sont informées de la disparition de l'arrondi silencieux au dinar.
4. **Prérequis de déploiement GATE 7 :**  
   Désignation du Release Owner, planification de la fenêtre de maintenance et du gel procédural de facturation, fourniture du tenant/comptes UAT autorisés, approbation de la stratégie rollback/forward-fix (Runbook Phase 8), exécution du préflight production (Phase 1) et sauvegardes fraîches Restic + `pg_dump` (Phase 2).

---

## 5. Vérifications effectuées et résultats

| Contrôle | Résultat |
| :--- | :--- |
| Vérification baseline Git (`HEAD`, `main`, `origin/main`) | **PASS** — `feat/phase-c-invoicing-kickoff @ 378cdfb784f029fee2e969eb792cf77b15515f54`, `main == origin/main == 2bcd9c5ae686e18cfbee4de66f567e5605fe57a3` |
| Vérification statuts Q1, Q2, C-03b dans `ACYA_PHASE_C_BUSINESS_DECISION_SIGNOFF.md` | **PASS** — 3/3 marqués `APPROVED`, `PENDING BUSINESS OWNER APPROVAL` absent |
| Distinction décisions approuvées vs. prérequis ouverts | **PASS** — Workflow Q2 et reliquats C-03b explicitement marqués ouverts à définir/confirmer ; Go-Live non autorisé |
| Vérification des liens Markdown | **PASS** — tous les liens vérifiés existants (`0` lien cassé) |
| `git diff --check` | **PASS** — `0` erreur |
| Périmètre des fichiers modifiés (`git status --short`, `git diff`) | **PASS** — seul `ACYA_PHASE_C_BUSINESS_DECISION_SIGNOFF.md` modifié + ce rapport créé ; aucun fichier suivi modifié |
| Aucune opération de production / modification applicative | **CONFIRME** — `0` accès VPS, `0` migration, `0` redémarrage/build conteneur, `0` commit/merge/push |

---

## 6. Verdict final

### **`BUSINESS DECISIONS FORMALLY RECORDED — READY FOR GATE 7 PREPARATION`**
