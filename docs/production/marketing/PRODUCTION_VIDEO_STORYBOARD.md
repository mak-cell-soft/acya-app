# STORYBOARD TECHNIQUE & DIRECTION ARTISTIQUE — VIDÉO PROMOTIONNELLE PRODUCTION (ÉLANCÉ)

> **Objectif :** Fournir à l'équipe de capture écran et de montage un plan technique précis, scène par scène, basé exclusivement sur les vraies interfaces du module `/production` d'Élancé.

---

## 1. PRÉPARATION DE L'ENVIRONNEMENT DE DÉMONSTRATION (AVANT ENREGISTREMENT)

Pour que les captures d'écran soient immédiatement crédibles auprès des entreprises tunisiennes de menuiserie, d'ameublement et de transformation du bois, préparer un **tenant de démonstration propre** avec :

- **Résolution d'enregistrement :** `1920 × 1080` (Full HD, 60 fps ou 30 fps), zoom navigateur à `110 %` pour une lisibilité optimale des chiffres TND sur mobile et LinkedIn/Facebook.
- **Barre de navigation propre :** Masquer la barre de favoris du navigateur, fermer les onglets inutiles, enregistrer en mode plein écran (`F11`) sans URL technique visible (ou masquer la barre d'adresse au montage).
- **Prérequis validés (zéro bannière d'alerte jaune/rouge parasite) :**
  - Au moins 2 dépôts configurés (ex. `Sfax - Atelier Principal & Stock Bois`, `Tunis - Dépôt Secondaire`).
  - Des articles bois/quincaillerie réalistes avec prix d'achat TTC renseignés et stock positif (ex. *Panneau Chêne Massif 2400×1200×18mm*, *MDF Stratifié Blanc*, *Charnières & Quincaillerie Inox*, *Vernis Polyuréthane Mat*).
  - 3 à 4 ouvriers réalistes dans `/team` (ex. *Karim Ben Ali*, *Youssef Trabelsi*, *Sami Gharbi*).
- **Jeu d'Ordres de Fabrication recommandé dans `/production` :**
  1. `OF-20261218-104` — *Fabrication 10 Tables Salle à Manger Chêne* — Statut **`Completed`** (3 étapes achevées : *1. Découpe & Débitage*, *2. Assemblage & Ponçage*, *3. Vernissage & Finition* — avec matières, lots sortants, forfait manuel, pointages ouvriers réels et autres frais). **Ordre vedette pour les scènes 2, 3, 4 et 5.**
  2. `OF-20261219-208` — *Série 25 Portes Intérieures Hêtre* — Statut **`InProgress`** (Étape 1 achevée, Étape 2 en cours).
  3. `OF-20261215-087` — *Lot 15 Caissons Cuisine MDF* — Statut **`Validated`** (Stock à jour).
  4. `OF-20261221-312` — *Bibliothèques Sur-Mesure Noyer* — Statut **`Planned`**.
- **Prestations Hors Ordres (mois en cours) :**
  - 2 à 3 entrées réalistes dans **Personnel & Prestations → Prestations Hors Ordres** (ex. *Maintenance raboteuse 4 faces — 3 h*, *Affûtage lames scie à format — 2 h*, *Tri et rangement stock bois — 4 h*).

---

## 2. STORYBOARD TECHNIQUE PAR SCÈNE

### SCÈNE 1 — Introduction & Problématique (0:00 – 0:22)
- **Page à ouvrir :** `/production` (vue globale en arrière-plan flouté à partir de 0:16).
- **Composition visuelle :**
  - `0:00 – 0:15` : Avatar HeyGen en plein écran, cadrage poitrine, fond studio corporate bleu nuit (`#030A1C`) avec léger halo cyan (`#06B6D4`). Apparition latérale gauche de 3 mots-clés discrets au fil du discours : *Ordres*, *Matières*, *Coût réel*.
  - `0:15 – 0:22` : Révélation du logo **Élancé** en haut à gauche + ouverture en transparence de l'écran `/production`.
- **Mouvement caméra :** Très léger zoom avant lent (100 % → 103 %) sur l'avatar pour donner de la présence.

---

### SCÈNE 2 — Gestion des Ordres de Fabrication (0:22 – 0:45)
- **Page à ouvrir :** `/production` (vue principale **Ordres de Fabrication**).
- **Séquence d'actions écran :**
  1. `0:22 – 0:29` : Cliquer sur le bouton noir **« + Nouvel Ordre »** (`CreateProductionModal`). Montrer les champs remplis (*Référence `OF-...`*, *Site / Dépôt Stock*, *Quantité Finale Produite Prévue*, *Dates*, *Désignation*). Ne pas soumettre (ou fermer après 5 s).
  2. `0:29 – 0:37` : De retour sur `/production`, cliquer brièvement sur les pastilles de filtre (*Planifiés*, *En cours*, *Validés*, puis *Tous*) dans la colonne gauche.
  3. `0:37 – 0:45` : Sélectionner l'ordre vedette `OF-20261218-104` et afficher l'onglet **Vue d'ensemble** (`OverviewTab`).
- **Éléments à mettre en évidence :**
  - Badges de statut colorés (`Planifié`, `En cours`, `Terminé`, `Validé (Stock à jour)`).
  - Barre **Progression des Étapes** (dégradé bleu → indigo → émeraude) et cartes des étapes.
- **Mouvement caméra / Zoom :**
  - Zoom 115 % sur le bloc supérieur de `CreateProductionModal` (0:24 – 0:28).
  - Panoramique doux de la colonne gauche (filtres + liste OF) vers la barre **Progression des Étapes** à droite (0:36 – 0:44).

---

### SCÈNE 3 — Chaîne de Fabrication Multi-Étapes (0:45 – 1:10)
- **Page à ouvrir :** `/production` → Ordre vedette → Onglet **« Étapes de Fabrication »** (`StepsTab`).
- **Séquence d'actions écran :**
  1. `0:45 – 0:53` : Défilement fluide sur les 3 cartes d'étapes numérotées (`1`, `2`, `3`) montrant les badges `Achevé` / `En cours`, le bandeau de coûts (*Forfait Manuel*, *MO Ouvriers (Réel)*, *Autres Frais*, *Coût Total Étape*).
  2. `0:53 – 1:01` : Survoler l'encadré pointillé ambre **« Produit Sortant de l'Étape »** (ex. lot `LOT-FAB-204`) et montrer brièvement le bouton **« Créer lot sortie »** sur une étape non assignée (ou ouvrir 2 secondes `QuickMerchandiseModal`).
  3. `1:01 – 1:10` : Ouvrir la modale **« Terminer l'étape »** (`CompleteStepModal`) sur l'ordre `InProgress` pour montrer les champs **Quantité Réelle Produite** et **Matières Réellement Consommées** face aux quantités prévues.
- **Éléments à mettre en évidence :**
  - Numérotation séquentielle `1 → 2 → 3`.
  - Encadré **Produit Sortant de l'Étape** et liste **Matières Consommées**.
  - Colonnes *Prévue* vs *Quantité Réelle* dans `CompleteStepModal`.
- **Mouvement caméra / Zoom :**
  - Zoom 120 % sur la carte de l'Étape #1 (bandeau coûts + produit sortant) puis zoom 115 % sur la modale `CompleteStepModal`.

---

### SCÈNE 4 — Matières Premières et Contrôle des Stocks (1:10 – 1:35)
- **Page à ouvrir :** `/production` → Ordre vedette → Onglet **« Matières & Stocks »** (`MaterialsTab`), puis retour bref sur **« Vue d'ensemble »** (`OverviewTab`).
- **Séquence d'actions écran :**
  1. `1:10 – 1:21` : Afficher le tableau consolidé **Bilan des Matières Premières & Disponibilité Stock**. Passer lentement le curseur sur les colonnes : **Étapes Associées**, **Qté Prévue**, **Qté Réelle Consommée**, **Stock Disponible** et **État**.
  2. `1:21 – 1:26` : Montrer un ordre (ou changer temporairement vers un dépôt vide) pour faire apparaître 3 secondes la bannière rouge **« Alerte : Stock insuffisant pour validation »** et le badge rouge `Insuffisant`, puis rebasculer sur le dépôt approvisionné (badges verts `Disponible`).
  3. `1:26 – 1:35` : Revenir sur **Vue d'ensemble** et cliquer sur le bouton vert **« Valider & Mettre à jour Stock »** pour afficher la boîte de confirmation explicite (*déduction matières premières + crédit automatique des produits finis au dépôt*), puis cliquer **Confirmer la Validation** (toast vert de succès + badge `Validé (Stock à jour)`).
- **Éléments à mettre en évidence :**
  - Sélecteur de **Dépôt source**.
  - Badges `Disponible` (vert) / `Insuffisant` (rouge) / `Déduit` (vert).
  - Boîte de confirmation de validation atomique.
- **Mouvement caméra / Zoom :**
  - Zoom 125 % sur les colonnes de comparaison `Qté Prévue | Qté Réelle | Stock Disponible | État`.
  - Zoom centré 115 % sur la modale de confirmation de validation.

---

### SCÈNE 5 — Analyse des Coûts & Coût de Revient (1:35 – 2:03)
- **Page à ouvrir :** `/production` → Ordre vedette → Onglet **« Analyse des Coûts »** (`CostAnalysisTab`).
- **Séquence d'actions écran :**
  1. `1:35 – 1:47` : Afficher le haut de l'onglet : **Répartition des Coûts de Fabrication** (barre 4 couleurs : ambre, indigo, bleu, violet) et les 4 cartes de légende (*Matières*, *Forfait MO Étapes*, *MO Ouvriers*, *Autres Frais*) + encadré de consolidation Main-d'Œuvre.
  2. `1:47 – 1:57` : Descendre légèrement sur la carte sombre **« Rentabilité & Coût Unitaire de Sortie »** (badge *Calcul Backend Autoritaire*) : mettre en relief **Quantité Totale Fabriquée**, **Coût Unitaire de Revient (TND / U)** en ambre lumineux et **Charge Main d'Œuvre / Unité**.
  3. `1:57 – 2:03` : Descendre sur la section **« Contribution Détaillée par Étape »** montrant le coût et le pourcentage de chaque étape.
- **Éléments à mettre en évidence :**
  - Distinction visuelle claire entre **Forfait MO Étapes** (indigo) et **MO Ouvriers** (bleu).
  - Montant **Coût Unitaire de Revient** en `TND / U` (3 décimales).
  - Note d'intégrité comptable en bas de la carte sombre.
- **Mouvement caméra / Zoom :**
  - Zoom dynamique 130 % sur la barre de répartition puis sur les 4 cartes.
  - **Zoom héros (135 %)** avec léger cadre lumineux cyan/ambre sur le chiffre **Coût Unitaire de Revient (TND / U)**.

---

### SCÈNE 6 — Personnel, Pointage & Rémunérations (2:03 – 2:28)
- **Page à ouvrir :**
  1. `/production` → Onglet **Étapes de Fabrication** → Bouton **« Ouvriers & Pointage »** (`StepWorkersModal`).
  2. `/production` → Bouton principal en haut à droite **« Personnel & Prestations »** (`PersonnelTab`).
- **Séquence d'actions écran :**
  1. `2:03 – 2:10` : Ouvrir **« Ouvriers & Pointage »** sur une étape, cliquer sur **« Sessions Réelles Pointées »** pour montrer les sessions datées (date, ouvrier, heures effectives, taux horaire, montant calculé).
  2. `2:10 – 2:18` : Fermer la modale, cliquer en haut sur **« Personnel & Prestations »**, puis cliquer sur **« Prestations Hors Ordres »** pour montrer les tâches d'atelier (maintenance, affûtage) et le bouton **« + Nouvelle Prestation »**.
  3. `2:18 – 2:28` : Cliquer sur **« Récapitulatif Mensuel Calculé »** : montrer les 4 KPIs mensuels et le tableau détaillé par ouvrier avec la colonne **Montant Calculé à Payer (TND)** et la ligne **Total Général**.
- **Éléments à mettre en évidence :**
  - Séparation claire *Fabrication (Ordres)* vs *Prestations Hors Ordres*.
  - Carte sombre **Montant Total Calculé à Payer (TND)** et ligne **Total Général** du tableau.
- **Mouvement caméra / Zoom :**
  - Zoom 120 % sur le tableau **Détail par Ouvrier** et la colonne finale **Montant Calculé à Payer (TND)**.

---

### SCÈNE 7 — Conclusion & Call to Action (2:28 – 2:45)
- **Composition visuelle :**
  - `2:28 – 2:39` : Retour plein écran sur l'avatar HeyGen (fond corporate bleu nuit).
  - `2:39 – 2:45` : Carton final animé : logo **Élancé** + signature **ACYA**, slogan officiel en typographie bold blanche, et bouton / URL de démo.
- **Éléments à afficher :**
  - Logo **Élancé** / **ACYA**.
  - Slogan : *« Élancé — Pilotez votre entreprise. Maîtrisez votre production. »*
  - CTA : *« Demandez votre démonstration gratuite »* + site web / coordonnées commerciales.

---

## 3. DIRECTION ARTISTIQUE (CHARTE VISUELLE ÉLANCÉ / ACYA)

Issu directement des tokens CSS officiels d'Élancé (`elance-app.ui/src/app/globals.css`) :

| Élément | Valeur officielle | Usage vidéo |
|---|---|---|
| **Bleu Nuit Corporate (`corp-navy`)** | `#030A1C` | Fonds intro/outro, cartes sombres, bandeau avatar |
| **Bleu Primaire (`corp-blue-600`)** | `#2563EB` | Titres d'accroche, accents UI, flèches/contours de focus |
| **Cyan Accent (`corp-cyan`)** | `#06B6D4` | Soulignements lumineux, halo subtil sur fond sombre |
| **Ambre / Bois (`amber-400` / `timber-400`)** | `#FBBF24` / `#8C6239` | Mise en valeur des chiffres financiers clés (Coût Unitaire TND) et rappel univers bois |
| **Émeraude (`emerald-600`)** | `#059669` | Validation, stock disponible, statut validé |
| **Fond Clair UI (`background`)** | `#FAFBFD` | Arrière-plan naturel des captures d'interface Élancé |
| **Typographie** | **DM Sans** (titres & corps) + chiffres tabulaires monospace pour les montants TND | Cohérence 100 % avec l'application réelle |

### Règles de montage & animations
- **Transitions :** Coupes nettes entre onglets de l'interface (réalistes) ; *Slide* ou *Cross Dissolve* courts (`0,35 s – 0,5 s`) entre plein écran avatar et captures écran.
- **Mise en évidence des indicateurs financiers :** Utiliser un léger zoom (`115 % – 135 %`) + assombrissement périphérique à `35 %` (vignette focus) autour des KPIs clés (Coût de Revient Unitaire, Tableau Matières & Stocks, Montant Calculé à Payer).
- **Textes à l'écran (Lower Thirds) :** Positionnés en bas à gauche (pour ne jamais chevaucher l'avatar PiP en bas à droite), police **DM Sans Bold**, maximum 2 lignes, apparition douce par glissement vertical (`ease-out`).
- **Musique de fond :** Corporate tech moderne, rythme posé et dynamique (`100–110 BPM`), sans paroles, mixée à `-22 dB` sous la voix-off (et remontée à `-12 dB` sur les 3 dernières secondes de l'outro).
