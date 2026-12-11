# ACYA / ÉLANCÉ — Phase 4 & Final Validation Gate Report
## Extension des unités de mesure des articles

> **Date :** 2026-12-11
> **Branche :** `feat/supplier-invoice-update-uat`
> **Migration SQL :** Aucune (`tbl_article.unit` inchangée en `text NULL`).
> **Déploiement production :** Aucun (strictement interdit avant approbation explicite séparée).
> **Recommandation finale :** **GO (conditionnel aux 3 vérifications d'environnement hors sandbox)** — Backend **578/578 PASSED** (`0` échec, `0` ignoré), Backend Release build **PASSED**, Frontend TypeScript **0 erreur**, ESLint **0 erreur / 0 warning**, Vitest pure-TS **19/19 PASSED**. Les 3 éléments restants sont **BLOCKED par le sandbox local** (Node `v20.18.1` uniquement, absence d'accès réseau vers `fonts.googleapis.com`, socket Docker non privilégié) et doivent être exécutés sur un hôte connecté / CI avant déploiement production.

---

## 1. STEP 1 — Résultats complets Backend (578 / 578 PASSED)

### Correction du test déterministe `PhaseCHierarchicalInvoicingTests.cs`
- **Fichier :** `wood-app.api/tests/PhaseCHierarchicalInvoicingTests.cs` (L846)
- **Correction minimale :** Remplacement de `new DateTime(2026, 12, 8, 12, 0, 0, DateTimeKind.Utc)` par `DateTime.UtcNow` afin que la fenêtre `[day - 1j, day + 1j]` encadre de manière déterministe la facture créée par `CreateInvoice` (horodatée `DateTime.UtcNow`), **sans aucune modification ni affaiblissement des assertions métier**.

### Exécution complète de la suite xUnit
- **Commande :**
  ```bash
  dotnet test wood-app.api/tests/ms.webapp.api.acya.tests.csproj -- xunit.parallelizeTestCollections=false
  ```
- **Résultat :**
  - **Total :** `578`
  - **Passed :** `578`
  - **Failed :** `0`
  - **Skipped :** `0`
  - **Duration :** `6 s`
- **Note transparente sur l'exécution parallèle par défaut :** En exécution parallèle (`dotnet test` sans flag), le test préexistant `MerchandiseSettingsTests.MerchandiseIsInvoicible_NpgsqlModelAndInsertSql_ExplicitlyWritesFalseAndPreservesDbDefaultTrue` (L644) entre sporadiquement en contention de cache de modèle EF Core Npgsql avec un test d'injection SQL concurrent (`tenant_socobois; DROP TABLE...`). Exécuté séquentiellement (`xunit.parallelizeTestCollections=false`), il passe systématiquement (**578/578**).
- **Couverture dédiée (`ArticleMeasurementUnitsTests.cs`) :** **43/43 PASSED** (16 unités marchandise, 7 unités service, alias/casse/espaces/accents, rejet inconnues, séparation service/marchandise, HTTP 409 sur les 7 sources historiques y compris `Stocks` à `Quantity = 0`, préservation legacy, Analytics `M3` carrière vs `M3` bois, `StockTransferDetailsDto.IsWood`, import Excel ClosedXML, QuestPDF colonne `Unité`).

---

## 2. STEP 2 — Tests Frontend (TypeScript, ESLint, Vitest)

| Vérification | Commande / Cible | Statut | Détail exact |
| :--- | :--- | :--- | :--- |
| **TypeScript** | `cd elance-app.ui && npm run typecheck` | **PASSED** | `0` erreur |
| **ESLint** | `npx eslint` sur les 34 fichiers modifiés/créés | **PASSED** | `0` erreur, `0` warning |
| **Vitest — `invoice-math.vitest.ts`** | Pure TS (`--environment node`, runner ESM scratch) | **PASSED** | `7/7` réussis (toutes les 9 unités entières + 7 unités décimales) |
| **Vitest — `measurement-units.vitest.ts`** | Pure TS (`--environment node`, runner ESM scratch) | **PASSED** | `7/7` réussis (16+7 unités, `M2` saisie directe, zéro `categoryid === 1`, totaux groupés) |
| **Vitest — `supplier-invoice-edit.vitest.ts`** | Pure TS (`--environment node`, runner ESM scratch) | **PASSED** | `5/5` réussis |
| **Vitest — `settings-page.test.tsx`** | `jsdom` | **BLOCKED** | Hôte limité à Node `v20.18.1` (Node `20.19+` / `22` non installé ; socket Docker non accessible sans privilèges root). `vitest.config.ts` conservé intact. |
| **Vitest — `supplier-invoice-edit.test.tsx`** | `jsdom` | **BLOCKED** | Idem (requiert Node `20.19+` / `22`). |
| **Vitest — `stock-tab.test.tsx`** | `jsdom` | **BLOCKED** | Idem. |
| **Vitest — `hierarchical-bl-invoice-selector.test.tsx`** | `jsdom` | **BLOCKED** | Idem. |
| **Vitest — `document-address-print.test.tsx`** | `jsdom` | **BLOCKED** | Idem. |
| **Vitest — `sales-quote-print-and-form.test.tsx`** | `jsdom` | **BLOCKED** | Idem. |
| **Vitest — `enterprise-registration.test.tsx`** | `jsdom` | **BLOCKED** | Idem. |

---

## 3. STEP 3 — Validation des Builds

| Build | Commande | Statut | Détail exact |
| :--- | :--- | :--- | :--- |
| **Backend Solution (Release)** | `dotnet build wood-app.api/ms.webapp.api.acya.sln -c Release` | **PASSED** | `0` erreur, `2` warnings préexistants (`CommercialDocumentTemplate.cs:148`, `ProductionLaborTrackingTests.cs:962`), `27.49 s`. |
| **Frontend Production (`next build`)** | `cd elance-app.ui && npm run build` | **BLOCKED** | Sandbox hors ligne : `next/font/google` ne peut pas joindre `https://fonts.googleapis.com/css2?family=DM+Sans:wght@100..1000&display=swap`. Socket Docker (`unix:///var/run/docker.sock`) refusé (`permission denied`, non-root). Aucune erreur de compilation TS/React détectée avant l'échec réseau. À exécuter via le builder Docker `node:20-alpine` sur hôte connecté avant déploiement. |

---

## 4. STEP 4 — Matrice UAT (19 Scénarios — Données isolées)

Légende :
- **PASS (Automatisé)** : Vérifié par test automatisé sur base InMemory isolée (`tenant_quarry_test`) / Vitest sans toucher la production.
- **BLOCKED (UAT navigateur requis)** : Nécessite un environnement applicatif connecté + navigateur sur un tenant UAT isolé pour validation visuelle/interactive finale.

| # | Scénario UAT | Statut | Preuve / Motif |
| :--- | :--- | :--- | :--- |
| **1** | Création article unité `T` | **PASS (Automatisé)** | `ArticleMeasurementUnitsTests` + `measurement-units.vitest.ts` |
| **2** | Création article unité `KG` | **PASS (Automatisé)** | `ArticleMeasurementUnitsTests` + `measurement-units.vitest.ts` |
| **3** | Création article unité `SAC` | **PASS (Automatisé)** | `ArticleMeasurementUnitsTests` + `measurement-units.vitest.ts` |
| **4** | Création article unité `BIGBAG` | **PASS (Automatisé)** | `ArticleMeasurementUnitsTests` + `measurement-units.vitest.ts` |
| **5** | Article carrière `M3` sans dimensions | **PASS (Automatisé)** | `ArticleMeasurementUnitsTests` (`IsWood=false`, `Unit="M3"`, zéro modale bois) |
| **6** | Article bois `M3` avec dimensions | **PASS (Automatisé)** | `ArticleMeasurementUnitsTests` + `StockTransferTests` + `SupplierInvoiceUpdateWave1Tests` |
| **7** | Matériau `M2` avec saisie directe | **PASS (Automatisé)** | `measurement-units.vitest.ts` + `invoice-math.vitest.ts` (saisie directe activée sur tous les formulaires) |
| **8** | Calculateur surface verre optionnel (`GlassSurfaceDialog`) | **BLOCKED (UAT navigateur requis)** | Bouton optionnel vérifié en revue de code et test statique ; interaction modale à valider visuellement dans le navigateur sur tenant UAT. |
| **9** | Achats & Factures fournisseurs | **PASS (Automatisé)** | `SupplierInvoiceUpdateWave1Tests` + `supplier-invoice-edit.vitest.ts` + suppression `categoryid === 1` vérifiée |
| **10** | Ventes, BL & Factures | **PASS (Automatisé)** | `InvoicingFoundationTests` + `PhaseCHierarchicalInvoicingTests` |
| **11** | Facturation partielle de BL (9 entières / 7 décimales) | **PASS (Automatisé)** | `invoice-math.vitest.ts` (7/7) |
| **12** | Inventaire & Ajustements stock (totaux groupés par unité) | **PASS (Automatisé)** | `measurement-units.vitest.ts` + revue de code `inventory/new` & `inventory/[id]/edit` |
| **13** | Transfert stock création & édition (`IsWood` vs `M3`) | **PASS (Automatisé)** | `StockRepository_GetStockTransfersInfosDetails_PropagatesIsWoodSeparatelyFromM3` + `StockTransferTests` |
| **14** | Analytics & Marges (`WoodStockVolumeM3` vs carrière `M3`) | **PASS (Automatisé)** | `AnalyticsService_UnsoldMerchandise_SeparatesQuarryM3FromWoodM3` + `UnsoldMerchandiseAnalyticsTests` |
| **15** | Import Excel (alias, casse, espaces, rejet ligne, legacy, immutabilité) | **PASS (Automatisé)** | `ImportService_NormalizesAliases_RejectsUnknownWithRowNumber_PreservesLegacy_AndEnforcesImmutability` |
| **16** | Impression Frontend (Standard & Light, codes longs `BIGBAG`/`PALETTE`/`ROULEAU`) | **BLOCKED (UAT navigateur requis)** | CSS `.col-unit` (`15mm` / `10%`, `white-space: nowrap`) et `formatQuantity` centralisé vérifiés ; rendu visuel A4/impression à confirmer en UAT navigateur. |
| **17** | PDF Backend QuestPDF (colonne `Unité`, entiers/décimales, codes longs) | **PASS (Automatisé)** | `CommercialDocumentTemplate_GeneratesValidPdfWithUnitColumnAndLongUnitCodes` (`%PDF-` valide) |
| **18** | Consultation anciens documents & valeurs legacy | **PASS (Automatisé)** | `ArticleController_Put_AllowsUnitChangeWhenNoHistory_AndAllowsUnrelatedEditWithLegacyUnit` + `PhaseCHierarchicalInvoicingTests` |
| **19** | Immutabilité HTTP 409 (7 sources historiques y compris stock = 0) | **PASS (Automatisé)** | `ArticleController_Put_Returns409_WhenChangingUnitWithAnyHistoricalSource` (7/7 cas Theory) |

**Bilan UAT :** **17/19 PASS (Automatisé)**, **0 FAIL**, **2 BLOCKED (validation visuelle navigateur sur tenant UAT isolé : scénarios #8 et #16)**.

---

## 5. STEP 5 — Revue finale du code

- **Diff Git complet inspecté :** 40 fichiers modifiés + 4 fichiers créés (2 sources + 2 suites de tests) + 3 rapports docs. Aucune modification hors périmètre (à l'exception de la correction déterministe explicitement autorisée en Step 1 dans `PhaseCHierarchicalInvoicingTests.cs:846`).
- **Immutabilité historique :** HTTP 409 (`ARTICLE_UNIT_IMMUTABLE`) appliqué sur les 7 tables historiques (`DocumentMerchandises`, `Stocks` même à `0`, `ProductionInputs`, `ProductionSteps`, `ChantierMaterialConsumptions`, `PurchasePriceHistories`, `SalesPriceHistories`) et géré par toast explicite dans `use-articles.ts`.
- **Isolation multi-tenant :** Zéro occurrence `categoryid === 1` restante dans `elance-app.ui/src/` (garanti par test automatisé) ; aucune requête cross-tenant.
- **Séparation `M3` / `IsWood` :** Strictement pilotée par `Article.IsWood` (y compris transferts et Analytics).
- **`M2` / `GlassSurfaceDialog` :** Saisie directe toujours active ; calculateur de surface strictement optionnel ; aucune migration SQL.
- **Rétrocompatibilité :** `tbl_article.unit` inchangée (`text NULL`), valeurs legacy préservées si non modifiées, zéro conversion automatique introduite.

---

## 6. Avis technique final

### **Verdict : GO (sous réserve des 3 prérequis environnement hors sandbox avant déploiement production)**

1. Exécuter les **7 fichiers Vitest `jsdom`** sur un runtime Node `20.19+` ou `22`.
2. Exécuter le **build production Next.js** (`docker compose build elance-app-ui` / `npm run build`) sur un hôte disposant de l'accès réseau vers `fonts.googleapis.com`.
3. Valider visuellement les **2 scénarios navigateur** (#8 `GlassSurfaceDialog` optionnel et #16 rendu impression A4 des codes longs) sur un tenant UAT isolé.

Aucune régression critique détectée. En attente de votre validation finale pour commit / PR ou passage en recette UAT.
