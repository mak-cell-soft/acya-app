# ACYA — Staging Database Restoration Report (Step 5)

- **Date (UTC):** `2026-12-10`
- **Status:** **BLOCKED — AWAITING STEP 3 STAGING VPS & AUTHORIZED READ-ONLY `pg_dump`**
- **Target Scope:** `tenant_socobois` ONLY + single `socobois` row in `public.bo_tbl_enterprise`
- **Reference Invoice:** `FF-26-003` (Date `09/12/2026`, TTC `120,463.208 DT`, Paid `12,500.000 DT`)
- **Production Impact:** **ZERO** (No production database operations executed)

---

## 1. Blocker Summary

1. **Staging PostgreSQL Instance Not Yet Provisioned:** Depends on Step 3 (Dedicated Staging VPS).
2. **Read-Only Export Access:** On `vps-1d2bffb5`, `/var/run/docker.sock` is restricted to `root`/`docker` group (`permission denied` for `ubuntu`). An authorized operator with `sudo` / backup-runner access must execute the read-only export below and transfer it to the staging VPS.

---

## 2. Controlled Read-Only Export Procedure (Socobois Only)

Run by an authorized operator (strictly read-only, zero writes to production):

```bash
# 1. Export ONLY tenant_socobois schema (structure + data + sequences + indexes + constraints)
sudo docker exec wood-app-postgres pg_dump -U postgres -d wood-app-db \
  --schema=tenant_socobois \
  --format=custom \
  --no-owner --no-privileges \
  -f /tmp/staging_tenant_socobois.dump
sudo docker cp wood-app-postgres:/tmp/staging_tenant_socobois.dump /tmp/staging_tenant_socobois.dump
sudo docker exec wood-app-postgres rm -f /tmp/staging_tenant_socobois.dump

# 2. Export ONLY schema definitions of required public MasterDbContext tables (zero other tenant rows, zero sessions)
sudo docker exec wood-app-postgres pg_dump -U postgres -d wood-app-db \
  --schema-only \
  -t public.bo_tbl_enterprise \
  -t public.bo_tbl_platform_settings \
  -t public.bo_tbl_tenant_active_sessions \
  -t public.bo_tbl_tenant_subscriptions \
  -t public.bo_tbl_tenant_invoices \
  -t public.bo_tbl_tenant_payments \
  -t public.bo_tbl_mobile_builds \
  -t public.bo_tbl_mobile_releases \
  -t public.bo_tbl_tenant_firebase_apps \
  --no-owner --no-privileges > /tmp/staging_public_schema.sql

# 3. Export ONLY the single socobois row from public.bo_tbl_enterprise (zero other tenants)
sudo docker exec wood-app-postgres psql -U postgres -d wood-app-db -Atc \
  "SELECT format('INSERT INTO public.bo_tbl_enterprise VALUES (%s);',
   (SELECT string_agg(quote_nullable(val), ', ') FROM json_each_text(row_to_json(e))))
   FROM public.bo_tbl_enterprise e WHERE e.\"Slug\" = 'socobois';" \
  > /tmp/staging_public_socobois_row.sql
```

Transfer `/tmp/staging_tenant_socobois.dump`, `/tmp/staging_public_schema.sql`, and `/tmp/staging_public_socobois_row.sql` securely (`scp`) to the **staging VPS** and delete temporary files from `/tmp/` on production immediately.

---

## 3. Restoration, Anonymization & Verification (On Staging PostgreSQL 15 ONLY)

```bash
# 1. Restore public schema skeleton + single socobois registry row
docker exec -i staging-postgres psql -U acya_staging -d wood-app-db-staging < staging_public_schema.sql
docker exec -i staging-postgres psql -U acya_staging -d wood-app-db-staging < staging_public_socobois_row.sql

# 2. Restore tenant_socobois schema
docker cp staging_tenant_socobois.dump staging-postgres:/tmp/
docker exec staging-postgres pg_restore -U acya_staging -d wood-app-db-staging \
  --no-owner --no-privileges /tmp/staging_tenant_socobois.dump
docker exec staging-postgres rm -f /tmp/staging_tenant_socobois.dump
```

### Post-Restore Anonymization (Staging ONLY)
```sql
-- Anonymize counterpart & user emails/phones to prevent accidental external notifications
UPDATE tenant_socobois.tbl_counter_part
SET email = 'counterpart_' || id || '@staging.invalid',
    phonenumberone = NULL,
    phonenumbertwo = NULL
WHERE email IS NOT NULL OR phonenumberone IS NOT NULL OR phonenumbertwo IS NOT NULL;

UPDATE tenant_socobois.tbl_app_user
SET email = 'user_' || id || '@staging.invalid'
WHERE email IS NOT NULL;

UPDATE public.bo_tbl_enterprise
SET "Email" = 'socobois@staging.invalid',
    "Phone" = NULL,
    "CustomDomain" = 'socobois.staging.acya.site'
WHERE "Slug" = 'socobois';
```

### Mandatory Post-Restore Integrity Checks
1. `SELECT schema_name FROM information_schema.schemata WHERE schema_name LIKE 'tenant_%';` → **must return ONLY `tenant_socobois`**.
2. `SELECT "Slug", "SchemaName", "IsActive" FROM public.bo_tbl_enterprise;` → **must return ONLY 1 row (`socobois`)**.
3. `SELECT COUNT(*) FROM public.bo_tbl_tenant_active_sessions;` → **must return `0`**.
4. `SELECT docnumber, totalcostpriceht, totalcostpricettc, docstatus, billingstatus FROM tenant_socobois.tbl_document WHERE docnumber = 'FF-26-003';` → **must return `101228.746` HT / `120463.208` TTC**.
5. `SELECT amount, paymentmethod, isdeleted FROM tenant_socobois.tbl_payments WHERE documentid = (SELECT id FROM tenant_socobois.tbl_document WHERE docnumber = 'FF-26-003');` → **must return `12500.000`**.
