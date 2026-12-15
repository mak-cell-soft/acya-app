# Stock Bois, Production d'Atelier et Chantiers BTP

## Gestion de stock multi-dépôts et métriques bois

Le module **Stock** (`/stock`) est spécialement adapté aux contraintes du négoce de bois et matériaux :
- **Calculs dimensionnels automatiques** : Gestion des volumes en mètres cubes ($m^3$), colis/paquets, longueurs, largeurs, épaisseurs et unités de mesure personnalisées.
- **Multi-dépôts et transferts inter-sites** : Suivi précis des quantités disponibles par dépôt ou point de vente, avec workflow de transfert inter-dépôts et confirmation de réception.
- **Traçabilité des mouvements** : Historique complet des entrées, sorties, transferts et ajustements.
- **Inventaire physique** (`/inventory`) : Sessions de comptage physique, détection des écarts et rapprochement comptable du stock.

## Module Production d'Atelier

Le module **Production** (`/production`) est nativement connecté au stock et aux chantiers :
- **Ordres de Fabrication (OF)** : Planification et lancement des ordres d'usinage ou de fabrication.
- **Consommation matières premières** : Réservation et déstockage automatique des matières premières (bois en $m^3$, quincaillerie, consommables) selon les consommations réelles.
- **Suivi de la main-d'œuvre et des coûts** : Calcul automatisé du coût de revient complet (matières premières + main-d'œuvre + coûts machine/atelier).
- **Valorisation des produits finis** : Réintégration directe des produits finis en stock commercial ou affectation immédiate à un chantier BTP en cours.

## Module Gestion des Chantiers BTP

Le module **Chantiers** (`/chantiers`) centralise le suivi opérationnel et financier de chaque projet :
- **Phases et avancement** : Découpage du chantier en phases avec suivi visuel de l'état d'avancement.
- **Approvisionnements et coûts** : Rattachement des livraisons, achats, productions d'atelier et dépenses diverses au chantier.
- **Caisse de chantier** : Suivi dédié des avances et dépenses de terrain par chantier.
- **Rentabilité** : Vision claire du budget engagé par rapport aux montants facturés au client.
