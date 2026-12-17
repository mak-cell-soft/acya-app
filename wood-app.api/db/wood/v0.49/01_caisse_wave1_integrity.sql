-- Migration: v0.49/01_caisse_wave1_integrity.sql
-- Description: Cash Register Wave 1 — Financial Integrity Foundation.
--              Adds IdempotencyKey and Status to tbl_caisse_movements, enforces positive amounts,
--              valid Type/Status CHECK constraints, lifetime-unique SOLDE_INITIAL partial unique index,
--              idempotency unique index, and (SalesSiteId, MovementDate DESC) index across all tenant schemas.
-- Plan Reference: ACYA_CASH_REGISTER_IMPROVEMENTS_IMPLEMENTATION_PLAN.md (Wave 1)
-- Safety Rules:
--   - Strictly additive & idempotent (safe to re-run multiple times).
--   - ZERO destructive DDL (no DROP TABLE, no DROP COLUMN).
--   - Preserves all historical financial records without modification.

DO $$
DECLARE
    r RECORD;
    v_has_table BOOLEAN;
    v_has_constraint BOOLEAN;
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
              AND table_name = 'tbl_caisse_movements'
        ) INTO v_has_table;

        IF NOT v_has_table THEN
            RAISE NOTICE '[v0.49] Schema=% | SKIPPED (tbl_caisse_movements not found)', r.schema_name;
            CONTINUE;
        END IF;

        -- 1. Additive columns (nullable / safe default)
        EXECUTE format('
            ALTER TABLE %I.tbl_caisse_movements
                ADD COLUMN IF NOT EXISTS "IdempotencyKey" VARCHAR(100) NULL,
                ADD COLUMN IF NOT EXISTS "Status" VARCHAR(20) NOT NULL DEFAULT ''ACTIVE'';
        ', r.schema_name);

        -- 2. CHECK constraint: Amount > 0
        SELECT EXISTS (
            SELECT 1
            FROM pg_constraint c
            JOIN pg_namespace n ON n.oid = c.connamespace
            WHERE n.nspname = r.schema_name
              AND c.conname = 'chk_caissemovements_amount_positive'
        ) INTO v_has_constraint;

        IF NOT v_has_constraint THEN
            EXECUTE format('
                ALTER TABLE %I.tbl_caisse_movements
                    ADD CONSTRAINT chk_caissemovements_amount_positive
                    CHECK ("Amount" > 0);
            ', r.schema_name);
        END IF;

        -- 3. CHECK constraint: Type IN ('ENTREE', 'SORTIE')
        SELECT EXISTS (
            SELECT 1
            FROM pg_constraint c
            JOIN pg_namespace n ON n.oid = c.connamespace
            WHERE n.nspname = r.schema_name
              AND c.conname = 'chk_caissemovements_type_valid'
        ) INTO v_has_constraint;

        IF NOT v_has_constraint THEN
            EXECUTE format('
                ALTER TABLE %I.tbl_caisse_movements
                    ADD CONSTRAINT chk_caissemovements_type_valid
                    CHECK ("Type" IN (''ENTREE'', ''SORTIE''));
            ', r.schema_name);
        END IF;

        -- 4. CHECK constraint: Status IN ('ACTIVE', 'REVERSED')
        SELECT EXISTS (
            SELECT 1
            FROM pg_constraint c
            JOIN pg_namespace n ON n.oid = c.connamespace
            WHERE n.nspname = r.schema_name
              AND c.conname = 'chk_caissemovements_status_valid'
        ) INTO v_has_constraint;

        IF NOT v_has_constraint THEN
            EXECUTE format('
                ALTER TABLE %I.tbl_caisse_movements
                    ADD CONSTRAINT chk_caissemovements_status_valid
                    CHECK ("Status" IN (''ACTIVE'', ''REVERSED''));
            ', r.schema_name);
        END IF;

        -- 5. Partial unique index for backend idempotency
        EXECUTE format('
            CREATE UNIQUE INDEX IF NOT EXISTS ux_caissemovements_idempotency_key
            ON %I.tbl_caisse_movements ("IdempotencyKey")
            WHERE "IdempotencyKey" IS NOT NULL;
        ', r.schema_name);

        -- 6. Partial unique index enforcing lifetime uniqueness of SOLDE_INITIAL per POS site
        --    (intentionally does NOT filter by IsDeleted or Status so a site can never be re-initialized)
        EXECUTE format('
            CREATE UNIQUE INDEX IF NOT EXISTS ux_caissemovements_solde_initial_site
            ON %I.tbl_caisse_movements ("SalesSiteId")
            WHERE "Reason" = ''SOLDE_INITIAL'';
        ', r.schema_name);

        -- 7. Composite index for fast site + date queries
        EXECUTE format('
            CREATE INDEX IF NOT EXISTS idx_caissemovements_site_date
            ON %I.tbl_caisse_movements ("SalesSiteId", "MovementDate" DESC);
        ', r.schema_name);

        RAISE NOTICE '[v0.49] Schema=% | APPLIED successfully', r.schema_name;
    END LOOP;
END $$;
