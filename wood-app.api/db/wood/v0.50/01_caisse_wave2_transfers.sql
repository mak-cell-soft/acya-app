-- Migration: v0.50/01_caisse_wave2_transfers.sql
-- Description: Cash Register Wave 2 — Atomic Cash Transfers (Caisse Principale <-> POS).
--              Makes tbl_caisse_movements."SalesSiteId" nullable for central-register legs
--              (APPROVISIONNEMENT_CENTRALE), adds "TransferGroupId" UUID correlation column,
--              enforces central-vs-POS site CHECK constraint, and adds partial index on TransferGroupId.
-- Plan Reference: ACYA_CASH_REGISTER_IMPROVEMENTS_IMPLEMENTATION_PLAN.md (Wave 2)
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
            RAISE NOTICE '[v0.50] Schema=% | SKIPPED (tbl_caisse_movements not found)', r.schema_name;
            CONTINUE;
        END IF;

        -- 1. Allow SalesSiteId = NULL for Caisse Principale legs (matching tbl_bank_deposits."SalesSiteId")
        EXECUTE format('
            ALTER TABLE %I.tbl_caisse_movements
                ALTER COLUMN "SalesSiteId" DROP NOT NULL;
        ', r.schema_name);

        -- 2. Add TransferGroupId UUID correlation column for atomic transfer pairs
        EXECUTE format('
            ALTER TABLE %I.tbl_caisse_movements
                ADD COLUMN IF NOT EXISTS "TransferGroupId" UUID NULL;
        ', r.schema_name);

        -- 3. CHECK constraint: SalesSiteId may only be NULL for central-register transfer legs
        SELECT EXISTS (
            SELECT 1
            FROM pg_constraint c
            JOIN pg_namespace n ON n.oid = c.connamespace
            WHERE n.nspname = r.schema_name
              AND c.conname = 'chk_caissemovements_site_or_central'
        ) INTO v_has_constraint;

        IF NOT v_has_constraint THEN
            EXECUTE format('
                ALTER TABLE %I.tbl_caisse_movements
                    ADD CONSTRAINT chk_caissemovements_site_or_central
                    CHECK (
                        "SalesSiteId" IS NOT NULL
                        OR "Reason" IN (''APPROVISIONNEMENT_CENTRALE'', ''APPROVISIONNEMENT_CENTRALE_ANNULATION'')
                    );
            ', r.schema_name);
        END IF;

        -- 4. Partial index on TransferGroupId for transfer reconciliation & paired lookups
        EXECUTE format('
            CREATE INDEX IF NOT EXISTS idx_caissemovements_transfer_group_id
            ON %I.tbl_caisse_movements ("TransferGroupId")
            WHERE "TransferGroupId" IS NOT NULL;
        ', r.schema_name);

        RAISE NOTICE '[v0.50] Schema=% | APPLIED successfully', r.schema_name;
    END LOOP;
END $$;
