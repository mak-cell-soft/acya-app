# ACYA / ÉLANCÉ — Production Deployment Report
## Extension des unités de mesure des articles

> **Statut :** **DÉPLOYÉ EN PRODUCTION — SAIN (Aucun rollback requis)**
> **Horodatage (UTC) :** `2026-12-11T09:00:39Z` (Préflight/Backup) → `2026-12-11T09:05:24Z` (Déploiement terminé) → `2026-12-11T09:05:49Z` (Validations post-déploiement terminées)
> **Branche source :** `feat/supplier-invoice-update-uat` (branche `main` non modifiée)
> **Commit déployé :** `825ac528a94ab776741ddf7825c984c53a7f0bfb` (`feat: extend article measurement units`)
> **Migration SQL :** **Aucune** (`tbl_article.unit` vérifiée en `text`, `is_nullable = YES` sur les 16 schémas).

---

## 1. Préflight & Backup pré-déploiement

| Contrôle Préflight | Résultat | Preuve / Valeur |
| :--- | :--- | :--- |
| Commit cible vérifié | **OK** | `825ac528a94ab776741ddf7825c984c53a7f0bfb` (`feat/supplier-invoice-update-uat`) |
| État Git | **OK** | Working tree propre (seul fichier préexistant non lié : `docs/DOCUMENTATION_FINAL_AUDIT_REPORT.md`) |
| Santé PostgreSQL (`8cdff3364501_wood-app-postgres`) | **OK** | `/var/run/postgresql:5432 - accepting connections` (`Up 2 months (healthy)`) |
| Espace disque (`/`) | **OK** | `51G` disponibles (`48%` utilisés sur `96G`) |
| Backup PostgreSQL pré-déploiement | **OK (Vérifié)** | `backups/pre-deploy-825ac528/wood-app-db-pre-825ac528-20261211T090044Z.sql.gz` (`1.8M`, `gzip -t` OK) |
| Images de rollback taguées & préservées | **OK** | `acya-app-api:rollback-pre-825ac528` (`556dd1bd8889`), `acya-elance-app-ui:rollback-pre-825ac528` (`c05fd9ea8218`) |

---

## 2. Images Docker & Versions

| Service | Rôle | Tag(s) | Image ID | Taille |
| :--- | :--- | :--- | :--- | :--- |
| **API (Déployée)** | Nouvelle version (`825ac528`) | `acya-app-api:latest`, `acya-api:825ac528` | `0a90618e489b` | `350 MB` |
| **Frontend (Déployé)** | Nouvelle version (`825ac528`) | `acya-elance-app-ui:latest`, `acya-ui:825ac528` | `685cb8963fb0` | `262 MB` |
| **API (Rollback)** | Version précédente (`9d55c0e7`) — **préservée** | `acya-app-api:rollback-pre-825ac528` | `556dd1bd8889` | `350 MB` |
| **Frontend (Rollback)** | Version précédente (`9d55c0e7`) — **préservée** | `acya-elance-app-ui:rollback-pre-825ac528` | `c05fd9ea8218` | `262 MB` |

### Builds exécutés
- `sudo docker compose build --no-cache api` → **RÉUSSI** (`dotnet build` & `publish` Release en conteneur `mcr.microsoft.com/dotnet/sdk:7.0`).
- `sudo docker compose build --no-cache elance-app-ui` → **RÉUSSI** (`npm ci` `90.7 s` + `npm run build` Next.js 16.4.6 `69.2 s` en conteneur `node:20-alpine` connecté).

### Déploiement contrôlé (`--no-deps`)
1. `sudo docker compose up -d --no-deps api` → `elance-app-api` recréé et passé `healthy` en ~12 s.
2. `sudo docker compose up -d --no-deps elance-app-ui` → `elance-app-ui` recréé et `Ready` immédiatement.
3. Aucun autre conteneur (`8cdff3364501_wood-app-postgres`, `admin-elance-front`, `admin-elance-back`, `n8n`, `postgres-n8n`) n'a été redémarré ou touché.

---

## 3. État des services en production

| Conteneur | Image | État | Ports |
| :--- | :--- | :--- | :--- |
| `elance-app-api` | `acya-app-api` (`0a90618e489b`) | **Up (healthy)** | `127.0.0.1:8080->80/tcp` |
| `elance-app-ui` | `acya-elance-app-ui` (`685cb8963fb0`) | **Up** | `127.0.0.1:5000->3000/tcp` |
| `8cdff3364501_wood-app-postgres` | `postgres:15-alpine` | **Up 2 months (healthy)** | `5432/tcp` |
| `admin-elance-front` | `acya-app-admin-ui` | **Up 10 days** | `127.0.0.1:5002->3000/tcp` |
| `admin-elance-back` | `acya-app-admin-api` | **Up 10 days** | `127.0.0.1:8082->80/tcp` |
| `n8n` | `docker.n8n.io/n8nio/n8n:latest` | **Up 2 weeks** | `127.0.0.1:5678->5678/tcp` |
| `postgres-n8n` | `postgres:15-alpine` | **Up 2 months (healthy)** | `5432/tcp` |

---

## 4. Résultats des contrôles post-déploiement

| Contrôle | Résultat | Preuve exacte |
| :--- | :--- | :--- |
| **API Health** | **PASS (HTTP 200)** | `GET http://127.0.0.1:8080/api/ApiHealth/HealthCheck` → `{"status":"Healthy","database":"Connected"}` |
| **Frontend accessible** | **PASS (HTTP 200)** | `GET http://127.0.0.1:5000/` → `HTTP 200` ; `GET http://127.0.0.1:5000/login` → `HTTP 200` |
| **Authentification appliquée** | **PASS (HTTP 401)** | `GET /api/Article/units` et `GET /api/Article` sans JWT (`X-Tenant-Slug: socobois`) → `HTTP 401 Unauthorized` |
| **Isolation multi-tenant** | **PASS (HTTP 404)** | `GET /api/Article/units` avec `X-Tenant-Slug: nonexistent_tenant_xyz` → `HTTP 404` (rejeté par le middleware tenant) |
| **Schéma DB `tbl_article.unit`** | **PASS** | Vérifié en lecture seule sur **16 schémas** (`public` + 15 schémas `tenant_*`) : `text`, `is_nullable = YES` |
| **Logs Frontend (`elance-app-ui`)** | **PASS** | `Next.js 16.4.6 Ready` — **0 erreur, 0 exception** |
| **Logs API (`elance-app-api`)** | **PASS** | **0 erreur runtime** liée aux unités de mesure (seule ligne `error` au démarrage : log préexistant `42P07: relation "tbl_vehicle_expense" already exists` sur `tenant_sotubois`, sans lien avec ce déploiement) |

### Validation fonctionnelle
- **Tests automatisés pré-déploiement sur le commit `825ac528` :**
  - Backend xUnit complet : **578/578 PASSED** (`43/43` tests dédiés `ArticleMeasurementUnitsTests.cs` couvrant `GET /api/article/units`, les 16 unités marchandise + 7 service, les règles entiers/décimaux, l'immutabilité HTTP 409 sur les 7 sources historiques y compris stock = 0, la séparation `M3` carrière vs `M3` bois en transferts et Analytics, QuestPDF colonne `Unité` et l'import Excel).
  - Frontend TypeScript (`tsc --noEmit`) : **0 erreur** ; ESLint : **0 erreur / 0 warning** ; Vitest Pure TS : **19/19 PASSED**.
  - Build production Docker Next.js (`node:20-alpine`) : **PASSED** (`69.2 s`).
- **Vérification manuelle authentifiée recommandée côté métier (sans polluer les données clients en production) :**
  - Ouvrir le formulaire article sur un compte authentifié → vérifier les 16 unités groupées dans le sélecteur, créer/modifier un article test (ou sur un tenant pilote), vérifier la saisie directe `M2` + bouton optionnel `GlassSurfaceDialog`, et vérifier l'impression A4 des codes longs (`BIGBAG`, `PALETTE`, `ROULEAU`).

---

## 5. Incidents & Procédure de Rollback

- **Incidents rencontrés :** **Aucun.** Aucun rollback nécessaire.
- **Procédure de rollback immédiate (images préservées) en cas de besoin ultérieur :**
  ```bash
  sudo docker tag acya-app-api:rollback-pre-825ac528 acya-app-api:latest
  sudo docker tag acya-elance-app-ui:rollback-pre-825ac528 acya-elance-app-ui:latest
  sudo docker compose up -d --no-deps api elance-app-ui
  ```

---

## 6. Hors périmètre confirmé

- Le problème `401 Unauthorized` de l'export Excel des paramètres n'a **pas** été touché et demeure enregistré pour une correction séparée.
- La branche `main` n'a pas été modifiée et la PR n'a pas été mergée automatiquement.
