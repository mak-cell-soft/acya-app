# CARTOGRAPHIE DES FONCTIONNALITÉS — MODULE ATELIER & PRODUCTION

> **Règle d'or pour la vidéo promotionnelle :** Seules les fonctionnalités au statut **`IMPLEMENTED`** sont autorisées dans le scénario vidéo. Les fonctionnalités **`PARTIAL`** ne peuvent être mentionnées que sur leur périmètre réellement opérationnel. Les fonctionnalités **`NOT IMPLEMENTED`** sont strictement exclues du script.

---

## 1. MATRICE COMPLÈTE PAR DOMAINE

| Domaine | Fonctionnalité | Description métier | Automatique / Manuel | Niveau d'implémentation |
|---|---|---|---|---|
| **Ordres de Fabrication** | Création d'OF multi-étapes | Créer un ordre avec référence, dépôt, quantité cible, dates prévues, intitulé, étapes et matières initiales (`CreateProductionModal`). | Manuel (référence auto-suggérée `OF-YYYYMMDD-XXX`) | `IMPLEMENTED` |
| **Ordres de Fabrication** | Recherche et filtrage par statut | Rechercher par référence/description/notes et filtrer par statut (*Tous, Planifiés, En cours, Terminés, Validés, Annulés*). | Manuel | `IMPLEMENTED` |
| **Ordres de Fabrication** | Cycle de vie complet des statuts | Gestion des transitions `Planifié` → `En cours` → `Terminé` → `Validé` / `Annulé` avec badges visuels dédiés. | Mixte (auto sur achèvement étapes + manuel sur Start/Validate/Cancel) | `IMPLEMENTED` |
| **Ordres de Fabrication** | Démarrage d'un OF | Passage en `En cours`, enregistrement date réelle de début et démarrage automatique de la 1ʳᵉ étape. | Automatique (sur clic « Démarrer ») | `IMPLEMENTED` |
| **Ordres de Fabrication** | Changement de dépôt source | Modifier le site/dépôt rattaché à un OF non finalisé depuis `OverviewTab` ou `MaterialsTab`. | Manuel | `IMPLEMENTED` |
| **Ordres de Fabrication** | Modification complète d'un OF | L'API `PUT /api/Production/{id}` supporte la modification des dates, description, notes et quantité prévue, mais l'UI n'expose que le changement de dépôt. | Manuel | `PARTIAL` |
| **Ordres de Fabrication** | Validation atomique d'un OF | Contrôle de stock préalable + déduction des matières + entrée des produits sortants + finalisation des coûts dans une transaction SQL unique. | Automatique (sur confirmation utilisateur) | `IMPLEMENTED` |
| **Ordres de Fabrication** | Annulation avec inversion de stock | Annuler un OF en cours sans impact stock, ou annuler un OF déjà validé avec **restauration atomique** des matières et retrait des produits finis. | Automatique (sur confirmation utilisateur) | `IMPLEMENTED` |
| **Ordres de Fabrication** | Suppression sécurisée (Admin) | Soft-delete réservé aux Admins, bloqué si l'OF est `Validé` ou s'il contient des pointages ouvriers (protection intégrité stock & paie). | Manuel + Garde-fous automatiques | `IMPLEMENTED` |
| **Ordres de Fabrication** | Association à un Client ou Chantier | Rattachement direct d'un OF à une commande client, un client ou un projet chantier. | — | `NOT IMPLEMENTED` |
| **Étapes de Fabrication** | Chaîne de transformation multi-étapes | Découpage d'un OF en étapes numérotées (ex. Découpe, Rabotage, Assemblage, Finition) ajoutables, éditables et supprimables. | Manuel | `IMPLEMENTED` |
| **Étapes de Fabrication** | Édition des paramètres d'étape | Modifier nom, instructions, quantité prévue en sortie, lot semi-fini sortant, forfait MO manuel et autres frais (`EditStepModal`). | Manuel | `IMPLEMENTED` |
| **Étapes de Fabrication** | Réordonnancement dynamique des étapes | Glisser-déposer ou modification de `StepNumber` dans l'interface pour réorganiser l'ordre des étapes. | — | `NOT IMPLEMENTED` |
| **Étapes de Fabrication** | Création de lot/produit sortant à la volée | Créer un nouveau lot semi-fini ou produit fini dans le catalogue directement depuis une étape (`QuickMerchandiseModal`). | Manuel (référence auto-suggérée `LOT-FAB-XXX`) | `IMPLEMENTED` |
| **Étapes de Fabrication** | Finalisation d'étape avec réel vs prévu | Saisir les quantités réelles consommées, la quantité réelle produite et les frais réels à la clôture d'une étape (`CompleteStepModal`). | Manuel (pré-remplissage auto du prévu) | `IMPLEMENTED` |
| **Étapes de Fabrication** | Transition auto de l'OF à la fin des étapes | Passage automatique de l'OF en `Terminé` dès que toutes ses étapes sont achevées. | Automatique | `IMPLEMENTED` |
| **Matières & Stocks** | Association des matières par étape | Lier des lots/articles du catalogue à chaque étape avec pré-remplissage automatique du dernier prix d'achat (`LastPurchasePriceTTC`). | Manuel + valorisation auto | `IMPLEMENTED` |
| **Matières & Stocks** | Bilan consolidé des matières | Vue agrégée par matière sur tout l'OF : étapes associées, Qté Prévue vs Qté Réelle, Stock Disponible en temps réel et coût total (`MaterialsTab`). | Automatique | `IMPLEMENTED` |
| **Matières & Stocks** | Vérification temps réel de disponibilité | Comparaison automatique des besoins cumulés avec le stock réel du dépôt sélectionné, avec bannière d'alerte rouge et badges `Disponible` / `Insuffisant`. | Automatique | `IMPLEMENTED` |
| **Matières & Stocks** | Blocage de validation si stock insuffisant | Refus serveur garanti si une matière manque au dépôt (sauf si `AllowNegativStock` est activé sur le lot). | Automatique | `IMPLEMENTED` |
| **Matières & Stocks** | Déduction matières & entrée produits finis | Mise à jour atomique de la table `Stocks` au dépôt de l'OF lors de la validation. | Automatique | `IMPLEMENTED` |
| **Matières & Stocks** | Protection suppression article lié | Blocage de suppression d'un article catalogue utilisé en entrée ou sortie d'une étape de production (`ArticleController`). | Automatique | `IMPLEMENTED` |
| **Matières & Stocks** | Historique dédié des mouvements de stock | Génération d'un document ou d'une entrée dans la timeline des mouvements de stock pour chaque validation d'OF. | — | `NOT IMPLEMENTED` |
| **Analyse des Coûts** | Ventilation 4 axes des coûts | Séparation visuelle et comptable : Matières premières, Forfait MO Étapes, MO Ouvriers (pointée), Autres Frais (`CostAnalysisTab`). | Automatique | `IMPLEMENTED` |
| **Analyse des Coûts** | Distinction Forfait manuel vs MO Ouvriers | Addition transparente sans écrasement entre forfait manuel d'étape et rémunération réelle des sessions pointées. | Automatique | `IMPLEMENTED` |
| **Analyse des Coûts** | Coût global & coût de revient unitaire | Calcul autoritaire côté Backend en TND (3 décimales) : coût total par étape, coût global de l'OF, coût de revient unitaire et charge MO par unité. | Automatique | `IMPLEMENTED` |
| **Analyse des Coûts** | Recalcul automatique à chaque événement | Recalcul serveur systématique (`RecalculateOrderCostsAsync`) après chaque ajout/modification de matière, étape ou pointage. | Automatique | `IMPLEMENTED` |
| **Analyse des Coûts** | Isolation comptable des travaux hors ordres | Garantie Backend que les prestations hors ordres ne polluent jamais le coût de revient des ordres de fabrication. | Automatique | `IMPLEMENTED` |
| **Analyse des Coûts** | Mise à jour auto du prix catalogue article | Mise à jour automatique du prix de revient/vente de l'article catalogue après validation d'un OF. | — | `NOT IMPLEMENTED` |
| **Personnel & Prestations** | Affectation d'ouvriers aux étapes | Affecter des collaborateurs (`Persons`) à une étape avec heures prévues, taux horaire convenu et notes (`StepWorkersModal`). | Manuel | `IMPLEMENTED` |
| **Personnel & Prestations** | Pointage des sessions réelles datées | Enregistrer date, heures effectives et taux horaire (figé en snapshot) par ouvrier/étape ; alimente en direct le coût de l'OF et le bilan mensuel. | Manuel + calcul auto | `IMPLEMENTED` |
| **Personnel & Prestations** | Verrouillage des pointages sur OF finalisés | Passage automatique en lecture seule dès qu'un OF est `Validé` ou `Annulé` (préservation de l'historique). | Automatique | `IMPLEMENTED` |
| **Personnel & Prestations** | Prestations hors ordres de fabrication | Saisie, filtrage (dates/ouvrier), édition et suppression des travaux divers (maintenance, affûtage, nettoyage) dans `PersonnelTab`. | Manuel + calcul auto | `IMPLEMENTED` |
| **Personnel & Prestations** | Récapitulatif mensuel calculé par ouvrier | Agrégation mensuelle automatique : heures & montants Fabrication + heures & montants Hors Ordres = Total calculé à payer par ouvrier et total général. | Automatique | `IMPLEMENTED` |
| **Personnel & Prestations** | Exclusion des OF annulés/supprimés de la paie | Exclusion automatique côté Backend des pointages rattachés à un OF annulé ou supprimé dans le calcul mensuel. | Automatique | `IMPLEMENTED` |
| **Personnel & Prestations** | Lien automatique avec Paie / Trésorerie | Génération automatique d'un bulletin de paie ou d'un décaissement en caisse depuis le récapitulatif mensuel. | — | `NOT IMPLEMENTED` |
| **Vue d'Ensemble & Pilotage** | Indicateurs KPI par ordre sélectionné | 4 cartes KPI (Matières, MO & Frais, Coût Global, Coût Unitaire) + barre de progression des étapes (`OverviewTab`). | Automatique | `IMPLEMENTED` |
| **Vue d'Ensemble & Pilotage** | Bannières de prérequis guidées | Détection automatique d'absence de sites, articles ou collaborateurs avec raccourcis de configuration (`PrerequisiteBanner`). | Automatique | `IMPLEMENTED` |
| **Vue d'Ensemble & Pilotage** | Tableau de bord global multi-ordres | KPIs agrégés sur l'ensemble des ordres (volume mensuel produit, coût cumulé de tous les OF, taux de rendement global). | — | `NOT IMPLEMENTED` |
| **Gouvernance & Compléments** | Isolation multi-tenant & activation module | Activation opt-in par entreprise (`IsManagingProduction`) vérifiée côté Frontend et Backend sur 100 % des routes. | Automatique | `IMPLEMENTED` |
| **Gouvernance & Compléments** | Permissions d'accès au module | Contrôle `canRead`/`canAdd` côté UI et rôle Admin requis côté API pour la suppression d'OF. | Automatique | `PARTIAL` |
| **Gouvernance & Compléments** | Exports PDF / Excel & Impressions | Impression d'une fiche OF, d'un bon de fabrication ou export Excel du récapitulatif mensuel. | — | `NOT IMPLEMENTED` |
| **Gouvernance & Compléments** | Gestion des pertes, rebuts & anomalies | Module dédié au suivi des chutes, rebuts qualifiés ou non-conformités. | — | `NOT IMPLEMENTED` |
| **Gouvernance & Compléments** | Notifications & Journal d'audit dédié | Alertes push/email ou écriture dans `IAuditService` sur les actions Production. | — | `NOT IMPLEMENTED` |

---

## 2. SYNTHÈSE DE FILTRAGE POUR LE SCÉNARIO VIDÉO

### ✅ Piliers 100 % opérationnels à mettre en avant dans la vidéo
1. **Planification & Suivi d'Ordres de Fabrication multi-étapes** (référence auto, dépôt source, dates, statuts, progression visuelle).
2. **Chaîne de transformation complète** (étapes séquentielles, création de lots semi-finis/finis à la volée, clôture d'étape avec réel vs prévu).
3. **Maîtrise des matières premières & sécurité du stock** (bilan consolidé multi-étapes, contrôle temps réel de disponibilité par dépôt, validation transactionnelle qui déstocke les matières et crédite les produits finis, annulation avec réajustement automatique des stocks).
4. **Calcul autoritaire du coût de revient en TND** (ventilation Matières + Forfait MO + MO Ouvriers pointée + Autres Frais → Coût Global & Coût de Revient Unitaire).
5. **Personnel & Prestations de Production** (affectation des ouvriers par étape, pointage des sessions réelles, prestations hors ordres comme maintenance/affûtage, et récapitulatif mensuel calculé par ouvrier).

### 🚫 Éléments strictement exclus du discours vidéo
- Liaison directe avec des commandes clients ou chantiers.
- Export PDF / Excel ou impression de fiches de fabrication.
- Gestion dédiée des rebuts/chutes ou contrôle qualité.
- Mise à jour automatique du prix de vente catalogue ou virement de paie automatique en trésorerie.
- Tableau de bord analytique agrégé multi-ordres.
