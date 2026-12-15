# Ventes, Achats, Facturation et Passerelle Comptable

## Cycle de vente complet

Le module **Ventes** (`/sales`) couvre l'intégralité du parcours client sans ressaisie :
1. **Devis** : Création rapide avec calcul automatique des remises, TVA et frais, puis conversion en un clic vers un bon de commande ou un bon de livraison.
2. **Bons de commande (BC)** : Suivi des engagements clients et préparation des livraisons.
3. **Bons de livraison (BL)** : Sortie de stock en temps réel, suivi des livraisons et regroupement de plusieurs BL sur une seule facture.
4. **Factures clients** : Génération conforme avec timbre fiscal, TVA, retenues à la source et impression personnalisée aux couleurs de l'entreprise.
5. **Retours et Avoirs** : Gestion des retours marchandises avec réintégration en stock et émission d'avoirs.

## Facturation mixte (Produits et Services)

Élancé dispose d'un **catalogue unifié d'articles** (`/articles`) gérant à la fois :
- Les **marchandises physiques** soumises aux achats, à l'inventaire et aux calculs de volume ($m^3$, unités, colis).
- Les **prestations de service** (pose, transport, usinage, main-d'œuvre) qui peuvent être combinées sur un même devis ou une même facture sans imposer de mouvement de stock inutile.

## Cycle d'achats et fournisseurs

Le module **Achats** (`/purchases`) permet de maîtriser vos approvisionnements :
- Commandes fournisseurs avec envoi direct par e-mail
- Réceptions marchandises avec mise à jour automatique du stock par dépôt
- Factures fournisseurs et suivi des échéances de paiement
- Gestion des retenues à la source et génération des certificats associés

## Intégration comptable Qwerty et facturation électronique (TEJ)

Élancé facilite la collaboration avec votre expert-comptable :
- **Passerelle Qwerty** : Webservice sécurisé chiffré TLS avec jeton d'authentification permettant à l'expert-comptable de récupérer en un clic les récapitulatifs périodiques des ventes et des achats depuis Qwerty, sans ressaisie manuelle ni envoi de fichiers Excel.
- **Compatibilité comptable** : Formats compatibles avec les standards du marché (Factur-X, Sage, Cegid, EBP, Qwerty) et prise en charge des schémas de facturation électronique tunisienne (**TEJ**).
- **Exports Excel & PDF** : Export des états de ventes, achats et paramètres comptables pour le pilotage financier.
