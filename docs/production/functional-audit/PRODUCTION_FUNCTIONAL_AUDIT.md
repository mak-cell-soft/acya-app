# AUDIT FONCTIONNEL COMPLET — MODULE ATELIER & PRODUCTION (ÉLANCÉ / ACYA)

> **Date d'audit :** 21 décembre 2026  
> **Périmètre analysé :** Code source complet Frontend (`elance-app.ui/`), Backend (`wood-app.api/`) et migrations PostgreSQL (`wood-app.api/db/wood/`).  
> **Note méthodologique :** Toutes les fonctionnalités décrites ci-dessous sont vérifiées directement dans le code source. Aucune fonctionnalité planifiée ou absente n'est présentée comme opérationnelle.  
> **Clarification architecturale :** Le module **Atelier & Production** (`/production`, entités `ProductionOrder`, `ProductionStep`, etc.) est distinct de l'onglet « Production (Phases & Tâches) » du module **Chantiers** (`elance-app.ui/src/app/chantiers/tabs/ProductionTab.tsx` / `ChantierController.cs`). Cet audit porte sur le module **Atelier & Production** dédié à la fabrication industrielle et artisanale.

---

## 1. ARCHITECTURE TECHNIQUE & PÉRIMÈTRE DU CODE SOURCE

### 1.1 Backend (`wood-app.api`)
- **Contrôleur REST :** `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/ProductionController.cs` (Route : `api/Production`, attribut `[Authorize]`, 25 endpoints REST).
- **Service métier (Workflow & Stocks) :** `wood-app.api/src/ms.webapp.api.acya/ms.webapp.api.acya/Services/ProductionService.cs` (`IProductionService`) — gère les transitions d'état critiques (`StartOrderAsync`, `ValidateOrderAsync`, `CancelOrderAsync`) et les mouvements de stock transactionnels.
- **Repository (Persistence & Calculs) :** `wood-app.api/src/ms.webapp.api.acya.infrastructure/Repositories/ProductionRepository.cs` (`IProductionRepository`) — gère le CRUD des ordres, étapes, matières, ouvriers, pointages, prestations hors ordres, recalcul des coûts (`RecalculateOrderCostsAsync`) et récapitulatif mensuel des rémunérations (`GetMonthlyPayableSummaryAsync`).
- **Entités du domaine :** `wood-app.api/src/ms.webapp.api.acya.core/Entities/Production/`
  - `ProductionOrder` (agrégat racine)
  - `ProductionStep` (étapes séquentielles)
  - `ProductionInput` (matières premières consommées par étape)
  - `ProductionStepWorker` (affectations prévisionnelles d'ouvriers par étape)
  - `ProductionStepWorkLog` (sessions réelles datées de travail par ouvrier/étape)
  - `ProductionOtherWorkEntry` (prestations de travail hors ordres de fabrication)
  - `ProductionEnums` (`ProductionStatus`, `ProductionStepStatus`)
- **DTOs :** `wood-app.api/src/ms.webapp.api.acya.core/Entities/DTOs/Production/ProductionDtos.cs`
- **Migrations SQL multi-tenants :**
  - `wood-app.api/db/wood/v0.28/V0.28__add_production_module.sql` (tables cœur)
  - `wood-app.api/db/wood/v0.36/01_sync_production_and_search_indexes.sql` (indexation)
  - `wood-app.api/db/wood/v0.39/01_add_production_labor_tracking.sql` (tables main-d'œuvre & prestations hors ordres)

### 1.2 Frontend (`elance-app.ui`)
- **Page principale :** `elance-app.ui/src/app/production/page.tsx` (Layout 2 colonnes maître/détail pour les Ordres + vue dédiée « Personnel & Prestations »).
- **Onglets (Tabs) :** `elance-app.ui/src/app/production/tabs/`
  - `OverviewTab.tsx` (Vue d'ensemble d'un ordre)
  - `StepsTab.tsx` (Étapes de Fabrication)
  - `MaterialsTab.tsx` (Matières & Stocks)
  - `CostAnalysisTab.tsx` (Analyse des Coûts)
  - `PersonnelTab.tsx` (Personnel & Prestations : Récapitulatif Mensuel Calculé + Prestations Hors Ordres)
- **Modales & Composants :** `elance-app.ui/src/app/production/components/`
  - `CreateProductionModal.tsx` (création d'OF multi-étapes)
  - `EditStepModal.tsx` (édition d'une étape)
  - `CompleteStepModal.tsx` (finalisation d'une étape avec quantités réelles)
  - `QuickMerchandiseModal.tsx` (création à la volée d'un lot/produit sortant)
  - `StepWorkersModal.tsx` (affectation des ouvriers et pointage des sessions réelles)
  - `ProductionStatusBadge.tsx` & `ProductionModal.tsx`
- **Couche API & État :**
  - `elance-app.ui/src/types/production.ts`
  - `elance-app.ui/src/services/production/production.service.ts`
  - `elance-app.ui/src/hooks/use-production.ts` (TanStack Query v5 avec invalidations croisées `['stocks']`, `['merchandises']`, `['articles']`, `monthlyPayables`)
  - `elance-app.ui/src/lib/production-labor-utils.ts`

### 1.3 Multi-Tenancy, Activation du Module & Permissions
- **Isolation par schéma PostgreSQL :** Toutes les tables (`production_orders`, `production_steps`, `production_inputs`, `production_step_workers`, `production_step_work_logs`, `production_other_work_entries`) sont créées et isolées dans le schéma `tenant_{slug}` via `WoodAppContext`.
- **Activation par souscription (`Enterprise.IsManagingProduction`) :**
  - Backend : `ProductionController.IsModuleActiveAsync()` vérifie `Enterprise.IsManagingProduction == true` sur **chaque** endpoint (retourne HTTP `403 Forbidden` sinon). Le claim JWT `IsManagingProduction` est émis dans `TokenService.cs`.
  - Frontend : `useTenantFeatures()` vérifie `isManagingProduction` ; si désactivé, l'entrée « Production » est masquée dans la `sidebar.tsx` et `/production` affiche un écran « Module non activé ».
- **Permissions utilisateurs :**
  - Frontend : `usePermissionGuard()` vérifie `production.canRead` (accès à la page) et `production.canAdd` (bouton « Nouvel Ordre »).
  - Backend : `DELETE /api/Production/{id}` est strictement réservé aux rôles `Admin` / `SuperAdmin` (`IsUserAdmin()` retourne `403` sinon). `PermissionsController.cs` force à `false` toutes les permissions `Production` si l'entreprise n'a pas activé le module.
  - **Point d'attention audit :** Sur les autres endpoints d'écriture (`POST`, `PUT`, `validate`, `cancel`, `other-work`), le Backend vérifie `[Authorize]` + `IsModuleActiveAsync()` + utilisateur actif (`AppUsers.IsActive`), sans contrôle granulaire `canAdd`/`canUpdate` côté contrôleur (le contrôle granulaire est appliqué côté Frontend).

---

## 2. AUDIT DÉTAILLÉ PAR DOMAINE FONCTIONNEL

### A. Gestion des Ordres de Fabrication (OF)

| Aspect | Implémentation constatée dans le code | Preuves |
|---|---|---|
| **Création d'un OF** | Complète via `CreateProductionModal` et `POST /api/Production`. Permet de définir référence, site/dépôt, quantité finale prévue, dates prévisionnelles, intitulé, et une ou plusieurs étapes avec leurs matières et frais. | `CreateProductionModal.tsx`, `ProductionRepository.CreateOrderAsync` |
| **Références** | Auto-générée au format `OF-YYYYMMDD-XXX` (modifiable manuellement). Unique par tenant. | `CreateProductionModal.tsx:97-99`, `ProductionRepository.cs:144-146` |
| **Association Client / Projet (Chantier)** | **Non implémentée.** `ProductionOrder` ne possède aucune clé étrangère vers `CounterPart` (client), `Document` (commande client) ou `Chantier`. | `ProductionOrder.cs` (lignes 11-78) |
| **Produits à fabriquer & Quantités** | L'OF définit `PlannedOutputQuantity` (obligatoire `> 0`) et `ActualOutputQuantity` (calculée à la validation depuis la dernière étape). Les produits sortants (semi-finis ou finis) sont rattachés au niveau de chaque `ProductionStep` via `OutputMerchandiseId`. | `ProductionOrder.cs:58-59`, `ProductionStep.cs:50-58`, `ProductionService.cs:242-246` |
| **Dates prévisionnelles & réelles** | `PlannedStartDate` (obligatoire), `PlannedEndDate` (optionnelle), `ActualStartDate` (renseignée automatiquement au démarrage ou à la 1ʳᵉ étape achevée), `ActualEndDate` (renseignée lorsque toutes les étapes sont achevées ou à la validation). | `ProductionOrder.cs:38-41`, `ProductionService.cs:63,238` |
| **Affectation Dépôt / Site** | Obligatoire (`SalesSiteId`). Pré-sélectionné intelligemment (site par défaut de l'utilisateur > site principal de vente > premier site). Modifiable à tout moment tant que l'ordre n'est ni `Validated` ni `Cancelled` directement depuis `OverviewTab` ou `MaterialsTab`. | `CreateProductionModal.tsx:77-88`, `OverviewTab.tsx:147-162`, `MaterialsTab.tsx:129-143` |
| **Notes & Description** | `Description` (intitulé) et `Notes` (notes internes affichées dans un encadré dédié sur `OverviewTab`). *Note :* le champ `notes` existe dans le state de `CreateProductionModal` mais aucun champ de saisie UI n'est rendu pour `notes` dans la modale de création. | `OverviewTab.tsx:384-393`, `CreateProductionModal.tsx:57` |
| **Modification d'un OF** | **Partielle côté UI.** L'endpoint `PUT /api/Production/{id}` permet de modifier `Description`, `Notes`, `SalesSiteId`, dates et `PlannedOutputQuantity` (bloqué si `Validated` ou `Cancelled`). Côté UI, seul le changement de dépôt (`salesSiteId`) est exposé. | `ProductionRepository.UpdateOrderAsync`, `OverviewTab.tsx:116-122` |
| **Cycle de vie & Statuts** | 5 statuts stricts : `Planned` (Planifié) → `InProgress` (En cours) → `Completed` (Terminé) → `Validated` (Validé — Stock à jour) ou `Cancelled` (Annulé). | `ProductionEnums.cs`, `ProductionStatusBadge.tsx` |
| **Démarrage (`Start`)** | `POST /api/Production/{id}/start` : passe l'OF de `Planned` à `InProgress`, renseigne `ActualStartDate`, et passe automatiquement la 1ʳᵉ étape en `InProgress`. | `ProductionService.StartOrderAsync` |
| **Validation (`Validate`)** | `POST /api/Production/{id}/validate` : accessible aux statuts `InProgress` et `Completed`. Vérifie la présence d'étapes, la présence de matières consommées, et la disponibilité cumulée en stock au dépôt. Exécute une transaction atomique (déduction matières + crédit produits sortants + achèvement des étapes restantes + calcul final du coût unitaire). | `ProductionService.ValidateOrderAsync` |
| **Annulation (`Cancel`)** | `POST /api/Production/{id}/cancel` : si l'OF n'est pas validé, passe simplement à `Cancelled`. Si l'OF est déjà `Validated`, **inverse atomiquement** tous les mouvements de stock (réintègre les matières consommées et retire les produits fabriqués du stock). | `ProductionService.CancelOrderAsync` |
| **Suppression (Soft Delete)** | `DELETE /api/Production/{id}` : réservée aux administrateurs (`IsUserAdmin()`). Bloquée si statut = `Validated` (impose d'annuler d'abord pour restaurer le stock) OU si des pointages ouvriers (`ProductionStepWorkLogs`) existent (HTTP `409 Conflict`, impose de supprimer les pointages d'abord pour préserver l'intégrité de la paie). | `ProductionController.cs:167-195`, `ProductionRepository.SoftDeleteOrderAsync`, `OverviewTab.tsx:218-237,416-471` |

---

### B. Gestion des Étapes de Fabrication

- **Modélisation séquentielle :** Chaque OF contient une collection ordonnée (`StepNumber` : 1, 2, 3...) de `ProductionStep` (ex. *Découpe & Façonnage*, *Rabotage*, *Assemblage*, *Vernissage & Finition*).
- **Statuts d'étape :** `Planned` (En attente), `InProgress` (En cours), `Completed` (Achevé), `Cancelled` (Annulé).
- **Création, Édition et Suppression d'étapes :**
  - Ajout d'étapes à la création de l'OF (`CreateProductionModal`) ou à tout moment dans `StepsTab` (`POST /api/Production/{id}/steps`), tant que l'OF n'est ni validé ni annulé.
  - Édition complète via `EditStepModal` (`PUT /api/Production/steps/{stepId}`) : nom, description/instructions, quantité prévue en sortie, article/lot semi-fini de sortie (`outputMerchandiseId`), forfait main-d'œuvre manuel (`laborCost`), autres frais (`otherCost`).
  - Suppression via `DELETE /api/Production/steps/{stepId}` (autorisée si l'OF comporte plus d'une étape et n'est pas finalisé).
  - *Note :* Pas de réordonnancement drag-and-drop dans l'UI (le `StepNumber` est attribué séquentiellement).
- **Chaîne de transformation (Entrées → Sorties → Lots semi-finis/finis) :**
  - Chaque étape consomme une liste de `ProductionInput` (matières premières ou lots semi-finis du catalogue `Merchandises`).
  - Chaque étape peut produire un lot sortant (`OutputMerchandiseId`), sélectionné depuis le catalogue existant (via `EditStepModal`) **ou créé à la volée** depuis l'étape grâce au bouton « Créer lot sortie » (`QuickMerchandiseModal` → `POST /api/Production/quick-merchandise`), permettant de générer instantanément un lot semi-fini ou produit fini rattaché à un article parent.
- **Achèvement d'une étape (`CompleteStepModal` → `POST /api/Production/steps/{stepId}/complete`) :**
  - Permet au responsable d'atelier de saisir les **quantités réelles produites** (`ActualOutputQuantity`), les **quantités réelles consommées** (`ActualQuantity`) et éventuellement d'ajuster le coût unitaire de chaque matière ainsi que les frais réels de l'étape (`LaborCost`, `OtherCost`).
  - Si non renseignées, les quantités réelles prennent par défaut les quantités prévues.
  - **Transition automatique de l'OF :** dès qu'une étape est achevée, l'OF passe en `InProgress` (si encore `Planned`). Lorsque **toutes** les étapes sont `Completed`, l'OF passe automatiquement en statut `Completed` et enregistre `ActualEndDate`.
- **Ouvriers & Pointage par étape (`StepWorkersModal`) :**
  - Accessible sur chaque carte d'étape via le bouton « Ouvriers & Pointage ».
  - Sous-onglet 1 : Affectation d'ouvriers (`ProductionStepWorker`) avec heures prévues, taux horaire convenu (TND/h) et rôle/notes. Empêche les doublons d'un même employé sur la même étape (`idx_step_workers_step_person`).
  - Sous-onglet 2 : Pointage des sessions réelles datées (`ProductionStepWorkLog`) avec date d'intervention, heures effectives, taux appliqué (pré-rempli depuis l'affectation, mais modifiable et figé en snapshot sur la session) et observations.
  - Verrouillage automatique en lecture seule si l'OF est `Validated` ou `Cancelled`, ou si l'étape est `Cancelled`.

---

### C. Gestion des Matières Premières et des Stocks

- **Association & Valorisation automatique :**
  - Lors de l'ajout d'une matière à une étape (`CreateProductionModal` ou `StepsTab`), le système pré-remplit automatiquement le coût unitaire depuis `cost_ht` ou `Articles.LastPurchasePriceTTC`, tout en permettant une saisie/ajustement manuel.
  - Les métadonnées catalogue (`MerchandiseRef`, `MerchandiseDesignation`, `Unit`) sont dénormalisées sur `ProductionInput` pour préserver l'historique même si l'article est modifié ultérieurement.
- **Vue consolidée « Matières & Stocks » (`MaterialsTab.tsx`) :**
  - Agrège toutes les matières consommées **toutes étapes confondues** par `MerchandiseId`.
  - Affiche pour chaque matière : référence, désignation, badges des étapes associées, **Qté Prévue**, **Qté Réelle Consommée**, **Stock Disponible** (interrogé en temps réel au dépôt sélectionné via `stockService.getBySite`), **Coût Total (TND)** et badge d'état (`Disponible`, `Insuffisant`, `Autorisé` si stock négatif permis, ou `Déduit` si validé).
  - Affiche une **bannière d'alerte rouge** bloquante si au moins une matière présente un stock insuffisant au dépôt sélectionné, avec possibilité de basculer directement le dépôt source depuis l'en-tête.
- **Mécanismes anti-incohérence & Transaction atomique (`ProductionService.ValidateOrderAsync`) :**
  1. **Pré-contrôle agrégé :** Regroupe les quantités requises par `MerchandiseId` sur l'ensemble des étapes avant de démarrer la transaction. Si `!AllowNegativStock && currentQty < totalRequired`, la validation est refusée avec un message explicite précisant l'article, le requis et le disponible.
  2. **Transaction SQL ACID (`BeginTransactionAsync`) :**
     - Déduit chaque matière consommée du dépôt via `_stockRepo.HandleTransaction(TransactionType.Retrieve, bypassNegativeCheck: false)`.
     - Crédite chaque produit/lot sortant d'étape au même dépôt via `_stockRepo.HandleTransaction(TransactionType.Add, bypassNegativeCheck: true)`.
     - En cas d'erreur quelconque, `transaction.RollbackAsync()` garantit qu'aucun mouvement partiel n'est appliqué.
  3. **Inversion atomique à l'annulation (`CancelOrderAsync`) :** Annuler un OF validé restaure les matières consommées et retire les produits sortants dans une transaction unique.
  4. **Protection référentielle du catalogue :** `ArticleController.cs` (lignes 224-225) empêche la suppression d'un article utilisé dans `ProductionInputs` ou comme `OutputMerchandiseId` dans `ProductionSteps`.
- **Limites constatées :**
  - Les mouvements de production mettent à jour directement la table `Stocks` via `StockRepository.HandleTransaction` ; ils ne génèrent pas de document commercial ni d'entrée dédiée dans une timeline des mouvements de stock par document.
  - Les quantités sont en unités/décimales génériques (`double`, précision `0.001`), reprenant l'unité de l'article (`M³`, `U`, `m²`, etc.) sans recalcul géométrique automatique de cubage dans l'écran Production lui-même.

---

### D. Analyse des Coûts et Structure de Revient

C'est l'un des points les plus aboutis et les plus rigoureux du module. **Tous les calculs faisant foi sont exécutés côté Backend** dans `ProductionRepository.RecalculateOrderCostsAsync(int orderId)` avec précision financière tunisienne à **3 décimales (`NUMERIC(18,3)`, TND)**.

#### Formules vérifiées dans `ProductionRepository.cs` (lignes 618-661 & 1293-1315) :
1. **Coût Matières par ligne (`ProductionInput.TotalCost`) :**
   $$\text{Coût Matière} = \text{UnitCost} \times (\text{ActualQuantity} \ ?? \ \text{PlannedQuantity})$$
2. **Séparation stricte des deux composantes Main-d'Œuvre (sans double comptage ni écrasement) :**
   - **Forfait MO Étape (`ProductionStep.LaborCost`) :** montant forfaitaire manuel optionnel saisi au niveau de l'étape (ex. sous-traitance ou forfait atelier).
   - **MO Ouvriers Réelle (`EmployeeLaborCost`) :** somme des sessions effectivement pointées (`SUM(ProductionStepWorkLog.CalculatedLaborAmount)` où `CalculatedLaborAmount = Round(ActualHours * HourlyRate, 3)`).
   - *Règle clé :* Les heures prévues (`ProductionStepWorker.EstimatedLaborAmount`) servent uniquement d'estimation dans la modale ouvriers et **n'entrent jamais** dans le coût comptable ni dans les montants à payer.
   - *Règle d'intégrité comptable :* Les prestations hors ordres (`ProductionOtherWorkEntry`) **ne sont jamais incluses** dans le coût de fabrication d'un OF.
3. **Autres Frais (`ProductionStep.OtherCost`) :** charges directes/usinage/électricité/divers saisies par étape.
4. **Coût Total par Étape (`TotalStepCost`) :**
   $$\text{TotalStepCost} = \text{MaterialCost} + \text{LaborCost (Forfait)} + \text{EmployeeLaborCost (Pointé)} + \text{OtherCost}$$
5. **Coût Global de Fabrication (`TotalProductionCost`) :**
   $$\text{TotalProductionCost} = \text{TotalMaterialCost} + \text{TotalLaborCost} + \text{TotalOtherCost}$$
   avec $\text{TotalLaborCost} = \sum (\text{LaborCost} + \text{EmployeeLaborCost})$.
6. **Coût de Revient Unitaire (`UnitProductionCost`) :**
   $$\text{UnitProductionCost} = \text{Round}\left(\frac{\text{TotalProductionCost}}{\text{ActualOutputQuantity} \ ?? \ \text{PlannedOutputQuantity}},\ 3\right)$$

#### Restitution visuelle (`CostAnalysisTab.tsx`) :
- Barre de répartition proportionnelle 4 couleurs (Matières en ambre, Forfait MO en indigo, MO Ouvriers en bleu, Autres Frais en violet) avec montants et pourcentages.
- Encadré de consolidation Main-d'Œuvre : `Forfait d'étapes + Ouvriers effectifs = Total Main-d'Œuvre`.
- Carte sombre **« Rentabilité & Coût Unitaire de Sortie »** (badge *Calcul Backend Autoritaire*) : Quantité Totale Fabriquée, **Coût Unitaire de Revient (TND/U)**, Charge Main-d'Œuvre / Unité (TND/U), et mention d'intégrité comptable.
- Ventilation détaillée étape par étape avec barre de contribution (%) et grille 4 colonnes (Matières, Forfait MO, MO Ouvriers, Autres Frais).
- Recalcul automatique déclenché côté Backend à chaque création/modification/suppression d'étape, de matière, de session de pointage, d'achèvement d'étape ou de validation d'ordre.

---

### E. Personnel & Prestations de Production

Section dédiée accessible en un clic depuis le sélecteur principal en haut de `/production` (**« Personnel & Prestations »** → `PersonnelTab.tsx`). Elle s'articule autour de deux sous-vues :

1. **Récapitulatif Mensuel Calculé (`GET /api/Production/payables/monthly?year=&month=`) :**
   - Navigation mois par mois (flèches `<` / `>` + sélecteurs Mois et Année).
   - **4 cartes KPI mensuelles :**
     1. *Fabrication (Ordres)* : montant (TND) + heures pointées.
     2. *Prestations Hors Ordres* : montant (TND) + heures diverses.
     3. *Total Heures Travaillées* + nombre d'ouvriers actifs.
     4. *Montant Total Calculé à Payer* (TND) — base calculée.
   - **Tableau détaillé par ouvrier :** Heures Fab., Montant Fab., Heures Hors Ordres, Montant Hors Ordres, Total Heures, Montant Calculé à Payer, avec ligne **Total Général**.
   - **Règles de gestion Backend (`GetMonthlyPayableSummaryAsync`) :**
     - Filtre strictement par mois calendaire sur `WorkDate` (type PostgreSQL `DATE` sans décalage horaire).
     - Exclut automatiquement les pointages issus d'ordres **annulés** (`Status == Cancelled`) ou **supprimés** (`IsDeleted`).
     - Exclut les prestations hors ordres supprimées (`IsDeleted`).
     - Utilise les snapshots `EmployeeFullName` et `HourlyRate` pour garantir la fidélité historique même si un employé est désactivé ou son taux ultérieurement modifié.
2. **Prestations Hors Ordres (`GET/POST/PUT/DELETE /api/Production/other-work`) :**
   - Permet de saisir, modifier et supprimer (soft delete) les travaux d'atelier hors OF : maintenance machine, affûtage, tri du bois, nettoyage, tâches diverses.
   - Champs : Ouvrier (issu du module Équipe / `Persons`), Date d'intervention, Heures (`> 0`), Taux convenu (TND/h `> 0`), Description obligatoire (max 500 car.), avec aperçu temps réel du montant calculé (`Hours * HourlyRate`).
   - Filtres multi-critères : période (`Du` / `Au`), filtre par ouvrier, bouton Réinitialiser.
   - **Intégration RH :** S'appuie directement sur le référentiel collaborateurs (`tbl_person` via `usePersons()`). Ne génère pas automatiquement de bulletin de paie ni d'écriture en trésorerie (fournit une base calculée prête pour la paie).

---

### F. Vue d'Ensemble, Recherche et Filtrage

- **Navigation Maître / Détail (`page.tsx`) :**
  - Colonne gauche : barre de recherche temps réel (référence, description, notes), filtres rapides par statut (*Tous*, *Planifiés*, *En cours*, *Terminés*, *Validés*, *Annulés*), liste scrollable des OF affichant référence, badge de statut, description, dépôt et coût global (TND).
  - Colonne droite : 4 onglets dédiés à l'ordre sélectionné (*Vue d'ensemble*, *Étapes de Fabrication*, *Matières & Stocks*, *Analyse des Coûts*).
- **Vue d'ensemble d'un ordre (`OverviewTab.tsx`) :**
  - Bannière sombre avec référence, badge de statut, sélecteur de dépôt (si modifiable), dates prévues, objectif en unités, et boutons d'action contextuels (*Démarrer la Fabrication*, *Valider & Mettre à jour Stock*, *Annuler l'Ordre*, *Supprimer l'Ordre* pour Admin).
  - 4 cartes KPI : *Coût Matières Premières*, *Main d'Œuvre & Frais*, *Coût Global Fabrication*, *Coût de Revient Unitaire*.
  - Barre de progression animée (`Progression des Étapes : X / N` + pourcentage) et grille visuelle de toutes les étapes avec leur statut individuel.
  - Encadré *Notes Internes* (si renseignées).
- **Bannières de prérequis guidées (`PrerequisiteBanner`) :** Détectent automatiquement si l'entreprise manque de sites/dépôts, d'articles catalogue ou de collaborateurs et proposent un lien direct vers la configuration (`/settings`, `/articles`, `/team`).

---

### G. Fonctionnalités Complémentaires & Intégrations ERP

- **Intégrations ERP confirmées :**
  - **Module Stock & Dépôts (`SalesSites`, `Stocks`) :** Lecture stock temps réel par dépôt, déduction matières et entrée produits finis atomiques à la validation, inversion atomique à l'annulation.
  - **Catalogue Articles & Marchandises (`Articles`, `Merchandises`) :** Sélection matières, récupération automatique du dernier prix d'achat (`LastPurchasePriceTTC`), création de lots sortants à la volée (`quick-merchandise`), blocage de suppression d'articles liés à la production (`ArticleController`).
  - **Module Équipe / RH (`Persons`) :** Sélection des ouvriers actifs pour affectation, pointage et prestations hors ordres.
  - **Support & Administration SaaS :** Activation du module par tenant (`IsManagingProduction`), permissions dédiées (`PermissionsController`), catégorie ticket support « Chantiers & Production ».
- **Fonctionnalités absentes (à ne PAS promettre dans la vidéo) :**
  - Aucun export PDF / Excel ni impression directe de fiche OF ou de récapitulatif mensuel.
  - Aucune gestion dédiée des pertes / rebuts / anomalies qualité (seuls les écarts prévu vs réel sont visibles).
  - Aucune liaison directe OF ↔ Client / Devis / Commande / Chantier.
  - Aucune mise à jour automatique du prix catalogue article après calcul du coût de revient.
  - Aucune notification push ou journal d'audit `IAuditService` dédié aux événements Production.
  - Aucun tableau de bord agrégé multi-ordres (les KPIs sont par ordre sélectionné, ou mensuels pour le personnel).
