-- Migration: v0.51/01_caisse_wave3_reversals.sql
-- Description: Cash Register Wave 3 — Security, Audit & Immutable Reversals.
--              Adds ReversalOfMovementId, ReversedAt, ReversedByUserId, and ReversalReason
--              to tbl_caisse_movements, enforces single-reversal uniqueness via partial unique index
--              ux_caissemovements_reversal_of, and prevents self-reversal via CHECK constraint.
-- Plan Reference: ACYA_CASH_REGISTER_IMPROVEMENTS_IMPLEMENTATION_PLAN.md (Wave 3)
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
            RAISE NOTICE '[v0.51] Schema=% | SKIPPED (tbl_caisse_movements not found)', r.schema_name;
            CONTINUE;
        END IF;

        -- 1. Additive reversal audit columns
        EXECUTE format('
            ALTER TABLE %I.tbl_caisse_movements
                ADD COLUMN IF NOT EXISTS "ReversalOfMovementId" INT NULL REFERENCES %I.tbl_caisse_movements("id"),
                ADD COLUMN IF NOT EXISTS "ReversedAt" TIMESTAMP NULL,
                ADD COLUMN IF NOT EXISTS "ReversedByUserId" INT NULL REFERENCES %I.tbl_app_user("id"),
                ADD COLUMN IF NOT EXISTS "ReversalReason" VARCHAR(500) NULL;
        ', r.schema_name, r.schema_name, r.schema_name);

        -- 2. Prevent self-reversal
        SELECT EXISTS (
            SELECT 1
            FROM pg_constraint c
            JOIN pg_namespace n ON n.oid = c.connamespace
            WHERE n.nspname = r.schema_name
              AND c.conname = 'chk_caissemovements_reversal_not_self'
        ) INTO v_has_constraint;

        IF NOT v_has_constraint THEN
            EXECUTE format('
                ALTER TABLE %I.tbl_caisse_movements
                    ADD CONSTRAINT chk_caissemovements_reversal_not_self
                    CHECK ("ReversalOfMovementId" IS NULL OR "ReversalOfMovementId" <> "id");
            ', r.schema_name);
        END IF;

        -- 3. Partial unique index guaranteeing a movement can NEVER be reversed twice
        EXECUTE format('
            CREATE UNIQUE INDEX IF NOT EXISTS ux_caissemovements_reversal_of
            ON %I.tbl_caisse_movements ("ReversalOfMovementId")
            WHERE "ReversalOfMovementId" IS NOT NULL;
        ', r.schema_name);

        RAISE NOTICE '[v0.51] Schema=% | APPLIED successfully', r.schema_name;
    END LOOP;
END $$;
