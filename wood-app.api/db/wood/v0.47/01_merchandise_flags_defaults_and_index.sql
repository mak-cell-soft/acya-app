-- Migration: v0.47/01_merchandise_flags_defaults_and_index.sql
-- Description: Phase A — Normalize column defaults on tbl_merchandise (isinvoicible DEFAULT TRUE,
--              allownegativstock DEFAULT FALSE) and create composite settings index
--              idx_tbl_merchandise_settings_flags across all tenant schemas and public.
-- GATE 1 Verified Baseline (2026-12-08):
--   - 17/17 schemas (public + 16 tenant_% schemas) have tbl_merchandise with both columns NOT NULL.
--   - Zero NULL values exist database-wide.
--   - Zero schema drift detected.
-- Safety Rules (D1):
--   - Strictly idempotent (safe to re-run multiple times).
--   - ZERO data mutations: NO UPDATE, NO NULL backfill, NO modification of existing FALSE values.
--   - ZERO destructive DDL (no DROP TABLE, no DROP COLUMN).

DO $$
DECLARE
    r RECORD;
    v_has_table BOOLEAN;
    v_has_inv_col BOOLEAN;
    v_has_neg_col BOOLEAN;
    v_has_del_col BOOLEAN;
BEGIN
    FOR r IN (
        SELECT schema_name
        FROM information_schema.schemata
        WHERE schema_name LIKE 'tenant_%' OR schema_name = 'public'
        ORDER BY schema_name
    ) LOOP
        SELECT EXISTS (
            SELECT 1
            FROM information_schema.tables
            WHERE table_schema = r.schema_name
              AND table_name = 'tbl_merchandise'
        ) INTO v_has_table;

        IF NOT v_has_table THEN
            RAISE NOTICE '[v0.47] Schema=% | SKIPPED (tbl_merchandise does not exist)', r.schema_name;
            CONTINUE;
        END IF;

        SELECT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = r.schema_name AND table_name = 'tbl_merchandise' AND column_name = 'isinvoicible'
        ) INTO v_has_inv_col;

        SELECT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = r.schema_name AND table_name = 'tbl_merchandise' AND column_name = 'allownegativstock'
        ) INTO v_has_neg_col;

        SELECT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = r.schema_name AND table_name = 'tbl_merchandise' AND column_name = 'isdeleted'
        ) INTO v_has_del_col;

        IF NOT v_has_inv_col OR NOT v_has_neg_col OR NOT v_has_del_col THEN
            RAISE NOTICE '[v0.47] Schema=% | SKIPPED (missing required columns: isinvoicible=%, allownegativstock=%, isdeleted=%)',
                r.schema_name, v_has_inv_col, v_has_neg_col, v_has_del_col;
            CONTINUE;
        END IF;

        EXECUTE format('
            ALTER TABLE %I.tbl_merchandise
                ALTER COLUMN isinvoicible SET DEFAULT TRUE,
                ALTER COLUMN allownegativstock SET DEFAULT FALSE;
        ', r.schema_name);

        EXECUTE format('
            CREATE INDEX IF NOT EXISTS idx_tbl_merchandise_settings_flags
            ON %I.tbl_merchandise (isdeleted, isinvoicible, allownegativstock);
        ', r.schema_name);

        RAISE NOTICE '[v0.47] Schema=% | APPLIED (defaults + idx_tbl_merchandise_settings_flags)', r.schema_name;
    END LOOP;
END $$;
