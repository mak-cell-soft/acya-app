# ACYA / Élancé — GATE 7 : Rapport de préparation opérationnelle et préflight production
## Phase C — Facturation hiérarchique et partielle de marchandises

**Date d'audit :** 2026-12-08T19:58Z  
**Mode d'exécution :** **Strictement lecture seule** (`default_transaction_read_only=on`, `0` écriture en base, `0` migration, `0` redémarrage/build Docker, `0` déploiement, `0` commit/merge/push)  
**Autorité :** Antigravity (exécutant technique) — la décision finale **GO / NO-GO** appartient exclusivement au **Business Owner ACYA**.  
**Verdict global :** **`NOT READY — BLOCKERS REMAIN`**

---

## Synthèse des statuts par domaine

| # | Domaine | Statut | Synthèse |
| :-: | :--- | :---: | :--- |
| 1 | Git baseline & documents GATE 6.1/6.2 | **PASS** | `feat/phase-c-invoicing-kickoff @ 378cdfb7`, `main == origin/main == 2bcd9c5a`, arbre suivi propre, tous documents GATE 6.1/6.2 présents |
| 2 | Infrastructure production (`vps-1d2bffb5`) | **PASS** *(monitoring distant `NOT VERIFIED`)* | CPU/RAM/disque sains (`7.0 GiB` RAM dispo, `58G` libres), Docker `28.2.2`, 9 conteneurs `Up`, API/UI `200`, `node_exporter` actif ; Prometheus/Grafana/Loki sur VPS distant (`vps-b92b4ae6`) non interrogés directement |
| 3 | PostgreSQL & état des 17 schémas | **PASS** | 3 bases disponibles (`wood-app-db` `98 MB`), 17 schémas exacts (`public` + 16 `tenant_%`) = registre `bo_tbl_enterprise`, `c1=c2=c3=c5=0`, `42P07` EF historique identifié sur `oxylab`/`sotubois` |
| 4 | Vérification `v0.47` / `v0.48` | **PASS** | `v0.47` vérifié sur `17/17` schémas ; `v0.48` absent sur `17/17` schémas (`f/f/f`) |
| 5 | Backup readiness (Restic + PostgreSQL) | **CONDITIONAL PASS** | Dernier snapshot Restic `f38151fd` (`2026-12-08T02:30:28Z`) vérifié (`IntegrityStatus: Verified`, `16/16` tenants) — **antérieur à Phase A/A.1** ; un **nouveau snapshot Restic + `pg_dump -Fc` frais** sont requis avant déploiement |
| 6 | Migration `v0.48` readiness | **PASS** | Script SQL `01_partial_merchandise_invoicing.sql` (SHA-256 `a3fc9215...`) additif, idempotent, atomique, compatible `17/17` schémas, obligatoire **avant** redémarrage API |
| 7 | Docker deployment readiness | **PASS** | Images, tags, Compose, `.env` (28 clés), healthchecks, réseau `acya-app_wood-app-network` et images de rollback vérifiés |
| 8 | UAT readiness (T01–T13) | **BLOCKED** | Aucun tenant UAT formellement désigné, aucun compte Admin/Standard fourni, intervention Business Owner requise |
| 9 | Operational blockers (Q2, C-03b, Maintenance) | **BLOCKED** | Workflow préalable Q2 non défini, traitement reliquats C-03b non confirmé, fenêtre de maintenance / Release Owner / gel non fixés |
| 10 | Rollback / forward-fix readiness | **PASS** | Arbre de décision Runbook Phase 8 complet (avant vs. après 1re facture Phase C) et images de rollback présentes sur l'hôte |

---

## 1. Git Baseline

| Vérification | Valeur observée | Statut |
| :--- | :--- | :---: |
| Branche courante | `feat/phase-c-invoicing-kickoff` | **PASS** |
| Release Candidate (`HEAD`) | `378cdfb784f029fee2e969eb792cf77b15515f54` | **PASS** |
| Production `main` | `2bcd9c5ae686e18cfbee4de66f567e5605fe57a3` | **PASS** |
| Production `origin/main` | `2bcd9c5ae686e18cfbee4de66f567e5605fe57a3` | **PASS** |
| Fichiers suivis modifiés (`git diff --quiet HEAD`) | `0` (`TRACKED_CLEAN`) | **PASS** |
| Présence GATE 6.1 & 6.2 | `ACYA_PHASE_C_BUSINESS_DECISION_SIGNOFF.md` (`APPROVED` Q1/Q2/C-03b), `ACYA_PHASE_C_PRODUCTION_DEPLOYMENT_RUNBOOK.md`, `ACYA_PHASE_C_RELEASE_READINESS_CHECKLIST.md`, `ACYA_GATE_6_1_...`, `ACYA_GATE_6_2_...` tous présents | **PASS** |

---

## 2. Infrastructure Production (`vps-1d2bffb5`)

| Ressource / Service | Observation directe | Statut |
| :--- | :--- | :---: |
| Hôte & charge | `vps-1d2bffb5`, `up 152 days, 23:38`, load `0.14, 0.15, 0.10`, `6` vCPU | **PASS** |
| RAM & Swap | `11Gi` total, `4.4Gi` used, **`7.0Gi` available** ; Swap `4.0Gi` total, **`3.5Gi` free** | **PASS** |
| Disque (`/`) | `/dev/sda1` `96G` total, `39G` used, **`58G` avail (`41%`)** | **PASS** |
| Docker & Compose | Docker `28.2.2`, Docker Compose `v2.37.1` | **PASS** |
| Conteneurs actifs (`9/9` Up) | `elance-app-api` (`Up 6h (healthy)`, `restarts=0`), `elance-app-ui` (`Up 5h`, `restarts=0`), `8cdff3364501_wood-app-postgres` (`Up 2 months (healthy)`, `restarts=0`), `admin-elance-front`, `admin-elance-back`, `n8n`, `postgres-n8n` (healthy), `acya-restore-test-pg`, `acya-restore-n8n-pg` | **PASS** |
| Santé API / UI locale & HTTPS | `http://127.0.0.1:8080/api/ApiHealth/HealthCheck` → `200 {"status":"Healthy","database":"Connected"}` ; `http://127.0.0.1:5000/login` → `200` ; `https://socofeb.acya.site/api/ApiHealth/HealthCheck` & `https://socobois.acya.site/api/ApiHealth/HealthCheck` → `200` | **PASS** |
| Connectivité PostgreSQL | `pg_isready -U postgres -d wood-app-db` → `/var/run/postgresql:5432 - accepting connections` | **PASS** |
| Logs récents (`24h`) | API : aucune exception applicative bloquante (uniquement `42P07` au démarrage `14:16Z` pour `oxylab`/`sotubois`, `404` smoke test `nonexistent-phase-a-smoke`, et fermetures SignalR bénignes `CloseMessage`). UI : `Next.js 16.4.6 Ready`, 0 erreur. PostgreSQL : `42P07` à `14:16Z` + 3 erreurs de requêtes ad-hoc d'exploration à `14:20Z` (`GATE 4B`), 0 deadlock | **PASS** |
| Monitoring | `node_exporter.service` `active (running)` sur `10.10.0.2:9100` ; `acya-scheduler-daemon.service` `active (running)` | **PASS** *(local)* |
| Prometheus / Grafana / Loki | Hébergés sur le VPS distant `vps-b92b4ae6` (selon architecture) — non interrogés depuis `vps-1d2bffb5` | **NOT VERIFIED** |

---

## 3. PostgreSQL & État des 17 Schémas (Tenant par Tenant)

- **Bases disponibles (`pg_database`) :** `wood-app-db` (`98 MB`), `app-db-bo` (`7527 kB`, 0 table dans `public` — le registre `bo_tbl_enterprise` est dans `wood-app-db.public`), `postgres` (`7479 kB`).
- **Correspondance registre ↔ PostgreSQL :** `16` lignes dans `public.bo_tbl_enterprise` (`7` `IsActive = t`, `9` `IsActive = f`) = exactement `16` schémas `tenant_%` (`0` écart) + `public` = **`17` schémas**.

| # | Schéma | Statut Registre | `v0.47` (`invoicible` / `negstock` / `idx`) | `v0.48` (`alloc` / `status` / `qty_inv`) | `BL` actifs (`type=5`) | `BL` facturés (`isinvoiced=t`) | `C1`/`C2`/`C3`/`C5` | `tbl_vehicle_expense` / `EF 20260831` / `EF v0.47` |
| :-: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | `public` | *(master)* | `true / false / t` | `f / f / f` | `8` | `4` | `0 / 0 / 0 / 0` | `t / t / f` |
| 2 | `tenant_fleur_de_printemps` | Expired (`f`) | `true / false / t` | `f / f / f` | `0` | `0` | `0 / 0 / 0 / 0` | `t / t / f` |
| 3 | `tenant_inky_pinky` | Expired (`f`) | `true / false / t` | `f / f / f` | `0` | `0` | `0 / 0 / 0 / 0` | `t / f / f` |
| 4 | `tenant_mansour_construction` | Active (`t`) | `true / false / t` | `f / f / f` | `0` | `0` | `0 / 0 / 0 / 0` | `t / t / t` |
| 5 | `tenant_oise_btp` | Expired (`f`) | `true / false / t` | `f / f / f` | `0` | `0` | `0 / 0 / 0 / 0` | `t / t / f` |
| 6 | `tenant_oxylab` | Active (`t`) | `true / false / t` | `f / f / f` | `0` | `0` | `0 / 0 / 0 / 0` | **`t / f / f`** *(anomalie `42P07`)* |
| 7 | `tenant_piqbit` | Active (`t`) | `true / false / t` | `f / f / f` | `0` | `0` | `0 / 0 / 0 / 0` | `t / t / t` |
| 8 | `tenant_rs_auto_service` | Expired (`f`) | `true / false / t` | `f / f / f` | `0` | `0` | `0 / 0 / 0 / 0` | `t / f / f` |
| 9 | `tenant_sheg` | Expired (`f`) | `true / false / t` | `f / f / f` | `0` | `0` | `0 / 0 / 0 / 0` | `f / f / f` |
| 10 | `tenant_socobois` | Trial (`t`) | `true / false / t` | `f / f / f` | `23` | `14` | `0 / 0 / 0 / 0` | `t / t / t` |
| 11 | `tenant_socofeb` | Active (`t`) | `true / false / t` | `f / f / f` | `5` | `1` | `0 / 0 / 0 / 0` | `t / t / t` |
| 12 | `tenant_sotubois` | Trial (`t`) | `true / false / t` | `f / f / f` | `0` | `0` | `0 / 0 / 0 / 0` | **`t / f / f`** *(anomalie `42P07`)* |
| 13 | `tenant_stramica` | Suspended (`f`) | `true / false / t` | `f / f / f` | `0` | `0` | `0 / 0 / 0 / 0` | `f / f / f` |
| 14 | `tenant_ttv` | Expired (`f`) | `true / false / t` | `f / f / f` | `0` | `0` | `0 / 0 / 0 / 0` | `t / t / f` |
| 15 | `tenant_tucobois` | Trial (`t`) | `true / false / t` | `f / f / f` | `0` | `0` | `0 / 0 / 0 / 0` | `t / t / t` |
| 16 | `tenant_wellness_medical` | Suspended (`f`) | `true / false / t` | `f / f / f` | `0` | `0` | `0 / 0 / 0 / 0` | `t / t / f` |
| 17 | `tenant_zaiemtex` | Expired (`f`) | `true / false / t` | `f / f / f` | `0` | `0` | `0 / 0 / 0 / 0` | `t / f / f` |

- **Cas suspects (`isinvoiced=true` avec `invoicing_status=0`, allocations inattendues, `quantity_invoiced` incohérent) :** `v0.48` n'étant pas encore appliqué, ces objets n'existent sur aucun des 17 schémas (`0` allocation, `0` anomalie `C1/C2/C3/C5`).
- **Diagnostic `42P07` (`tenant_oxylab` & `tenant_sotubois`) :** La table `tbl_vehicle_expense` existe (`t`) mais l'entrée `20260831170000_AddVehicleExpenseTable` est absente de `"__EFMigrationsHistory"` (`f`). À chaque démarrage de `elance-app-api`, `Database.Migrate()` échoue sur ce tenant (`42P07`) avant d'atteindre les migrations suivantes (`v0.47`, future `v0.48`). `Program.cs` intercepte l'exception par tenant et poursuit le démarrage. **Aucune correction n'a été appliquée** (strictement hors périmètre lecture seule).

---

## 4. Backup Readiness

| Élément | État observé | Statut |
| :--- | :--- | :---: |
| Timer Restic | `acya-backup-runner.timer` `enabled`, `active (waiting)`, prochain déclenchement `2026-12-09 02:30:00 UTC` | **PASS** |
| Dernier snapshot Restic | `f38151fdc1acf12f0960823b0cc8cd4211e70d3526bc1f738ba769daabaaf5d2` (`run-20261208T023000Z-0522ae28`, `2026-12-08T02:30:28Z`, `3,148,149` B compressés, `wood-app-db` `6,241,886` B, `16/16` tenants) | **PASS** |
| Vérification d'intégrité Restic | `sudo -n /opt/acya-backup/bin/acya-backup-verify --snapshot last-success` exécuté à `19:59:12Z` → `status: "verified"`, `PresenceStatus: Present`, `ReadabilityStatus: Readable`, `ParsingStatus: Parsed`, `IntegrityStatus: Verified` | **PASS** |
| Ancienneté snapshot vs. prod | `f38151fd` date de `02:30:28Z` (**avant** le déploiement Phase A à `14:14Z` et Phase A.1 à `15:09Z`) | **CONDITIONAL PASS** |
| Dumps locaux existants | `backups/wood-app-db_pre_v047_phase_a_20261208_141419Z.dump` (`6.0M`, `0600`, SHA-256 `dea8ba7f...`) conservé intact | **PASS** |
| Dump logique pré-Phase C | **Non encore créé** — doit être produit sous autorisation juste avant `v0.48` avec `pg_dump -Fc`, vérification code retour, taille, `sha256sum`, `pg_restore --list` (17/17 schémas) | **CONDITIONAL PASS** |

**Commandes préparées (soumises à autorisation explicite avant exécution) :**
```bash
# 1. Nouveau snapshot Restic post-gel :
sudo systemctl start acya-backup-runner.service
sudo /opt/acya-backup/bin/acya-backup-verify --snapshot last-success
# 2. Dump PostgreSQL complet + SHA-256 + pg_restore --list :
sudo docker exec 8cdff3364501_wood-app-postgres pg_dump -U postgres -d wood-app-db -Fc --no-password > backups/wood-app-db_pre_v048_phase_c_<UTC>.dump
sha256sum backups/wood-app-db_pre_v048_phase_c_<UTC>.dump
sudo docker exec -i 8cdff3364501_wood-app-postgres pg_restore --list < backups/wood-app-db_pre_v048_phase_c_<UTC>.dump | grep -c 'TABLE DATA .* tbl_document '
```

---

## 5. Migration `v0.48` Readiness

- **Script autoritaire :** `wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql` (SHA-256 : `a3fc92159c4768cfaf1a5a7e5e6bab864f351a6d04076df82b3507584cbff26d`).
- **Parité EF Core :** `20261208150000_AddPartialMerchandiseInvoicingFoundation.cs` (SQL identique, gardes F5-01 synchronisées).
- **Idempotence & sécurité :** Transaction unique `DO $$` sur `public` + `tenant_%`, `CREATE TABLE/INDEX IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, backfill gardé par `invoicing_status = 0` / `quantity_invoiced = 0` / `dm.quantity > 0` / `NOT EXISTS` allocation active. Aucun `DROP` / `DELETE` / `TRUNCATE`.
- **Règle critique confirmée :** SQL `v0.48` doit être appliqué et vérifié **avant** le démarrage de la nouvelle API (ne pas compter sur `Database.Migrate()` à cause de `42P07` sur `tenant_oxylab` et `tenant_sotubois`). **`Down()` strictement interdit en production.**
- **Risque de verrouillage & durée :** `ALTER TABLE ... ADD COLUMN ... NOT NULL DEFAULT` est une opération métadonnée sous PostgreSQL 15 mais requiert un bref `AccessExclusiveLock` ; garde `lock_timeout='10s'` et `statement_timeout='120s'`. Temps estimé : `< 2 s` (98 MB). Impact utilisateur : bref gel de facturation requis.

---

## 6. Docker Deployment Readiness

| Élément | Détail vérifié | Statut |
| :--- | :--- | :---: |
| Versions actuelles en prod | API : `acya-app-api:latest` (`sha256:5fbf44cb8ed5`, Phase A) ; UI : `acya-elance-app-ui:latest` (`sha256:74fcc44bf5eb`, Phase A.1) | **PASS** |
| Cibles à déployer (Phase C) | Build depuis `main` après fast-forward vers `378cdfb784f029fee2e969eb792cf77b15515f54` : `sudo docker compose build --no-cache api` puis `elance-app-ui` | **PASS** |
| Variables `.env` | `28` clés configurées (`POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `APP_DB`, `JWT_SECRET_MAIN`, `JWT_SECRET_ADMIN`, `SMTP_*`, `TEJ_*`, etc.) | **PASS** |
| Réseau & alias | `acya-app_wood-app-network` actif ; alias `elance-app-api/api/wood-app-api` et `elance-app-ui/migration-ui` intacts | **PASS** |
| Healthcheck Compose | `postgres` (`pg_isready` 5s/10 retries), API `/api/ApiHealth/HealthCheck` (`200`), ports liés sur `127.0.0.1` uniquement | **PASS** |
| Images de rollback | `acya-elance-app-ui:pre-phase-a1-20261208` (`e7a205498ce9`), `acya-elance-app-ui:pre-phase-a-20261208` (`65ec2b74c00b`), `acya-app-api:pre-phase-a-20261208` (`46f10feb73b0`) conservées ; tags `pre-phase-c-<DATE>` à créer avant build | **PASS** |

---

## 7. UAT Readiness (Matrice T01–T13)

| Prérequis UAT | État observé | Statut |
| :--- | :--- | :---: |
| Tenant de test autorisé | `tenant_socobois` (`9` BL non facturés, `1` marchandise non facturable) et `tenant_socofeb` (`4` BL non facturés, `184` non facturables) disposent de données, **mais aucun tenant UAT dédié n'est formellement désigné** | **BLOCKED** |
| Compte Admin & compte Standard | **Non fournis** (aucun mot de passe extrait/réinitialisé conformément aux règles) | **BLOCKED** |
| Scénarios T01–T13 préparés | Matrice complète T01–T13 documentée dans le Runbook Phase 5 | **PASS** |
| Intervention Business Owner | Requise pour **T09** (suppression logique réelle sur tenant UAT), **T12** (acceptation du contrôle `[Authorize]` sans restriction de rôle sur `createinvoice`), et validation du caractère permanent des données `UAT-PHASEC-*` | **BLOCKED** |

---

## 8. Operational Blockers

1. **Q2 — Workflow préalable à définir (`BLOCKED`) :** L'approbation métier porte sur le blocage `HTTP 409 INVOICE_HAS_ACTIVE_PAYMENTS`. Le workflow opérationnel permettant d'annuler ou dissocier un règlement actif avant suppression d'une facture **n'est pas défini**.
2. **C-03b — Traitement des reliquats à confirmer (`BLOCKED`) :** La gestion opérationnelle des reliquats de règlement restant attachés au BL d'origine après facturation groupée inter-clients (notamment pour **Socobois**) **reste à confirmer**.
3. **Maintenance & gouvernance (`BLOCKED`) :**
   - Fenêtre de maintenance proposée : créneau de faible activité (ex. hors heures ouvrées, durée estimée **45–60 min** incluant backup, `v0.48`, build API/UI, UAT et réconciliation). **Non planifiée.**
   - Procédure de gel des opérations de facturation : **procédurale uniquement** (aucun interrupteur applicatif dans le code) ; à diffuser aux tenants avant coupure.
   - Personnes responsables : **Release Owner non désigné**, opérateur de surveillance post-déploiement non désigné.
   - Communication aux utilisateurs : modèle/préavis non émis.

---

## 9. Rollback / Forward-Fix Validation

- **Avant la première facture Phase C (`alloc_total = 0`) :** Rollback d'images (`pre-phase-c-<DATE>`) possible tout en conservant le schéma additif `v0.48` (l'API Phase A.1 ignore les nouvelles colonnes/table).
- **Après la première facture Phase C (`alloc_total > 0`) :** Retour aveugle à l'ancienne API **interdit**. Geler la facturation, conserver l'API Phase C, diagnostiquer et appliquer un **forward-fix**. Ne jamais supprimer manuellement `tbl_invoice_bl_line_allocation`, ne jamais modifier directement `quantity_invoiced` ni exécuter EF `Down()`. Restauration complète uniquement sous décision écrite explicite de perte de données (Runbook Phase 8).
- **Statut :** **PASS** (procédure validée, images précédentes présentes).

---

## 10. Liste des anomalies et criticité

| ID | Anomalie | Criticité | Impact Phase C |
| :-: | :--- | :---: | :--- |
| A-01 | `tenant_oxylab` et `tenant_sotubois` : `tbl_vehicle_expense` existe sans entrée `20260831170000` dans `__EFMigrationsHistory` (`42P07` au démarrage API) | **MEDIUM** | Contourné par l'application autoritaire du SQL `v0.48` avant démarrage API (suivi séparé recommandé) |
| A-02 | Dernier snapshot Restic (`02:30Z`) antérieur aux déploiements Phase A/A.1 ; aucun dump pré-Phase C existant | **HIGH** | Bloquant tant que Restic frais + `pg_dump` vérifié ne sont pas exécutés |
| A-03 | Workflow Q2 non défini + reliquats C-03b non confirmés + maintenance/UAT non planifiés | **HIGH** | Bloqueurs Go-Live explicites |
| A-04 | `createinvoice`/`convert`/`DeleteSoft` sans restriction de rôle (uniquement `[Authorize]`) & `CreateInvoice` retournant `ex.Message` en 500 | **LOW** | Comportement existant documenté (risques résiduels Runbook Phase 9) |
| A-05 | Monitoring Prometheus/Grafana/Loki sur VPS distant `vps-b92b4ae6` non vérifiable localement | **LOW** | À vérifier côté `vps-b92b4ae6` avant fenêtre de maintenance |

---

## 11. Preuves, commandes utilisées et opérations non exécutées

- **Commandes lecture seule exécutées :** `git branch/rev-parse/status/diff`, `hostname/uptime/nproc/free/df`, `docker ps/inspect/images/network inspect/logs`, `curl` sur `:8080/api/ApiHealth/HealthCheck`, `:5000/login`, `https://socofeb.acya.site` & `https://socobois.acya.site`, `pg_isready`, requêtes `psql` avec `PGOPTIONS='-c default_transaction_read_only=on'` (`pg_database`, `pg_namespace`, `bo_tbl_enterprise`, colonnes/index `v0.47`/`v0.48`, `__EFMigrationsHistory`, `C1/C2/C3/C5`, `tbl_merchandise`), `cat /opt/acya-backup/state/*.json`, `systemctl status acya-backup-runner.timer`, `sudo -n /opt/acya-backup/bin/acya-backup-verify --snapshot last-success`.
- **Opérations NON exécutées (strictement interdites en GATE 7) :**
  - Exécution d'un nouveau snapshot Restic (`acya-backup-runner.service`) et création d'un nouveau `pg_dump` pré-Phase C.
  - Exécution de `v0.48/01_partial_merchandise_invoicing.sql`.
  - Fast-forward `main` / `git push origin main`.
  - Tag `pre-phase-c-<DATE>`, `docker compose build` / `up -d` sur `api` et `elance-app-ui`.
  - Tests UAT T01–T13 et réconciliation post-UAT.

---

## 12. Verdict Global

### **`NOT READY — BLOCKERS REMAIN`**

L'infrastructure VPS, la base PostgreSQL (17/17 schémas), la migration `v0.48`, la configuration Docker et la stratégie de rollback/forward-fix sont techniquement prêts. Toutefois, le déploiement **ne peut pas être engagé** tant que les bloqueurs suivants restent ouverts :
1. Définition du workflow opérationnel préalable **Q2** et confirmation opérationnelle des reliquats **C-03b** (Socobois).
2. Désignation du **Release Owner**, planification de la **fenêtre de maintenance**, procédure de **gel de facturation** et communication utilisateurs.
3. Désignation du **tenant et des comptes UAT** autorisés.
4. Autorisation explicite d'exécuter un **snapshot Restic frais** et un **`pg_dump -Fc` vérifié** juste avant la migration `v0.48`.
