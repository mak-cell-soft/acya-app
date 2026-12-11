# ACYA / ÉLANCÉ — Implementation Report
## Extension des unités de mesure des articles

> **Statut :** Phases 1, 2, 3 et 4 terminées — Prêt pour revue finale, validation build Docker/connecté et recette UAT avant déploiement.
> **Date :** 2026-12-11
> **Branche :** `feat/supplier-invoice-update-uat`
> **Migration SQL :** **Aucune** (`tbl_article.unit` conservée en `text NULL`).
> **Déploiement production :** Aucun (non autorisé sans approbation explicite).

---

## 1. Résumé d'avancement par phase

| Phase | Périmètre | Statut | Vérifications exécutées |
| :--- | :--- | :--- | :--- |
| **Phase 1** | Dé-couplage `M3`/`IsWood`, fix `AnalyticsService`, suppression `categoryid === 1`, totaux inventaire/transfert groupés par unité, découplage `M2` / `GlassSurfaceDialog` optionnel | **Terminée** | Backend `43/43` OK (`UnsoldMerchandiseAnalyticsTests`, `StockTransferTests`) ; Frontend `tsc --noEmit` OK |
| **Phase 2** | Référentiel centralisé (`MeasurementUnits.cs`, `GET /api/article/units`, `measurement-units.ts`), immutabilité HTTP 409, sélecteur groupé, `invoice-math.ts` centralisé | **Terminée** | Backend `23/23` OK ; Frontend `tsc --noEmit` OK ; Vitest `6/6` OK (`invoice-math.vitest.ts`) |
| **Phase 3** | Immutabilité renforcée (toutes sources historiques même à stock nul), centralisation `formatQuantity` (18 fichiers), largeur `.col-unit` impressions, colonne `Unité` QuestPDF, validation & normalisation import Excel | **Terminée** | Backend `69/69` OK ; Frontend `tsc --noEmit` OK ; Vitest `6/6` OK (`invoice-math.vitest.ts`) |
| **Phase 4** | Suites de tests dédiées (`ArticleMeasurementUnitsTests.cs`, `measurement-units.vitest.ts`, extension `invoice-math.vitest.ts`), correction déterministe `PhaseCHierarchicalInvoicingTests.cs:846`, régression complète, ESLint, builds & matrice UAT | **Terminée** | Backend **`578/578` PASSED** (`0` échec, `0` ignoré, `6 s` via `xunit.parallelizeTestCollections=false`) ; Backend Release build OK ; `tsc --noEmit` OK ; ESLint `0/0` ; Vitest pure-TS `19/19` OK (`7` fichiers `jsdom`, `next build` & `2` scénarios visuels UAT `BLOCKED` par l'environnement sandbox — voir rapport Phase 4) |

---

## 2. Détails d'implémentation

### 2.1 Phase 1 — Dé-couplage et sécurité
- **`M3` vs `IsWood` (Transferts) :**
  - Ajout de `IsWood` dans `StockTransferDetailsDto` (`StockTransferDto.cs`) et projection depuis `r.Article?.IsWood ?? false` dans `StockRepository.GetStockTransfersInfosDetails`.
  - Ajout de `isWood?: boolean` dans `StockTransferDetails` (`elance-app.ui/src/types/stock.ts`).
  - Remplacement de la détection par chaîne `"M3"` dans `stock-transfer-edit-dialog.tsx` par `typeof d.isWood === 'boolean' ? d.isWood : !!d.exitDocLengths?.length`.
- **Séparation Analytics (`AnalyticsService.cs`) :**
  - `WoodStockVolumeM3` filtre désormais strictement sur `i.IsWood` (au lieu de `i.IsWood || i.Unit == "M3"`).
  - Les articles non-bois en `M3` (ex. gravier de carrière) sont regroupés dans `NonWoodStockQuantitiesByUnit["M3"]`.
- **Indépendance multi-tenant (`categoryid === 1` → `article.iswood`) :**
  - Remplacement de toutes les occurrences restantes de `categoryid === 1` (0 occurrence restante dans `elance-app.ui/src/`) dans : `inventory/new`, `inventory/[id]/edit`, `stock/transfer/new`, `purchases/receipt/{new,[id]/edit}`, `purchases/invoice/{new,[id]/edit}`, `supplier-return-form.tsx`, `stock-list-by-category.tsx`, `stock-print-label.tsx`, `stock-inventory-list-standard.tsx`.
- **Totaux d'inventaire et de transfert groupés par unité :**
  - Remplacement de la somme indifférenciée `PCS` par une agrégation `byUnit: Record<string, number>` dans `inventory/new/page.tsx`, `inventory/[id]/edit/page.tsx`, et `stock/transfer/new/page.tsx`.
- **Découplage `M2` / `GlassSurfaceDialog` :**
  - La saisie directe de quantité est désormais **toujours active** pour les articles en `M2` (ventes, achats commandes/réceptions/factures, inventaires, transferts).
  - `GlassSurfaceDialog` reste accessible via un bouton optionnel dédié (`title="Calculateur de surface (optionnel)"`), sans jamais bloquer la saisie directe ni s'activer automatiquement.

### 2.2 Phase 2 — Référentiel centralisé & Immutabilité renforcée
- **Backend — `wood-app.api/src/ms.webapp.api.acya.common/MeasurementUnits.cs` :**
  - Définit les **16 unités marchandise** (`PCS`, `M3`, `M2`, `ML`, `T`, `KG`, `Q`, `SAC`, `BIGBAG`, `PALETTE`, `BOITE`, `CARTON`, `BIDON`, `SEAU`, `ROULEAU`, `L`) et les **7 unités service** (`FORFAIT`, `HEURE`, `JOUR`, `PCS`, `PRESTATION`, `MOIS`, `KM`).
  - Règle d'entiers stricte (`AllowsDecimals = false`) pour : `PCS`, `SAC`, `BIGBAG`, `PALETTE`, `BOITE`, `CARTON`, `BIDON`, `SEAU`, `ROULEAU` (+ `FORFAIT`, `PRESTATION` et alias legacy). Décimales autorisées pour : `M3`, `M2`, `ML`, `T`, `KG`, `Q`, `L` (+ `HEURE`, `JOUR`, `MOIS`, `KM`).
  - Normalisation robuste (`CleanKey`, `TryNormalize`, `TryNormalizeAny`) gérant espaces multiples, casse, accents et alias métiers reconnus.
- **Backend — `ArticleController.cs` :**
  - `GET /api/article/units` : endpoint lecture seule exposant `{ merchandise, service }`.
  - `POST /api/article/Add` : normalisation, validation contre le référentiel (`400 BadRequest` si inconnu), invariant `IsWood => M3`.
  - `PUT /api/article/{id}` :
    - Préservation des valeurs legacy existantes lorsque `Unit` n'est pas explicitement modifié.
    - **Immutabilité HTTP 409 (`code: "ARTICLE_UNIT_IMMUTABLE"`)** si `Unit` ou `IsWood` change alors que l'article dispose d'au moins un enregistrement historique dans l'une des sources suivantes (**même si le stock actuel est à zéro**) :
      - `DocumentMerchandises` (ventes, achats, inventaires, ajustements, sorties/entrées de transferts),
      - `Stocks` (tout enregistrement de stock existant, y compris `Quantity == 0`),
      - `ProductionInputs` / `ProductionSteps` (consommations et sorties d'atelier),
      - `ChantierMaterialConsumptions` (consommations chantier),
      - `PurchasePriceHistories` / `SalesPriceHistories` (historiques transactionnels d'achat/vente).
- **Frontend — `elance-app.ui/src/lib/measurement-units.ts` :**
  - Source de vérité unique frontend (`MERCHANDISE_UNITS`, `SERVICE_UNITS`, `MERCHANDISE_UNIT_GROUPS`, `INTEGER_UNIT_CODES`, `isIntegerUnit`, `isDecimalUnit`, `formatQuantity`, `getUnitDisplay`, `normalizeUnitCode`).
  - `src/lib/invoice-math.ts` délègue désormais `isIntegerUnit` à `@/lib/measurement-units`.
  - `src/components/articles/article-form-dialog.tsx` utilise le sélecteur groupé par famille (`Unitaire`, `Dimensions`, `Poids`, `Conditionnement`, `Liquides` / `Services`) tout en préservant les unités legacy existantes.
  - `src/hooks/use-articles.ts` affiche un toast explicite sur HTTP 409 (`ARTICLE_UNIT_IMMUTABLE`).

### 2.3 Phase 3 — Documents, Impressions & Imports
- **Centralisation de `formatQuantity` :**
  - Suppression des **18 copies locales dupliquées** de `formatQuantity` (`articles/page.tsx`, `inventory/*`, `stock/transfer/new`, `document-form-shell.tsx`, `document-detail-drawer.tsx`, 7 composants `components/stock/*`, 5 templates `components/print/*`).
  - `print-utils.ts` délègue à `@/lib/measurement-units`.
- **Impressions Frontend (`print-styles.ts`) :**
  - Élargissement de `.col-unit` (`15mm` en standard, `10%` en light) avec `white-space: nowrap` pour afficher proprement `BIGBAG`, `PALETTE` et `ROULEAU` sans césure.
- **PDF Backend QuestPDF (`CommercialDocumentTemplate.cs`) :**
  - Ajout de la colonne **`Unité`** entre `Qté` et `P.U HT` (`ConstantColumn(54)` centrée).
  - Formatage intelligent de `Qté` selon `MeasurementUnits.IsIntegerUnit(unitText)` (`N0` si entier exact sur unité entière, sinon `N3`).
  - Support `LineType.TransportFee` → `"FORFAIT"`.
- **Import Excel (`ImportService.cs`) :**
  - Normalisation des alias reconnus, de la casse et des espaces via `MeasurementUnits.TryNormalize`.
  - Préservation des valeurs legacy sur mise à jour si la colonne `Unité` est omise ou inchangée.
  - Rejet des unités inconnues avec erreur précise par ligne (`Ligne {rowIndex} (Réf. {item.Reference}) : Unité de mesure non reconnue '{item.Unit}'.`).
  - Respect de l'immutabilité sur mise à jour d'article ayant un historique (erreur par ligne).

---

## 3. Liste des fichiers créés et modifiés (Phases 1 à 3)

### Fichiers créés (4 fichiers code/tests + 3 rapports docs)
- `wood-app.api/src/ms.webapp.api.acya.common/MeasurementUnits.cs`
- `wood-app.api/tests/ArticleMeasurementUnitsTests.cs`
- `elance-app.ui/src/lib/measurement-units.ts`
- `elance-app.ui/src/lib/__tests__/measurement-units.vitest.ts`
- `docs/features/article-measurement-units/ACYA_ARTICLE_UNITS_INVESTIGATION.md`
- `docs/features/article-measurement-units/ACYA_ARTICLE_UNITS_IMPLEMENTATION_REPORT.md`
- `docs/features/article-measurement-units/ACYA_ARTICLE_UNITS_PHASE_4_REGRESSION_REPORT.md`

### Fichiers modifiés (38 fichiers : 6 backend, 32 frontend)
- **Backend (`wood-app.api/`) :**
  - `src/ms.webapp.api.acya.core/Entities/DTOs/StockTransferDto.cs`
  - `src/ms.webapp.api.acya.infrastructure/Repositories/StockRepository.cs`
  - `src/ms.webapp.api.acya/ms.webapp.api.acya/Controllers/ArticleController.cs`
  - `src/ms.webapp.api.acya/ms.webapp.api.acya/Services/AnalyticsService.cs`
  - `src/ms.webapp.api.acya/ms.webapp.api.acya/Services/ImportService.cs`
  - `src/ms.webapp.api.acya/ms.webapp.api.acya/Services/PdfTemplates/CommercialDocumentTemplate.cs`
- **Frontend (`elance-app.ui/`) :**
  - `src/app/articles/page.tsx`
  - `src/app/inventory/new/page.tsx`, `src/app/inventory/[id]/edit/page.tsx`
  - `src/app/purchases/invoice/new/page.tsx`, `src/app/purchases/invoice/[id]/edit/page.tsx`
  - `src/app/purchases/order/new/page.tsx`
  - `src/app/purchases/receipt/new/page.tsx`, `src/app/purchases/receipt/[id]/edit/page.tsx`
  - `src/app/stock/transfer/new/page.tsx`
  - `src/components/articles/article-form-dialog.tsx`
  - `src/components/print/{articles-inventory-standard,print-styles,print-utils,registered-inventory-standard,stock-inventory-list-standard,stock-print-label,stock-purchase-cost-standard}.tsx/.ts`
  - `src/components/purchases/supplier-return-form.tsx`
  - `src/components/sales/{document-detail-drawer,document-form-shell}.tsx`
  - `src/components/stock/{global-transfer-confirm-dialog,stock-list-by-category,stock-purchase-cost-panel,stock-timeline-panel,stock-transfer-details-dialog,stock-transfer-edit-dialog,stock-transfers-list}.tsx`
  - `src/hooks/use-articles.ts`, `src/lib/invoice-math.ts`, `src/services/components/article.service.ts`, `src/types/article.ts`, `src/types/stock.ts`

---

## 4. Résultats des tests (à l'issue de la Phase 4)

Voir le rapport détaillé : [ACYA_ARTICLE_UNITS_PHASE_4_REGRESSION_REPORT.md](./ACYA_ARTICLE_UNITS_PHASE_4_REGRESSION_REPORT.md).

- **Backend (`dotnet test wood-app.api/tests/ms.webapp.api.acya.tests.csproj -- xunit.parallelizeTestCollections=false`) :** **`578/578` réussis, `0` échoué, `0` ignoré (`6 s`)** (`43/43` dédiés dans `ArticleMeasurementUnitsTests.cs` ; `PhaseCHierarchicalInvoicingTests.cs:846` rendu déterministe avec `DateTime.UtcNow`).
- **Backend Release Build (`dotnet build ... -c Release`) :** **RÉUSSI** (`0` erreur, `2` warnings préexistants).
- **Frontend TypeScript (`npm run typecheck`) :** **0 erreur**.
- **Frontend ESLint (tous fichiers modifiés/ajoutés) :** **0 erreur, 0 warning**.
- **Frontend Vitest (pure-TS) :** **3/3 fichiers, 19/19 tests réussis** (`invoice-math.vitest.ts` 7/7, `measurement-units.vitest.ts` 7/7, `supplier-invoice-edit.vitest.ts` 5/5).
- **Éléments `BLOCKED` par l'environnement sandbox :**
  - Suites Vitest `jsdom` (7 fichiers `.test.tsx`) : hôte limité à Node `v20.18.1` (`vitest.config.ts` non modifié).
  - `npm run build` (Next.js) : sandbox hors ligne bloqué sur `next/font/google` (`DM Sans`).

---

## 5. Statut Migration, Compatibilité & Risques restants

- **Migration SQL :** Aucune migration nécessaire ni créée. `tbl_article.unit` demeure `text NULL`.
- **Rétrocompatibilité :**
  - Articles existants, anciens documents, factures validées, historiques de prix, mouvements de stock, TEJ et Qwerty : **100% préservés**.
  - Aucune conversion automatique d'unités introduite.
- **Prérequis avant déploiement production :**
  1. Exécuter le build production Next.js (`npm run build` / builder Docker `node:20-alpine`) sur hôte connecté.
  2. Exécuter les 7 suites Vitest `jsdom` sur Node `20.19+` ou `22`.
  3. Valider la matrice UAT (19 scénarios) sur un tenant de test isolé.
