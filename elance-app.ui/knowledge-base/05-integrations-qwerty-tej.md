# Intégrations : Qwerty, TEJ et Exports Standards

## Intégration comptable Qwerty

Élancé intègre une **passerelle comptable dédiée Qwerty** (`api/integrations/qwerty`) permettant à votre expert-comptable d'importer directement vos écritures périodiques sans ressaisie manuelle ni échange fastidieux de fichiers Excel.

- **Types d'opérations pris en charge (5 journaux)** :
  1. **Ventes** (`vente`) : Factures et avoirs clients
  2. **Achats** (`achat`) : Factures fournisseurs
  3. **Banque** (`banque`) : Mouvements bancaires et remises
  4. **Caisse** (`caisse`) : Opérations de caisse
  5. **Retenues à la source** (`rs`) : Retenues à la source enregistrées
- **Filtrage périodique** : Import par exercice comptable (`exercice`) et par mois (`mois` de 1 à 12).
- **Sécurité et isolation** : Connexion chiffrée HTTPS/TLS avec authentification et contrôle strict d'appartenance au dossier (tenant), garantissant qu'un cabinet comptable n'accède qu'aux données autorisées de votre entreprise.

## Intégration TEJ (Certificats de Retenue à la Source — Tunisie)

Élancé dispose d'une intégration directe avec la plateforme **TEJ** du Ministère des Finances tunisien pour la gestion des **certificats de Retenue à la Source (RS)** depuis le module **Achats** :
- **Authentification sécurisée** : Connexion via le Matricule Fiscal configuré dans les paramètres de l'entreprise et le mot de passe TEJ.
- **Vérification du bénéficiaire** : Contrôle automatique de l'identifiant du fournisseur bénéficiaire via l'API TEJ.
- **Calcul exact en millimes** : Calcul de la retenue à la source sur le montant TTC conformément aux règles du portail TEJ (`RS = TTC × taux %`), converti en millimes.
- **Génération et dépôt** : Génération du fichier XML conforme au schéma TEJ, transmission et récupération de la référence officielle du certificat.

## Autres intégrations et exports vérifiés

- **Exports Excel (`.xlsx`)** : Export des états commerciaux, stocks, inventaires et données de paramétrage pour l'analyse et le reporting.
- **Génération PDF professionnelle** : Impression des devis, bons de commande, bons de livraison, factures, avoirs et traites aux couleurs de l'entreprise.
- **Communications e-mail** : Envoi d'e-mails transactionnels (commandes fournisseurs, notifications système, demandes de support).
- **Notifications temps réel** : Alertes opérationnelles en direct dans l'application web et sur l'application mobile.

Si vous avez besoin d'une intégration avec un logiciel tiers spécifique non listé ci-dessus, notre équipe technique ACYA Consulting peut étudier votre besoin : contactez-nous au `+216 51 625 352` ou à `elance@acya.site`.
