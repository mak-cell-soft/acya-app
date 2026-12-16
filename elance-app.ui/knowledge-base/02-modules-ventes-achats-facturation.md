# Gestion Commerciale : Ventes, Achats, Facturation et Paiements

## Clients et fournisseurs

Élancé centralise les fiches **Clients** (`/customers`) et **Fournisseurs** (`/suppliers`) :
- Coordonnées complètes, matricule fiscal, conditions commerciales et historiques d'opérations
- Suivi en temps réel des soldes clients, factures impayées, encours et règlements
- Suivi des comptes fournisseurs, factures d'achat, échéances et retenues à la source

## Cycle de vente complet

Le module **Ventes** (`/sales`) couvre l'intégralité du parcours client sans ressaisie :
1. **Devis** : Création rapide avec calcul automatique des remises, TVA, timbre fiscal et frais, puis conversion en un clic vers un bon de commande ou un bon de livraison.
2. **Bons de commande (BC)** : Suivi des engagements clients et préparation des livraisons.
3. **Bons de livraison (BL)** : Sortie de stock en temps réel par dépôt, suivi des livraisons (avec véhicule/transporteur) et regroupement possible de plusieurs BL sur une seule facture.
4. **Factures clients** : Génération conforme à la réglementation tunisienne (TVA, timbre fiscal, retenue à la source si applicable) avec impression PDF personnalisée aux couleurs de l'entreprise.
5. **Retours et Avoirs** : Gestion des retours marchandises avec réintégration en stock et émission d'avoirs clients.

## Facturation mixte (Produits et Services)

Élancé dispose d'un **catalogue unifié d'articles** (`/articles`) gérant sur les mêmes documents :
- Les **articles marchandises** soumis au suivi de stock, aux achats, à l'inventaire et aux calculs de volume (M³, pièces, colis, poids, etc.).
- Les **prestations de service** (pose, transport, usinage, main-d'œuvre, forfait) qui peuvent être combinées sur un même devis ou une même facture sans générer de mouvement de stock inutile.

## Cycle d'achats et fournisseurs

Le module **Achats** (`/purchases`) permet de maîtriser vos approvisionnements :
- **Commandes fournisseurs** : Création, suivi des réceptions attendues et envoi par e-mail.
- **Réceptions marchandises** : Mise à jour automatique du stock par dépôt, avec prise en charge des dimensions bois (colis, longueurs, M³) et option de stock négatif si autorisée.
- **Factures fournisseurs** : Contrôle des montants, suivi des échéances de paiement et rattachement des retenues à la source (TEJ).

## Paiements et suivi financier

- Enregistrement des **paiements clients et fournisseurs** (règlements partiels ou totaux) en espèces, chèques, traites ou virements.
- Suivi des impayés, des échéances à venir et des soldes par tiers.
- Lien direct avec le module **Trésorerie** (`/accounting`) pour le suivi de la caisse, des bordereaux bancaires et du rapprochement.
