# ACYA / Élancé — Production Deployment Report
## Correctif export Excel des paramètres — HTTP 401

> **Statut :** **DÉPLOYÉ EN PRODUCTION (FRONTEND UNIQUEMENT) — SAIN (Aucun rollback requis)**
> **Horodatage (UTC) :** `2026-12-11T10:39:26Z` (Préflight) → `2026-12-11T10:39:45Z` (Backup & Rollback tag) → `2026-12-11T10:42:37Z` (Build terminé) → `2026-12-11T10:42:59Z` (Déploiement & Contrôles terminés)
> **Branche :** `fix/settings-excel-export-401` *(locale, non mergée dans `main`)*
> **Commit déployé :** `bd0a40ad3f24b28f4dd3a5bcc3ef3fbc4e07f5ca` (`fix: resolve settings Excel export authentication`)
> **Périmètre déployé :** `elance-app-ui` uniquement (API backend, PostgreSQL, Backoffice et n8n non redémarrés).
> **Migration SQL :** **Aucune.**

---

## 1. Phase 1 — Audit Git & Préflight

| Contrôle | Statut | Valeur / Preuve |
| :--- | :--- | :--- |
| Branche & Commit local | **OK** | `fix/settings-excel-export-401` @ `bd0a40ad3f24b28f4dd3a5bcc3ef3fbc4e07f5ca` |
| Fichiers dans le commit (4 uniquement) | **OK** | `elance-app.ui/src/components/settings/params-tab.tsx`, `elance-app.ui/src/services/components/import.service.ts`, `elance-app.ui/src/lib/__tests__/settings-excel-export.vitest.ts`, `wood-app.api/tests/SettingsExcelExportTests.cs` |
| Ref distante `origin/fix/settings-excel-export-401` | **Info** | Branche locale uniquement (non poussée sur `origin` — push séparé à effectuer lors de la création de PR) |
| Modifications locales suivies | **OK** | Aucune modification suivie en attente |
| Compatibilité Backend en production | **OK** | `elance-app-api` (`acya-api:825ac528`, `0a90618e489b`, `Up 2 hours (healthy)`) expose déjà `GET /api/Reports/settings/export` protégé par `[Authorize]` |
| Santé PostgreSQL | **OK** | `/var/run/postgresql:5432 - accepting connections` |
| Espace disque (`/`) | **OK** | `51G` disponibles (`47%` utilisés sur `96G`) |

---

## 2. Phase 2 — Backup & Image de Rollback

- **Backup PostgreSQL pré-déploiement :**
  - Fichier : `backups/pre-deploy-bd0a40ad/wood-app-db-pre-bd0a40ad-20261211T103943Z.sql.gz`
  - Taille : `1.8 MB`
  - Intégrité `gzip -t` : **OK**
- **Image de rollback frontend créée et vérifiée :**
  - Tag : `acya-elance-app-ui:rollback-pre-settings-excel-401`
  - Image ID : `685cb8963fb0` (`262 MB` — version précédente `825ac528`)
  - Toutes les images de rollback antérieures ont été préservées sans suppression.

---

## 3. Phase 3 & 4 — Build & Déploiement Frontend uniquement

- **Build Docker (`--no-cache`, `node:20-alpine`) :**
  - Commande : `sudo docker compose build --no-cache elance-app-ui`
  - Durée : `158.0 s` (`npm ci` `82.0 s`, `npm run build` Next.js 16.4.6 `69.9 s`) — **SUCCÈS**
  - Nouvelle image : `acya-elance-app-ui:latest` / `acya-ui:bd0a40ad` — **Image ID `3229062d666b`** (`262 MB`)
- **Déploiement contrôlé (`--no-deps`) :**
  - Commande : `sudo docker compose up -d --no-deps elance-app-ui`
  - Logs de démarrage `elance-app-ui` :
    ```text
    ▲ Next.js 16.4.6
    - Local:         http://localhost:3000
    - Network:       http://0.0.0.0:3000
    ✓ Ready in 0ms
    ```

### État de tous les services après déploiement

| Conteneur | Image | État | Touché ? |
| :--- | :--- | :--- | :--- |
| `elance-app-ui` | `acya-elance-app-ui` (`3229062d666b`) | **Up (Ready)** | **Oui (recréé `--no-deps`)** |
| `elance-app-api` | `acya-app-api` (`0a90618e489b`) | **Up 2 hours (healthy)** | Non |
| `8cdff3364501_wood-app-postgres` | `postgres:15-alpine` | **Up 2 months (healthy)** | Non |
| `admin-elance-front` | `acya-app-admin-ui` | **Up 10 days** | Non |
| `admin-elance-back` | `acya-app-admin-api` | **Up 10 days** | Non |
| `n8n` | `docker.n8n.io/n8nio/n8n:latest` | **Up 2 weeks** | Non |
| `postgres-n8n` | `postgres:15-alpine` | **Up 2 months (healthy)** | Non |

---

## 4. Phase 5 — Contrôles & Validation Fonctionnelle

| Contrôle | Statut | Preuve |
| :--- | :--- | :--- |
| **API Health** | **PASS (HTTP 200)** | `GET http://127.0.0.1:8080/api/ApiHealth/HealthCheck` → `{"status":"Healthy","database":"Connected"}` |
| **Frontend accessible** | **PASS (HTTP 200)** | `GET http://127.0.0.1:5000/` → `HTTP 200` ; `GET http://127.0.0.1:5000/login` → `HTTP 200` |
| **Logs Frontend (`elance-app-ui`)** | **PASS** | `Next.js 16.4.6 Ready`, **0 erreur runtime** |
| **Authentification `[Authorize]` intacte** | **PASS (HTTP 401)** | `GET /api/Reports/settings/export?format=xlsx` sans JWT (`X-Tenant-Slug: socobois`) → `HTTP 401` |
| **Isolation multi-tenant intacte** | **PASS (HTTP 404)** | `GET /api/Reports/settings/export?format=xlsx` avec `X-Tenant-Slug: nonexistent_tenant_xyz` → `HTTP 404` |
| **Bundle statique déployé vérifié** | **PASS** | `grep` dans `/app/.next/static/` : **0 occurrence** de `localStorage.getItem('token')` ; endpoint `/Reports/settings/export` servi via Axios (`importService.exportSettingsExcel`) |
| **Tests automatisés pré-déploiement** | **PASS** | Backend `SettingsExcelExportTests` **4/4** (`application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, fichier `.xlsx` ClosedXML valide, isolation `tenant_a`/`tenant_b`) ; Frontend `settings-excel-export.vitest.ts` **5/5** (`Authorization: Bearer <jwt>` + `X-Tenant-Slug`, `responseType: 'blob'`, non-impact `adminDashService.exportReport`) |
| **Test navigateur authentifié Socobois (étapes 1–10)** | **À confirmer côté utilisateur** | L'agent ne dispose pas d'identifiants utilisateur Socobois (aucun JWT stocké ni loggué). À valider directement dans le navigateur connecté sur `socobois.acya.site` : *Paramètres → Importer des paramètres → Exporter Excel (.xlsx)* puis ouverture dans Excel / LibreOffice. |

---

## 5. Incidents & Procédure de Rollback

- **Incidents rencontrés :** **Aucun.**
- **Rollback immédiat si nécessaire :**
  ```bash
  sudo docker tag acya-elance-app-ui:rollback-pre-settings-excel-401 acya-elance-app-ui:latest
  sudo docker compose up -d --no-deps elance-app-ui
  ```
