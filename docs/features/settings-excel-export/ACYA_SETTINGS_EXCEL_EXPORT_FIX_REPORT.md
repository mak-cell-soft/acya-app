# ACYA / Élancé — Settings Excel Export 401 Fix Report

> **Date :** 2026-12-11
> **Branche :** `fix/settings-excel-export-401` (non mergée)
> **Commit SHA :** `bd0a40ad3f24b28f4dd3a5bcc3ef3fbc4e07f5ca` (`fix: resolve settings Excel export authentication`)
> **Déploiement production :** Aucun (interdit — prêt pour la prochaine release).
> **Migration SQL :** Aucune.

---

## 1. Cause racine exacte du HTTP 401 (Prouvée par l'audit)

### Parcours Frontend audité
1. **Fenêtre / Composant déclencheur :** `DataImportDialog` (`elance-app.ui/src/components/shared/data-import-dialog.tsx:317`) invoqué par `ParamsTab` (`elance-app.ui/src/components/settings/params-tab.tsx:312-318`) avec `onExportXlsx={handleExport}`.
2. **Handler défectueux (`params-tab.tsx:126-135` avant correction) :**
   ```ts
   const token = localStorage.getItem('token');
   const response = await fetch(`${getBaseApiUrl()}Reports/settings/export`, {
     method: 'GET',
     headers: { 'Authorization': `Bearer ${token}` }
   });
   ```
3. **Deux défauts combinés :**
   - **JWT absent (`Bearer null`) :** Le JWT d'Élancée n'est **pas** stocké sous la clé `localStorage.getItem('token')` ; il est géré par le store Zustand `useAuthStore` (`elance-app.ui/src/store/use-auth-store.ts:71`), persisté sous la clé `'auth-storage'` (objet JSON `{ state: { token, user, isAuthenticated } }`). `localStorage.getItem('token')` retournait donc systématiquement `null`, envoyant l'en-tête invalide `Authorization: Bearer null`.
   - **Contournement du client Axios central (`src/lib/axios.ts`) :** L'appel `fetch()` brut contournait l'intercepteur Axios qui injecte automatiquement `Authorization: Bearer <useAuthStore.getState().token>` **et** l'en-tête multi-tenant `X-Tenant-Slug`.
   - **Comparaison avec un export Excel fonctionnel :** `adminDashService.exportReport` (`elance-app.ui/src/services/components/admin-dash.service.ts:19-30`) appelle `api.get('/Reports/${type}/export', { params, responseType: 'blob' })` via l'instance Axios centrale `api`, ce qui transmet correctement JWT + `X-Tenant-Slug`.

### Parcours Backend audité
- **Controller :** `ReportsController.Export` (`wood-app.api/.../Controllers/ReportsController.cs:7-29`), route `GET /api/Reports/{type}/export`, protégé au niveau classe par `[Authorize]` (sans `[AllowAnonymous]`).
- **Service :** `ReportService.ExportReportAsync("settings", "xlsx", ...)` (`ReportService.cs:28-45`) qui génère un classeur `.xlsx` ClosedXML scopé au tenant courant (`WoodAppContext`) avec type MIME `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.
- **Verdict diagnostic :** Le backend fonctionnait conformément aux règles de sécurité en rejetant `Authorization: Bearer null` par **HTTP 401 Unauthorized**. La cause racine était exclusivement côté frontend (`params-tab.tsx:128-134`, unique occurrence restante de `localStorage.getItem('token')` dans toute l'application).

---

## 2. Correction appliquée

### Fichiers modifiés / créés
1. **`elance-app.ui/src/services/components/import.service.ts`**
   - Ajout de `importService.exportSettingsExcel(): Promise<Blob>` utilisant le client Axios central `api.get<Blob>('/Reports/settings/export', { params: { format: 'xlsx' }, responseType: 'blob' })`.
2. **`elance-app.ui/src/components/settings/params-tab.tsx`**
   - Remplacement du `fetch()` brut et de `localStorage.getItem('token')` par `await importService.exportSettingsExcel()`.
   - Conservation du téléchargement réel du fichier `.xlsx` (`URL.createObjectURL(blob)` + `<a download="parametres_YYYY-MM-DD.xlsx">`).
   - Gestion explicite des erreurs HTTP `401` (session expirée), `403` (accès refusé / permissions insuffisantes) et erreurs génériques via `toast.error(...)`, sans utiliser `any`.
3. **`wood-app.api/tests/SettingsExcelExportTests.cs`** *(nouveau)*
   - Vérification `[Authorize]` strict (aucun `[AllowAnonymous]`), génération réelle d'un classeur `.xlsx` valide (`PK` + lecture ClosedXML) et type MIME exact, isolation multi-tenant (`tenant_a` vs `tenant_b`), rejet type invalide (`400 BadRequest`).
4. **`elance-app.ui/src/lib/__tests__/settings-excel-export.vitest.ts`** *(nouveau)*
   - Vérification de l'appel `/Reports/settings/export` (`format=xlsx`, `responseType=blob`), injection `Authorization: Bearer <jwt>` depuis `useAuthStore` + `X-Tenant-Slug` via l'intercepteur Axios, propagation des erreurs `401` et `403`, non-impact sur `adminDashService.exportReport`, garde-fou statique interdisant `localStorage.getItem('token')` dans `params-tab.tsx`.

---

## 3. Tests exécutés et résultats

| Suite / Contrôle | Commande | Statut | Résultat |
| :--- | :--- | :--- | :--- |
| **Backend xUnit (`SettingsExcelExportTests`)** | `dotnet test wood-app.api/tests/ms.webapp.api.acya.tests.csproj --filter "SettingsExcelExportTests"` | **PASSED** | **4 / 4 réussis** (`0` échec, `0` ignoré, `74 ms`) |
| **Backend Release Build** | `dotnet build wood-app.api/ms.webapp.api.acya.sln -c Release` | **PASSED** | `0` erreur (`14.73 s`, 2 warnings préexistants hors périmètre) |
| **Frontend TypeScript** | `cd elance-app.ui && npm run typecheck` | **PASSED** | `0` erreur |
| **Frontend ESLint (fichiers ajoutés/modifiés)** | `npx eslint src/services/components/import.service.ts src/lib/__tests__/settings-excel-export.vitest.ts` | **PASSED** | `0` erreur, `0` warning *(dans `params-tab.tsx`, 0 erreur introduite sur nos lignes ; 2 règles préexistantes aux lignes 42 et 273 non touchées hors périmètre)* |
| **Frontend Vitest (Pure TS)** | `npx vitest run --config <scratch/vitest.runner.mjs> --environment node src/lib/__tests__/settings-excel-export.vitest.ts src/lib/__tests__/measurement-units.vitest.ts src/lib/__tests__/invoice-math.vitest.ts` | **PASSED** | **3 / 3 fichiers, 19 / 19 tests réussis** (`settings-excel-export.vitest.ts` **5/5**, `measurement-units.vitest.ts` **7/7**, `invoice-math.vitest.ts` **7/7**) |

### Tests / Builds bloqués par l'environnement local
- **Vitest `jsdom` (`.test.tsx`) :** `BLOCKED` localement (hôte en Node `v20.18.1` ; requiert Node `20.19+` ou `22`).
- **`npm run build` (Next.js) :** Non exécuté hors Docker en raison de l'absence d'accès réseau vers `fonts.googleapis.com` en local (aucun build/déploiement Docker production lancé conformément aux interdictions).

---

## 4. Vérifications de sécurité

- **`[Authorize]` conservé intact** sur `ReportsController` — aucun bypass, aucun `[AllowAnonymous]`, aucune modification des règles globales d'authentification.
- **Isolation multi-tenant garantie** : `X-Tenant-Slug` désormais transmis automatiquement par l'intercepteur Axios et vérifié par test backend (`tenant_a` ne peut jamais lire les paramètres de `tenant_b`).
- **Aucune exposition de configuration à un utilisateur non authentifié** : toute requête sans JWT valide reste rejetée en **HTTP 401**.
- **Aucun impact** sur `importSettings`, `adminDashService.exportReport`, ni sur les autres exports Excel (`articles`, `customers`, `suppliers`, `analytics`).

---

## 5. Référence Git

- **Branche :** `fix/settings-excel-export-401`
- **Commit :** `bd0a40ad3f24b28f4dd3a5bcc3ef3fbc4e07f5ca` — `fix: resolve settings Excel export authentication`
- **Fichiers dans le commit :**
  - `elance-app.ui/src/services/components/import.service.ts`
  - `elance-app.ui/src/components/settings/params-tab.tsx`
  - `elance-app.ui/src/lib/__tests__/settings-excel-export.vitest.ts`
  - `wood-app.api/tests/SettingsExcelExportTests.cs`
