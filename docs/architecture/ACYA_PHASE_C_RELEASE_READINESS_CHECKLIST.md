# ACYA / Élancé — Phase C : Checklist de préparation à la mise en production
## Release Readiness Checklist (Facturation hiérarchique et partielle)

**Date de préparation :** 2026-12-08 (GATE 6.1)  
**Release candidate (code) :** `feat/phase-c-invoicing-kickoff @ 378cdfb784f029fee2e969eb792cf77b15515f54`  
**Baseline production (inchangée) :** `main == origin/main == 2bcd9c5ae686e18cfbee4de66f567e5605fe57a3`  
**Migration autoritaire :** `wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql` (SHA-256 : `a3fc92159c4768cfaf1a5a7e5e6bab864f351a6d04076df82b3507584cbff26d`)  
**Documents liés :** [Fiche de décision métier](ACYA_PHASE_C_BUSINESS_DECISION_SIGNOFF.md) · [Runbook de déploiement production](../infrastructure/ACYA_PHASE_C_PRODUCTION_DEPLOYMENT_RUNBOOK.md) · [Rapport GATE 6](ACYA_GATE_6_PRE_DEPLOYMENT_ACCEPTANCE_REPORT.md) · [Rapport GATE 5 Re-vérification](ACYA_GATE_5_REVERIFICATION_REPORT.md)

### Légende des statuts autorisés
- **`APPROVED`** : Approuvé formellement par écrit par l'autorité compétente.
- **`VERIFIED`** : Exécuté et prouvé par une preuve vérifiable (ne jamais cocher sans preuve d'exécution).
- **`PENDING`** : En attente d'action, de décision ou d'exécution.
- **`BLOCKED`** : Bloqué par un prérequis non satisfait.
- **`NOT APPLICABLE`** : Non applicable à cette release (justifié).

---

## 1. Validation métier (Business Sign-off)

| ID | Contrôle | Propriétaire | Preuve / Référence | Statut |
| :-: | :--- | :--- | :--- | :---: |
| B-01 | Décision **Q1** : retrait définitif de l'arrondi TTC silencieux côté client (`Header = Sum(Lines) + Stamp`) | Business Owner | [Fiche de décision §Q1](ACYA_PHASE_C_BUSINESS_DECISION_SIGNOFF.md) — en attente de signature | **PENDING** |
| B-02 | Décision **Q2** : blocage HTTP `409 INVOICE_HAS_ACTIVE_PAYMENTS` à la suppression logique d'une facture réglée (écart 400→409 validé) + workflow d'annulation/dissociation de règlement défini | Business Owner | [Fiche de décision §Q2](ACYA_PHASE_C_BUSINESS_DECISION_SIGNOFF.md) — en attente de signature | **PENDING** |
| B-03 | Décision **C-03b** : plafonnement du règlement synthétique inter-clients à `min(BL_valid_paid, BL_allocated_invoiced_TTC)` + impact confirmé avec les opérations `socobois` | Business Owner | [Fiche de décision §C-03b](ACYA_PHASE_C_BUSINESS_DECISION_SIGNOFF.md) — en attente de signature | **PENDING** |
| B-04 | Décisions **D4** (flux fournisseur isolé), **D6** (`TransportFee` facturable), **D7** (transfert de règlement uniquement sur BL complet 100 % même client) | Produit / Architecte | Approuvées dans le [Plan Rev 1.5](ACYA_MERCHANDISE_INVOICING_IMPLEMENTATION_PLAN.md) ; vérifiées en GATE 5 & GATE 6 | **APPROVED** |

---

## 2. Préparation Git & Qualité du code

| ID | Contrôle | Propriétaire | Preuve / Référence | Statut |
| :-: | :--- | :--- | :--- | :---: |
| G-01 | Commit de release code exact vérifié : `feat/phase-c-invoicing-kickoff @ 378cdfb784f029fee2e969eb792cf77b15515f54` | Tech Lead | `git rev-parse HEAD` vérifié en GATE 6 & GATE 6.1 | **VERIFIED** |
| G-02 | Baseline production intacte : `main == origin/main == 2bcd9c5ae686e18cfbee4de66f567e5605fe57a3`, fusion fast-forward possible | Tech Lead | `git merge-base --is-ancestor` vérifié en GATE 6 & GATE 6.1 | **VERIFIED** |
| G-03 | Tous les constats GATE 5 (`F5-01` à `F5-06`) résolus et vérifiés sur le code source au commit `378cdfb7` | Auditeur indépendant | [Rapport GATE 5 Re-vérification](ACYA_GATE_5_REVERIFICATION_REPORT.md) & [Rapport GATE 6 §3.1](ACYA_GATE_6_PRE_DEPLOYMENT_ACCEPTANCE_REPORT.md) | **VERIFIED** |
| G-04 | Suites automatisées au vert : Backend xUnit `509/509` (reproduit en GATE 6), Frontend Vitest `29/29`, `tsc` 0 erreur, ESLint 0 erreur/warning, Docker builder Next.js `54/54` pages, `package-lock.json` intact | CI / Tech Lead | [Rapport GATE 6 §6](ACYA_GATE_6_PRE_DEPLOYMENT_ACCEPTANCE_REPORT.md) | **VERIFIED** |
| G-05 | Fusion fast-forward `main` et `git push origin main` | Release Owner | Runbook Phase 4.1 — interdit tant que Phase 0 / GATE 7 non approuvés | **BLOCKED** |

---

## 3. Préparation de la migration `v0.48`

| ID | Contrôle | Propriétaire | Preuve / Référence | Statut |
| :-: | :--- | :--- | :--- | :---: |
| M-01 | Script SQL autoritaire [`01_partial_merchandise_invoicing.sql`](../../wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql) vérifié : additif, idempotent, sans DDL destructif, SHA-256 `a3fc92159c4768cfaf1a5a7e5e6bab864f351a6d04076df82b3507584cbff26d` | DBA / Tech Lead | GATE 5 (PG15 runs #1, #2, Probe C) & GATE 6 §4 | **VERIFIED** |
| M-02 | Parité SQL ↔ migration EF Core [`20261208150000_AddPartialMerchandiseInvoicingFoundation.cs`](../../wood-app.api/src/ms.webapp.api.acya.infrastructure/Migrations/20261208150000_AddPartialMerchandiseInvoicingFoundation.cs) ↔ snapshot ↔ `full_migration.sql` | Tech Lead | GATE 6 §4 | **VERIFIED** |
| M-03 | Contrainte `tenant_oxylab` / `tenant_sotubois` (historique EF `20260831170000` défaillant) documentée : SQL `v0.48` obligatoire **avant** redémarrage API ; EF `Down()` interdit | Opérations | [Runbook Phase 3](../infrastructure/ACYA_PHASE_C_PRODUCTION_DEPLOYMENT_RUNBOOK.md) | **VERIFIED** |
| M-04 | Répétition `v0.48` (2 exécutions + vérifications 3.5) sur copie isolée du dump de production (Runbook Phase 2B) | Opérations | À exécuter (ou dérogation écrite du Release Owner) | **PENDING** |
| M-05 | Exécution `v0.48` sur les 17 schémas de production + preuve d'idempotence + contrôle schéma par schéma | Opérations | Runbook Phase 3.2–3.5 — bloqué par Phase 0 / Phase 1 / Phase 2 | **BLOCKED** |

---

## 4. Préflight production en lecture seule

| ID | Contrôle | Propriétaire | Preuve / Référence | Statut |
| :-: | :--- | :--- | :--- | :---: |
| P-01 | Requêtes SQL lecture seule (`default_transaction_read_only=on`) et commandes shell du runbook validées syntaxiquement (20 blocs SQL testés sur PG15 jetable, 45 blocs bash validés par `bash -n`) | Opérations | Vérifié en GATE 6.1 (conteneur jetable détruit) | **VERIFIED** |
| P-02 | Exécution du préflight production (Phase 1.1–1.12) : santé PostgreSQL, exactement 17 schémas, 8 tables requises, absence d'objets Phase C, comptages BL de référence, `suspicious_bl = 0`, instantané T0 des volumes/soldes, ressources disque/RAM | Opérations | Runbook Phase 1 — non exécuté (GATE 6.1 sans accès production) | **PENDING** |

---

## 5. Sauvegardes (Backups)

| ID | Contrôle | Propriétaire | Preuve / Référence | Statut |
| :-: | :--- | :--- | :--- | :---: |
| S-01 | Procédure de sauvegarde Restic + `pg_dump -Fc` + SHA-256 + `pg_restore --list` documentée dans le runbook | Opérations | [Runbook Phase 2](../infrastructure/ACYA_PHASE_C_PRODUCTION_DEPLOYMENT_RUNBOOK.md) | **VERIFIED** |
| S-02 | Instantané Restic frais post-gel (`acya-backup-runner.service`) exécuté et vérifié (`status: "verified"`, 16 tenants) ; `<SNAPSHOT_ID>` consigné | Opérations | Runbook Phase 2.1 | **PENDING** |
| S-03 | Dump PostgreSQL complet (`pg_dump -Fc`) créé (`0600`), SHA-256 vérifié, `pg_restore --list` validé (17/17 schémas) ; `<DUMP_PATH>` et `<DUMP_SHA256>` consignés | Opérations | Runbook Phase 2.3 | **PENDING** |
| S-04 | Tags d'images Docker pré-Phase C (`acya-app-api:pre-phase-c-<DATE>`, `acya-elance-app-ui:pre-phase-c-<DATE>`) créés ; images de rollback antérieures préservées | Opérations | Runbook Phase 4.2 | **PENDING** |

---

## 6. Fenêtre de maintenance & Gel

| ID | Contrôle | Propriétaire | Preuve / Référence | Statut |
| :-: | :--- | :--- | :--- | :---: |
| W-01 | Fenêtre de maintenance planifiée (`<DEBUT_UTC>` → `<FIN_UTC>`) et préavis envoyé aux tenants actifs | Release Owner | Runbook Phase 0.5 | **PENDING** |
| W-02 | Gel procédural de la facturation client communiqué et confirmé (aucun interrupteur applicatif de gel dans le code) | Release Owner / Support | Runbook Phase 0.6 | **PENDING** |

---

## 7. Identifiants & Tenant UAT

| ID | Contrôle | Propriétaire | Preuve / Référence | Statut |
| :-: | :--- | :--- | :--- | :---: |
| U-01 | Tenant UAT dédié `<UAT_TENANT_SLUG>` et comptes autorisés (`<UAT_ADMIN_USER>`, `<UAT_STANDARD_USER>`) fournis par le propriétaire du tenant (jamais extraits/forgés) | Propriétaire tenant / Release Owner | Runbook Phase 0.7 & Phase 5.0 | **PENDING** |
| U-02 | Acceptation du caractère permanent des données UAT `UAT-PHASEC-*` créées en production | Business Owner | Runbook Phase 0.7 | **PENDING** |
| U-03 | Exécution complète de la matrice UAT T01–T13 et validation de la réconciliation financière (`0,000 DT` hors UAT, R1–R9 à 0) | Release Owner / Opérations | Runbook Phases 5 & 6 | **BLOCKED** |

---

## 8. Autorisation de déploiement

| ID | Contrôle | Propriétaire | Preuve / Référence | Statut |
| :-: | :--- | :--- | :--- | :---: |
| D-01 | Release Owner désigné (`<RELEASE_OWNER>`) | Direction / Produit | Runbook Phase 0.4 | **PENDING** |
| D-02 | Autorisation formelle de mise en production (**GATE 7 du plan**) délivrée après clôture de B-01..B-03, W-01..W-02, U-01..U-02 | Release Owner | Conditionnée par tous les prérequis ci-dessus | **BLOCKED** |
| D-03 | Modification du code applicatif ou des dépendances (`package-lock.json`) dans ce gate | — | Aucune modification effectuée (GATE 6.1 documentation uniquement) | **NOT APPLICABLE** |

---

## 9. Autorisation & Préparation Rollback

| ID | Contrôle | Propriétaire | Preuve / Référence | Statut |
| :-: | :--- | :--- | :--- | :---: |
| R-01 | Arbre de décision rollback / forward-fix documenté (avant vs. après la 1re facture Phase C ; interdiction de EF `Down()`, suppression manuelle d'allocations, édition manuelle du grand livre) | Architecte / Opérations | [Runbook Phase 8](../infrastructure/ACYA_PHASE_C_PRODUCTION_DEPLOYMENT_RUNBOOK.md) | **VERIFIED** |
| R-02 | Approbation explicite par le Release Owner et le Business Owner de la stratégie de rollback (en particulier : gel + forward-fix après la 1re facture Phase C ; restauration complète uniquement sous décision explicite de perte de données) | Release Owner + Business Owner | Runbook Phase 8 | **PENDING** |

---

## 10. Surveillance & Passation (Monitoring Handover)

| ID | Contrôle | Propriétaire | Preuve / Référence | Statut |
| :-: | :--- | :--- | :--- | :---: |
| O-01 | Fenêtres d'observation (T0→T+30m, T+4h, T+24h, J+1→J+7), commandes de surveillance et critères d'escalade SEV-1/SEV-2/SEV-3 documentés | Opérations | [Runbook Phase 7](../infrastructure/ACYA_PHASE_C_PRODUCTION_DEPLOYMENT_RUNBOOK.md) | **VERIFIED** |
| O-02 | Opérateur d'astreinte `<OPERATEUR>` désigné et canaux d'escalade confirmés | Opérations | Runbook Phase 9.4 | **PENDING** |
| O-03 | Passation post-déploiement effectuée et rapport de déploiement final rédigé | Release Owner / Opérations | Runbook Phase 9.7 | **BLOCKED** |

---

## Synthèse de la checklist

- **`APPROVED` :** 1 (B-04 : D4, D6, D7)
- **`VERIFIED` :** 11 (G-01..G-04, M-01..M-03, P-01, S-01, R-01, O-01)
- **`PENDING` :** 13 (B-01..B-03, M-04, P-02, S-02..S-04, W-01..W-02, U-01..U-02, D-01, R-02, O-02 — dont B-01..B-03 bloquants pour l'autorisation)
- **`BLOCKED` :** 5 (G-05, M-05, U-03, D-02, O-03 — tous conditionnés par l'autorisation métier et GATE 7)
- **`NOT APPLICABLE` :** 1 (D-03)

**État global : `BLOQUÉ — EN ATTENTE DE VALIDATION MÉTIER (Q1, Q2, C-03b) ET D'AUTORISATION DE DÉPLOIEMENT (GATE 7)`.**
