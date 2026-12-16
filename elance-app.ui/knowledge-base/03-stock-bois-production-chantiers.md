# Gestion de Stock, Stock Bois (M³), Production et Chantiers BTP

## Articles et unités de mesure

Le catalogue **Articles** (`/articles`) supporte un référentiel structuré d'unités de mesure :
- **16 unités de marchandises** réparties en 5 catégories :
  - *Unitaire* : Pièce (`PCS`)
  - *Dimensions* : Mètre cube (`M3` / M³), Mètre carré (`M2` / M²), Mètre linéaire (`ML`)
  - *Poids* : Tonne (`T`), Kilogramme (`KG`), Quintal (`Q`)
  - *Conditionnement* : Sac (`SAC`), Big Bag (`BIGBAG`), Palette (`PALETTE`), Boîte (`BOITE`), Carton (`CARTON`), Bidon (`BIDON`), Seau (`SEAU`), Rouleau (`ROULEAU`)
  - *Liquides* : Litre (`L`)
- **7 unités de services** : Forfait (`FORFAIT`), Heure (`HEURE`), Jour (`JOUR`), Pièce (`PCS`), Prestation (`PRESTATION`), Mois (`MOIS`), Kilomètre (`KM`).
- Les quantités entières (ex. `PCS`, `SAC`, `PALETTE`) rejettent automatiquement les décimales incohérentes, tandis que les unités dimensionnelles (`M3`, `M2`) sont affichées avec 3 décimales pour garantir la précision.

## Mouvements de stock, multi-dépôts et inventaire

Le module **Stock** (`/stock`) gère plusieurs dépôts et points de vente :
- **Mouvements tracés** : Entrées (réceptions d'achats, retours clients, réintégrations de production), sorties (bons de livraison, consommations d'atelier), transferts inter-dépôts et ajustements d'inventaire.
- **Transferts inter-sites** : Workflow complet avec validation de l'expédition et confirmation de réception par le dépôt destinataire.
- **Inventaire physique** (`/inventory`) : Sessions de comptage par dépôt, détection automatique des écarts et rapprochement du stock.

## Configuration du stock négatif

Par défaut, Élancé protège la cohérence des stocks en empêchant de sortir ou transférer une quantité supérieure au stock disponible dans le dépôt d'origine.
Cependant, l'option **Autoriser stock négatif** (`allowNegativeStock`) peut être activée de manière ciblée (par exemple sur une ligne de réception, un transfert ou une matière première en production) lorsque l'organisation souhaite permettre une sortie anticipée avant régularisation d'achat ou d'inventaire.

## Gestion du stock bois et calcul en M³

Élancé est nativement conçu pour le négoce et la transformation du bois :
- **Formule standard de calcul du volume en M³** :
  `Volume (m³) = Nombre de pièces × Longueur (m) × Largeur (m) × Épaisseur (m)`
  - Exemple concret : 20 planches de 4 m de long, 225 mm (0,225 m) de large et 50 mm (0,05 m) d'épaisseur :
    - Volume d'une planche = `4 × 0,225 × 0,05 = 0,045 m³`
    - Volume total = `20 × 0,045 = 0,900 m³`
- **Conversion automatique des unités** : Les épaisseurs et largeurs exprimées en millimètres (ex. 50×225 mm) et les longueurs en centimètres ou mètres sont converties en mètres dans le calcul.
- **Mode dimensions personnalisées** : Pour les colis avec largeur totale mesurée, Élancé supporte également le calcul `Épaisseur (m) × Longueur (m) × Largeur totale (m)`.
- **Suivi par colis et longueurs** : Visualisation détaillée des pièces restantes et du volume M³ par longueur dans chaque dépôt.

## Valorisation du stock

Élancé permet de suivre la valorisation de vos stocks :
- Suivi des quantités en stock par dépôt et par article avec coûts unitaires d'achat et prix de vente.
- Valorisation des **produits finis** issus de la production d'atelier à partir du coût de revient (matières premières consommées + main-d'œuvre + charges d'atelier).
- Exports Excel des états de stock et d'inventaire pour l'analyse financière et la clôture comptable.

## Module Production d'atelier (Module optionnel)

Le module **Production** (`/production`) est connecté au stock et aux chantiers :
- **Ordres de Fabrication (OF)** : Création, planification et suivi de l'avancement des opérations de fabrication ou d'usinage.
- **Matières premières** : Sélection et déstockage des matières premières (bois en M³, panneaux, quincaillerie, consommables) selon les quantités réellement consommées.
- **Opérations et main-d'œuvre** : Suivi des tâches d'atelier, du temps/coût de main-d'œuvre et des coûts de production.
- **Sortie de production** : Calcul du coût de revient et réintégration automatique des produits finis en stock commercial ou affectation directe à un chantier BTP.

## Module Gestion des chantiers BTP (Module optionnel)

Le module **Chantiers** (`/chantiers`) centralise le pilotage opérationnel et financier de chaque projet de construction :
- **Projets et phases** : Création de chantiers rattachés à un client, découpage en phases et suivi visuel de l'avancement.
- **Dépenses et approvisionnements** : Rattachement des bons de livraison, achats directs, sorties d'atelier et frais divers au chantier.
- **Caisse de chantier et main-d'œuvre** : Suivi des avances, dépenses terrain et coûts ouvriers affectés au projet.
- **Suivi financier et rentabilité** : Comparaison claire entre les coûts engagés (matériaux, dépenses, main-d'œuvre) et les montants facturés au client pour maîtriser la marge de chaque chantier.
