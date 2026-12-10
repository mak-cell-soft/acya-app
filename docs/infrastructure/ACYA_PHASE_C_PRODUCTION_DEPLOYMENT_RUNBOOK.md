# ACYA / Élancé — Runbook de déploiement production : Phase C
## Facturation hiérarchique et partielle de marchandises (BL → Marchandise → Quantité)

| Champ | Valeur |
| :--- | :--- |
| **Statut du document** | **PRÉPARÉ (GATE 6.1) — NON EXÉCUTÉ.** Aucune commande de ce runbook n'a été exécutée en production. |
| **Release candidate (code)** | `feat/phase-c-invoicing-kickoff @ 378cdfb784f029fee2e969eb792cf77b15515f54` |
| **Baseline production** | `main == origin/main == 2bcd9c5ae686e18cfbee4de66f567e5605fe57a3` (Phase A.1 en production) |
| **Migration autoritaire** | `wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql` — SHA-256 `a3fc92159c4768cfaf1a5a7e5e6bab864f351a6d04076df82b3507584cbff26d` |
| **Références** | [GATE 6](../architecture/ACYA_GATE_6_PRE_DEPLOYMENT_ACCEPTANCE_REPORT.md) · [GATE 5 Remédiation](../architecture/ACYA_GATE_5_REMEDIATION_REPORT.md) · [GATE 5 Re-vérification](../architecture/ACYA_GATE_5_REVERIFICATION_REPORT.md) · [GATE 4B Phase A (procédure éprouvée)](../deployment/production/ACYA_GATE_4B_PHASE_A_PRODUCTION_DEPLOYMENT_REPORT.md) · [Fiche de décision métier](../architecture/ACYA_PHASE_C_BUSINESS_DECISION_SIGNOFF.md) · [Checklist de release](../architecture/ACYA_PHASE_C_RELEASE_READINESS_CHECKLIST.md) · [Architecture Phase C](../architecture/ACYA_PHASE_C_HIERARCHICAL_INVOICING_ARCHITECTURE.md) |
| **Autorisation requise** | Ce runbook **ne vaut pas autorisation**. Le déploiement exige la GATE 7 du plan (autorisation explicite de mise en production) et le remplissage de la Phase 0. |

---

## Conventions et légende

| Marqueur | Signification |
| :---: | :--- |
| 🟢 **LECTURE SEULE** | Aucune écriture en base ni modification de conteneur. Exécutable sans risque. |
| 🟠 **ÉCRITURE LOCALE** | Écrit uniquement des artefacts locaux (fichiers de preuve, dump, tag d'image, conteneur de répétition isolé). |
| 🔴 **ÉCRITURE / DÉPLOIEMENT PRODUCTION** | Modifie la base de production, une image ou un conteneur de production, ou Git `origin`. **Requiert la GO explicite du Release Owner.** |
| ⛔ **INTERDIT** | Ne jamais exécuter. |

**Valeurs attendues vs. observées.** Chaque contrôle indique une *valeur attendue*. La colonne *Observé* est **vide** dans ce document : elle doit être remplie lors de l'exécution. Les valeurs citées du rapport GATE 4B (daté `2026-12-08T14:20:39Z`) sont des **observations historiques**, non des preuves pour cette release.

**Placeholders** à remplacer à l'exécution : `<RELEASE_OWNER>`, `<UAT_TENANT_SLUG>`, `<SNAPSHOT_ID>`, `<DUMP_PATH>`, `<DUMP_SHA256>`, `<DATE>`, etc. Ne jamais inventer d'identifiants ni de chemins.

### ⛔ Commandes strictement interdites en production (AGENTS.md §7)
```text
docker compose down                      docker compose down -v
docker compose up -d --remove-orphans    docker system prune -a
docker volume prune                      Exécution de EF Down() / suppression de la table tbl_invoice_bl_line_allocation
DELETE/UPDATE manuel sur tbl_invoice_bl_line_allocation, quantity_invoiced, tbl_account_ledger, tbl_payments
POST /api/Accounting/resync-all en production sans autorisation écrite (réécrit le grand livre — voir Phase 6)
```

### Identités confirmées par le dépôt / les rapports précédents
| Élément | Valeur | Source |
| :--- | :--- | :--- |
| Répertoire Compose | `/home/ubuntu/acya-app` | GATE 4B §1 |
| Service Compose API → conteneur / image | `api` → `elance-app-api` / `acya-app-api` | `docker-compose.yml`, GATE 4B §6 |
| Service Compose UI → conteneur / image | `elance-app-ui` → `elance-app-ui` / `acya-elance-app-ui` | `docker-compose.yml`, GATE 4B §7 |
| Service PostgreSQL | `postgres` ; conteneur observé en GATE 4B : `8cdff3364501_wood-app-postgres` (nom Compose `wood-app-postgres` préfixé suite à un renommage) → **toujours le découvrir dynamiquement (Phase 1.1)** | `docker-compose.yml`, GATE 4B |
| Base | `wood-app-db` (défaut `POSTGRES_DB`) ; utilisateur défaut `postgres` (`POSTGRES_USER`) | `docker-compose.yml` |
| Ports locaux | API `127.0.0.1:8080→80`, UI `127.0.0.1:5000→3000` | `docker-compose.yml` |
| Santé API | `GET http://127.0.0.1:8080/api/ApiHealth/HealthCheck` → `200 {"status":"Healthy","database":"Connected"}` | GATE 4B §6, §8 |
| Réseau | `acya-app_wood-app-network` | GATE 4B §6 |
| Images de rollback existantes | `acya-app-api:pre-phase-a-20261208`, `acya-elance-app-ui:pre-phase-a-20261208`, `acya-elance-app-ui:pre-phase-a1-20261208` | `docker images` (GATE 4B/A.1) |
| Sauvegarde automatique | `acya-backup-runner.service` / `.timer` (02:30 UTC), état dans `/opt/acya-backup/state/` | rapport Restic Phase C, GATE 4B |
| Schémas | `public` + 16 `tenant_*` = **17** (liste en Annexe A) | GATE 4B §4 |

> [!WARNING]
> **Fait confirmé :** le conteneur PostgreSQL de production n'est **pas** nommé `wood-app-postgres` ; ne jamais coder ce nom en dur.
> **Fait confirmé :** aucun interrupteur applicatif de « gel de facturation » n'existe dans le dépôt. Le gel (Phase 0) est **procédural**.
> **Fait confirmé :** les endpoints de facturation (`createinvoice`, `convert`, `DeleteSoft`, `invoiceable-bls`) ne sont protégés que par `[Authorize]` hérité de `BaseApiController` — **aucun contrôle de rôle Admin** (comportement antérieur à la Phase C, voir T12).

### Variables d'environnement de session (à sourcer dans chaque terminal)
```bash
# 🟠 variables uniquement — aucune écriture distante
set -u
export REPO=/home/ubuntu/acya-app
export RELEASE_SHA=378cdfb784f029fee2e969eb792cf77b15515f54
export BASELINE_SHA=2bcd9c5ae686e18cfbee4de66f567e5605fe57a3
export MIG_FILE="$REPO/wood-app.api/db/wood/v0.48/01_partial_merchandise_invoicing.sql"
export MIG_SHA256=a3fc92159c4768cfaf1a5a7e5e6bab864f351a6d04076df82b3507584cbff26d
export PGDB=wood-app-db
export PGUSER=postgres                      # confirmer : docker exec <pg> printenv POSTGRES_USER
export RUN_TS="$(date -u +%Y%m%dT%H%M%SZ)"
export ART="$REPO/backups/phase-c-$RUN_TS"  # backups/ est ignoré par Git (.gitignore L57-58)
(umask 077; mkdir -p "$ART"/{preflight,migration,uat,recon,monitoring})
export PG_CONTAINER="$(sudo docker ps --filter 'name=wood-app-postgres' --format '{{.Names}}')"
[ "$(printf '%s\n' "$PG_CONTAINER" | grep -c .)" = 1 ] || { echo "STOP: conteneur PostgreSQL introuvable ou ambigu: [$PG_CONTAINER]"; return 1 2>/dev/null || exit 1; }
echo "PG_CONTAINER=$PG_CONTAINER  ART=$ART"

# Client psql en LECTURE SEULE (garde de session côté serveur) — lit le SQL sur stdin
psql_ro() {
  sudo docker exec -i -e PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=60000' \
    "$PG_CONTAINER" psql -U "$PGUSER" -d "$PGDB" -X -q -v ON_ERROR_STOP=1 -P pager=off "$@"
}
```

---

## Phase 0 — Autorisation de déploiement (aucun déploiement sans les 8 cases cochées)

Chaque ligne doit être **renseignée avec une preuve écrite** (référence de courriel/ticket). Ne pas cocher par présomption.

| # | Prérequis | Preuve attendue | Statut |
| :-: | :--- | :--- | :---: |
| 0.1 | **Q1** approuvée (arrondi TTC) | Section « Statut d'approbation » de la [fiche de décision](../architecture/ACYA_PHASE_C_BUSINESS_DECISION_SIGNOFF.md) complétée par le Business Owner | ☐ PENDING |
| 0.2 | **Q2** approuvée (HTTP 409 `INVOICE_HAS_ACTIVE_PAYMENTS`) | idem | ☐ PENDING |
| 0.3 | **C-03b** approuvée (plafond du règlement synthétique) | idem | ☐ PENDING |
| 0.4 | **Release Owner** désigné : `<RELEASE_OWNER>` | Nom + autorité de décision (Phase 8) | ☐ PENDING |
| 0.5 | **Fenêtre de maintenance** : début `<UTC>` fin `<UTC>` ; préavis aux tenants envoyé | Annonce / ticket | ☐ PENDING |
| 0.6 | **Gel de la facturation client** : consigne diffusée à tous les tenants actifs pendant la fenêtre ; la séquence Phase 3→4 est exécutée sans activité de facturation | Consigne + mesure par max(id) (Phase 1.9) | ☐ PENDING |
| 0.7 | **Tenant et compte UAT autorisés** : `<UAT_TENANT_SLUG>`, compte(s) `<UAT_ADMIN_USER>` / `<UAT_STANDARD_USER>` fournis par le propriétaire du tenant (**aucun identifiant n'est stocké dans ce dépôt ni extrait de la base**) ; données UAT identifiées « test » par le métier | Confirmation écrite | ☐ PENDING |
| 0.8 | **Commit de release exact** : `378cdfb784f029fee2e969eb792cf77b15515f54` ; la GATE 7 du plan (autorisation de mise en production) est accordée | Document GATE 7 | ☐ PENDING |
| 0.9 | Workflow métier d'**annulation/dissociation d'un règlement** défini (prérequis opérationnel de Q2) | Procédure support | ☐ PENDING |
| 0.10 | **Répétition (Phase 2B)** exécutée, ou dérogation écrite du Release Owner | Rapport de répétition | ☐ PENDING |

> [!CAUTION]
> Si une seule ligne 0.1–0.9 est ☐, **STOP : ne pas passer à la Phase 1.**

### 0.A Vérification de la release (🟢 lecture seule locale)
```bash
cd "$REPO"
git fetch origin                                       # lecture seule distante
git rev-parse origin/main main HEAD                    # attendu main == origin/main == $BASELINE_SHA tant que non fusionné
git cat-file -t "$RELEASE_SHA"                         # attendu : commit
git merge-base --is-ancestor "$BASELINE_SHA" "$RELEASE_SHA" && echo "FAST-FORWARD POSSIBLE"
git log --oneline "$BASELINE_SHA..$RELEASE_SHA"        # attendu : e755da11, 1a31af07, 378cdfb7 (3 commits)
git status --short                                     # attendu : aucun fichier suivi modifié
# Tout commit ajouté après la release ne doit contenir que de la documentation :
git diff --name-only "$RELEASE_SHA" HEAD | grep -v '^docs/' && echo "STOP: changements hors docs/ après la release" || echo "OK: seulement docs/ (ou rien)"
sha256sum "$MIG_FILE" | tee "$ART/migration/mig_sha256_before.txt"
[ "$(sha256sum "$MIG_FILE" | cut -d' ' -f1)" = "$MIG_SHA256" ] && echo "SHA-256 migration OK" || echo "STOP: SHA-256 différent"
```

---

## Phase 1 — Préflight production en lecture seule

> [!NOTE]
> Toutes les requêtes ci-dessous s'exécutent via `psql_ro` (**`default_transaction_read_only=on`** : toute écriture est refusée par PostgreSQL). Les requêtes dynamiques génèrent un `UNION ALL` par schéma éligible via `\gexec`, donc sûres pour les 17 schémas sans énumération codée en dur.
> Sauvegarder chaque sortie : `… | tee "$ART/preflight/<id>.txt"`.

### 1.1 Identité et santé du conteneur PostgreSQL (🟢)
```bash
sudo docker inspect -f 'name={{.Name}} image={{.Config.Image}} id={{.Image}} status={{.State.Status}} health={{.State.Health.Status}} started={{.State.StartedAt}} restarts={{.RestartCount}}' "$PG_CONTAINER" | tee "$ART/preflight/1.1_container.txt"
sudo docker exec "$PG_CONTAINER" pg_isready -U "$PGUSER" -d "$PGDB"
psql_ro -c "SELECT version(), current_database(), current_user, now() AT TIME ZONE 'UTC' AS utc_now, current_setting('default_transaction_read_only') AS ro;"
sudo docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}'
```
| Attendu | Observé |
| :--- | :--- |
| `status=running`, `health=healthy`, PostgreSQL 15.x, `ro = on`, `pg_isready` « accepting connections », 9 conteneurs `Up` (GATE 4B) | _à renseigner_ |

### 1.2 Exactement 17 schémas attendus (🟢)
```bash
psql_ro -At <<'SQL' | tee "$ART/preflight/1.2_schemas.txt"
SELECT nspname FROM pg_namespace
WHERE nspname = 'public' OR nspname LIKE 'tenant\_%'
ORDER BY nspname;
SQL
psql_ro <<'SQL'
SELECT count(*) FILTER (WHERE nspname = 'public')       AS public_cnt,
       count(*) FILTER (WHERE nspname LIKE 'tenant\_%') AS tenant_cnt,
       count(*)                                          AS total
FROM pg_namespace
WHERE nspname = 'public' OR nspname LIKE 'tenant\_%';
SQL
# Comparaison avec la liste attendue (Annexe A, issue de GATE 4B) :
grep -E '^(public|tenant_[a-z0-9_]+)$' "$REPO/docs/infrastructure/ACYA_PHASE_C_PRODUCTION_DEPLOYMENT_RUNBOOK.md" | sort -u > "$ART/preflight/expected_schemas.txt" 2>/dev/null || true
sort "$ART/preflight/1.2_schemas.txt" | comm -3 - "$ART/preflight/expected_schemas.txt" | tee "$ART/preflight/1.2_schema_diff.txt"
```
| Attendu | Observé |
| :--- | :--- |
| `public_cnt=1`, `tenant_cnt=16`, `total=17` ; `comm -3` vide (ou différences expliquées) | _à renseigner_ |

> **STOP** si `total ≠ 17` ou si un schéma inconnu apparaît : le tenant correspondant doit être expliqué (nouvelle souscription ? schéma orphelin ?) avant toute migration.

### 1.3 Tables requises dans chaque schéma (🟢)
```bash
psql_ro <<'SQL' | tee "$ART/preflight/1.3_required_tables.txt"
WITH s AS (
  SELECT nspname FROM pg_namespace WHERE nspname = 'public' OR nspname LIKE 'tenant\_%'
), req(t) AS (
  VALUES ('tbl_document'), ('tbl_document_merchandise'), ('tbl_merchandise'),
         ('tbl_payments'), ('tbl_payment_instrument'), ('tbl_account_ledger'),
         ('tbl_document_document_relationship'), ('tbl_counter_part')
)
SELECT s.nspname AS schema_name,
       count(*) FILTER (WHERE EXISTS (SELECT 1 FROM information_schema.tables it
                                      WHERE it.table_schema = s.nspname AND it.table_name = req.t)) AS present,
       count(*) AS required,
       string_agg(req.t, ',' ORDER BY req.t) FILTER (WHERE NOT EXISTS (SELECT 1 FROM information_schema.tables it
                                      WHERE it.table_schema = s.nspname AND it.table_name = req.t)) AS missing
FROM s CROSS JOIN req
GROUP BY s.nspname
ORDER BY s.nspname;
SQL
```
| Attendu | Observé |
| :--- | :--- |
| `present = required = 8` et `missing` NULL pour les 17 schémas | _à renseigner_ |

> **STOP** si `tbl_document` ou `tbl_document_merchandise` manque dans un schéma (le script v0.48 l'ignorerait avec `SKIPPED` : un schéma silencieusement non migré est inacceptable).

### 1.4 État actuel des objets Phase C (table d'allocation, colonnes) (🟢)
```bash
psql_ro <<'SQL' | tee "$ART/preflight/1.4_phasec_objects.txt"
SELECT n.nspname AS schema_name,
       EXISTS (SELECT 1 FROM information_schema.tables  t WHERE t.table_schema = n.nspname AND t.table_name = 'tbl_invoice_bl_line_allocation') AS has_alloc_table,
       EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = n.nspname AND c.table_name = 'tbl_document'             AND c.column_name = 'invoicing_status') AS has_invoicing_status,
       EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = n.nspname AND c.table_name = 'tbl_document_merchandise' AND c.column_name = 'quantity_invoiced') AS has_quantity_invoiced
FROM pg_namespace n
WHERE n.nspname = 'public' OR n.nspname LIKE 'tenant\_%'
ORDER BY n.nspname;
SQL
```
| Attendu avant v0.48 | Observé |
| :--- | :--- |
| `has_alloc_table = f`, `has_invoicing_status = f`, `has_quantity_invoiced = f` pour les 17 schémas (v0.48 jamais exécuté en production — GATE 4B/GATE 6) | _à renseigner_ |

> Si un schéma a déjà ces objets (ex. suite à un `Database.Migrate()` d'un conteneur de test), **STOP et investiguer** : v0.48 est idempotent, mais l'origine de l'écart doit être comprise.

### 1.5 Comptages des BL clients (type 5) par schéma — valeurs de référence avant migration (🟢)
Ces valeurs servent de **référence** pour la vérification post-migration (Phase 3.5).
```bash
psql_ro <<'SQL' | tee "$ART/preflight/1.5_bl_counts_pre.txt"
SELECT string_agg(format($q$
  SELECT %1$L AS schema_name,
         count(*) FILTER (WHERE d.type = 5 AND NOT d.isdeleted)                     AS bl_active,
         count(*) FILTER (WHERE d.type = 5 AND NOT d.isdeleted AND d.isinvoiced)   AS bl_invoiced_active,
         count(*) FILTER (WHERE d.type = 5 AND d.isdeleted     AND d.isinvoiced)   AS bl_invoiced_deleted,
         count(*) FILTER (WHERE d.type = 5 AND d.isinvoiced)                       AS bl_invoiced_all,
         count(*) FILTER (WHERE d.type = 6 AND NOT d.isdeleted)                     AS customer_invoices_active,
         coalesce(max(d.id), 0)                                                     AS max_document_id
  FROM %1$I.tbl_document d $q$, n.nspname), E'\nUNION ALL\n' ORDER BY n.nspname) || E'\nORDER BY 1;'
FROM pg_namespace n
WHERE (n.nspname = 'public' OR n.nspname LIKE 'tenant\_%')
  AND EXISTS (SELECT 1 FROM information_schema.tables t WHERE t.table_schema = n.nspname AND t.table_name = 'tbl_document')
\gexec
SQL
```
Fichier de référence (BL facturés par schéma) utilisé en 3.5 :
```bash
psql_ro -At -F '|' <<'SQL' > "$ART/preflight/bl_invoiced_all_before.psv"
SELECT string_agg(format($q$SELECT %1$L AS s, count(*) AS n FROM %1$I.tbl_document d WHERE d.type = 5 AND d.isinvoiced$q$, n.nspname), E'\nUNION ALL\n' ORDER BY n.nspname) || E'\nORDER BY 1;'
FROM pg_namespace n WHERE (n.nspname = 'public' OR n.nspname LIKE 'tenant\_%')
  AND EXISTS (SELECT 1 FROM information_schema.tables t WHERE t.table_schema = n.nspname AND t.table_name = 'tbl_document')
\gexec
SQL
wc -l "$ART/preflight/bl_invoiced_all_before.psv"
```

| Attendu | Observé |
| :--- | :--- |
| Aucune valeur « attendue » absolue (données vivantes). Les valeurs sont **enregistrées** comme référence ; `bl_invoiced_all` de chaque schéma doit être égal au nombre de BL en `invoicing_status = 2` après migration | _à renseigner_ |

### 1.6 Distribution de `invoicing_status` et cohérence de `quantity_invoiced` (🟢)
Avant la migration, ces colonnes n'existent pas. La requête s'adapte (branche « colonne absente »).
```bash
psql_ro <<'SQL' | tee "$ART/preflight/1.6_status_and_qty.txt"
SELECT string_agg(
  format(
    CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns c
                      WHERE c.table_schema = n.nspname AND c.table_name = 'tbl_document' AND c.column_name = 'invoicing_status')
          AND EXISTS (SELECT 1 FROM information_schema.columns c
                      WHERE c.table_schema = n.nspname AND c.table_name = 'tbl_document_merchandise' AND c.column_name = 'quantity_invoiced')
    THEN $present$
      SELECT %1$L AS schema_name, 'present'::text AS columns_state,
             (SELECT count(*) FROM %1$I.tbl_document d WHERE d.type = 5 AND d.invoicing_status = 0) AS status0,
             (SELECT count(*) FROM %1$I.tbl_document d WHERE d.type = 5 AND d.invoicing_status = 1) AS status1,
             (SELECT count(*) FROM %1$I.tbl_document d WHERE d.type = 5 AND d.invoicing_status = 2) AS status2,
             (SELECT count(*) FROM %1$I.tbl_document_merchandise dm WHERE dm.quantity_invoiced <> 0)  AS lines_qty_invoiced_nonzero $present$
    ELSE $absent$
      SELECT %1$L AS schema_name, 'absent'::text AS columns_state, NULL::bigint, NULL::bigint, NULL::bigint, NULL::bigint $absent$
    END, n.nspname), E'\nUNION ALL\n' ORDER BY n.nspname) || E'\nORDER BY 1;'
FROM pg_namespace n
WHERE (n.nspname = 'public' OR n.nspname LIKE 'tenant\_%')
  AND EXISTS (SELECT 1 FROM information_schema.tables t WHERE t.table_schema = n.nspname AND t.table_name = 'tbl_document')
  AND EXISTS (SELECT 1 FROM information_schema.tables t WHERE t.table_schema = n.nspname AND t.table_name = 'tbl_document_merchandise')
\gexec
SQL
```
| Attendu avant v0.48 | Observé |
| :--- | :--- |
| `columns_state = absent` pour les 17 schémas (cohérent avec 1.4) | _à renseigner_ |

### 1.7 Allocations actives et supprimées logiquement (🟢)
```bash
psql_ro <<'SQL' | tee "$ART/preflight/1.7_allocations.txt"
SELECT string_agg(
  format(
    CASE WHEN to_regclass(format('%I.tbl_invoice_bl_line_allocation', n.nspname)) IS NULL
    THEN $absent$ SELECT %1$L AS schema_name, 'alloc_table_absent'::text AS state, 0::bigint AS alloc_active, 0::bigint AS alloc_soft_deleted $absent$
    ELSE $present$ SELECT %1$L AS schema_name, 'alloc_table_present'::text AS state,
                          count(*) FILTER (WHERE NOT a.is_deleted) AS alloc_active,
                          count(*) FILTER (WHERE a.is_deleted)     AS alloc_soft_deleted
                   FROM %1$I.tbl_invoice_bl_line_allocation a $present$
    END, n.nspname), E'\nUNION ALL\n' ORDER BY n.nspname) || E'\nORDER BY 1;'
FROM pg_namespace n
WHERE n.nspname = 'public' OR n.nspname LIKE 'tenant\_%'
\gexec
SQL
```
| Attendu avant v0.48 | Observé |
| :--- | :--- |
| `alloc_table_absent`, `0`, `0` pour les 17 schémas | _à renseigner_ |

### 1.8 État suspect : BL `isinvoiced = TRUE`, `invoicing_status = 0`, uniquement des allocations supprimées logiquement (🟢)
```bash
psql_ro <<'SQL' | tee "$ART/preflight/1.8_suspicious.txt"
SELECT string_agg(
  format(
    CASE WHEN to_regclass(format('%I.tbl_invoice_bl_line_allocation', n.nspname)) IS NULL
              OR NOT EXISTS (SELECT 1 FROM information_schema.columns c
                             WHERE c.table_schema = n.nspname AND c.table_name = 'tbl_document' AND c.column_name = 'invoicing_status')
    THEN $absent$ SELECT %1$L AS schema_name, 0::bigint AS suspicious_bl, 'not_applicable_objects_absent'::text AS note $absent$
    ELSE $present$ SELECT %1$L AS schema_name, count(*) AS suspicious_bl, 'checked'::text AS note
                   FROM %1$I.tbl_document d
                   WHERE d.type = 5 AND d.isinvoiced AND d.invoicing_status = 0
                     AND EXISTS     (SELECT 1 FROM %1$I.tbl_invoice_bl_line_allocation a WHERE a.source_bl_document_id = d.id AND a.is_deleted)
                     AND NOT EXISTS (SELECT 1 FROM %1$I.tbl_invoice_bl_line_allocation a WHERE a.source_bl_document_id = d.id AND NOT a.is_deleted) $present$
    END, n.nspname), E'\nUNION ALL\n' ORDER BY n.nspname) || E'\nORDER BY 1;'
FROM pg_namespace n
WHERE (n.nspname = 'public' OR n.nspname LIKE 'tenant\_%')
  AND EXISTS (SELECT 1 FROM information_schema.tables t WHERE t.table_schema = n.nspname AND t.table_name = 'tbl_document')
\gexec
SQL
```
| Attendu | Observé |
| :--- | :--- |
| `suspicious_bl = 0` pour les 17 schémas. Avant v0.48 la requête retourne `not_applicable_objects_absent` (zéro trivial) ; **elle doit être rejouée en Phase 3.5, Phase 6 et Phase 9** | _à renseigner_ |

> **STOP** si `suspicious_bl > 0` : un BL dans cet état serait ré-« backfillé » par une ré-exécution de v0.48 (voir GATE 6 §4, point 6). Corriger la cause avant toute ré-exécution.

### 1.9 Valeurs NULL / incohérences historiques (🟢) — informationnel, enregistrer les valeurs
```bash
psql_ro <<'SQL' | tee "$ART/preflight/1.9_legacy_consistency.txt"
SELECT string_agg(format($q$
  SELECT %1$L AS schema_name,
    -- C1 : BL facturés sans aucune facture client non supprimée liée (dans un sens ou l'autre)
    (SELECT count(*) FROM %1$I.tbl_document d
      WHERE d.type = 5 AND d.isinvoiced AND NOT d.isdeleted
        AND NOT EXISTS (SELECT 1 FROM %1$I.tbl_document_document_relationship r
                        JOIN %1$I.tbl_document i ON i.id = CASE WHEN r.parent_document_id = d.id THEN r.child_document_id ELSE r.parent_document_id END
                        WHERE (r.parent_document_id = d.id OR r.child_document_id = d.id) AND i.type = 6 AND NOT i.isdeleted)) AS c1_invoiced_bl_without_invoice_link,
    -- C2 : BL non marqués facturés mais liés à une facture client non supprimée
    (SELECT count(*) FROM %1$I.tbl_document d
      WHERE d.type = 5 AND NOT d.isinvoiced AND NOT d.isdeleted
        AND EXISTS (SELECT 1 FROM %1$I.tbl_document_document_relationship r
                    JOIN %1$I.tbl_document i ON i.id = CASE WHEN r.parent_document_id = d.id THEN r.child_document_id ELSE r.parent_document_id END
                    WHERE (r.parent_document_id = d.id OR r.child_document_id = d.id) AND i.type = 6 AND NOT i.isdeleted)) AS c2_uninvoiced_bl_with_invoice_link,
    -- C3 : lignes de BL facturés avec quantité NULL, nulle ou négative (non backfillées : garde quantity > 0)
    (SELECT count(*) FROM %1$I.tbl_document_merchandise dm JOIN %1$I.tbl_document d ON d.id = dm.documentid
      WHERE d.type = 5 AND d.isinvoiced AND (dm.quantity IS NULL OR dm.quantity <= 0)) AS c3_invoiced_bl_lines_qty_not_positive,
    -- C4 : BL liés à plus d'une facture client non supprimée
    (SELECT count(*) FROM (SELECT d.id FROM %1$I.tbl_document d
        JOIN %1$I.tbl_document_document_relationship r ON (r.parent_document_id = d.id OR r.child_document_id = d.id)
        JOIN %1$I.tbl_document i ON i.id = CASE WHEN r.parent_document_id = d.id THEN r.child_document_id ELSE r.parent_document_id END
        WHERE d.type = 5 AND NOT d.isdeleted AND i.type = 6 AND NOT i.isdeleted
        GROUP BY d.id HAVING count(DISTINCT i.id) > 1) x) AS c4_bl_with_multiple_invoices,
    -- C5 : NULL sur colonnes financières de l'en-tête des BL
    (SELECT count(*) FROM %1$I.tbl_document d WHERE d.type = 5 AND (d.totalcostpricettc IS NULL OR d.counterpartid IS NULL)) AS c5_bl_null_ttc_or_customer $q$, n.nspname),
  E'\nUNION ALL\n' ORDER BY n.nspname) || E'\nORDER BY 1;'
FROM pg_namespace n
WHERE (n.nspname = 'public' OR n.nspname LIKE 'tenant\_%')
  AND EXISTS (SELECT 1 FROM information_schema.tables t WHERE t.table_schema = n.nspname AND t.table_name = 'tbl_document')
  AND EXISTS (SELECT 1 FROM information_schema.tables t WHERE t.table_schema = n.nspname AND t.table_name = 'tbl_document_merchandise')
  AND EXISTS (SELECT 1 FROM information_schema.tables t WHERE t.table_schema = n.nspname AND t.table_name = 'tbl_document_document_relationship')
\gexec
SQL
```
| Colonne | Interprétation |
| :--- | :--- |
| `c1`, `c2`, `c4` | **Informationnels** : états historiques hérités. v0.48 marque tous les BL `isinvoiced = TRUE` (type 5, sans allocation active) en `FullyInvoiced`, qu'ils aient ou non un lien. `c1 > 0` / `c2 > 0` / `c4 > 0` sont à **communiquer au Release Owner** (ne bloquent pas, mais signalent une dette de données). |
| `c3` | Les lignes à quantité ≤ 0 d'un BL facturé **conservent `quantity_invoiced = 0`** (garde `quantity > 0`) ; le BL reste `FullyInvoiced`. |
| `c5` | Attendu **0**. `> 0` : investiguer. |

### 1.10 Instantané de référence des volumes et des soldes (🟢) — obligatoire
Cet instantané est comparé avant/après chaque étape (Phase 3, Phase 5, Phase 9).
```bash
cat > "$ART/preflight/snapshot.sql" <<'SQL'
SELECT string_agg(format($q$
  SELECT %1$L AS schema_name,
    (SELECT count(*) FROM %1$I.tbl_document)                                               AS docs,
    (SELECT coalesce(max(id),0) FROM %1$I.tbl_document)                                    AS max_doc_id,
    (SELECT count(*) FROM %1$I.tbl_document_merchandise)                                   AS lines,
    (SELECT count(*) FROM %1$I.tbl_payments)                                               AS payments,
    (SELECT coalesce(sum(amount) FILTER (WHERE NOT isdeleted), 0) FROM %1$I.tbl_payments)  AS payments_sum_active,
    (SELECT count(*) FROM %1$I.tbl_account_ledger)                                         AS ledger_rows,
    (SELECT coalesce(sum(debit),0)  FROM %1$I.tbl_account_ledger)                          AS ledger_debit,
    (SELECT coalesce(sum(credit),0) FROM %1$I.tbl_account_ledger)                          AS ledger_credit,
    (SELECT coalesce(sum(totalcostpricettc),0) FROM %1$I.tbl_document WHERE type = 6 AND NOT isdeleted) AS invoices_ttc_sum,
    (SELECT coalesce(sum(totalcostpricettc),0) FROM %1$I.tbl_document WHERE type = 5 AND NOT isdeleted) AS bl_ttc_sum $q$, n.nspname),
  E'\nUNION ALL\n' ORDER BY n.nspname) || E'\nORDER BY 1;'
FROM pg_namespace n
WHERE (n.nspname = 'public' OR n.nspname LIKE 'tenant\_%')
  AND EXISTS (SELECT 1 FROM information_schema.tables t WHERE t.table_schema = n.nspname AND t.table_name = 'tbl_document')
  AND EXISTS (SELECT 1 FROM information_schema.tables t WHERE t.table_schema = n.nspname AND t.table_name = 'tbl_document_merchandise')
  AND EXISTS (SELECT 1 FROM information_schema.tables t WHERE t.table_schema = n.nspname AND t.table_name = 'tbl_payments')
  AND EXISTS (SELECT 1 FROM information_schema.tables t WHERE t.table_schema = n.nspname AND t.table_name = 'tbl_account_ledger')
\gexec
SQL
psql_ro < "$ART/preflight/snapshot.sql" | tee "$ART/preflight/snapshot_T0_pre_migration.txt"
```
Soldes clients (référence pour la réconciliation de la Phase 6) :
```bash
cat > "$ART/preflight/customer_balances.sql" <<'SQL'
SELECT string_agg(format($q$
  SELECT %1$L AS schema_name, l.counterpartid,
         round(sum(l.debit), 3) AS debit, round(sum(l.credit), 3) AS credit, round(sum(l.debit) - sum(l.credit), 3) AS balance
  FROM %1$I.tbl_account_ledger l GROUP BY l.counterpartid $q$, n.nspname),
  E'\nUNION ALL\n' ORDER BY n.nspname) || E'\nORDER BY 1, 2;'
FROM pg_namespace n
WHERE (n.nspname = 'public' OR n.nspname LIKE 'tenant\_%')
  AND EXISTS (SELECT 1 FROM information_schema.tables t WHERE t.table_schema = n.nspname AND t.table_name = 'tbl_account_ledger')
\gexec
SQL
psql_ro -A -F '|' < "$ART/preflight/customer_balances.sql" > "$ART/preflight/customer_balances_T0.psv"
wc -l "$ART/preflight/customer_balances_T0.psv"
```

### 1.11 Ressources hôte (🟢)
```bash
df -h / "$REPO" | tee "$ART/preflight/1.11_disk.txt"
free -h; sudo docker system df
```
| Attendu | Observé |
| :--- | :--- |
| ≥ 10 Go libres sur `/` (GATE 4B : 60–63 Go libres ; dump Phase A ≈ 6 Mo ; un build d'image ≈ +3 Go) ; RAM disponible ≥ 4 Go | _à renseigner_ |

### 1.12 Santé applicative avant déploiement (🟢)
```bash
curl -fsS http://127.0.0.1:8080/api/ApiHealth/HealthCheck | tee "$ART/preflight/1.12_api_health_pre.json"; echo
curl -sS -o /dev/null -w "ui /login -> %{http_code}\n" http://127.0.0.1:5000/login
sudo docker inspect -f '{{.Name}} image={{.Image}} started={{.State.StartedAt}} health={{if .State.Health}}{{.State.Health.Status}}{{else}}n/a{{end}} restarts={{.RestartCount}}' elance-app-api elance-app-ui | tee "$ART/preflight/1.12_containers_pre.txt"
sudo docker images --format '{{.Repository}}:{{.Tag}} {{.ID}}' | grep -E '^acya-(app-api|elance-app-ui):' | tee "$ART/preflight/1.12_images_pre.txt"
```
| Attendu | Observé |
| :--- | :--- |
| API `200 {"status":"Healthy","database":"Connected"}`, UI `/login → 200`, `restarts=0`, images `acya-app-api:latest` / `acya-elance-app-ui:latest` identifiées par leur ID | _à renseigner_ |

### 1.13 Critères STOP du préflight
`total schémas ≠ 17` · tables requises manquantes · objets Phase C déjà présents sans explication · `suspicious_bl > 0` · `c5 > 0` · SHA-256 de la migration différent · espace disque < 10 Go · conteneur PostgreSQL non `healthy` · sauvegarde automatique du jour non `success`.

---

## Phase 2 — Sauvegarde et récupération

### 2.1 Instantané Restic frais (🔴 écrit dans le dépôt de sauvegarde — opération prévue et éprouvée)
```bash
# État avant :
sudo cat /opt/acya-backup/state/last-run.json | grep -E '"(runTag|mode|trigger|outcome|exitCode)"' | tee "$ART/preflight/2.1_restic_before.txt"
# Lancer une sauvegarde complète via le service systemd officiel (même méthode que le rapport Restic Phase C) :
sudo systemctl start acya-backup-runner.service
sudo systemctl status acya-backup-runner.service --no-pager | tee "$ART/preflight/2.1_restic_service_status.txt"
# État après :
sudo cat /opt/acya-backup/state/last-run.json | grep -E '"(runTag|mode|trigger|outcome|exitCode|failure)"' | tee "$ART/preflight/2.1_restic_after.txt"
```
Vérification (outil d'intégrité fourni par l'installation, cité dans le rapport Restic Phase C ; **confirmer son chemin sur l'hôte**, le répertoire `bin/` n'était pas lisible lors de la préparation) :
```bash
sudo /opt/acya-backup/bin/acya-backup-verify --snapshot last-success | tee "$ART/preflight/2.1_restic_verify.txt"
```
| Attendu | Observé |
| :--- | :--- |
| `outcome: "success"`, `exitCode: 0`, `failure: null`, vérification `status: "verified"`, 16 tenants enregistrés/sauvegardés (GATE 4B / rapport Restic) ; horodatage postérieur au début du gel | `<SNAPSHOT_ID>` = _à renseigner_ ; `runTag` = _à renseigner_ |

> **STOP** si `outcome ≠ success` ou `status ≠ verified`. Ne pas contourner (`forget`, `prune`, `unlock` interdits).

### 2.2 Vérification de la sauvegarde Restic indépendante (🟢)
Si le dépôt est accessible en lecture, `restic snapshots --no-lock` (comme dans le rapport Restic Phase C) avec les variables de dépôt de l'installation de sauvegarde ; **ne pas copier les secrets dans ce document** : `<RESTIC_REPOSITORY>` / `<RESTIC_PASSWORD_FILE>` sont définis par la configuration `/opt/acya-backup/config/backup.json`, accessible uniquement à root.

### 2.3 Dump PostgreSQL complet au format custom (🟠)
```bash
set -o pipefail
export DUMP="$ART/wood-app-db_pre_v048_phase_c_${RUN_TS}.dump"
( umask 077
  sudo docker exec "$PG_CONTAINER" pg_dump -U "$PGUSER" -d "$PGDB" -Fc --no-password > "$DUMP" )
ls -l "$DUMP"; chmod 600 "$DUMP"
sha256sum "$DUMP" | tee "$ART/preflight/2.3_dump.sha256"
echo "DUMP=$DUMP  (placeholder à consigner : <DUMP_PATH>, <DUMP_SHA256>)"
```
Validation du dump :
```bash
# Lisibilité de la table des matières et couverture des 17 schémas :
sudo docker exec -i "$PG_CONTAINER" pg_restore --list < "$DUMP" > "$ART/preflight/2.3_dump_toc.txt"; echo "pg_restore --list exit=$?"
wc -l < "$ART/preflight/2.3_dump_toc.txt"
grep -c 'TABLE DATA .* tbl_document ' "$ART/preflight/2.3_dump_toc.txt"            # attendu 17
grep -c 'TABLE DATA .* tbl_document_merchandise ' "$ART/preflight/2.3_dump_toc.txt" # attendu 17
grep -c 'TABLE DATA .* tbl_payments ' "$ART/preflight/2.3_dump_toc.txt"             # attendu 17
grep -c 'TABLE DATA .* tbl_account_ledger ' "$ART/preflight/2.3_dump_toc.txt"       # attendu 17
grep -oE 'TABLE DATA (public|tenant_[a-z0-9_]+) tbl_document ' "$ART/preflight/2.3_dump_toc.txt" | awk '{print $3}' | sort > "$ART/preflight/2.3_dump_schemas.txt"
sort "$ART/preflight/1.2_schemas.txt" | comm -3 - "$ART/preflight/2.3_dump_schemas.txt"   # attendu : vide
# Re-vérification d'intégrité du fichier :
sha256sum -c "$ART/preflight/2.3_dump.sha256"
```
| Attendu | Observé |
| :--- | :--- |
| `pg_restore --list exit=0` ; 17 entrées `TABLE DATA` pour chacune des 4 tables ; `comm` vide ; `sha256sum -c` → `OK` ; taille plausible (> dump Phase A de 6 242 042 octets, GATE 4B) ; permissions `0600` | _à renseigner_ |

> La base `app-db-bo` (registre backoffice, variable `APP_DB`) n'est **pas** modifiée par v0.48 ; elle est couverte par la sauvegarde Restic.

### 2.4 Espace disque, rétention et protection d'accès
- Espace : revalider `df -h /` après le dump (attendu ≥ 10 Go libres).
- Emplacement : `$REPO/backups/…` est ignoré par Git (`.gitignore` L57–58) ; répertoire `0700`, fichiers `0600`.
- **Rétention recommandée** : conserver dump, SHA-256, images de rollback et preuves **≥ `<RETENTION_DAYS>`** (recommandation : 30 jours minimum après clôture, à confirmer par le Release Owner). Ne supprimer aucune image `pre-phase-a-*` / `pre-phase-a1-*`.
- Accès : ne pas copier le dump hors hôte sans canal chiffré ; ne pas le joindre aux tickets.

### 2.5 Journal de sauvegarde (à compléter)
| Artefact | Chemin | Horodatage UTC | SHA-256 / ID |
| :--- | :--- | :--- | :--- |
| Instantané Restic | _dépôt distant_ | _à renseigner_ | `<SNAPSHOT_ID>` |
| Dump `pg_dump -Fc` | `<DUMP_PATH>` | _à renseigner_ | `<DUMP_SHA256>` |
| `pg_restore --list` | `$ART/preflight/2.3_dump_toc.txt` | _à renseigner_ | — |

### Phase 2B — Répétition sur copie isolée (recommandée ; dérogation écrite possible)
Objectif : tester v0.48 (deux exécutions) et les requêtes de vérification sur une **restauration du dump réel**, sans toucher à la production. Le conteneur est jetable, **sans publication de port**, sans réseau partagé.
```bash
# 🟠 conteneur isolé — nom unique, aucune interaction avec les services de production
export REH=acya-phasec-rehearsal-pg
sudo docker run -d --name "$REH" --network none -e POSTGRES_PASSWORD="$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9')" -e POSTGRES_DB=rehearsal postgres:15-alpine
sleep 15; sudo docker exec "$REH" pg_isready -U postgres -d rehearsal
sudo docker exec -i "$REH" pg_restore -U postgres -d rehearsal --no-owner --no-privileges < "$DUMP"; echo "restore exit=$?"
# Exécution #1 puis #2 de v0.48 (sur la COPIE uniquement) :
for i in 1 2; do
  sudo docker exec -i -e PGOPTIONS='-c lock_timeout=10s -c statement_timeout=120s' "$REH" psql -U postgres -d rehearsal -X -v ON_ERROR_STOP=1 < "$MIG_FILE" 2>&1 | tee "$ART/migration/rehearsal_run${i}.log"
done
# Rejouer les requêtes Phase 3.5 avec PG_CONTAINER=$REH PGDB=rehearsal PGUSER=postgres (voir 3.5).
# Nettoyage OBLIGATOIRE (uniquement ce conteneur) :
sudo docker rm -f "$REH"
```
| Attendu | Observé |
| :--- | :--- |
| Restauration `exit=0` (des avertissements de rôles sont tolérables) ; run #1 : 17 `NOTICE … APPLIED` ; run #2 : `backfilled_bl_docs=0, backfilled_bl_lines=0` partout ; vérifications 3.5 toutes conformes | _à renseigner_ |

---

## Phase 3 — Migration `v0.48`

> [!IMPORTANT]
> **Contraintes d'environnement (GATE 6) :** le SQL `v0.48` est la **seule** migration de production. Elle s'exécute **avant** le démarrage du nouvel API. **Ne pas** utiliser `Database.Migrate()` pour appliquer v0.48 (l'EF d'`oxylab` et `sotubois` échoue sur `20260831170000_AddVehicleExpenseTable` / `42P07`). **Ne jamais** exécuter EF `Down()` en production.
> Le script est un **unique bloc `DO $$`** : exécuté en une seule transaction pour les 17 schémas ⇒ **atomique** (échec = aucun schéma modifié). Les `ALTER TABLE … ADD COLUMN … NOT NULL DEFAULT` sont des opérations de métadonnées (PostgreSQL 15), mais demandent brièvement un verrou exclusif ⇒ `lock_timeout` évite tout blocage prolongé.

### 3.0 Pré-conditions (toutes vraies, sinon STOP)
Phase 0 complète · Phase 1 sans STOP · Phase 2 (2.1 et 2.3) validée · gel de facturation actif · SHA-256 du script vérifié (0.A).

### 3.1 Instantané juste avant migration (🟢)
```bash
psql_ro < "$ART/preflight/snapshot.sql" | tee "$ART/migration/snapshot_T1_before_migration.txt"
diff "$ART/preflight/snapshot_T0_pre_migration.txt" "$ART/migration/snapshot_T1_before_migration.txt" && echo "AUCUNE ACTIVITE DEPUIS LE PREFLIGHT" || echo "ACTIVITE DETECTEE: expliquer avant de continuer (gel respecte ?)"
```

### 3.2 🔴 Exécution (ÉCRITURE PRODUCTION — GO du Release Owner requise)
```bash
[ "$(sha256sum "$MIG_FILE" | cut -d' ' -f1)" = "$MIG_SHA256" ] || { echo "STOP: SHA-256 migration"; exit 1; }
date -u +%FT%TZ | tee "$ART/migration/run1_start.txt"
sudo docker exec -i \
  -e PGOPTIONS='-c lock_timeout=10s -c statement_timeout=120s' \
  "$PG_CONTAINER" psql -U "$PGUSER" -d "$PGDB" -X -v ON_ERROR_STOP=1 \
  < "$MIG_FILE" 2>&1 | tee "$ART/migration/run1_notices.log"
echo "psql exit=${PIPESTATUS[0]}"
date -u +%FT%TZ | tee "$ART/migration/run1_end.txt"
```
**Capture des notices par schéma.** `RAISE NOTICE` s'affiche sur stderr (`2>&1`). Extraction du tableau :
```bash
grep -E '\[v0\.48\] Schema=' "$ART/migration/run1_notices.log" | tee "$ART/migration/run1_schema_table.txt"
echo "APPLIED : $(grep -c 'APPLIED' "$ART/migration/run1_notices.log")   SKIPPED : $(grep -c 'SKIPPED' "$ART/migration/run1_notices.log")"
```
| Attendu | Observé |
| :--- | :--- |
| `psql exit=0` ; **17** lignes `APPLIED`, **0** `SKIPPED` ; `backfilled_bl_docs` / `backfilled_bl_lines` par schéma égaux au nombre de BL facturés/lignes (voir 3.5, A1/A2) ; durée de l'ordre de la seconde (v0.47 : ~1 s) | _à renseigner_ |

> **STOP / procédure d'échec :** si `exit ≠ 0` ou si `SKIPPED ≥ 1` : la transaction est annulée (aucun schéma modifié pour une erreur ; pour un `SKIPPED`, les autres schémas sont appliqués ⇒ **ne pas démarrer l'API**, informer le Release Owner). Cause probable d'échec : `lock_timeout` (connexion longue) ⇒ relancer après identification via `pg_stat_activity` (🟢). Aucune restauration n'est nécessaire pour un échec de script atomique.

### 3.3 Validation d'idempotence (🔴 ré-exécution, sans effet attendu)
```bash
sudo docker exec -i -e PGOPTIONS='-c lock_timeout=10s -c statement_timeout=120s' \
  "$PG_CONTAINER" psql -U "$PGUSER" -d "$PGDB" -X -v ON_ERROR_STOP=1 \
  < "$MIG_FILE" 2>&1 | tee "$ART/migration/run2_notices.log"
echo "psql exit=${PIPESTATUS[0]}"
grep -E '\[v0\.48\] Schema=' "$ART/migration/run2_notices.log" | grep -vc 'backfilled_bl_docs=0, backfilled_bl_lines=0' || true   # attendu : 0 ligne non nulle
```
| Attendu | Observé |
| :--- | :--- |
| `exit=0` ; 17 × `APPLIED (backfilled_bl_docs=0, backfilled_bl_lines=0)` ; compteur de lignes non nulles = 0 ; les notices PostgreSQL « already exists, skipping » sont normales | _à renseigner_ |

### 3.4 Instantané après migration et comparaison (🟢)
```bash
psql_ro < "$ART/preflight/snapshot.sql" | tee "$ART/migration/snapshot_T2_after_migration.txt"
diff "$ART/migration/snapshot_T1_before_migration.txt" "$ART/migration/snapshot_T2_after_migration.txt" && echo "VOLUMES/SOLDES IDENTIQUES (attendu)" || echo "STOP: ECART"
psql_ro -A -F '|' < "$ART/preflight/customer_balances.sql" > "$ART/migration/customer_balances_T2.psv"
diff "$ART/preflight/customer_balances_T0.psv" "$ART/migration/customer_balances_T2.psv" && echo "SOLDES CLIENTS IDENTIQUES (attendu)" || echo "STOP: SOLDES MODIFIES"
```
| Attendu | Observé |
| :--- | :--- |
| `diff` vide : v0.48 ne modifie ni documents, ni lignes, ni paiements, ni grand livre (seuls `invoicing_status` et `quantity_invoiced` changent, hors snapshot) | _à renseigner_ |

### 3.5 Vérification schéma par schéma (🟢) — table, index, colonnes, contraintes, backfill
```bash
cat > "$ART/migration/verify_v048.sql" <<'SQL'
SELECT string_agg(format($q$
  SELECT %1$L AS schema_name,
    to_regclass('%1$I.tbl_invoice_bl_line_allocation') IS NOT NULL AS alloc_table,
    (SELECT count(*) FROM pg_indexes i WHERE i.schemaname = %1$L AND i.tablename = 'tbl_invoice_bl_line_allocation'
       AND i.indexname IN ('idx_tbl_invoice_bl_line_allocation_source_line_active',
                           'idx_tbl_invoice_bl_line_allocation_source_bl_active',
                           'idx_tbl_invoice_bl_line_allocation_invoice_active')
       AND i.indexdef LIKE '%%is_deleted = false%%')                                       AS idx_ok_of_3,
    (SELECT count(*) FROM pg_constraint k WHERE k.conrelid = to_regclass('%1$I.tbl_invoice_bl_line_allocation')) AS constraints_of_6,
    (SELECT concat_ws('/', c.data_type, c.is_nullable, c.column_default) FROM information_schema.columns c
       WHERE c.table_schema = %1$L AND c.table_name = 'tbl_document' AND c.column_name = 'invoicing_status')   AS col_invoicing_status,
    (SELECT concat_ws('/', c.data_type, c.is_nullable, c.column_default) FROM information_schema.columns c
       WHERE c.table_schema = %1$L AND c.table_name = 'tbl_document_merchandise' AND c.column_name = 'quantity_invoiced') AS col_quantity_invoiced,
    -- A1 : tous les BL type 5 isinvoiced doivent etre FullyInvoiced (2) ; compare au pre-flight bl_invoiced_all
    (SELECT count(*) FROM %1$I.tbl_document d WHERE d.type = 5 AND d.isinvoiced AND d.invoicing_status = 2)      AS a1_bl_status2,
    (SELECT count(*) FROM %1$I.tbl_document d WHERE d.type = 5 AND d.isinvoiced AND d.invoicing_status <> 2)     AS a1b_invoiced_not_status2,
    -- A2 : aucun document hors BL facturé ne doit avoir un statut non nul
    (SELECT count(*) FROM %1$I.tbl_document d WHERE d.invoicing_status <> 0 AND NOT (d.type = 5 AND d.isinvoiced)) AS a2_status_outside_scope,
    -- A3 : lignes des BL facturés (quantity > 0) : quantity_invoiced = quantity
    (SELECT count(*) FROM %1$I.tbl_document_merchandise dm JOIN %1$I.tbl_document d ON d.id = dm.documentid
       WHERE d.type = 5 AND d.isinvoiced AND dm.quantity > 0 AND dm.quantity_invoiced <> dm.quantity)           AS a3_line_mismatch,
    -- A4 : aucune ligne hors BL facturé avec quantity_invoiced non nul
    (SELECT count(*) FROM %1$I.tbl_document_merchandise dm JOIN %1$I.tbl_document d ON d.id = dm.documentid
       WHERE dm.quantity_invoiced <> 0 AND NOT (d.type = 5 AND d.isinvoiced))                                   AS a4_qty_outside_scope,
    -- A5 : la migration ne cree aucune allocation
    (SELECT count(*) FROM %1$I.tbl_invoice_bl_line_allocation)                                                 AS a5_alloc_rows,
    -- A6 : etat suspect (doit rester 0)
    (SELECT count(*) FROM %1$I.tbl_document d
       WHERE d.type = 5 AND d.isinvoiced AND d.invoicing_status = 0
         AND EXISTS     (SELECT 1 FROM %1$I.tbl_invoice_bl_line_allocation a WHERE a.source_bl_document_id = d.id AND a.is_deleted)
         AND NOT EXISTS (SELECT 1 FROM %1$I.tbl_invoice_bl_line_allocation a WHERE a.source_bl_document_id = d.id AND NOT a.is_deleted)) AS a6_suspicious $q$, n.nspname),
  E'\nUNION ALL\n' ORDER BY n.nspname) || E'\nORDER BY 1;'
FROM pg_namespace n
WHERE (n.nspname = 'public' OR n.nspname LIKE 'tenant\_%')
  AND EXISTS (SELECT 1 FROM information_schema.tables t WHERE t.table_schema = n.nspname AND t.table_name = 'tbl_document')
  AND EXISTS (SELECT 1 FROM information_schema.tables t WHERE t.table_schema = n.nspname AND t.table_name = 'tbl_document_merchandise')
\gexec
SQL
psql_ro < "$ART/migration/verify_v048.sql" | tee "$ART/migration/3.5_verify_after_run1.txt"
```
Comparaison au préflight (le nombre de BL en statut 2 doit être égal au nombre de BL facturés relevé en 1.5) :
```bash
cat > "$ART/migration/bl_status2.sql" <<'SQL'
SELECT string_agg(format($q$SELECT %1$L AS s, count(*) AS n FROM %1$I.tbl_document d WHERE d.type = 5 AND d.isinvoiced AND d.invoicing_status = 2$q$, n.nspname), E'\nUNION ALL\n' ORDER BY n.nspname) || E'\nORDER BY 1;'
FROM pg_namespace n WHERE (n.nspname = 'public' OR n.nspname LIKE 'tenant\_%')
  AND EXISTS (SELECT 1 FROM information_schema.tables t WHERE t.table_schema = n.nspname AND t.table_name = 'tbl_document')
\gexec
SQL
psql_ro -At -F '|' < "$ART/migration/bl_status2.sql" > "$ART/migration/bl_status2_after.psv"
diff "$ART/preflight/bl_invoiced_all_before.psv" "$ART/migration/bl_status2_after.psv" && echo "OK: statut 2 == bl_invoiced_all pour tous les schemas" || echo "STOP: ECART"
```

| Colonne | Valeur attendue (par schéma, 17/17) |
| :--- | :--- |
| `alloc_table` | `t` |
| `idx_ok_of_3` | `3` |
| `constraints_of_6` | `6` (1 PK + 1 CHECK + 4 FK) |
| `col_invoicing_status` | `integer/NO/0` |
| `col_quantity_invoiced` | `numeric/NO/0` |
| `a1_bl_status2` | égal à `bl_invoiced_all` du préflight 1.5 |
| `a1b`, `a2`, `a3`, `a4`, `a5`, `a6` | `0` |

**Observé :** _à renseigner pour chaque schéma (joindre `3.5_verify_after_run1.txt`)._

### 3.6 Critères STOP de la Phase 3
Exit ≠ 0 · `SKIPPED ≥ 1` · un schéma ≠ valeurs attendues ci-dessus · `diff` des instantanés non vide (3.4) · idempotence non nulle (3.3) · `a6_suspicious > 0`. **En cas de STOP après v0.48 : ne pas démarrer le nouvel API ; le schéma additif peut rester en place (l'API Phase A.1 actuel l'ignore) ; voir Phase 8, cas A.**

---

## Phase 4 — Déploiement API puis UI

> **Ordre imposé : v0.48 (Phase 3) → API → UI.** L'API Phase C est rétro-compatible avec les payloads existants (`selectedLines` facultatif). L'API actuel (Phase A.1) continue de fonctionner sur le schéma migré (colonnes additives avec valeur par défaut).

### 4.1 Release Git (🔴 écrit sur `origin` — GO du Release Owner)
Le déploiement se fait depuis `main` pour la traçabilité. Fusion **fast-forward uniquement** :
```bash
cd "$REPO"
git status --short                                        # aucun fichier suivi modifié
git checkout main
git fetch origin
git merge --ff-only "$RELEASE_SHA"                        # 🔴 échoue si non fast-forward ⇒ STOP
git rev-parse HEAD                                        # attendu : $RELEASE_SHA
git push origin main                                      # 🔴 uniquement avec autorisation écrite
git rev-parse main origin/main                            # attendu : égaux à $RELEASE_SHA
```
> ⛔ Pas de `--force`, `reset`, `rebase`, `amend`. Si des commits de documentation sont ajoutés après la release, mettre à jour `RELEASE_SHA_DOCS` dans le rapport de clôture ; le **code** reste `378cdfb…` (vérifié en 0.A).

### 4.2 Préservation des images actuelles (🟠 tags locaux, réversibles)
```bash
export TAG_DATE="$(date -u +%Y%m%d)"
sudo docker tag acya-app-api:latest        "acya-app-api:pre-phase-c-${TAG_DATE}"
sudo docker tag acya-elance-app-ui:latest  "acya-elance-app-ui:pre-phase-c-${TAG_DATE}"
sudo docker images --format '{{.Repository}}:{{.Tag}} {{.ID}} {{.Size}}' | grep -E "pre-phase-c-${TAG_DATE}|pre-phase-a" | tee "$ART/preflight/4.2_rollback_images.txt"
```
Attendu : les deux tags `pre-phase-c-<date>` ont **le même ID** que `…:latest` avant construction (consigner les IDs). Ne pas supprimer d'images existantes.

### 4.3 🔴 Déploiement de l'API (ciblé)
```bash
cd "$REPO"
sudo docker compose build --no-cache api
sudo docker compose up -d --no-deps api
sleep 20
sudo docker inspect -f 'name={{.Name}} image={{.Image}} started={{.State.StartedAt}} health={{if .State.Health}}{{.State.Health.Status}}{{else}}n/a{{end}} restarts={{.RestartCount}}' elance-app-api | tee "$ART/migration/4.3_api_container.txt"
curl -fsS http://127.0.0.1:8080/api/ApiHealth/HealthCheck | tee "$ART/migration/4.3_api_health.json"; echo
sudo docker logs --since 5m elance-app-api 2>&1 | grep -iE 'error|exception|fail|migrat|42P07|listening' | tee "$ART/migration/4.3_api_startup_log.txt"
sudo docker port elance-app-api
```
| Attendu | Observé |
| :--- | :--- |
| Nouvel ID d'image ≠ ancien ; `health=healthy` (ou `running`), `restarts=0` ; health `200 {"status":"Healthy","database":"Connected"}` ; port `80/tcp -> 127.0.0.1:8080` (localhost uniquement) ; logs de démarrage : l'erreur **connue et tolérée** `42P07 … tbl_vehicle_expense already exists` pour `tenant_oxylab` et `tenant_sotubois` (GATE 4B §6, §12) ; **aucune autre** erreur de migration, aucune exception | _à renseigner_ |

> **STOP** si toute autre erreur de démarrage apparaît ou si `health` reste `unhealthy` > 2 min : ne pas déployer l'UI ; voir Phase 8 (cas B : aucune facture Phase C n'existe encore ⇒ rollback d'image possible).

Notes : au démarrage, `Database.Migrate()` exécute l'EF `20261208150000_AddPartialMerchandiseInvoicingFoundation.Up` sur les tenants dont l'historique est sain ; l'`Up` est **idempotent et gardé (F5-01)** : aucun effet attendu après v0.48. Les deux tenants au historique EF défaillant ne l'enregistrent pas : **sans conséquence**, v0.48 SQL ayant déjà appliqué le schéma.

### 4.4 Vérifications API (🟢 pas d'authentification requise)
```bash
S=<UAT_TENANT_SLUG>
curl -sS -o /dev/null -w "health localhost        -> %{http_code} (200)\n" http://127.0.0.1:8080/api/ApiHealth/HealthCheck
curl -sS -o /dev/null -w "invoiceable-bls no auth  -> %{http_code} (401)\n" -H "X-Tenant-Slug: $S" "http://127.0.0.1:8080/api/Document/invoiceable-bls?mode=single&blId=1"
curl -sS -o /dev/null -w "createinvoice no auth    -> %{http_code} (401)\n" -X POST -H "Content-Type: application/json" -H "X-Tenant-Slug: $S" -d '{}' http://127.0.0.1:8080/api/Document/createinvoice
curl -sS -o /dev/null -w "invalid JWT              -> %{http_code} (401)\n" -H "Authorization: Bearer invalid.token.signature" -H "X-Tenant-Slug: $S" "http://127.0.0.1:8080/api/Document/invoiceable-bls?mode=single&blId=1"
curl -sS -w "\nunknown tenant            -> %{http_code} (404)\n" -H "X-Tenant-Slug: nonexistent-phase-c-smoke" "http://127.0.0.1:8080/api/Document/invoiceable-bls?mode=single&blId=1"
```
Attendu : `200`, `401`, `401`, `401`, `404 {"error":"Tenant '…' is not registered."}` (comportement observé en GATE 4B pour les contrôles équivalents).

### 4.5 🔴 Déploiement de l'UI (ciblé)
```bash
cd "$REPO"
sudo docker compose build --no-cache elance-app-ui
sudo docker compose up -d --no-deps elance-app-ui
sleep 10
sudo docker inspect -f 'name={{.Name}} image={{.Image}} started={{.State.StartedAt}} health={{if .State.Health}}{{.State.Health.Status}}{{else}}n/a{{end}} restarts={{.RestartCount}}' elance-app-ui | tee "$ART/migration/4.5_ui_container.txt"
sudo docker logs --tail 50 elance-app-ui 2>&1 | tee "$ART/migration/4.5_ui_log.txt"
sudo docker port elance-app-ui
```
Attendu : `restarts=0`, `Next.js … Ready`, `3000/tcp -> 127.0.0.1:5000`. (Build GATE 4B : ~154 s.)

### 4.6 Vérifications UI : routes locales, HTTPS tenant, actifs statiques (🟢)
```bash
for p in / /login /settings "/settings?tab=stock" /dashboard /articles /stock /sales /purchases /accounting/treasury /inventory; do
  printf '%s -> ' "$p"; curl -sS -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:5000$p"
done | tee "$ART/migration/4.6_ui_routes_local.txt"          # attendu 200 partout (11/11, GATE 4B)
for slug in <UAT_TENANT_SLUG> <AUTRE_TENANT_ACTIF>; do        # ex. de tenants observés en GATE 4B : socofeb, socobois
  for p in /login /sales /api/ApiHealth/HealthCheck; do
    printf '%s%s -> ' "https://$slug.acya.site" "$p"; curl -sS -o /dev/null -w '%{http_code}\n' "https://$slug.acya.site$p"
  done
done | tee "$ART/migration/4.6_ui_routes_https.txt"             # /login et health : 200 ; /sales : 200 ou redirection vers /login (à consigner)
# Actifs statiques Phase C présents dans l'image en cours d'exécution :
sudo docker exec elance-app-ui sh -c 'grep -rl "Facturer le solde" /app/.next/static/chunks | head -3'
sudo docker exec elance-app-ui sh -c 'grep -rl "Partiellement factur" /app/.next/static/chunks | head -3'
```
Attendu : au moins un chunk pour chacune des deux chaînes de caractères (`Facturer le solde`, `Partiellement facturé…`, présentes dans `sales/page.tsx`). Sinon, l'image servie n'est pas la Phase C : **STOP**.

### 4.7 Instantané après déploiement et conteneurs voisins (🟢)
```bash
sudo docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}' | tee "$ART/migration/4.7_containers_after.txt"
# Les 7 autres conteneurs (postgres, admin-*, n8n, postgres-n8n, restore-*) doivent être inchangés (StartedAt identiques au 1.12).
psql_ro < "$ART/preflight/snapshot.sql" | tee "$ART/migration/snapshot_T3_after_deploy.txt"
diff "$ART/migration/snapshot_T2_after_migration.txt" "$ART/migration/snapshot_T3_after_deploy.txt" && echo "AUCUN CHANGEMENT DE DONNEES PAR LE DEPLOIEMENT" || echo "ECART: investiguer (activite utilisateur ?)"
```

---

## Phase 5 — UAT authentifiée

### 5.0 Principes
- **Tenant et comptes dédiés** : `<UAT_TENANT_SLUG>`, `<UAT_ADMIN_USER>` (rôle Admin) et `<UAT_STANDARD_USER>` (utilisateur standard). **Aucun identifiant n'est fourni, extrait de la base, réinitialisé ni fabriqué par l'agent ou par ce runbook.** Le jeton est saisi à la demande, jamais écrit sur disque :
  ```bash
  read -rs TOKEN; export TOKEN       # 🟢 saisie interactive ; ne pas imprimer ; ne pas enregistrer dans l'historique partagé
  export API=https://<UAT_TENANT_SLUG>.acya.site
  ```
- **Données UAT en production sont permanentes** (dossiers financiers) : utiliser des clients et articles préfixés `UAT-PHASEC-`, validés « test » par le métier (Phase 0.7). Ne jamais supprimer physiquement ; n'utiliser que les flux supportés (`DeleteSoft`).
- **Jeu de données de départ** (créé via l'UI par le propriétaire du tenant) :
  | Code | Description |
  | :--- | :--- |
  | `C1`, `C2` | deux clients UAT distincts |
  | `M1` | marchandise facturable (`isinvoicible = true`), TVA 19 %, prix HT connu |
  | `M2` | marchandise facturable, TVA 7 % |
  | `M3` | marchandise **non facturable** (`isinvoicible = false`) |
  | `T` | ligne de transport (`TransportFee`, TVA 19 %) |
**Requête de preuve réutilisable** (🟢) — après chaque test, pour une facture `<DOCNUM>` et ses BL :

```bash
cat > "$ART/uat/evidence.sql" <<'SQL'
-- usage : psql_ro -v schema=tenant_<slug> -v inv=<DOCNUM_FACTURE> -f evidence.sql
\echo '--- Facture'
SELECT d.id, d.docnumber, d.type, d.isdeleted, d.counterpartid, d.totalcostpriceht, d.totalcosttva, d.totalcostpricettc, d.billingstatus FROM :"schema".tbl_document d WHERE d.docnumber = :'inv';
\echo '--- Lignes facture + allocations'
SELECT il.id AS invoice_line_id, il.line_type, il.quantity, il.cost_net_ht, il.tva_value, il.cost_ttc,
       a.source_bl_document_id, a.source_bl_line_id, a.invoiced_quantity, a.invoiced_ttc, a.is_deleted
FROM :"schema".tbl_document inv JOIN :"schema".tbl_document_merchandise il ON il.documentid = inv.id
LEFT JOIN :"schema".tbl_invoice_bl_line_allocation a ON a.invoice_line_id = il.id
WHERE inv.docnumber = :'inv' ORDER BY il.id;
\echo '--- BL sources : statut et quantités'
SELECT bl.id, bl.docnumber, bl.counterpartid, bl.isinvoiced, bl.invoicing_status, dm.id AS line_id, dm.line_type, dm.quantity, dm.quantity_invoiced
FROM :"schema".tbl_document bl JOIN :"schema".tbl_document_merchandise dm ON dm.documentid = bl.id
WHERE bl.id IN (SELECT a.source_bl_document_id FROM :"schema".tbl_invoice_bl_line_allocation a JOIN :"schema".tbl_document inv ON inv.id = a.invoice_document_id WHERE inv.docnumber = :'inv')
ORDER BY bl.id, dm.id;
\echo '--- Paiements liés à la facture et à ses BL'
SELECT p.id, p.documentid, p.customerid, p.amount, p.paymentmethod, p.isdeleted, pi.banksettlementstatus
FROM :"schema".tbl_payments p LEFT JOIN :"schema".tbl_payment_instrument pi ON pi.paymentid = p.id
WHERE p.documentid = (SELECT id FROM :"schema".tbl_document WHERE docnumber = :'inv')
   OR p.documentid IN (SELECT a.source_bl_document_id FROM :"schema".tbl_invoice_bl_line_allocation a JOIN :"schema".tbl_document inv ON inv.id = a.invoice_document_id WHERE inv.docnumber = :'inv')
ORDER BY p.id;
\echo '--- Grand livre (facture + BL sources)'
SELECT l.id, l.counterpartid, l.type, l.relatedid, l.debit, l.credit, l.description
FROM :"schema".tbl_account_ledger l
WHERE l.relatedid = (SELECT id FROM :"schema".tbl_document WHERE docnumber = :'inv')
   OR l.relatedid IN (SELECT a.source_bl_document_id FROM :"schema".tbl_invoice_bl_line_allocation a JOIN :"schema".tbl_document inv ON inv.id = a.invoice_document_id WHERE inv.docnumber = :'inv')
ORDER BY l.id;
SQL
# Exemple :  psql_ro -v schema=tenant_<slug> -v inv='<DOCNUM>' < "$ART/uat/evidence.sql" | tee "$ART/uat/T01_evidence.txt"
```
> Note : `psql_ro` lit stdin ; avec `-f` fichier, ajouter `-f "$ART/uat/evidence.sql"` à la place de `<`.

### 5.1 Matrice de tests

Convention : `HTTP` = réponse de l'API ; `Preuve` = captures à archiver dans `$ART/uat/`. Tous les montants sont en DT (3 décimales).

#### T01 — Facturation d'un BL complet (BL unique)
- **Préconditions :** BL `BL-A` (client `C1`) avec 1 ligne `M1` qté 10, non facturé, éventuellement un règlement valide `P` sur le BL.
- **Action :** UI Ventes → BL → « Facturer » (modale `BLToInvoiceModal`), sélectionner toutes les lignes, quantité 10 ⇒ valider.
- **UI attendu :** sélecteur hiérarchique BL → ligne → quantité ; récapitulatif HT/TVA/Timbre/TTC cohérent ; BL affiché « Facturé » ; boutons modifier/supprimer du BL verrouillés.
- **API attendu :** `POST /api/Document/createinvoice` → `200` `{id, docRef, totalHt, totalTva, fiscalStamp, totalTtc, allocatedLinesCount=1, excludedNonInvoicibleLinesCount=0}`.
- **Base attendue :** 1 facture type 6 ; 1 allocation active (qty 10) ; `BL-A.invoicing_status = 2`, `isinvoiced = true`, `quantity_invoiced = 10` ; liens `Parent=Facture, Child=BL`.
- **Grand livre attendu :** débit de la facture sur `C1` ; débit du BL retiré ; **D7** : le règlement `P` (même client, BL 100 % facturé en une fois) est **transféré** à la facture ; solde net `C1` conforme à la formule (facture − règlements).
- **Preuve :** capture UI, JSON de réponse, `evidence.sql`, instantané des soldes avant/après `C1`.

#### T02 — Facturation partielle d'un BL
- **Préconditions :** BL `BL-B` (`C1`) avec `M1` qté 10, `M2` qté 5 ; un règlement valide sur `BL-B`.
- **Action :** modale BL unique ; `M1` quantité **4**, `M2` décochée.
- **UI :** badge « Partiel » sur le BL ; action « Facturer le solde » active ; modification/suppression du BL verrouillées.
- **API :** `200`, `allocatedLinesCount=1`.
- **Base :** allocation active qty 4 sur la ligne `M1` ; `M1.quantity_invoiced = 4` ; `M2.quantity_invoiced = 0` ; `BL-B.invoicing_status = 1`.
- **Grand livre :** **D7 : aucun transfert de paiement** (conversion partielle) — le règlement reste sur le BL ; le reliquat BL (non facturé) est maintenu au débit du BL conformément à §7.2 ; débit facture = TTC de 4 × `M1`.
- **Preuve :** `evidence.sql`, soldes `C1`, capture du badge « Partiel ».

#### T03 — Facturation du solde restant
- **Préconditions :** T02 réalisé.
- **Action :** « Facturer le solde » sur `BL-B` (voie modale ou `POST /api/Document/{id}/convert`) pour le reste de `M1` (6) et `M2` (5).
- **UI :** quantités maximales = restant ; BL « Facturé » à l'issue.
- **API :** `200` ; une nouvelle tentative de dépasser (ex. `M1` qté 7 quand reste 6) → `409` `OVER_INVOICING_OR_ALREADY_INVOICED`.
- **Base :** `M1.quantity_invoiced = 10`, `M2.quantity_invoiced = 5`, `invoicing_status = 2` ; 2 factures liées au BL ; relations **canoniques uniquement** (`Parent = Facture`, `Child = BL`, aucun lien inversé).
- **Grand livre :** débit BL restant → 0 ; deux débits de facture ; pas de double comptage (somme factures = valeur facturée du BL).
- **Preuve :** `evidence.sql` pour les 2 factures, requête de liens (voir 6.4).

#### T04 — Facturation groupée par client
- **Préconditions :** 3 BL non facturés de `C1` (`BL-C1`, `BL-C2`, `BL-C3`).
- **Action :** modale `CustomerSingleBatchConversionModal` (client `C1`, période) ; sélection de tout ; remise groupée `0 %` puis (second essai) `5,5 %`.
- **UI :** liste hiérarchique par BL ; total groupé = Σ lignes ; avec remise groupée, l'aperçu **correspond au serveur au millime** (F5-06).
- **API :** `200` ; `docChildrenIds` = 3 BL ; totaux serveur = aperçu UI.
- **Base :** 1 facture, allocations pour toutes les lignes sélectionnées, 3 BL en statut 2.
- **Grand livre :** 1 débit facture ; 3 débits BL retirés ; D7 : transfert des règlements **uniquement** si la conversion est « single-BL 100 % » — pour 3 BL groupés, vérifier que le comportement est celui documenté dans la fiche de décision (aucun sur-crédit).
- **Preuve :** JSON, `evidence.sql`, comparaison aperçu UI vs `totalTtc` API.

#### T05 — Facturation groupée journalière
- **Préconditions :** au moins 2 BL du jour (clients `C1` et `C2`) ; site de vente identique.
- **Action :** modale `CustomerBatchConversionModal` pour la date du jour, client facturé `C1`, **inter-clients** activé (`allowCrossCustomer = true`).
- **UI :** plus d'option d'arrondi au dinar (Q1) ; total TTC affiché = Σ lignes + timbre.
- **API :** `200` ; plafond journalier respecté ou `422 DAILY_CEILING_EXCEEDED` avec détails si dépassé.
- **Base :** facture unique ; allocations par ligne ; **TTC en-tête = Σ lignes + timbre** (voir requête 6.2).
- **Grand livre :** voir T10 pour le règlement synthétique ; ledger du client d'origine du BL de `C2` inchangé.
- **Preuve :** `evidence.sql`, vérification de l'invariant d'en-tête, test du plafond journalier si configuré.

#### T06 — Marchandises facturables / non facturables (BL mixte)
- **Préconditions :** BL `BL-M` (`C1`) : `M1` qté 10, `M3` (non facturable) qté 3.
- **Action :** ouvrir la modale BL unique.
- **UI :** la ligne `M3` apparaît **non sélectionnable** (« Non facturable ») ; « Tout sélectionner » ignore `M3`.
- **API :** `GET /api/Document/invoiceable-bls?mode=single&blId=<id>` → ligne `M3` : `eligibility_status = "NON_INVOICIBLE"`, `is_selectable = false` ; création avec `M1` seul → `200`, `excludedNonInvoicibleLinesCount = 1` ; tentative d'inclure `M3` via `selectedLines` → `400` `MERCHANDISE_NOT_INVOICIBLE`.
- **Base :** `M3.quantity_invoiced = 0` (jamais modifié) ; BL `FullyInvoiced` (toutes lignes éligibles facturées).
- **Grand livre :** D7 : **pas de transfert** de paiement (ligne exclue ⇒ conversion non « 100 % ») ; le débit BL reste pour la part non facturable selon §7.2.
- **Preuve :** JSON `invoiceable-bls`, JSON de création, `evidence.sql` (ligne `M3` à 0).

#### T07 — Ligne de transport (`TransportFee`)
- **Préconditions :** BL `BL-T` (`C1`) avec `M1` qté 5 + ligne `T` (forfait, TVA 19 %).
- **Action :** facturer le BL complet, puis (second BL) ne sélectionner que la ligne `T`.
- **UI :** ligne `T` sélectionnable, libellé de transport, TVA 19 % dans la ventilation.
- **API :** `200` ; ligne `T` : `line_type = TransportFee`, `is_selectable = true`.
- **Base :** allocation pour la ligne `T` (qty selon BL) ; `T.quantity_invoiced` mis à jour.
- **Grand livre :** TVA 19 % incluse dans le débit ; total facture = Σ lignes + timbre.
- **Preuve :** `evidence.sql`, capture de la ventilation TVA.

#### T08 — Refus de suppression avec règlement actif (Q2)
- **Préconditions :** facture `F-PAY` (issue de T01/T03) avec un règlement valide actif enregistré via l'UI.
- **Action :** supprimer la facture (UI) / `DELETE /api/Document/DeleteSoft/{id}`.
- **UI :** message « Suppression impossible : cette facture possède un ou plusieurs règlements actifs… ».
- **API :** `409` `{"code":"INVOICE_HAS_ACTIVE_PAYMENTS", …}`.
- **Base :** **aucun changement** (facture non supprimée, allocations actives, BL inchangés).
- **Grand livre :** inchangé (diff du grand livre avant/après nul).
- **Preuve :** JSON de la réponse, `evidence.sql` avant/après identiques.
- *Complément :* `PUT /api/Document/{id}` sur une facture allouée → `409` `INVOICE_ALLOCATED_FROM_BL_IMMUTABLE`.

#### T09 — Règlement supprimé / chèque rejeté (BOUNCED) puis suppression
- **Préconditions :** facture `F-BNC` avec (a) un règlement **supprimé logiquement** et (b) un règlement par chèque marqué **BOUNCED** (via les flux UI existants), aucun règlement valide actif.
- **Action :** supprimer la facture (UI / `DeleteSoft`) — **seulement après accord du Business Owner** ; c'est une écriture financière réelle sur le tenant UAT.
- **UI :** suppression acceptée ; BL source réaffichés « Non facturé » (ou statut recalculé s'il existe une autre facture).
- **API :** `200`.
- **Base :** facture `isdeleted = true` ; allocations `is_deleted = true` (jamais supprimées physiquement) ; `quantity_invoiced` recalculé ; `invoicing_status` recalculé ; BL `isinvoiced = false` si plus aucune allocation active.
- **Grand livre :** débit facture retiré ; débit du BL restauré (comportement testé en GATE 5 : `714,000 → 1 190,000 DT`).
- **Preuve :** `evidence.sql` avant/après, requête d'état suspect 6.3 (doit rester 0).

#### T10 — Plafond du règlement synthétique inter-clients (C-03b)
- **Préconditions :** BL `BL-X` du client `C2` payé intégralement (ex. 2 380 DT) ; facturation journalière groupée au nom de `C1` **partielle** pour ce BL (alloué ex. 1 190 DT).
- **Action :** T05 avec `BL-X` partiellement sélectionné.
- **UI :** récapitulatif cohérent.
- **API :** `200`.
- **Base :** `Payment` synthétique `paymentmethod = 'Règlement Facture Groupée'` sur la facture, `amount ≤ min(règlements valides du BL, TTC alloué)` — ici ≤ 1 190 ; somme des synthétiques ≤ net à payer de la facture.
- **Grand livre :** débit/crédit de `C2` pour `BL-X` **inchangés** ; `C1` crédité du seul montant synthétique plafonné.
- **Preuve :** requête 6.5 (violations = 0), `evidence.sql`.

#### T11 — Flux facture fournisseur non affecté (D4)
- **Préconditions :** réception fournisseur (BR) UAT.
- **Action :** convertir en facture fournisseur via le flux existant.
- **UI/API :** comportement identique à Phase A.1 ; aucun filtre `IsInvoicible` ni plafond journalier client ; `200`.
- **Base :** aucune allocation `tbl_invoice_bl_line_allocation` créée pour le flux fournisseur ; `invoicing_status` du BR/BL inchangé.
- **Grand livre :** écritures fournisseur identiques à la baseline.
- **Preuve :** `evidence.sql` (allocations = 0), capture UI.

#### T12 — Autorisation
- **Préconditions :** jetons `<UAT_ADMIN_USER>` et `<UAT_STANDARD_USER>` ; un BL du tenant UAT ; un identifiant de BL qui existe **uniquement** dans un autre tenant.
- **Action / attendu :**
  | Contrôle | Attendu |
  | :--- | :--- |
  | Sans jeton : `GET invoiceable-bls`, `POST createinvoice` | `401` |
  | Jeton invalide | `401` |
  | Tenant inconnu (`X-Tenant-Slug`) | `404` |
  | Utilisateur **standard** : `GET invoiceable-bls`, `POST createinvoice` (BL du tenant) | **`200` — aucun contrôle de rôle sur ces endpoints** (hérite uniquement de `[Authorize]`). Ce comportement est antérieur à la Phase C ; **le Release Owner doit confirmer qu'il est acceptable** ou ouvrir un correctif séparé. |
  | Identifiant de BL inexistant dans le tenant courant | `404` `BL_NOT_FOUND` (pas de fuite inter-tenants) |
- **Base / grand livre :** aucun changement pour les refus.
- **Preuve :** codes HTTP + corps ; décision écrite du Release Owner pour la ligne « utilisateur standard ».

#### T13 — Facturation en double / concurrente
- **Préconditions :** BL `BL-D` (`C1`) `M1` qté 10, non facturé ; deux sessions navigateur/utilisateurs UAT.
- **Action :** (a) double-clic rapide sur « Valider » ; (b) deux onglets facturant la même ligne en même temps ; (c) quantités 7 + 6 sur une ligne de 10.
- **UI :** une seule facture créée ; l'autre tentative affiche une erreur claire.
- **API :** un `200` et un `409` `OVER_INVOICING_OR_ALREADY_INVOICED` ; (c) : un `200` (7 ou 6) et un `409`.
- **Base :** exactement **1** allocation par ligne et `quantity_invoiced ≤ quantity` ; aucune facture orpheline sans allocation (`R2`, `R1` en 6.2).
- **Grand livre :** une seule écriture de débit de facture.
- **Preuve :** les deux réponses HTTP, `evidence.sql`, requêtes 6.2.

### 5.2 Feuille de suivi (à compléter pendant l'UAT)
| Test | Exécuté par | UTC | Résultat (PASS/FAIL) | Preuve (fichier) | Anomalie / ticket |
| :--- | :--- | :--- | :---: | :--- | :--- |
| T01 … T13 | _à renseigner_ | | | | |

**Critère d'acceptation UAT :** T01–T13 PASS (ou écart expliqué et accepté par écrit par le Release Owner) **et** aucune requête de la Phase 6 en échec.

---

## Phase 6 — Réconciliation financière

> [!IMPORTANT]
> **Variance attendue : `0,000 DT`.** Toutes les vérifications de cette phase sont **en lecture seule** (`psql_ro`). **`POST /api/Accounting/resync-all` (`ResyncAllLedgerAsync` + `RefreshAllBalancesAsync`) RÉÉCRIT le grand livre et les soldes : ⛔ il n'est jamais exécuté dans le cadre de cette vérification en production.** L'équivalence « grand livre live == `ResyncAllLedgerAsync` » est démontrée **sur copie isolée** (6.7).

### 6.1 Instantanés avant / après (🟢)
```bash
psql_ro < "$ART/preflight/snapshot.sql" | tee "$ART/recon/snapshot_T4_after_uat.txt"
psql_ro -A -F '|' < "$ART/preflight/customer_balances.sql" > "$ART/recon/customer_balances_T4.psv"
# Soldes de TOUS les clients non UAT : variance attendue 0,000 depuis T0 (préflight)
diff <(grep -v -E '^(<UAT_SCHEMA>)\|' "$ART/preflight/customer_balances_T0.psv") <(grep -v -E '^(<UAT_SCHEMA>)\|' "$ART/recon/customer_balances_T4.psv") && echo "VARIANCE 0,000 DT HORS TENANT UAT" || echo "ECART HORS TENANT UAT : STOP"
# Dans le tenant UAT, comparer ligne à ligne aux montants attendus calculés à la main à partir des preuves T01–T13.
```
Remplacer `<UAT_SCHEMA>` par `tenant_<UAT_TENANT_SLUG>`. Attendu : tous les autres tenants strictement identiques (aucune écriture hors UAT).

### 6.2 Invariants de facturation (🟢) — dans le tenant UAT (`:schema`), puis étendre aux 17 schémas
```bash
cat > "$ART/recon/invariants.sql" <<'SQL'
-- usage : psql_ro -v schema=tenant_<slug> < invariants.sql
\echo 'R1 : quantity_invoiced != somme des allocations actives par ligne source  (attendu 0 ligne)'
SELECT dm.id AS line_id, dm.quantity_invoiced, coalesce(s.q, 0) AS alloc_sum
FROM :"schema".tbl_document_merchandise dm
LEFT JOIN (SELECT source_bl_line_id, sum(invoiced_quantity) q FROM :"schema".tbl_invoice_bl_line_allocation WHERE NOT is_deleted GROUP BY 1) s ON s.source_bl_line_id = dm.id
JOIN :"schema".tbl_document d ON d.id = dm.documentid
WHERE d.type = 5 AND dm.quantity_invoiced <> coalesce(s.q, 0)
  AND EXISTS (SELECT 1 FROM :"schema".tbl_invoice_bl_line_allocation a WHERE a.source_bl_line_id = dm.id);
\echo 'R2 : sur-facturation quantity_invoiced > quantity  (attendu 0 ligne)'
SELECT dm.id, dm.quantity, dm.quantity_invoiced FROM :"schema".tbl_document_merchandise dm WHERE dm.quantity_invoiced > dm.quantity;
\echo 'R3 : cohérence statut BL (statut 1 sans allocation active ; statut 0 avec allocation active)  (attendu 0 ligne)'
SELECT d.id, d.docnumber, d.invoicing_status FROM :"schema".tbl_document d
WHERE d.type = 5 AND (
  (d.invoicing_status = 1 AND NOT EXISTS (SELECT 1 FROM :"schema".tbl_invoice_bl_line_allocation a WHERE a.source_bl_document_id = d.id AND NOT a.is_deleted))
  OR (d.invoicing_status = 0 AND EXISTS (SELECT 1 FROM :"schema".tbl_invoice_bl_line_allocation a WHERE a.source_bl_document_id = d.id AND NOT a.is_deleted)));
\echo 'R4 : TTC en-tête = Σ lignes + timbre. Timbre implicite par facture (attendu : 0,000 ou le montant du timbre configuré ; toute autre valeur = à investiguer)'
SELECT d.id, d.docnumber, d.totalcostpricettc, sum(il.cost_ttc) AS sum_lines_ttc, round(d.totalcostpricettc - sum(il.cost_ttc), 3) AS implied_stamp
FROM :"schema".tbl_document d JOIN :"schema".tbl_document_merchandise il ON il.documentid = d.id
WHERE d.type = 6 AND NOT d.isdeleted AND EXISTS (SELECT 1 FROM :"schema".tbl_invoice_bl_line_allocation a WHERE a.invoice_document_id = d.id)
GROUP BY d.id, d.docnumber, d.totalcostpricettc HAVING round(d.totalcostpricettc - sum(il.cost_ttc), 3) NOT IN (0.000, 1.000);
\echo 'R5 : allocation.invoiced_ttc != ligne de facture cost_ttc (tolérance 0,001)  (attendu 0 ligne ; invariant dérivé du code — à valider en répétition 2B avant de s''en servir comme critère bloquant)'
SELECT a.id, a.invoice_line_id, a.invoiced_ttc, il.cost_ttc FROM :"schema".tbl_invoice_bl_line_allocation a
JOIN :"schema".tbl_document_merchandise il ON il.id = a.invoice_line_id WHERE NOT a.is_deleted AND abs(a.invoiced_ttc - il.cost_ttc) > 0.001;
\echo 'R6 : paiements actifs rattachés à une facture supprimée  (attendu 0 ligne)'
SELECT p.id, p.documentid, p.amount FROM :"schema".tbl_payments p JOIN :"schema".tbl_document d ON d.id = p.documentid WHERE NOT p.isdeleted AND d.isdeleted AND d.type = 6;
\echo 'R7 : allocation active sur une facture supprimée  (attendu 0 ligne)'
SELECT a.id, a.invoice_document_id FROM :"schema".tbl_invoice_bl_line_allocation a JOIN :"schema".tbl_document d ON d.id = a.invoice_document_id WHERE NOT a.is_deleted AND d.isdeleted;
\echo 'R8 : état suspect (isinvoiced, statut 0, uniquement allocations supprimées)  (attendu 0 ligne)'
SELECT d.id, d.docnumber FROM :"schema".tbl_document d
WHERE d.type = 5 AND d.isinvoiced AND d.invoicing_status = 0
  AND EXISTS (SELECT 1 FROM :"schema".tbl_invoice_bl_line_allocation a WHERE a.source_bl_document_id = d.id AND a.is_deleted)
  AND NOT EXISTS (SELECT 1 FROM :"schema".tbl_invoice_bl_line_allocation a WHERE a.source_bl_document_id = d.id AND NOT a.is_deleted);
\echo 'R9 : factures client post-déploiement sans aucune écriture de grand livre (attendu 0 ligne)'
SELECT d.id, d.docnumber FROM :"schema".tbl_document d
WHERE d.type = 6 AND NOT d.isdeleted AND EXISTS (SELECT 1 FROM :"schema".tbl_invoice_bl_line_allocation a WHERE a.invoice_document_id = d.id AND NOT a.is_deleted)
  AND NOT EXISTS (SELECT 1 FROM :"schema".tbl_account_ledger l WHERE l.relatedid = d.id);
SQL
psql_ro -v schema=tenant_<UAT_TENANT_SLUG> < "$ART/recon/invariants.sql" | tee "$ART/recon/6.2_invariants_uat.txt"
```
Attendu : chaque rubrique **sans ligne**. Une ligne = anomalie à classer (Phase 8) ; `R5` et `R9` sont des invariants dérivés du code (non encore prouvés sur données de production) : une divergence déclenche une **investigation**, pas un rollback automatique.

### 6.3 Montant restant à facturer d'un BL (créance restante du BL) — contrôle de cohérence (🟢)
Pour un BL partiellement facturé : créance restante du BL ≈ Σ (`cost_ttc` × (`quantity` − `quantity_invoiced`) / `quantity`) sur les lignes **éligibles** (facturables ou `TransportFee`).
```bash
cat > "$ART/recon/bl_remaining.sql" <<'SQL'
-- usage : psql_ro -v schema=tenant_<slug> -v bl='<DOCNUM_BL>' < bl_remaining.sql
SELECT bl.docnumber,
       round(sum(dm.cost_ttc * (dm.quantity - dm.quantity_invoiced) / nullif(dm.quantity, 0))
             FILTER (WHERE dm.line_type = 2 OR coalesce(m.isinvoicible, true)), 3) AS remaining_eligible_ttc_estimate,
       sum(dm.quantity - dm.quantity_invoiced) FILTER (WHERE dm.line_type = 2 OR coalesce(m.isinvoicible, true)) AS remaining_qty_eligible
FROM :"schema".tbl_document bl
JOIN :"schema".tbl_document_merchandise dm ON dm.documentid = bl.id
LEFT JOIN :"schema".tbl_merchandise m ON m.id = dm.merchandiseid
WHERE bl.docnumber = :'bl' GROUP BY bl.docnumber;
SQL
```
Attendu : estimation égale au « reliquat facturable » affiché en UI (`remaining_ttc` de l'API `invoiceable-bls`) à ± 0,002 DT par ligne (arrondi) ; consigner la comparaison.

### 6.4 Liens documentaires canoniques (🟢)
```bash
psql_ro -v schema=tenant_<UAT_TENANT_SLUG> <<'SQL'
\echo 'Liens inversés Parent=BL / Child=Facture (attendu 0 pour les documents Phase C)'
SELECT r.parent_document_id, r.child_document_id
FROM :"schema".tbl_document_document_relationship r
JOIN :"schema".tbl_document p ON p.id = r.parent_document_id JOIN :"schema".tbl_document c ON c.id = r.child_document_id
WHERE p.type = 5 AND c.type = 6 AND EXISTS (SELECT 1 FROM :"schema".tbl_invoice_bl_line_allocation a WHERE a.invoice_document_id = c.id);
SQL
```

### 6.5 Propriété et transfert des paiements ; règlements synthétiques inter-clients (🟢)
```bash
psql_ro -v schema=tenant_<UAT_TENANT_SLUG> <<'SQL'
\echo 'C-03b : Σ règlements synthétiques par facture > Σ TTC alloué provenant de BL d''autres clients  (attendu 0 ligne)'
SELECT inv.id, inv.docnumber,
       sum(p.amount) AS synthetic_total,
       (SELECT coalesce(sum(a.invoiced_ttc), 0) FROM :"schema".tbl_invoice_bl_line_allocation a
          JOIN :"schema".tbl_document bl ON bl.id = a.source_bl_document_id
         WHERE a.invoice_document_id = inv.id AND NOT a.is_deleted AND bl.counterpartid IS DISTINCT FROM inv.counterpartid) AS cross_customer_allocated_ttc
FROM :"schema".tbl_document inv JOIN :"schema".tbl_payments p ON p.documentid = inv.id
WHERE p.paymentmethod = 'Règlement Facture Groupée' AND NOT p.isdeleted
GROUP BY inv.id, inv.docnumber, inv.counterpartid
HAVING sum(p.amount) > (SELECT coalesce(sum(a.invoiced_ttc), 0) FROM :"schema".tbl_invoice_bl_line_allocation a
          JOIN :"schema".tbl_document bl ON bl.id = a.source_bl_document_id
         WHERE a.invoice_document_id = inv.id AND NOT a.is_deleted AND bl.counterpartid IS DISTINCT FROM inv.counterpartid) + 0.001;
\echo 'Paiements actifs encore rattachés à des BL (D7 : doivent rester sur BL sauf conversion 100 % single-BL)'
SELECT bl.docnumber, bl.invoicing_status, count(p.id) AS active_payments, sum(p.amount) AS amount
FROM :"schema".tbl_document bl JOIN :"schema".tbl_payments p ON p.documentid = bl.id AND NOT p.isdeleted
WHERE bl.type = 5 AND bl.invoicing_status IN (1, 2) GROUP BY bl.docnumber, bl.invoicing_status ORDER BY 1;
SQL
```
Attendu : première requête **0 ligne** ; la seconde est une revue manuelle : tout BL en statut 2 avec paiements restés sur le BL doit correspondre à un cas où le transfert D7 n'était pas autorisé (partiel, mixte, inter-clients), à justifier par les preuves T01–T10.

### 6.6 Grand livre : présence et équilibre (🟢)
- Soldes avant/après du tenant UAT (6.1) : les deltas doivent égaler les montants calculés à la main à partir des factures et règlements créés (T01–T10).
- Les écritures du grand livre du BL d'origine d'un autre client (T05/T10) doivent être **identiques** avant/après (comparer `tbl_account_ledger` filtré par `relatedid = <BL>`).
- Variation attendue hors tenant UAT : **0,000 DT** (6.1).

### 6.7 `ResyncAllLedgerAsync` : réconciliation sur copie isolée (🟠 jamais en production)
1. Après la clôture UAT, produire un dump frais (comme 2.3) et le restaurer dans un conteneur jetable isolé (méthode de la Phase 2B).
2. Pour exécuter `ResyncAllLedgerAsync`, il faut une instance API pointant sur la **copie** (environnement de répétition isolé, intégrations externes — e-mail, TEJ, FCM, n8n — désactivées), conformément à l'Option B de [ACYA_GATE_6_STAGING_RECOMMENDATION.md](../architecture/ACYA_GATE_6_STAGING_RECOMMENDATION.md) (**non provisionnée à la date de rédaction**). **À défaut d'environnement de répétition, cette vérification n'est pas exécutable : consigner « NON RÉALISÉE » et obtenir l'acceptation écrite du Release Owner.**
3. Sur la copie : relever `customer_balances.sql` avant/après `POST /api/Accounting/resync-all` ; **variance attendue : `0,000 DT`** pour chaque client.
4. Détruire le conteneur de copie.

| Contrôle | Attendu | Observé |
| :--- | :--- | :--- |
| Variance hors UAT (6.1) | `0,000 DT` | _à renseigner_ |
| Invariants R1–R9 | 0 ligne chacune | _à renseigner_ |
| Variance live vs resync (copie) | `0,000 DT` ou « NON RÉALISÉE » acceptée par écrit | _à renseigner_ |

---

## Phase 7 — Surveillance

### 7.1 Fenêtres d'observation
| Fenêtre | Fréquence | Responsable |
| :--- | :--- | :--- |
| **T0 → T+30 min** (déploiement + UAT) | continue / toutes les minutes | Release Owner + opérateur |
| **T+30 min → T+4 h** | toutes les 5 min | opérateur |
| **T+4 h → T+24 h** | toutes les 15 min (scripté) + revue manuelle à T+24 h | opérateur |
| **J+1 → J+7** | quotidienne (invariants 6.2, journaux, tickets support) | opérateur / support |

### 7.2 Commandes de surveillance (🟢)
```bash
# API et conteneurs
curl -fsS http://127.0.0.1:8080/api/ApiHealth/HealthCheck || echo "ALERTE: API health KO"
sudo docker inspect -f '{{.Name}} health={{if .State.Health}}{{.State.Health.Status}}{{else}}n/a{{end}} restarts={{.RestartCount}} started={{.State.StartedAt}}' elance-app-api elance-app-ui "$PG_CONTAINER"
sudo docker stats --no-stream --format 'table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}' elance-app-api elance-app-ui "$PG_CONTAINER"
df -h / | tail -1; free -h | head -2
# Erreurs API (5xx, exceptions, échecs de création de facture — le code applicatif renvoie INVOICE_CREATION_FAILED en 500)
sudo docker logs --since 15m elance-app-api 2>&1 | grep -iE ' 5[0-9]{2} |exception|INVOICE_CREATION_FAILED|fail' | tail -50
sudo docker logs --since 15m elance-app-api 2>&1 | grep -ciE 'OVER_INVOICING|INVOICE_ALLOCATED_FROM_BL_IMMUTABLE|INVOICE_HAS_ACTIVE_PAYMENTS|DAILY_CEILING_EXCEEDED'   # 409/422 métier attendus ; suivre la tendance
# PostgreSQL : erreurs, interblocages, attentes de verrou
sudo docker logs --since 15m "$PG_CONTAINER" 2>&1 | grep -iE 'deadlock|40P01|ERROR:|FATAL|still waiting' | tail -50
psql_ro -c "SELECT pid, state, wait_event_type, wait_event, now() - xact_start AS xact_age, left(query, 80) AS q FROM pg_stat_activity WHERE datname = current_database() AND state <> 'idle' ORDER BY xact_start NULLS LAST LIMIT 20;"
psql_ro -c "SELECT count(*) FILTER (WHERE NOT granted) AS ungranted_locks FROM pg_locks;"
# Nginx (journaux côté hôte, si accessibles) : taux de 4xx/5xx sur /api/Document/*
```
### 7.3 Surveillance métier
- Quotidien (J+1 → J+7) : `invariants.sql` (6.2) sur les **17 schémas** (boucle sur la liste de 1.2) ; `R1`, `R2`, `R3`, `R7`, `R8` doivent rester à 0.
- Quotidien : nombre de factures créées / supprimées (SQL sur `tbl_document` type 6 par `id > max_document_id` du préflight), nombre d'allocations actives, nombre de `409`.
- Tickets support (facturation, soldes clients, « facture non modifiable », « suppression impossible ») : revue quotidienne par l'opérateur.

### 7.4 Critères d'escalade
| Sévérité | Déclencheurs | Action |
| :---: | :--- | :--- |
| **SEV-1** (immédiat, Release Owner) | Violation `R1`/`R2`/`R7`/`R8` (comptabilité de quantité), solde client non expliqué, sur-facturation, facture créée sans allocation, `deadlock`/`40P01` répétés, API `unhealthy` > 5 min, perte/écart de grand livre | **Geler la facturation client** ; ne pas revenir à l'ancien API ; appliquer la Phase 8 (cas C) |
| **SEV-2** (≤ 1 h) | 5xx > 2 % sur `/api/Document/*` sur 15 min, `INVOICE_CREATION_FAILED` > 3 en 15 min, redémarrage de conteneur, attentes de verrou > 30 s | Investigation ; préparer correctif avant (ne pas redéployer à chaud sans GO) |
| **SEV-3** (jour ouvré) | Écart d'affichage, message d'erreur peu clair, tickets d'usage (Q1/Q2) | Backlog ; communication aux tenants |

---

## Phase 8 — Arbre de décision : rollback et correctif en avant (forward-fix)

> [!IMPORTANT]
> **Autorité de décision :** seul le **Release Owner `<RELEASE_OWNER>`** peut décider (a) de geler la facturation, (b) d'un rollback d'images, (c) d'un correctif en avant, (d) de toute restauration de base de données (**perte de données ⇒ approbation explicite écrite du Release Owner ET du Business Owner**). Aucune autre personne ni aucun agent automatisé ne peut déclencher ces actions.
> **Critères de décision :** exactitude financière > disponibilité > rapidité. En cas de doute sur l'intégrité financière : **geler, ne pas modifier, diagnostiquer**.

### Principes absolus
- v0.48 est **additif** : on **conserve** le schéma Phase C quel que soit le cas ; ⛔ jamais EF `Down()`, jamais `DROP` de la table/colonnes.
- ⛔ Jamais de `DELETE`/`UPDATE` manuel des allocations, de `quantity_invoiced`, `invoicing_status`, du grand livre ou des soldes.
- Un renversement de facture ne se fait que par le flux supporté `DeleteSoft` (`ReverseInvoiceAllocationsAsync`), **avec accord métier**, jamais pour « nettoyer ».

### Déterminer l'état : une facture Phase C existe-t-elle ? (🟢)
```bash
# Pour chaque schéma : nombre d'allocations (actives + supprimées). 0 partout = aucune facture Phase C n'a été créée.
psql_ro <<'SQL'
SELECT string_agg(format($q$SELECT %1$L AS schema_name, count(*) AS alloc_total, count(*) FILTER (WHERE NOT is_deleted) AS alloc_active FROM %1$I.tbl_invoice_bl_line_allocation$q$, n.nspname), E'\nUNION ALL\n' ORDER BY n.nspname) || E'\nORDER BY 1;'
FROM pg_namespace n WHERE (n.nspname = 'public' OR n.nspname LIKE 'tenant\_%')
  AND to_regclass(format('%I.tbl_invoice_bl_line_allocation', n.nspname)) IS NOT NULL
\gexec
SQL
```

### Cas A — Échec pendant v0.48 (avant tout changement d'API)
| Situation | Action |
| :--- | :--- |
| Script en erreur (`exit ≠ 0`) | Transaction annulée ⇒ **rien de modifié**. Corriger la cause (ex. `lock_timeout`), **rejouer** (idempotent). Aucune restauration. |
| `SKIPPED ≥ 1` ou vérification 3.5 en écart | **Ne pas démarrer l'API Phase C.** L'API actuel (Phase A.1) reste en service (schéma additif ignoré). Analyser, corriger le schéma concerné par une migration **additive** validée (jamais destructive), rejouer 3.5. |
| Restauration de base | **Non recommandée** ; uniquement sous décision explicite de perte de données (Cas D). |

### Cas B — Problème après déploiement API/UI, **avant la première facture Phase C** (`alloc_total = 0` partout)
Un rollback d'images est possible. Le schéma v0.48 **reste en place** (l'ancien API l'ignore).
```bash
# 🔴 Décision du Release Owner. Ne jamais : compose down / --remove-orphans / prune.
cd "$REPO"
sudo docker tag "acya-app-api:pre-phase-c-${TAG_DATE}"       acya-app-api:latest
sudo docker tag "acya-elance-app-ui:pre-phase-c-${TAG_DATE}" acya-elance-app-ui:latest
sudo docker compose up -d --no-deps --no-build api
sudo docker compose up -d --no-deps --no-build elance-app-ui
curl -fsS http://127.0.0.1:8080/api/ApiHealth/HealthCheck
curl -sS -o /dev/null -w "%{http_code}\n" http://127.0.0.1:5000/login
```
Puis : revérifier 1.12, relever l'instantané (aucune perte), communiquer, planifier un correctif. Ne pas exécuter EF `Down()`.

### Cas C — Problème après la **première** facture / allocation Phase C
1. **Geler immédiatement la facturation client** (consigne aux tenants ; l'application n'a pas d'interrupteur — voir 0.6). Surveiller toute nouvelle création via `max(id)` (7.3).
2. **Ne pas revenir automatiquement à l'ancien API** : il ignore les allocations et pourrait autoriser des éditions, suppressions ou re-facturations incohérentes (voir GATE 6 §8).
3. **Conserver l'API Phase C et corriger en avant** : diagnostic en lecture seule (6.2–6.5) ; correctif développé, testé (xUnit + PostgreSQL 15) et déployé via la même procédure ciblée.
4. **Annulation d'une facture précise** uniquement si le Business Owner l'approuve par écrit, via le flux supporté `DeleteSoft` (refusé avec `409 INVOICE_HAS_ACTIVE_PAYMENTS` si règlements actifs : traiter d'abord les règlements par le workflow approuvé). Les allocations sont alors marquées `is_deleted` (traçabilité conservée) et les quantités/statuts recalculés par l'application.
5. ⛔ Aucune suppression manuelle d'allocation, aucune modification manuelle de compteurs ni de soldes.
6. Un retour d'images n'est envisageable qu'avec : (a) gel actif, (b) inventaire de **toutes** les factures Phase C créées (`alloc_active > 0`) et de leur réconciliation, (c) approbation écrite du Release Owner et du Business Owner.

### Cas D — Restauration complète de la base (dernier recours)
- **Uniquement** sous une **décision écrite de perte de données** acceptée (Release Owner + Business Owner), car toute transaction postérieure à `<DUMP_PATH>` / `<SNAPSHOT_ID>` serait perdue.
- Préférer une restauration **par tenant** (outillage de restauration tenant du backoffice, rapports Phase 11C) plutôt que globale.
- Toujours restaurer d'abord sur une **copie isolée**, valider, puis seulement décider du basculement.
- Ne jamais restaurer par-dessus la production sans arrêt contrôlé des services dépendants et sans sauvegarde de l'état courant.

### Matrice de décision
| État | Actions autorisées | Actions interdites |
| :--- | :--- | :--- |
| Échec v0.48 (A) | Rejouer ; corriger additivement | Restauration non justifiée ; `Down()` |
| Après déploiement, `alloc_total = 0` (B) | Rollback d'images ciblé (tags `pre-phase-c-<date>`) | `Down()`, drop de table/colonnes |
| `alloc_total > 0` (C) | Gel ; forward-fix ; `DeleteSoft` approuvé | Retour auto à l'ancien API ; édition manuelle des données |
| Perte de données acceptée (D) | Restauration copie → validation → bascule approuvée | Restauration directe sur la production |

---

## Phase 9 — Clôture du déploiement

| # | Élément de clôture | Preuve | Statut |
| :-: | :--- | :--- | :---: |
| 9.1 | Contrôles de santé finaux : API, UI, conteneurs, ressources (7.2) ; 9 conteneurs `Up` ; voisins inchangés | `$ART/monitoring/9.1_*` | ☐ |
| 9.2 | Réconciliation financière : Phase 6 (variance `0,000 DT` hors UAT ; R1–R9 à 0 sur 17 schémas) | `$ART/recon/*` | ☐ |
| 9.3 | Approbation UAT : T01–T13 signés par le Release Owner (écarts documentés) | feuille 5.2 | ☐ |
| 9.4 | Passation de la surveillance (7.1–7.4) à `<OPERATEUR>` ; canaux d'escalade confirmés | note de passation | ☐ |
| 9.5 | Références de sauvegarde : `<SNAPSHOT_ID>`, `<DUMP_PATH>`, `<DUMP_SHA256>`, `pg_restore --list`, images `pre-phase-c-<date>` | journal 2.5 | ☐ |
| 9.6 | Références Git : `main`/`origin/main` = `<RELEASE_SHA>` (`378cdfb784f029fee2e969eb792cf77b15515f54` pour le code) ; commits de documentation éventuels listés | `git rev-parse` | ☐ |
| 9.7 | Rapport de déploiement `docs/architecture/ACYA_PHASE_C_PRODUCTION_DEPLOYMENT_REPORT.md` (modèle : rapport GATE 4B) | fichier | ☐ |
| 9.8 | Mise à jour de la [checklist de release](../architecture/ACYA_PHASE_C_RELEASE_READINESS_CHECKLIST.md) (aucun item « VERIFIED » sans preuve) | checklist | ☐ |
| 9.9 | Risques résiduels consignés (ci-dessous) | rapport | ☐ |

### Risques résiduels connus à consigner
1. EF `Database.Migrate()` ne s'enregistre pas pour `tenant_oxylab` / `tenant_sotubois` (historique `20260831170000` défaillant) ; sans impact fonctionnel, à traiter séparément.
2. Aucun contrôle de rôle sur `createinvoice` / `convert` / `DeleteSoft` (tout utilisateur authentifié) — comportement antérieur.
3. `CreateInvoice` renvoie `ex.Message` dans un `500` (divulgation d'informations internes possible).
4. Le harnais PostgreSQL 15 de la GATE 5 n'est pas versionné dans le dépôt.
5. L'équivalence `ResyncAllLedgerAsync` sur données de production n'est démontrable que sur copie isolée (6.7).
6. Les données UAT créées en production sont permanentes (traçabilité financière).
7. Absence d'interrupteur applicatif de gel de facturation : le gel est procédural.

---

## Annexe A — Liste attendue des 17 schémas (observée en GATE 4B, 2026-12-08T14:20:39Z — à reconfirmer en 1.2)
```text
public
tenant_fleur_de_printemps
tenant_inky_pinky
tenant_mansour_construction
tenant_oise_btp
tenant_oxylab
tenant_piqbit
tenant_rs_auto_service
tenant_sheg
tenant_socobois
tenant_socofeb
tenant_sotubois
tenant_stramica
tenant_ttv
tenant_tucobois
tenant_wellness_medical
tenant_zaiemtex
```

## Annexe B — Index des commandes par nature
| Nature | Sections |
| :--- | :--- |
| 🟢 Lecture seule | 0.A, 1.1–1.12, 2.2, 2.3 (validation), 3.1, 3.4, 3.5, 4.4, 4.6, 4.7, 5.1 (preuves), 6.x, 7.2, « Déterminer l'état » |
| 🟠 Écriture locale / artefacts / copie isolée | variables de session, 2.3 (création du dump), 4.2 (tags locaux), Phase 2B, 6.7 |
| 🔴 Écriture / déploiement production | 2.1 (Restic), 3.2, 3.3, 4.1 (`git push`), 4.3, 4.5, Cas B (rollback d'images) |
| ⛔ Interdit | `docker compose down [-v]`, `--remove-orphans`, `prune`, EF `Down()`, éditions manuelles de données financières, `resync-all` en production |
