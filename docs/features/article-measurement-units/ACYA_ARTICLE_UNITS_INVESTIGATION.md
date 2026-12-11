# ACYA / ÉLANCÉ — Investigation Technique
## Extension des unités de mesure des articles

> **Statut :** Investigation READ-ONLY terminée — Aucune modification de code, de base de données ou de configuration effectuée.
> **Date :** 2026-12-11
> **Branche auditée :** `feat/supplier-invoice-update-uat`
> **Avis technique final :** **GO (sous conditions)** — Extension faisable à faible coût architectural et sans migration SQL obligatoire, sous réserve de corriger préalablement 4 couplages critiques identifiés dans le code existant.

---

## 1. Résumé exécutif

L'extension des unités de mesure des articles dans **Élancée (ACYA App)** vers les 16 unités cibles (`PCS`, `M3`, `M2`, `ML`, `T`, `KG`, `Q`, `SAC`, `BIGBAG`, `PALETTE`, `BOITE`, `CARTON`, `L`, `BIDON`, `SEAU`, `ROULEAU`) est **techniquement viable et structurellement compatible** avec le socle existant, sans nécessiter de refonte lourde ni de migration destructive en base de données.

### Constats majeurs (Faits vérifiés)

1. **Base de données ouverte sans contrainte bloquante :** L'unité d'un article est stockée uniquement dans `tbl_article.unit` sous forme de colonne `text NULL`, sans contrainte `CHECK`, sans `enum` PostgreSQL et sans clé étrangère. Aucune colonne `unit` n'existe dans `tbl_merchandise`, `tbl_document_merchandise` ni `tbl_stock`.
2. **Moteur de calcul financier et de stock agnostique à l'unité :** Les calculs de lignes de vente/achat (`Qté × P.U. HT × (1 - Remise)`), de valorisation CMP, de marges commerciales et d'alertes de stock minimum opèrent sur des valeurs numériques pures, en supposant implicitement qu'un même article conserve une unité unique tout au long de son cycle de vie.
3. **Protection du bois globalement saine mais 2 fuites `M3` identifiées :** Dans la majorité du système, le mécanisme dimensionnel du bois est piloté par le booléen `Article.IsWood` (et non par l'unité `M3`). Toutefois, **deux endroits couplent directement la chaîne `"M3"` au comportement bois** :
   - **Frontend :** `stock-transfer-edit-dialog.tsx` (L152) déduit `isWood` si `unit` contient `"M3"` ou `"MÈTRE 3"`.
   - **Backend :** `AnalyticsService.cs` (L701, L706) classe tout article ayant `Unit == "M3"` dans le KPI `WoodStockVolumeM3`, même si `IsWood == false`.
4. **Couplage critique découvert sur `M2` (Verre / Surface) :** Sur le frontend, **11 écrans** (ventes, achats, retours, inventaires, transferts) activent automatiquement `isGlassArticle = (article.unit?.toUpperCase() === 'M2')`, ce qui verrouille la saisie directe de quantité et impose la modale `GlassSurfaceDialog` (`nbpieces × hauteur × largeur`). Un matériau de construction vendu au `M2` (ex. carrelage, géotextile, enduit) subirait ce comportement par effet de bord.
5. **Autres écarts critiques découverts :**
   - **Hardcoding `categoryid === 1` :** Les écrans d'inventaire (`inventory/new`, `inventory/[id]/edit`) et de transfert (`stock/transfer/new`) détectent le bois via `article.categoryid === 1` au lieu de `article.iswood`, ce qui est risqué en multi-tenant.
   - **Addition inter-unités erronée :** Ces mêmes 3 écrans additionnent aveuglément toutes les quantités d'articles non-bois (`M2`, `ML`, `PCS`, `T`, `SAC`...) dans un total unique affiché avec le suffixe hardcodé `PCS`.
   - **Absence de garde-fou sur le changement d'unité :** `ArticleController.Put` autorise la modification libre de `Unit` et `IsWood` même si l'article possède déjà du stock ou des documents historiques, ce qui corrompt silencieusement les historiques, le CMP et les marges (car `tbl_document_merchandise` ne stocke pas de snapshot d'unité).

### Distinction Faits vérifiés vs Hypothèses

- **Faits vérifiés :** Tous les chemins de fichiers, numéros de lignes, schémas SQL, règles de calcul, énumérations et comportements décrits dans ce rapport ont été vérifiés directement dans le dépôt (`wood-app.api/`, `elance-app.ui/`, `bo-acya-app/`, `qwerty-app/`).
- **Hypothèses / Points à confirmer :**
  - Les données actuellement présentes en base de production sur les différents tenants (`tenant_*`) n'ont pas été interrogées (règle READ-ONLY stricte sans accès SQL). Il est supposé que les articles existants utilisent majoritairement `PCS`, `M3`, `M2`, `ML` et les unités de service (`FORFAIT`, `HEURE`, etc.), ainsi que d'éventuelles valeurs libres issues d'imports Excel (`ImportService.cs`).
  - L'existence éventuelle d'une application mobile externe consommant les API d'articles n'est pas visible dans ce monorepo (seule la gestion de distribution d'APK/IPA existe dans `MobileReleasesController.cs`).

---

## 2. État actuel de l'architecture

### 2.1 Absence de référentiel centralisé des unités

- **Côté Backend (`wood-app.api/`) :** Il n'existe **aucun `enum`**, **aucune classe de constantes**, **aucune table de référence**, **aucune nature `AppVariable`** et **aucun script de seed SQL** définissant les unités de mesure. L'unité est une simple chaîne de caractères libre (`string? Unit`).
- **Côté Backoffice (`bo-acya-app/`) :** Aucune référence aux unités de mesure d'articles.
- **Côté Frontend (`elance-app.ui/`) :** Les unités sont définies de manière fragmentée et codées en dur :
  1. Un enum TypeScript `QuantityUnits` dans `elance-app.ui/src/types/article.ts` (L1–L6) contenant uniquement 4 valeurs marchandise (`M3`, `M2`, `ML`, `PCS`).
  2. Une liste de 7 unités de service codées en dur en JSX dans `elance-app.ui/src/components/articles/article-form-dialog.tsx` (L708–L717) : `FORFAIT`, `HEURE`, `JOUR`, `PCS`, `PRESTATION`, `MOIS`, `KM`.
  3. Un ensemble `INTEGER_UNITS` dans `elance-app.ui/src/lib/invoice-math.ts` (L25–L38) contrôlant la saisie entière lors de la facturation partielle de BL.
  4. Des valeurs par défaut disparates selon les modules (`"PCS"`, `"Pcs"`, `"m3"`, `"M3"`, `"U"`, `"Unité"`, `"Unite"`, `"Tonnes"`, `"Forfait"`).

### 2.2 Modèle de stockage relationnel

```text
tbl_article (id, reference, description, iswood, unit [text NULL], minquantity, lengths, idthickness, idwidth, articletype)
    │
    ├── 1:N ──► tbl_merchandise (id, articleid, packagereference, isinvoicible, allownegativstock)  [PAS de colonne unit]
    │               │
    │               ├── 1:N ──► tbl_stock (id, merchandiseid, quantity, minimumstock)              [PAS de colonne unit]
    │               │
    │               └── 1:N ──► tbl_document_merchandise (id, documentid, merchandiseid, quantity, unitprice_ht, ...) [PAS de colonne unit]
    │                               │
    │                               └── 1:1 ──► tbl_quantity_mouvements (id, document_merchandise_id, quantity, lengthids)
    │                                               │
    │                                               └── 1:N ──► tbl_list_of_lengths (numberofpieces, quantity, lengthappvarid, customlengthcm, totalwidthcm)
    │
    └── (Dénormalisation secondaire)
            ├── ChantierMaterialRequirement / ChantierMaterialConsumption ("Unit" VARCHAR(50) NOT NULL DEFAULT 'Unite')
            └── ProductionInput ("Unit" VARCHAR(50) NULL)
```

---

## 3. Cartographie complète (Database / Backend / Frontend)

### 3.1 Base de données PostgreSQL

| Table | Colonne(s) liées | Type & Contraintes | Fichier de référence |
| :--- | :--- | :--- | :--- |
| `tbl_article` | `unit` | `text NULL` (aucun `DEFAULT`, aucun `CHECK`, aucun `NOT NULL`, aucun index) | `wood-app.api/db/FullDb_Migration/full_migration.sql` (L362), `wood-app.api/db/wood/v0.00/script.sql` (L331) |
| `tbl_article` | `iswood`, `lengths`, `idthickness`, `idwidth`, `articletype` | `boolean NOT NULL`, `text NULL`, `integer NULL` (FK `tbl_appvariable`), `integer NOT NULL DEFAULT 0` | `wood-app.api/db/FullDb_Migration/full_migration.sql` (L357, L367, L373–L375) |
| `tbl_merchandise` | *(aucune)* | Lié à `tbl_article(id)` via `articleid integer NOT NULL ON DELETE RESTRICT` | `wood-app.api/db/FullDb_Migration/full_migration.sql` (L401–L415) |
| `tbl_document_merchandise` | *(aucune)* | `quantity numeric(19,4) NOT NULL`, `unitprice_ht numeric(19,4) NOT NULL` | `wood-app.api/db/FullDb_Migration/full_migration.sql` (L425–L443) |
| `tbl_stock` | *(aucune)* | `quantity double precision`, `minimumstock double precision` | `wood-app.api/db/FullDb_Migration/full_migration.sql` (L480–L490) |
| `tbl_list_of_lengths` | `numberofpieces`, `quantity`, `lengthappvarid`, `customlengthcm`, `totalwidthcm` | Détail dimensionnel des lignes bois | `wood-app.api/db/FullDb_Migration/full_migration.sql` (L504–L514), `wood-app.api/db/wood/V0.24/V0.24__add_customlength_to_list_of_lengths.sql` (L7–L8) |
| `tbl_chantier_material_requirement` & `consumption` | `"Unit"` | `VARCHAR(50) NOT NULL DEFAULT 'Unite'` | `wood-app.api/db/FullDb_Migration/full_migration.sql` (L1530, L1547) |
| `tbl_production_input` | `"Unit"` | `VARCHAR(50) NULL` | `wood-app.api/db/FullDb_Migration/full_migration.sql` (L1710), `wood-app.api/db/wood/v0.28/V0.28__add_production_module.sql` (L76) |

### 3.2 Backend .NET (`wood-app.api/`)

#### Entités & Configurations EF Core
- `wood-app.api/src/ms.webapp.api.acya.core/Entities/Product/Article.cs` (L15, L19–L20, L29, L49–L53) : `IsWood`, `MinQuantity`, `Unit`, `Lengths`, `ThicknessId`, `WidthId`.
- `wood-app.api/src/ms.webapp.api.acya.infrastructure/Configurations/Stock/ArticleConfiguration.cs` (L17, L21–L22, L27, L34–L35, L42–L43) : `entity.Property(e => e.Unit).HasColumnName("unit");` (sans longueur max ni valeur par défaut).
- `wood-app.api/src/ms.webapp.api.acya.core/Entities/Product/Merchandise.cs` : pas de propriété `Unit`.
- `wood-app.api/src/ms.webapp.api.acya.core/Entities/Chantier/ChantierMaterialRequirement.cs` (L33) : `Unit = "Unité"`.
- `wood-app.api/src/ms.webapp.api.acya.core/Entities/Production/ProductionInput.cs` (L28) : `string? Unit`.

#### DTOs exposant l'unité
- `Entities/DTOs/ArticleDto.cs` (L19–L22, L39–L40, L63) : `unit`, `iswood`, `thicknessid`, `widthid`, `lengths`.
- `Entities/DTOs/ArticleImportDto.cs` (L12) : `string? Unit`.
- `Entities/DTOs/MerchandiseDto.cs` (L80, L82, L196, L199) : `article` (`ArticleDto`), `lisoflengths`, `MerchandiseSettingsItemDto.Unit` & `IsWood`.
- `Entities/DTOs/StockQuantityDto.cs`, `StockValuationDto.cs` (L9), `StockTransferDto.cs` (L100), `StockMovementTimelineDto.cs` (L24) : `Unit`.
- `Entities/DTOs/InvoiceableBlDto.cs` (L48) : `unit`, `is_wood`.
- `Entities/DTOs/UnsoldMerchandiseDto.cs` (L82–L83), `ProfitMarginDto.cs` (L10), `DeepSearchDtos.cs` (L14, L51), `ReportDtos.cs` (L39), `AiSalesDtos.cs` (L16, L42, L87).

#### Controllers, Services & Repositories
- `Controllers/ArticleController.cs` (`Add` L36–L89, `Put` L110–L225) : **aucune validation** de `dto.unit`, aucune cohérence `IsWood`/`Unit`, aucun blocage de modification d'unité sur article utilisé.
- `Controllers/MerchandiseController.cs` (L112–L122) : génération de `packagereference` basée sur `_mArticle.IsWood`.
- `Controllers/DocumentController.cs` (L1432–L1467, L2832–L2867) & `Controllers/InventoryController.cs` (L240–L265, L370–L405) : persistance de `ListOfLengths` telle que fournie par le client.
- `Controllers/DeepSearchController.cs` (L88, L410, L541–L606) : fallback `"Pcs"` ; calcul de marges et CMP sans inspection d'unité.
- `Controllers/AI/AiSalesController.cs` (L123, L173, L329–L359, L380) : fallback `a.Unit ?? (a.IsWood ? "m3" : "Pcs")` ; détail par longueur piloté par `article.IsWood`.
- `Services/AnalyticsService.cs` (L670–L729) : **seul service backend qui teste la chaîne `"M3"`** pour agréger `WoodStockVolumeM3` vs `NonWoodStockQuantitiesByUnit`.
- `Services/InvoicingService.cs` (L462–L463) : assigne `"FORFAIT"` pour `LineType.TransportFee`, sinon `Articles.Unit`.
- `Services/InvoiceCalculationEngine.cs` (L48) : calcul purement arithmétique (`Quantity * UnitPriceHT`).
- `Services/StockService.cs` (L1602, L1637, L1649–L1670, L1778–L1897) : projection `Unit`, valorisation CMP agnostique, `CreateQuantityMovement`.
- `Services/ImportService.cs` (L268, L463, L477, L496, L500) : import Excel/CSV de `Unit` en texte brut sans normalisation ni validation.
- `Services/PdfTemplates/CommercialDocumentTemplate.cs` (L203–L233) : **n'affiche pas de colonne Unité** et formate toutes les quantités en `N3`.
- `Repositories/StockRepository.cs` (L570, L858, L938, L952, L994–L996) : détail par longueur filtré par `article.IsWood`.
- `Repositories/ProductionRepository.cs` (L207, L333, L534, L1329) : copie `Merchandise.Articles.Unit` dans `ProductionInput.Unit`.

### 3.3 Frontend Next.js (`elance-app.ui/`)

#### Définitions et utilitaires
- `elance-app.ui/src/types/article.ts` (L1–L6, L56) : `enum QuantityUnits` (`m3`, `m2`, `ml`, `pcs`), `Article.unit: string`, `Article.iswood: boolean`.
- `elance-app.ui/src/lib/invoice-math.ts` (L25–L38, L120–L135, L182–L204) : `INTEGER_UNITS`, `isIntegerUnit()`, `formatQuantityInput()`, `validateLineQuantityInput()`.
- `elance-app.ui/src/components/print/print-utils.ts` (L29–L43) : `formatQuantity(quantity, unit)` (force 3 décimales si `M2`, `M3`, `MÈTRE 3`, `METRE 3`).
- `elance-app.ui/src/lib/wood-stock-utils.ts` (L26–L45, L75–L105) : extraction dimensions depuis référence et calcul volume bois.

#### Formulaires de création/édition d'articles
- `elance-app.ui/src/components/articles/article-form-dialog.tsx` :
  - L106, L169, L371 : valeur par défaut `"PCS"` (marchandise) ; L393 : `"FORFAIT"` (service).
  - L124–L128 : `isWoodCategory` basé sur la description de catégorie contenant `'bois'` (insensible à la casse).
  - L209–L213 & L699 : force `unit = "M3"` et verrouille le `<Select>` lorsque `isWoodCategory === true`.
  - L708–L722 : `<Select>` hardcodé (7 items services ou `Object.values(QuantityUnits)`).
- `elance-app.ui/src/app/articles/page.tsx` (L118–L125, L138, L258, L518) : affichage liste, formatage quantité, export Excel (`'Unité': article.unit || ''`).

#### Écrans Documents, Stock & Inventaire contenant des références codées en dur
- **Ventes :** `src/components/sales/document-form-shell.tsx` (L589–L595, L801–L802, L921–L922, L1061–L1062, L2699, L2714, L2952), `src/components/sales/document-detail-drawer.tsx` (L112–L118, L459).
- **Achats :** `src/app/purchases/receipt/new/page.tsx` (L346, L529, L1396), `src/app/purchases/receipt/[id]/edit/page.tsx` (L343, L526, L1328), `src/app/purchases/order/new/page.tsx` (L378, L1167), `src/app/purchases/invoice/new/page.tsx` (L420, L1322), `src/app/purchases/invoice/[id]/edit/page.tsx` (L250, L479), `src/components/purchases/supplier-return-form.tsx` (L227, L292, L381).
- **Stock & Transferts :** `src/app/stock/transfer/new/page.tsx` (L90–L96, L179, L219, L593, L637–L638, L818–L822), `src/components/stock/stock-transfer-edit-dialog.tsx` (L119–L125, L152, L178), `src/components/stock/stock-list-by-category.tsx` (L74–L81, L176–L185), `src/components/stock/stock-timeline-panel.tsx` (L60–L66), `src/components/stock/stock-transfers-list.tsx` (L69–L75), `src/components/stock/stock-transfer-details-dialog.tsx` (L49–L55), `src/components/stock/global-transfer-confirm-dialog.tsx` (L48–L54), `src/components/stock/stock-purchase-cost-panel.tsx` (L108–L114).
- **Inventaire :** `src/app/inventory/new/page.tsx` (L75–L81, L147, L172, L429–L430, L515–L519), `src/app/inventory/[id]/edit/page.tsx` (L78–L84, L136–L137, L208, L233, L476–L477, L587–L591), `src/lib/excel-inventory.ts` (L51, L75, L103, L182 — aucune colonne Unité, repose sur `article.iswood`).
- **Impression Frontend :** 11 templates sous `src/components/print/` (`invoice-*`, `delivery-note-*`, `quote-*`, `purchase-*`, `stock-transfer-*`, `articles-inventory-standard.tsx`, `stock-inventory-list-standard.tsx`, `registered-inventory-standard.tsx`, `stock-purchase-cost-standard.tsx`, `stock-print-label.tsx`) — affichent `article?.unit || 'PCS'` et dupliquent une fonction locale `formatQuantity`.
- **Modules secondaires :** `src/app/chantiers/tabs/MateriauxTab.tsx` (L45, L130, L146, L158, L176, L714–L720 — champ texte libre pré-rempli depuis `article.unit`), `src/app/production/` (`CompleteStepModal.tsx:144`, `MaterialsTab.tsx:89`, `StepsTab.tsx:502` — fallback `'U'`).

---

## 4. Analyse des calculs

### 4.1 Articles
- **Création / Modification :** Le prix HT est dérivé du prix TTC (`sellprice_ht = sellprice_ttc / (1 + tva / 100)` dans `article-form-dialog.tsx:216-227`). Indépendant de l'unité.
- **Consultation / Recherche :** Filtrage par texte, catégorie, sous-catégorie et `IsWood`. Indépendant de l'unité.
- **Catégories / Sous-catégories :** Seules les catégories dont la description contient `"bois"` et les sous-catégories `"BD"` (Bois de Débit) et `"BB"` (Bois Blanc) déclenchent des règles métier spécifiques.

### 4.2 Achats
- **Commandes fournisseurs, Réceptions, Factures fournisseurs :**
  - Calcul par ligne : `cost_ht = quantity * unitprice_ht`, `cost_net_ht = cost_ht * (1 - discount / 100)`, `cost_ttc = cost_net_ht * (1 + tva / 100)`.
  - Dernier prix d'achat (`ArticleRepository.GetLastPurchasePrice`, L60–L75) : `lastPurchase.CostTTC / lastPurchase.Quantity`.
  - **Hypothèse implicite :** Toutes les réceptions et factures fournisseurs d'un même article sont exprimées dans **la même unité** que `Article.Unit`.

### 4.3 Ventes & Marges commerciales
- **Devis, Commandes clients, BL, Factures :**
  - `InvoiceCalculationEngine.cs` (L48) et `document-form-shell.tsx` effectuent des calculs ligne par ligne totalement agnostiques à l'unité.
  - **Facturation partielle de BL (`elance-app.ui/src/lib/invoice-math.ts`, L25–L38, L120–L123, L182–L204) :** Les unités présentes dans `INTEGER_UNITS` (`U`, `UNIT`, `UNITE`, `UNITÉ`, `PCE`, `PC`, `PCS`, `PIECE`, `PIÈCE`, `FORFAIT`, `COLIS`, `LOT`) interdisent les décimales. Les nouvelles unités conditionnées (`SAC`, `BIGBAG`, `PALETTE`, `BOITE`, `CARTON`, `BIDON`, `SEAU`, `ROULEAU`) n'y figurent pas encore (elles autoriseraient donc les décimales par défaut, comme `T`, `KG`, `Q`, `M3`, `M2`, `ML`, `L`).
  - **Marges commerciales (`DeepSearchController.cs`, L541–L606) :** Calcule le prix de vente moyen pondéré (`totalSalesHTNet / qtySold`) et le CMP d'achat (`sum(CostNetHT) / sum(Quantity)`). **Hypothèse implicite :** unité homogène sur tout l'historique de l'article. Si l'unité d'un article était changée de `T` à `KG` après des mouvements, la marge et le CMP deviendraient faux d'un facteur 1 000.

### 4.4 Synthèse sur les comparaisons et additions de quantités

| Opération | Localisation | Hypothèse d'homogénéité | Comportement avec nouvelles unités |
| :--- | :--- | :--- | :--- |
| Somme de stock par article (`Stock.Quantity`) | `StockService.cs`, `StockRepository.cs` | Même unité par `ArticleId` | **Sûr** tant que `Article.Unit` n'est pas modifié après coup. |
| Alerte stock minimum (`Quantity <= MinimumStock`) | `ReportService.cs:182-184`, `StockService.cs:1624-1632` | Même unité que `Article.Unit` | **Sûr** (comparaison intra-article). |
| Valorisation stock global (CMP × Qté) | `StockService.cs:1778-1897` | Même unité par `ArticleId` | **Sûr** (valeurs monétaires additionnées, pas les quantités). |
| Agrégation stock par unité | `stock-list-by-category.tsx:176-185`, templates d'impression stock | Groupement dynamique par `unit` | **Sûr** (s'adapte automatiquement aux nouvelles unités). |
| **Total "Autres Articles" (Inventaire & Transfert)** | `inventory/new:429-430,519`, `inventory/[id]/edit:476-477,591`, `stock/transfer/new:637-638,822` | **FAUSSE** : additionne tous les non-bois | **BUG EXISTANT AMPLIFIÉ :** somme `T` + `KG` + `SAC` + `M3` (carrière) et affiche `PCS`. |
| **KPI `WoodStockVolumeM3` (Articles dormants)** | `AnalyticsService.cs:699-710` | **FAUSSE** : assimile `Unit == "M3"` à `IsWood` | **BUG :** additionne le `M3` de gravier avec le `M3` de bois. |
| **Compteur `totalSelectedQuantityScaled`** | `elance-app.ui/src/lib/invoice-math.ts:64` | Somme brute des quantités sélectionnées multi-lignes | Impact cosmétique uniquement (le calcul financier est par ligne). |

---

## 5. Analyse spécifique au bois (Protection du mécanisme dimensionnel)

### 5.1 Fonctionnement actuel vérifié

1. **Identification d'un article bois :**
   - À la création/édition (`article-form-dialog.tsx:124-128, 264`), `iswood = true` si la catégorie sélectionnée a une description contenant `"bois"` et `type !== ArticleType.Service`. L'unité est alors forcée à `"M3"` et le champ est verrouillé (`disabled={isWoodCategory}`).
   - En base, le drapeau de vérité est `tbl_article.iswood` (`boolean NOT NULL`).
2. **Stockage des dimensions :**
   - Sur l'article : `idthickness` (FK `tbl_appvariable` nature `thickness`, en mm → m), `idwidth` (FK `tbl_appvariable` nature `width`, en mm → m), `lengths` (liste JSON/texte de longueurs autorisées).
   - Sur les mouvements de documents/inventaires : `tbl_quantity_mouvements` + `tbl_list_of_lengths` (`numberofpieces`, `quantity`, `lengthappvarid`, `customlengthcm`, `totalwidthcm`).
3. **Calcul du volume :**
   - **Fait vérifié critique :** Le calcul volumétrique est effectué **exclusivement côté frontend**. Le backend ne recalcule jamais le volume à partir des dimensions ; il persiste la `quantity` envoyée par le client.
   - Bois standard (`wood-lengths-dialog.tsx:199,226`) : `volume = nbpieces × length(m) × thickness(m) × width(m)`.
   - Bois de Débit — sous-catégorie `BD` (`wood-bd-lengths-dialog.tsx:100-103`) : `volume = thickness(m) × (longueurCm / 100) × (totalLargeurCm / 100)`.
   - Bois Blanc — sous-catégorie `BB` : dispense de la validation obligatoire de `packagereference` (colis).
4. **Transmission aux documents et impact stock/prix :**
   - Les lignes transmettent `quantity` (volume total en $m^3$) + `lisoflengths[]`.
   - Le prix unitaire (`unitprice_ht`) est un prix au $m^3$ ; le stock principal (`tbl_stock.quantity`) stocke le volume en $m^3$, et le stock détaillé par longueur est reconstitué en sommant `±numberofpieces` dans `tbl_list_of_lengths` (`StockRepository.cs:994-996`) uniquement pour `article.IsWood == true`.

### 5.2 Audit de la règle impérative : `M3` commercial vs `IsWood`

**Cas cible :** *Gravier 8/15 — Catégorie : Produits de carrière (`iswood = false`) — Unité : `M3` — Quantité : `12` — P.U. : `45 DT` — Total : `540 DT`.*

| Écran / Service | Comment le bois est détecté | Comportement pour Gravier 8/15 (`iswood=false`, `unit="M3"`) | Verdict |
| :--- | :--- | :--- | :--- |
| Création/Édition Article (`article-form-dialog.tsx:124-128`) | `category.description.includes('bois')` | `iswood = false`, aucune épaisseur/largeur/longueur exigée, `unit = "M3"` sélectionnable | **OK** |
| Ventes (`document-form-shell.tsx:801,921,1061`) | `article.iswood` | Saisie directe `12`, total `540 DT`, aucune modale bois | **OK** |
| Achats (`purchases/{order,receipt,invoice}/*`, `supplier-return-form.tsx`) | `article.iswood` *(mais `categoryid === 1` pour colis)* | Saisie directe `12` *(sauf si catégorie Carrière a `id === 1` sur un nouveau tenant !)* | **À CORRIGER** (`categoryid === 1`) |
| Nouvel Inventaire & Édition (`inventory/new:147`, `inventory/[id]/edit:136,208`) | `article.categoryid === 1` | **RISQUE MULTI-TENANT :** si la première catégorie créée chez le client carrière obtient `id = 1`, elle sera traitée comme du bois ! | **KO — À CORRIGER** |
| Nouveau Transfert (`stock/transfer/new:179`) | `article.categoryid === 1` | Même risque multi-tenant que l'inventaire | **KO — À CORRIGER** |
| **Édition Transfert (`stock-transfer-edit-dialog.tsx:152`)** | **`unit.includes('M3') \|\| exitDocLengths.length`** | **VIOLATION DIRECTE DE LA RÈGLE IMPÉRATIVE :** ouvre `WoodLengthsDialog` pour du Gravier en `M3` ! | **KO — BLOQUANT** |
| **Analytics Dormants (`AnalyticsService.cs:701,706`)** | **`i.IsWood \|\| i.Unit == "M3"`** | **VIOLATION :** fusionne le stock de Gravier `M3` dans `WoodStockVolumeM3` | **KO — À CORRIGER** |
| Stock par longueur Backend (`StockRepository.cs:858,938`) | `article.IsWood` | Ignoré proprement | **OK** |
| Colis Backend (`MerchandiseController.cs:112`) | `_mArticle.IsWood` | Génère une référence colis standard (sans épaisseur/largeur) | **OK** |
| Formatage quantité (`formatQuantity` dans ~16 fichiers) | `unit.includes('M3')` | Formate `12` en `12,000` (3 décimales) — cosmétique, acceptable ou configurable | **OK / Mineur** |

### 5.3 Alerte connexe découverte : Couplage `M2` → `GlassSurfaceDialog`

Dans **11 écrans frontend** (`document-form-shell.tsx`, tous les écrans d'achats, retours fournisseurs, inventaires, nouveau transfert), la condition suivante est codée en dur :
```ts
const isGlassArticle = article.unit?.toUpperCase() === 'M2';
```
Lorsqu'un article a l'unité `M2`, la saisie manuelle de la quantité est **bloquée** et l'utilisateur est forcé de passer par `GlassSurfaceDialog` (saisie `Nombre de pièces × Hauteur × Largeur`).
Pour une entreprise de matériaux de construction vendant du carrelage, du marbre en vrac, du géotextile ou de l'étanchéité au `M2` en quantité simple (ex. `45 M2`), ce couplage **empêchera la saisie simple** sauf s'il est explicitement découplé (ou rendu optionnel).

---

## 6. Analyse des stocks

- **Entrées & Sorties (`DocumentController.cs`, `StockService.cs`) :** Les mouvements incrémentent/décrémentent `tbl_stock.quantity` (`double precision`) sans aucune logique conditionnée par l'unité.
- **Inventaires (`InventoryController.cs`, `inventory/new`, `inventory/[id]/edit`) :**
  - Backend : unit-agnostic.
  - Frontend : 2 défauts à corriger (`categoryid === 1` pour le bois ; total "Autres Articles" additionnant des unités hétérogènes avec suffixe `PCS`).
  - Export/Import Excel inventaire (`src/lib/excel-inventory.ts`) : n'inclut pas de colonne `Unité` ; repose uniquement sur `Est Bois` (`article.iswood`). Non cassé par les nouvelles unités, mais l'affichage de l'unité dans le fichier Excel serait un plus ergonomique.
- **Transferts (`StockService.cs`, `stock/transfer/new`, `stock-transfer-edit-dialog.tsx`) :**
  - Défaut bloquant dans `stock-transfer-edit-dialog.tsx:152` (`isWood` déduit de `M3`).
  - Défaut préexistant noté dans `StockService.CreateQuantityMovement` (`StockService.cs:1649-1670`) : ne copie pas `CustomLengthCm`/`TotalWidthCm` (hors périmètre direct des unités mais à connaître pour le bois `BD`).
- **Ajustements, Stocks négatifs (`allownegativstock`), Alertes de stock minimum (`minquantity`, `minimumstock`) :** Tous comparés en numérique pur sur le même article → **100% compatibles** avec les 16 unités.
- **Écrans de consultation de stock (`stock-list-by-category.tsx`, `depot-dashboard-content.tsx`, impressions stock) :**
  - `stock-list-by-category.tsx:176-185` regroupe déjà dynamiquement les totaux par `unit` (`unitTotals`) → **compatible**.
  - `depot-dashboard-content.tsx:631` utilise `alert.unit || 'm³'` en fallback → affichera correctement l'unité dès qu'elle est renseignée.

---

## 7. Analyse des achats et ventes

- **Cycle Achats (Commandes, Réceptions, Factures fournisseurs, Retours) :**
  - Compatible numériquement avec toutes les nouvelles unités.
  - Attention aux 5 écrans d'achat qui vérifient encore `article.categoryid === 1` pour la gestion du numéro de colis (`receipt/new`, `receipt/[id]/edit`, `invoice/new`, `invoice/[id]/edit`, `supplier-return-form.tsx`) : à aligner sur `article.iswood`.
  - Attention au déclenchement de `GlassSurfaceDialog` sur `M2`.
- **Cycle Ventes (Devis, Commandes, BL, Factures, Avoirs, Facturation partielle de BL) :**
  - Compatible numériquement avec toutes les nouvelles unités.
  - **Facturation partielle de BL (`invoice-math.ts`) :** Vérifier quelles nouvelles unités doivent être ajoutées à `INTEGER_UNITS` (décision métier, voir section 13).
  - **Impressions Frontend (`src/components/print/*`) :** Affichent `article?.unit || 'PCS'` dans la colonne Unité. Compatible sans modification, mais les codes longs (`BIGBAG`, `PALETTE`, `ROULEAU`) doivent être vérifiés visuellement en largeur de colonne (risque de retour à la ligne ou troncature sur format A4/ticket).
  - **PDF Backend QuestPDF (`CommercialDocumentTemplate.cs:203-233`) :** N'affiche actuellement **aucune colonne Unité** et formate toutes les quantités avec 3 décimales (`N3`). Aucun crash possible, mais l'unité n'apparaîtra pas sur les PDF générés côté serveur tant que ce template n'est pas enrichi.
- **Distinction Unité commerciale vs Unité de stockage / Conversions (Phase D) :**
  - **Constat vérifié :** Le système actuel **ne distingue pas** l'unité commerciale de l'unité de stockage/référence. Il n'existe qu'une seule colonne `tbl_article.unit`.
  - **Limitations architecturales pour de futures conversions** (ex. `1 SAC = 50 KG`, `1 T = 1 000 KG`) :
    1. `tbl_document_merchandise` ne stocke ni `unit` ni `conversion_factor` ni `base_quantity` (il n'y a qu'une seule colonne `quantity`).
    2. `tbl_stock` stocke une unique `quantity` sans référence explicite à une unité de base.
    3. `ArticleRepository.GetLastPurchasePrice`, `StockService.GetGlobalStockValuationAsync` et `DeepSearchController` (marges) divisent directement les montants par `document_merchandise.quantity` sans notion de quantité convertie en unité de stock.
  - **Conclusion Phase D :** Ne pas implémenter de conversion en phase 1. Pour ne pas bloquer l'avenir, il suffit de **normaliser strictement les codes d'unités dès maintenant** (majuscules sans accents, référentiel unique) afin qu'une future table `tbl_article_unit_conversion (article_id, from_unit, to_unit, factor)` puisse s'y référer proprement.

---

## 8. Rétrocompatibilité

| Domaine | Impact de l'extension des unités | Migration SQL requise ? |
| :--- | :--- | :--- |
| **Articles existants** | Aucun impact : `tbl_article.unit` accepte déjà tout `text`. Les codes `PCS`, `M3`, `M2`, `ML` et les unités de service existantes restent valides. | **Non** |
| **Anciens documents & Factures validées** | Aucun impact en lecture, impression ou calcul. Attention : `tbl_document_merchandise` lisant `Article.Unit` dynamiquement par jointure, **toute modification ultérieure de `Article.Unit` modifierait rétroactivement l'affichage des anciens documents**. | **Non** |
| **Historiques de prix (`tbl_sell_history`) & Marges** | Aucun impact pour les nouveaux articles. Corrompu uniquement si on change l'unité d'un article déjà vendu/acheté. | **Non** |
| **Mouvements de stock (`tbl_stock`, `tbl_quantity_mouvements`)** | Aucun impact sur l'existant. | **Non** |
| **API Mobiles** | Aucun endpoint mobile lié aux articles/unités dans `wood-app.api/` (seul `MobileReleasesController.cs` existe). **Hypothèse :** si un client mobile externe consomme `GET /api/article`, il reçoit `unit: string` — vérifier qu'il ne possède pas d'enum strict côté mobile. | **Non** |
| **Intégrations externes (TEJ, Qwerty)** | `TejIntegration.cs` (retenue à la source) et `QwertyDataMapper.cs` (journal comptable par taux TVA) n'utilisent pas les unités d'articles. **Aucun impact.** | **Non** |
| **Import Excel d'articles (`ImportService.cs`)** | Lit la colonne `Unit` en texte libre. Une validation trop stricte sans normalisation (ex. `"m3"` → `"M3"`, `"Pièce"` → `"PCS"`) pourrait rejeter d'anciens fichiers Excel d'import. | **Non** |

> **Verdict Migration PostgreSQL :** **Aucune migration SQL n'est strictement obligatoire** pour activer les 16 unités (`tbl_article.unit` est déjà `text NULL` sans contrainte `CHECK`). Une migration SQL deviendrait nécessaire uniquement si l'équipe choisissait d'ajouter une table de référentiel en base ou une colonne `unit` de snapshot sur `tbl_document_merchandise` (non requis pour cette phase).

---

## 9. Risques identifiés

| ID | Sévérité | Risque | Localisation exacte | Mitigation recommandée |
| :--- | :--- | :--- | :--- | :--- |
| **R1** | **Critique** | **Activation erronée de la modale Bois sur un article `M3` non-bois** lors de l'édition d'un transfert de stock | `elance-app.ui/src/components/stock/stock-transfer-edit-dialog.tsx:152` | Remplacer la détection par `d.isWood` (exposer `IsWood` dans `StockTransferDetailsDto` côté backend). |
| **R2** | **Critique** | **Blocage de la saisie simple pour les articles en `M2` non-verre** (`GlassSurfaceDialog` imposé dès que `unit === 'M2'`) | 11 fichiers frontend (`document-form-shell.tsx:802,922,1062`, achats, inventaires, transferts) | Valider la décision métier (Section 13) : découpler la surface verre de l'unité `M2` ou rendre la modale optionnelle sans verrouiller le champ quantité. |
| **R3** | **Élevé** | **Faux positif Bois en multi-tenant** (`categoryid === 1` codé en dur) : chez un client carrière dont la 1re catégorie a `id = 1`, les articles seront traités comme du bois | `inventory/new:147`, `inventory/[id]/edit:136,208`, `stock/transfer/new:179`, et 5 écrans d'achats | Remplacer systématiquement `article.categoryid === 1` par `!!article.iswood`. |
| **R4** | **Élevé** | **Mélange du `M3` carrière avec le `M3` bois dans les KPI Analytics** | `wood-app.api/.../Services/AnalyticsService.cs:701,706` | Filtrer `WoodStockVolumeM3` strictement sur `i.IsWood` (et non `i.IsWood \|\| i.Unit == "M3"`), en laissant les `M3` non-bois dans `nonWoodByUnit["M3"]`. |
| **R5** | **Élevé** | **Corruption silencieuse des historiques, stocks, CMP et marges** si un utilisateur change l'unité d'un article déjà mouvementé | `wood-app.api/.../Controllers/ArticleController.cs:110-136`, `article-form-dialog.tsx:699` | Bloquer la modification de `Unit` (et `IsWood`) côté backend ET frontend dès que l'article possède au moins un document ou un mouvement de stock non nul. |
| **R6** | **Moyen** | **Addition inter-unités erronée** dans les résumés d'inventaire et de transfert (somme `T` + `SAC` + `M3` affichée en `PCS`) | `inventory/new:429-430,519`, `inventory/[id]/edit:476-477,591`, `stock/transfer/new:637-638,822` | Agréger les totaux dynamiquement par unité (comme `stock-list-by-category.tsx:176-185`). |
| **R7** | **Moyen** | **Incohérence de saisie décimale** dans la facturation partielle de BL (`INTEGER_UNITS` incomplet) | `elance-app.ui/src/lib/invoice-math.ts:25-38` | Alimenter `INTEGER_UNITS` depuis le référentiel centralisé des unités (propriété `allowDecimals: boolean`). |
| **R8** | **Faible** | **Casse/format incohérents des fallbacks** (`"Pcs"` vs `"PCS"`, `"m3"` vs `"M3"`, `"Unité"` vs `"U"`) & largeur colonne impression pour `BIGBAG`/`PALETTE`/`ROULEAU` | `DeepSearchController.cs`, `AiSalesController.cs`, `AnalyticsService.cs`, `src/components/print/*` | Normaliser les codes en MAJUSCULES (`PCS`, `M3`, etc.) et vérifier le rendu CSS des colonnes `Unité` sur les templates d'impression. |

---

## 10. Proposition technique d'architecture

### Principe directeur : Extension propre et centralisée, sans sur-ingénierie

Une table SQL dynamique gérée par utilisateur n'est **pas nécessaire** à ce stade (elle complexifierait le multi-tenant, les migrations et les traductions/règles de formatage sans besoin métier exprimé). En revanche, il est impératif de **centraliser le référentiel** en un seul endroit côté backend et un seul endroit côté frontend (ou exposé par un endpoint léger en lecture seule).

### 10.1 Liste définitive et format des codes

Convention : **codes courts, en MAJUSCULES, ASCII pur (sans accents ni espaces)**, immuables en base.

| Code | Libellé (FR) | Affichage court | Catégorie | Décimales par défaut (à valider) |
| :--- | :--- | :--- | :--- | :--- |
| `PCS` | Pièce | `PCS` | Unitaire | Non (entier) |
| `M3` | Mètre cube | `M³` | Volume | Oui (3 déc.) |
| `M2` | Mètre carré | `M²` | Surface | Oui (3 déc.) |
| `ML` | Mètre linéaire | `ML` | Longueur | Oui (3 déc.) |
| `T` | Tonne | `T` | Poids | Oui (3 déc.) |
| `KG` | Kilogramme | `KG` | Poids | Oui (3 déc.) |
| `Q` | Quintal | `Q` | Poids | Oui (3 déc.) |
| `SAC` | Sac | `SAC` | Conditionnement | Non *(à confirmer)* |
| `BIGBAG` | Big Bag | `BIGBAG` | Conditionnement | Non *(à confirmer)* |
| `PALETTE` | Palette | `PALETTE` | Conditionnement | Non *(à confirmer)* |
| `BOITE` | Boîte | `BOITE` | Conditionnement | Non *(à confirmer)* |
| `CARTON` | Carton | `CARTON` | Conditionnement | Non *(à confirmer)* |
| `L` | Litre | `L` | Liquide | Oui (3 déc.) |
| `BIDON` | Bidon | `BIDON` | Conditionnement | Non *(à confirmer)* |
| `SEAU` | Seau | `SEAU` | Conditionnement | Non *(à confirmer)* |
| `ROULEAU` | Rouleau | `ROULEAU` | Conditionnement | Non *(à confirmer)* |

*Note : Les 7 unités de service existantes (`FORFAIT`, `HEURE`, `JOUR`, `PCS`, `PRESTATION`, `MOIS`, `KM`) sont conservées séparément dans le même référentiel sous le groupe `ArticleType.Service`.*

### 10.2 Architecture recommandée par couche

1. **Stockage en base :**
   - Conserver `tbl_article.unit` (`text NULL`). **Aucune migration SQL requise en Phase 1.**
   - Aucun changement sur `tbl_merchandise`, `tbl_document_merchandise`, `tbl_stock`.
2. **Backend (`wood-app.api/`) :**
   - Créer une classe statique centralisée `MeasurementUnits` dans `ms.webapp.api.acya.common/Constants/MeasurementUnits.cs` contenant la liste officielle des unités marchandise et service, leurs métadonnées (`Code`, `Label`, `DisplaySymbol`, `AllowsDecimals`, `Category`, `ForServices`), ainsi qu'une méthode `Normalize(string? unit)` (trim + uppercase) et `IsValid(string? unit, ArticleType type)`.
   - Exposer un endpoint léger en lecture seule `GET /api/article/units` (ou `GET /api/appvariable/units`) retournant le référentiel structuré (utile aussi pour d'éventuels clients mobiles).
   - Dans `ArticleController.Add` et `ArticleController.Put` :
     - Normaliser `dto.unit` en majuscules.
     - Valider que `dto.unit` appartient au référentiel autorisé (ou préserver la rétrocompatibilité sur modification si l'article existant porte une ancienne valeur legacy non modifiée).
     - Si `dto.iswood == true`, imposer `dto.unit == "M3"`.
     - Sur `Put`, si `Unit` ou `IsWood` change alors que l'article est déjà référencé dans `tbl_document_merchandise` ou possède un stock non nul, rejeter avec `409 Conflict` et un message explicite.
   - Dans `StockTransferDetailsDto` / `StockService.cs` : inclure `IsWood` afin que le frontend n'ait plus jamais à deviner le bois via `unit.includes('M3')`.
   - Dans `AnalyticsService.cs` (L701, L706) : baser `WoodStockVolumeM3` uniquement sur `i.IsWood` (et non `i.Unit == "M3"`).
3. **Frontend (`elance-app.ui/`) :**
   - Créer un module centralisé `src/lib/measurement-units.ts` (miroir ou consommateur de `GET /api/article/units`) qui devient la **source de vérité unique** pour :
     - La liste des unités marchandise (groupées visuellement dans le `<Select>` : Unitaire, Dimensions, Poids, Conditionnement, Liquides) et service.
     - Le helper unique `formatQuantity(quantity, unit)` (supprimant les ~16 copies dupliquées).
     - Le helper `isIntegerUnit(unit)` utilisé par `src/lib/invoice-math.ts`.
     - Le libellé d'affichage court (`getUnitDisplay(unit)`).
   - Mettre à jour `article-form-dialog.tsx` pour consommer ce module centralisé (avec possibilité d'afficher une option legacy si un ancien article contient une valeur hors liste).
   - Corriger les 3 points de détection bois erronés (`stock-transfer-edit-dialog.tsx:152`, `inventory/{new,[id]/edit}`, `stock/transfer/new`, et les 5 écrans achats utilisant `categoryid === 1`).
   - Remplacer le total hardcodé `PCS` dans les résumés d'inventaire et de transfert par une agrégation par unité (`Record<string, number>`).
4. **Compatibilité mobile :**
   - L'API `ArticleDto.unit` reste un `string` JSON inchangé → rétrocompatible à 100%.
   - L'endpoint `GET /api/article/units` permettra à une future app mobile de charger dynamiquement la liste sans redéploiement.
5. **Préparation aux conversions futures (sans implémentation) :**
   - La normalisation stricte des codes ASCII majuscules garantit des clés propres pour une future évolution V2 (ex. ajout de `base_unit`, `sales_unit`, `tbl_article_unit_conversion`, et snapshot `unit` + `base_quantity` sur `tbl_document_merchandise`).

---

## 11. Plan d'implémentation par phases (Proposition)

### Phase 1 — Sécurisation & Dé-couplage (Prérequis obligatoires)
1. Exposer `IsWood` dans `StockTransferDetailsDto` (`wood-app.api`) et corriger `stock-transfer-edit-dialog.tsx:152` pour utiliser `d.isWood` au lieu de `d.unit.includes('M3')`.
2. Corriger `AnalyticsService.cs:701,706` pour séparer `IsWood` de `Unit == "M3"`.
3. Remplacer tous les `article.categoryid === 1` restants dans `inventory/*`, `stock/transfer/new` et `purchases/*` par `!!article.iswood`.
4. Résoudre le couplage `M2` → `GlassSurfaceDialog` selon la décision métier (Section 13.1).

### Phase 2 — Référentiel centralisé & Extension des 16 unités
1. Créer `MeasurementUnits.cs` côté backend + endpoint `GET /api/article/units` + validations dans `ArticleController` (normalisation, cohérence `IsWood`, protection contre le changement d'unité sur article mouvementé).
2. Créer `src/lib/measurement-units.ts` côté frontend et brancher `article-form-dialog.tsx` (Select groupé par famille d'unités) et `invoice-math.ts`.
3. Remplacer les totaux `PCS` multi-unités dans `inventory/new`, `inventory/[id]/edit` et `stock/transfer/new` par des totaux groupés par unité.
4. Centraliser `formatQuantity` et vérifier le rendu des codes longs (`BIGBAG`, `PALETTE`, `ROULEAU`) dans les templates d'impression.

### Phase 3 — Qualité, Tests & Vérification
1. Ajouter les tests unitaires backend (xUnit) et frontend (Vitest).
2. Exécuter le plan de recette complet (Section 12) sur un tenant de test (mix Bois + Carrière).

---

## 12. Tests nécessaires

### 12.1 Scénarios fonctionnels obligatoires

| # | Scénario | Vérifications attendues |
| :--- | :--- | :--- |
| **T1** | Création article unité `T` (ex. Sable 0/4) | `unit = "T"`, `iswood = false`, aucune dimension demandée, décimales autorisées (ex. `12.5 T`). |
| **T2** | Création article unité `KG` (ex. Fer à béton) | `unit = "KG"`, `iswood = false`, persistance et affichage corrects. |
| **T3** | Création article unité `SAC` (ex. Ciment 50kg) | `unit = "SAC"`, `iswood = false`, comportement décimal/entier conforme à la décision métier. |
| **T4** | Création article unité `BIGBAG` (ex. Gravier Big Bag) | `unit = "BIGBAG"`, `iswood = false`, affichage propre dans tableaux et impressions sans débordement. |
| **T5** | **Création article unité `M3` sans dimensions** (Gravier 8/15) | `unit = "M3"`, `iswood = false`, saisie directe `12 × 45 DT = 540 DT` sur Devis, BL, Facture, Achat, Inventaire et **Édition de transfert** sans ouverture de `WoodLengthsDialog`. Non inclus dans `WoodStockVolumeM3`. |
| **T6** | **Création article en bois avec dimensions** (Bois standard + sous-catégorie `BD` + `BB`) | `iswood = true`, `unit = "M3"` verrouillé, épaisseur/largeur/longueurs actifs, calcul volumétrique et `ListOfLengths` identiques à l'existant. |
| **T7** | Modification d'un article existant | Modification d'unité autorisée si aucun mouvement/document ; **bloquée (409)** si stock ou historique document existant. |
| **T8** | Achat et réception (BC → Réception → Facture fournisseur) | Articles en `T`, `SAC`, `M3` carrière et `M3` bois sur un même document : totaux HT/TVA/TTC exacts, dernier prix d'achat exact. |
| **T9** | Vente et facturation (Devis → BL → Facture partielle & totale) | Calculs exacts, validation `invoice-math.ts` cohérente, impression standard/light affichant la bonne unité. |
| **T10** | Entrée, sortie, inventaire et transfert de stock (création + édition) | Stocks exacts, alertes stock minimum exactes, totaux d'inventaire/transfert groupés par unité (plus d'addition `T + SAC` affichée en `PCS`). |
| **T11** | Calcul des marges (`DeepSearchController`) & Valorisation CMP (`StockService`) | CMP et marge commerciale exacts pour chaque nouvelle unité et pour les articles bois. |
| **T12** | Consultation et réimpression des anciens documents | Tous les anciens devis, BL, factures et transferts s'ouvrent et s'impriment sans erreur ni changement de montant. |

### 12.2 Tests de non-régression à ajouter / exécuter
- **Backend (xUnit dans `wood-app.api/tests/`) :**
  - Mettre à jour `UnsoldMerchandiseAnalyticsTests.cs` pour couvrir un article `IsWood = false, Unit = "M3"` (doit apparaître dans `NonWoodStockQuantitiesByUnit["M3"]` et **non** dans `WoodStockVolumeM3`).
  - Ajouter `ArticleUnitsTests.cs` : validation des 16 unités marchandise + 7 unités service, normalisation casse, rejet unité invalide, rejet modification d'unité sur article avec document/stock, invariance `IsWood => M3`.
  - Exécuter `ServiceArticleTests.cs`, `StockTransferTests.cs`, `MerchandiseSettingsTests.cs`, `InvoicingFoundationTests.cs`, `SupplierInvoiceUpdateWave1Tests.cs`.
- **Frontend (Vitest dans `elance-app.ui/src/lib/__tests__/`) :**
  - Étendre `invoice-math.vitest.ts` pour toutes les nouvelles unités (entières vs décimales).
  - Ajouter tests unitaires pour `measurement-units.ts` (`formatQuantity`, `isIntegerUnit`, normalisation).
  - Vérifier le scénario multi-tenant où la catégorie `id = 1` n'est **pas** du bois.

---

## 13. Décisions métier à valider avant implémentation

1. **Comportement de l'unité `M2` (Verre vs Matériaux de construction) :**
   Actuellement, tout article en `M2` verrouille la saisie directe de quantité et impose la modale `GlassSurfaceDialog` (`nbpieces × hauteur × largeur`).
   - *Option A (Recommandée) :* Permettre la saisie directe de quantité sur tous les articles `M2` et laisser le bouton calculatrice `GlassSurfaceDialog` **optionnel** (ou ne l'activer automatiquement que si la catégorie/sous-catégorie correspond au verre/miroiterie).
   - *Option B :* Introduire un indicateur explicite sur l'article (ex. mode de calcul dimensionnel) — nécessite une petite migration SQL.
2. **Règle d'arrondi / décimales dans la facturation partielle de BL (`INTEGER_UNITS`) :**
   Confirmer quelles unités parmi `SAC`, `BIGBAG`, `PALETTE`, `BOITE`, `CARTON`, `BIDON`, `SEAU`, `ROULEAU` doivent être strictement **entières** (ex. impossible de facturer `1.5 SAC`) ou autoriser les décimales (ex. `0.5 PALETTE`, `2.5 ROULEAU`).
3. **Verrouillage de la modification d'unité sur un article déjà utilisé :**
   Confirmer que le changement de `Unit` doit être **bloqué** dès qu'un article possède au moins un document ou un mouvement de stock (fortement recommandé pour protéger le CMP, les marges et les factures historiques).
4. **PDF générés côté serveur (QuestPDF) :**
   `CommercialDocumentTemplate.cs` n'affiche actuellement pas de colonne `Unité`. Souhaitez-vous inclure l'ajout de cette colonne dans le périmètre de cette évolution ou le traiter séparément ?
5. **Import Excel d'articles (`ImportService.cs`) :**
   Confirmer si l'import doit normaliser automatiquement les synonymes courants (ex. `"Pièce"` → `"PCS"`, `"Tonne"` → `"T"`, `"m3"` → `"M3"`) et rejeter les unités inconnues, ou conserver une tolérance souple.

---

## 14. Avis technique final

### **Verdict : GO (sous conditions)**

L'architecture actuelle d'Élancée est déjà largement prête à accueillir les 16 unités de mesure sans migration de base de données et sans remettre en cause le moteur de facturation, de stock ou de calcul dimensionnel du bois.

**Conditions impératives pour passer en implémentation :**
1. Validation des 5 décisions métier de la section 13 (en particulier le point 1 sur `M2` et le point 2 sur `INTEGER_UNITS`).
2. Intégration obligatoire dans le lot d'implémentation des 4 correctifs de sécurité identifiés :
   - Découplage `M3` / `isWood` dans `stock-transfer-edit-dialog.tsx:152`.
   - Découplage `M3` / `IsWood` dans `AnalyticsService.cs:701,706`.
   - Remplacement de `categoryid === 1` par `article.iswood` (inventaires, transferts, achats).
   - Protection contre le changement d'unité sur les articles ayant un historique et remplacement du total multi-unités `PCS`.

En attente de votre validation explicite avant toute modification.
